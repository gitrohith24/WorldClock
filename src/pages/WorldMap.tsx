import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  geoNaturalEarth1,
  geoPath,
  geoCircle,
  geoGraticule10,
} from 'd3-geo';
import { feature } from 'topojson-client';
import worldData from 'world-atlas/countries-50m.json';
import type { DateTime } from 'luxon';
import {
  Sun,
  Moon,
  Clock,
  Star,
  RotateCcw,
  Layers,
  MapPin,
  ArrowUpRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Crosshair,
  Search,
  Eye,
} from 'lucide-react';
import { CITIES, getCityById } from '../data/cities';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getRelativeOffsetLabel,
  getSolarPhase,
  getCitySunTimes,
} from '../utils/timeUtils';

type WorldTopology = Parameters<typeof feature>[0];
type WorldGeometry = Parameters<typeof feature>[1];

interface CountryFeature {
  id?: string | number;
  properties?: { name?: string };
  geometry: unknown;
}

const REGIONS = [
  'All',
  'Americas',
  'Europe',
  'Asia',
  'Oceania',
  'Middle East & Africa',
] as const;

type RegionFilter = (typeof REGIONS)[number];

const MIN_ZOOM = 1;
const MAX_ZOOM = 25;

/**
 * Computes the subsolar latitude & longitude (where the Sun is directly overhead)
 * and the exact anti-solar center for projecting the night hemisphere.
 */
function getSubsolarCoordinates(dt: DateTime): {
  subsolarLon: number;
  subsolarLat: number;
  antiSolarLon: number;
  antiSolarLat: number;
} {
  const utc = dt.toUTC();
  const daysSinceJ2000 =
    (utc.toMillis() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;

  const meanLongDeg = (280.46 + 0.9856474 * daysSinceJ2000) % 360;
  const meanAnomalyRad =
    (((357.528 + 0.9856003 * daysSinceJ2000) % 360) * Math.PI) / 180;

  const eclipticLongRad =
    ((meanLongDeg +
      1.915 * Math.sin(meanAnomalyRad) +
      0.02 * Math.sin(2 * meanAnomalyRad)) *
      Math.PI) /
    180;

  const obliquityRad =
    ((23.439 - 0.0000004 * daysSinceJ2000) * Math.PI) / 180;

  const subsolarLat =
    (Math.asin(Math.sin(obliquityRad) * Math.sin(eclipticLongRad)) * 180) /
    Math.PI;

  const rightAscensionDeg =
    ((Math.atan2(
      Math.cos(obliquityRad) * Math.sin(eclipticLongRad),
      Math.cos(eclipticLongRad)
    ) *
      180) /
      Math.PI +
      360) %
    360;

  const gmstDeg =
    (280.46061837 + 360.98564736629 * daysSinceJ2000) % 360;

  const subsolarLon =
    (((rightAscensionDeg - gmstDeg + 540) % 360 + 360) % 360) - 180;

  const antiSolarLat = -subsolarLat;
  const antiSolarLon =
    subsolarLon >= 0 ? subsolarLon - 180 : subsolarLon + 180;

  return { subsolarLon, subsolarLat, antiSolarLon, antiSolarLat };
}

export const WorldMap: React.FC = () => {
  const liveNow = useLiveTime();
  const { settings, toggleFavoriteCity } = useSettings();

  const [selectedCityId, setSelectedCityId] = useState<string>(
    settings.homeCityId
  );
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('All');
  const [citySearch, setCitySearch] = useState<string>('');
  const [hourOffset, setHourOffset] = useState<number>(0);
  const [showDayNight, setShowDayNight] = useState<boolean>(true);
  const [showTimeZones, setShowTimeZones] = useState<boolean>(true);
  const [showAllCitiesAlways, setShowAllCitiesAlways] =
    useState<boolean>(false);

  // Zoom & Pan State (up to 25x)
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const didDragMoveRef = useRef<boolean>(false);

  const mapWidth = 1000;
  const mapHeight = 500;

  const clampPan = useCallback(
    (x: number, y: number, targetZoom: number) => {
      const minX = mapWidth * (1 - targetZoom);
      const minY = mapHeight * (1 - targetZoom);
      return {
        x: Math.min(0, Math.max(minX, x)),
        y: Math.min(0, Math.max(minY, y)),
      };
    },
    []
  );

  const applyZoomAtPoint = useCallback(
    (nextZoomRaw: number, focusSvgX: number, focusSvgY: number) => {
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, Number(nextZoomRaw.toFixed(2)))
      );
      setZoom((prevZoom) => {
        if (nextZoom === prevZoom) return prevZoom;
        setPan((prevPan) => {
          const mapX = (focusSvgX - prevPan.x) / prevZoom;
          const mapY = (focusSvgY - prevPan.y) / prevZoom;
          const rawX = focusSvgX - mapX * nextZoom;
          const rawY = focusSvgY - mapY * nextZoom;
          return clampPan(rawX, rawY, nextZoom);
        });
        return nextZoom;
      });
    },
    [clampPan]
  );

  const handleZoomButton = (factor: number) => {
    applyZoomAtPoint(zoom * factor, mapWidth / 2, mapHeight / 2);
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Smooth wheel / trackpad zoom centered on cursor up to 25x
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const svg = svgRef.current;
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const svgX = ((e.clientX - rect.left) / rect.width) * mapWidth;
      const svgY = ((e.clientY - rect.top) / rect.height) * mapHeight;

      const zoomFactor = e.deltaY < 0 ? 1.35 : 1 / 1.35;
      setZoom((prevZoom) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, Number((prevZoom * zoomFactor).toFixed(2)))
        );
        setPan((prevPan) => {
          const mapX = (svgX - prevPan.x) / prevZoom;
          const mapY = (svgY - prevPan.y) / prevZoom;
          return clampPan(
            svgX - mapX * nextZoom,
            svgY - mapY * nextZoom,
            nextZoom
          );
        });
        return nextZoom;
      });
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [clampPan]);

  const handleDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * mapWidth;
    const svgY = ((e.clientY - rect.top) / rect.height) * mapHeight;
    applyZoomAtPoint(zoom * 2.2, svgX, svgY);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    didDragMoveRef.current = false;
    dragOriginRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const origin = dragOriginRef.current;
    const svg = svgRef.current;
    if (!origin || !svg) return;

    const dxPx = e.clientX - origin.clientX;
    const dyPx = e.clientY - origin.clientY;

    if (Math.hypot(dxPx, dyPx) > 4) {
      didDragMoveRef.current = true;
    }

    if (zoom <= 1) return;

    const rect = svg.getBoundingClientRect();
    const dxSvg = (dxPx / rect.width) * mapWidth;
    const dySvg = (dyPx / rect.height) * mapHeight;

    setPan(clampPan(origin.panX + dxSvg, origin.panY + dySvg, zoom));
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
    setIsDragging(false);
  };

  const simulatedNow = useMemo(
    () => liveNow.plus({ minutes: Math.round(hourOffset * 60) }),
    [liveNow, hourOffset]
  );

  const homeCity = getCityById(settings.homeCityId) ?? CITIES[0];
  const selectedCity: City = getCityById(selectedCityId) ?? homeCity;

  const { projection, pathGenerator, countries, graticulePath } =
    useMemo(() => {
      const proj = geoNaturalEarth1()
        .scale(175)
        .translate([mapWidth / 2, mapHeight / 2]);

      const pathGen = geoPath().projection(proj);
      const topology = worldData as unknown as WorldTopology;
      const countriesObj = (
        worldData.objects as Record<string, WorldGeometry>
      ).countries;

      const geoJson = feature(topology, countriesObj) as unknown as {
        features: CountryFeature[];
      };

      const grat = pathGen(geoGraticule10()) ?? '';

      return {
        projection: proj,
        pathGenerator: pathGen,
        countries: geoJson.features,
        graticulePath: grat,
      };
    }, []);

  const focusOnCity = (city: City, customZoom = 6) => {
    setSelectedCityId(city.id);
    const coords = projection([city.lon, city.lat]);
    if (!coords) return;
    const targetZoom = Math.min(MAX_ZOOM, Math.max(zoom, customZoom));
    setZoom(targetZoom);
    setPan(
      clampPan(
        mapWidth / 2 - coords[0] * targetZoom,
        mapHeight / 2 - coords[1] * targetZoom,
        targetZoom
      )
    );
  };

  const { nightPath, twilightPath, sunCoords } = useMemo(() => {
    const { subsolarLon, subsolarLat, antiSolarLon, antiSolarLat } =
      getSubsolarCoordinates(simulatedNow);

    const nightPoly = geoCircle()
      .center([antiSolarLon, antiSolarLat])
      .radius(90)();

    const twilightPoly = geoCircle()
      .center([antiSolarLon, antiSolarLat])
      .radius(96)();

    return {
      nightPath: pathGenerator(nightPoly) ?? '',
      twilightPath: pathGenerator(twilightPoly) ?? '',
      sunCoords: projection([subsolarLon, subsolarLat]),
    };
  }, [simulatedNow, pathGenerator, projection]);

  // Cities matching sidebar list & search filter
  const sidebarCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    return CITIES.filter((c) => {
      const matchesRegion =
        regionFilter === 'All' || c.region === regionFilter;
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.airportCode.toLowerCase().includes(q);
      return matchesRegion && matchesQuery;
    });
  }, [regionFilter, citySearch]);

  // Progressive visibility on the SVG map based on zoom level
  const visibleMapCities = useMemo(() => {
    return sidebarCities.filter((c) => {
      if (
        showAllCitiesAlways ||
        c.id === selectedCity.id ||
        c.id === homeCity.id ||
        settings.favoriteCityIds.includes(c.id) ||
        citySearch.trim().length > 0
      ) {
        return true;
      }
      const tier = c.tier ?? 1;
      if (tier === 1) return true;
      if (tier === 2) return zoom >= 1.6;
      return zoom >= 2.8;
    });
  }, [
    sidebarCities,
    showAllCitiesAlways,
    selectedCity.id,
    homeCity.id,
    settings.favoriteCityIds,
    citySearch,
    zoom,
  ]);

  const selectedSunTimes = useMemo(
    () =>
      getCitySunTimes(
        simulatedNow,
        selectedCity.lat,
        selectedCity.lon,
        selectedCity.iana,
        settings.use24Hour
      ),
    [simulatedNow, selectedCity, settings.use24Hour]
  );

  const selectedSolarPhase = getSolarPhase(
    simulatedNow,
    selectedCity.lat,
    selectedCity.lon
  );

  // Keeps pin circles & labels crisp and proportional from 1x all the way to 25x
  const pinScale = 1 / Math.pow(zoom, 0.85);
  const showPinClocks = zoom >= 2.4;

  return (
    <div className="space-y-6">
      {/* Page Header & Map Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Interactive World Map
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Scroll or double-click to zoom up to 25x, drag to pan, and reveal
            85+ global cities with live clocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowAllCitiesAlways((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              showAllCitiesAlways
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            All {CITIES.length} Cities
          </button>

          <button
            onClick={() => setShowDayNight((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              showDayNight
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Day / Night
          </button>

          <button
            onClick={() => setShowTimeZones((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              showTimeZones
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            UTC Meridians
          </button>
        </div>
      </div>

      {/* Main Map Container */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 shadow-xl">
        {/* Top Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/80 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-slate-300">
              UTC:{' '}
              <strong className="text-white">
                {formatCityTime(
                  simulatedNow,
                  'UTC',
                  settings.use24Hour,
                  settings.showSeconds
                )}
              </strong>
            </span>
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 border border-indigo-500/30">
              Zoom: {zoom.toFixed(1)}x / {MAX_ZOOM}x
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              Showing {visibleMapCities.length} cities
            </span>
            {hoveredCountry && (
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300 border border-emerald-500/30">
                {hoveredCountry}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Daytime
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-400" />
              Night
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" />
              Selected
            </span>
          </div>
        </div>

        {/* SVG Map Canvas */}
        <div
          ref={mapContainerRef}
          className="relative w-full overflow-hidden bg-[#060b19]"
        >
          {/* Floating Zoom Controls */}
          <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-1.5 shadow-lg backdrop-blur-md">
            <button
              onClick={() => handleZoomButton(1.6)}
              disabled={zoom >= MAX_ZOOM}
              title="Zoom In"
              aria-label="Zoom In"
              className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleZoomButton(1 / 1.6)}
              disabled={zoom <= MIN_ZOOM}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <div className="my-0.5 h-px bg-slate-800" />
            <button
              onClick={() => focusOnCity(selectedCity, 6)}
              title={`Zoom to ${selectedCity.name} (6x)`}
              aria-label="Zoom to Selected City"
              className="rounded-lg p-1.5 text-emerald-300 hover:bg-slate-800 transition-colors"
            >
              <Crosshair className="h-4 w-4" />
            </button>
            {zoom > 1 && (
              <button
                onClick={handleResetView}
                title="Reset Zoom (1x)"
                aria-label="Reset Zoom"
                className="rounded-lg p-1.5 text-indigo-300 hover:bg-slate-800 transition-colors"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <svg
            ref={svgRef}
            viewBox={`0 0 ${mapWidth} ${mapHeight}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            className={`h-auto w-full select-none touch-none ${
              zoom > 1
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-zoom-in'
            }`}
            role="img"
            aria-label="Interactive World Map with Day and Night Terminator"
          >
            {/* Ocean Sphere Background */}
            <rect width={mapWidth} height={mapHeight} fill="#060b19" />

            {/* Zoomable & Pannable World Layer */}
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Latitude/Longitude Graticule */}
              <path
                d={graticulePath}
                fill="none"
                stroke="#1e293b"
                strokeWidth={0.6 / zoom}
                strokeOpacity="0.65"
              />

              {/* Optional 15-degree UTC Meridian Lines */}
              {showTimeZones &&
                Array.from({ length: 24 }).map((_, idx) => {
                  const utcOffset = idx - 11; // -11 to +12
                  const lon = utcOffset * 15;
                  const topPt = projection([lon, 78]);
                  const botPt = projection([lon, -78]);
                  if (!topPt || !botPt) return null;
                  return (
                    <g key={utcOffset}>
                      <line
                        x1={topPt[0]}
                        y1={topPt[1]}
                        x2={botPt[0]}
                        y2={botPt[1]}
                        stroke="#334155"
                        strokeWidth={0.7 / zoom}
                        strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                      />
                      {(utcOffset % 2 === 0 || zoom >= 2.2) && (
                        <text
                          x={topPt[0]}
                          y={topPt[1] - 4 / zoom}
                          textAnchor="middle"
                          fill="#64748b"
                          fontSize={9 / zoom}
                          fontFamily="monospace"
                        >
                          {utcOffset >= 0 ? `+${utcOffset}` : utcOffset}
                        </text>
                      )}
                    </g>
                  );
                })}

              {/* High-Detail 50m Country Polygons */}
              <g>
                {countries.map((country, idx) => {
                  const d =
                    pathGenerator(
                      country as unknown as Parameters<typeof pathGenerator>[0]
                    ) ?? '';
                  const name = country.properties?.name ?? 'Unknown Region';
                  const isHovered = hoveredCountry === name;

                  return (
                    <path
                      key={country.id ?? idx}
                      d={d}
                      fill={isHovered ? '#334155' : '#1e293b'}
                      stroke="#475569"
                      strokeWidth={0.65 / zoom}
                      className="transition-colors duration-150"
                      onMouseEnter={() => setHoveredCountry(name)}
                      onMouseLeave={() => setHoveredCountry(null)}
                    />
                  );
                })}
              </g>

              {/* Twilight & Night Shadow Overlays */}
              {showDayNight && (
                <g className="pointer-events-none">
                  <path
                    d={twilightPath}
                    fill="#020617"
                    fillOpacity="0.25"
                  />
                  <path
                    d={nightPath}
                    fill="#020617"
                    fillOpacity="0.52"
                  />
                </g>
              )}

              {/* Subsolar Zenith Marker (Sun Overhead) */}
              {showDayNight && sunCoords && (
                <g
                  transform={`translate(${sunCoords[0]}, ${sunCoords[1]}) scale(${pinScale})`}
                  className="pointer-events-none"
                >
                  <circle r="13" fill="#f59e0b" fillOpacity="0.2" />
                  <circle
                    r="6"
                    fill="#fbbf24"
                    stroke="#fef3c7"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {/* Interactive City Pins */}
              <g>
                {visibleMapCities.map((city) => {
                  const coords = projection([city.lon, city.lat]);
                  if (!coords) return null;

                  const isSelected = city.id === selectedCity.id;
                  const phase = getSolarPhase(
                    simulatedNow,
                    city.lat,
                    city.lon
                  );
                  const pinFill = isSelected
                    ? '#34d399'
                    : phase === 'day'
                    ? '#fbbf24'
                    : '#818cf8';

                  return (
                    <g
                      key={city.id}
                      transform={`translate(${coords[0]}, ${coords[1]}) scale(${pinScale})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!didDragMoveRef.current) {
                          setSelectedCityId(city.id);
                        }
                      }}
                      className="cursor-pointer group"
                    >
                      {isSelected && (
                        <circle
                          r="11"
                          fill="none"
                          stroke="#34d399"
                          strokeWidth="1.8"
                          strokeOpacity="0.85"
                        />
                      )}
                      <circle
                        r={isSelected ? 5 : 3.6}
                        fill={pinFill}
                        stroke="#0f172a"
                        strokeWidth="1.3"
                      />
                      <text
                        y={-8}
                        textAnchor="middle"
                        fill={isSelected ? '#6ee7b7' : '#f1f5f9'}
                        fontSize={isSelected ? '11' : '9.2'}
                        fontWeight={isSelected ? '700' : '600'}
                        className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                      >
                        {city.name}
                      </text>
                      {(showPinClocks || isSelected) && (
                        <text
                          y={13}
                          textAnchor="middle"
                          fill={isSelected ? '#a7f3d0' : '#94a3b8'}
                          fontSize="8.2"
                          fontFamily="monospace"
                          className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                        >
                          {formatCityTime(
                            simulatedNow,
                            city.iana,
                            settings.use24Hour,
                            false
                          )}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>
        </div>

        {/* Bottom Solar Time Scrubber Bar */}
        <div className="border-t border-slate-800 bg-slate-950/90 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium text-slate-300">
              <Clock className="h-4 w-4 text-indigo-400" />
              <span>Solar Time Scrubber:</span>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-indigo-300">
                {hourOffset === 0
                  ? 'LIVE NOW'
                  : `${hourOffset > 0 ? '+' : ''}${hourOffset.toFixed(1)}h`}
              </span>
            </div>

            {hourOffset !== 0 && (
              <button
                onClick={() => setHourOffset(0)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset to Live
              </button>
            )}
          </div>

          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            value={hourOffset}
            onChange={(e) => setHourOffset(parseFloat(e.target.value))}
            aria-label="Simulate time offset in hours"
            className="mt-2.5 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-indigo-500"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
            <span>-12h</span>
            <span>-6h</span>
            <span>Live (0h)</span>
            <span>+6h</span>
            <span>+12h</span>
          </div>
        </div>
      </div>

      {/* Selected City Inspector & Region/City Finder */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Selected City Detail Card */}
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-400" />
                <h2 className="text-xl font-bold text-white">
                  {selectedCity.name}, {selectedCity.country}
                </h2>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                  {getUtcOffsetString(simulatedNow, selectedCity.iana)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {selectedCity.iana} •{' '}
                {getRelativeOffsetLabel(
                  simulatedNow,
                  selectedCity.iana,
                  homeCity.iana
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => focusOnCity(selectedCity, 8)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition-colors"
              >
                <Crosshair className="h-3.5 w-3.5 text-emerald-400" />
                Deep Zoom (8x)
              </button>

              <button
                onClick={() => toggleFavoriteCity(selectedCity.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  settings.favoriteCityIds.includes(selectedCity.id)
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Star
                  className="h-3.5 w-3.5"
                  fill={
                    settings.favoriteCityIds.includes(selectedCity.id)
                      ? 'currentColor'
                      : 'none'
                  }
                />
                {settings.favoriteCityIds.includes(selectedCity.id)
                  ? 'Pinned'
                  : 'Pin City'}
              </button>

              <Link
                to={`/city-info?city=${selectedCity.id}`}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
              >
                Full Details
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <span className="text-[11px] text-slate-400">
                {hourOffset === 0 ? 'Current Time' : 'Simulated Time'}
              </span>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {formatCityTime(
                  simulatedNow,
                  selectedCity.iana,
                  settings.use24Hour,
                  settings.showSeconds
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                {formatCityDate(simulatedNow, selectedCity.iana)}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <span className="text-[11px] text-slate-400">Solar Phase</span>
              <div className="mt-1 flex items-center gap-1.5 text-base font-bold capitalize text-white">
                {selectedSolarPhase === 'day' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-indigo-400" />
                )}
                {selectedSolarPhase}
              </div>
              <span className="text-[11px] text-slate-500">
                Daylight: {selectedSunTimes.dayLength}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <span className="text-[11px] text-slate-400">Sunrise</span>
              <div className="mt-1 font-mono text-lg font-bold text-amber-300">
                {selectedSunTimes.sunrise}
              </div>
              <span className="text-[11px] text-slate-500">Local time</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <span className="text-[11px] text-slate-400">Sunset</span>
              <div className="mt-1 font-mono text-lg font-bold text-orange-300">
                {selectedSunTimes.sunset}
              </div>
              <span className="text-[11px] text-slate-500">Local time</span>
            </div>
          </div>
        </div>

        {/* Region & City Quick-Jump Panel */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <h3 className="text-sm font-bold text-white">Fly to City</h3>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={citySearch}
              onChange={(e) => setCitySearch(e.target.value)}
              placeholder="Search 85+ cities..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {REGIONS.map((region) => (
              <button
                key={region}
                onClick={() => setRegionFilter(region)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                  regionFilter === region
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {region}
              </button>
            ))}
          </div>

          <div className="mt-2.5 max-h-36 space-y-1 overflow-y-auto pr-1">
            {sidebarCities.map((c) => (
              <button
                key={c.id}
                onClick={() => focusOnCity(c, 6)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                  c.id === selectedCity.id
                    ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span>
                  {c.name},{' '}
                  <span className="text-slate-500">{c.countryCode}</span>
                </span>
                <span className="font-mono text-[11px]">
                  {formatCityTime(
                    simulatedNow,
                    c.iana,
                    settings.use24Hour,
                    false
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};