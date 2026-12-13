import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import {
  Sun,
  Sunrise,
  Sunset,
  CloudSun,
  Wind,
  Droplets,
  Thermometer,
  MapPin,
  Plane,
  Coins,
  Globe,
  Star,
  Home,
  AlertTriangle,
  ArrowLeftRight,
  Compass,
  Navigation,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { AnalogClock } from '../components/AnalogClock';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getRelativeOffsetLabel,
  getDstAlert,
  getSolarPhase,
} from '../utils/timeUtils';
import { countryCodeToFlag, estimateDirectFlight } from '../utils/geoUtils';

interface LiveWeatherData {
  temperatureC: number;
  apparentC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
}

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Fog / Mist';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snowfall';
  if (code <= 82) return 'Rain Showers';
  if (code <= 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed Conditions';
}

export const CityInfo: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings, allCities, findCityById, toggleFavoriteCity, setHomeCity } =
    useSettings();
  const now = useLiveTime();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [useFahrenheit, setUseFahrenheit] = useState<boolean>(false);
  const [distanceOriginId, setDistanceOriginId] = useState<string>(homeCity.id);
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);
  const [weatherError, setWeatherError] = useState<boolean>(false);

  const selectedCity: City = useMemo(() => {
    const paramId = searchParams.get('city');
    if (paramId) {
      const found = findCityById(paramId);
      if (found) return found;
    }
    return homeCity;
  }, [searchParams, findCityById, homeCity]);

  const distanceOriginCity = findCityById(distanceOriginId) ?? homeCity;

  const flightEstimate = useMemo(
    () =>
      estimateDirectFlight(
        distanceOriginCity.lat,
        distanceOriginCity.lon,
        selectedCity.lat,
        selectedCity.lon
      ),
    [distanceOriginCity, selectedCity]
  );

  useEffect(() => {
    let cancelled = false;
    setWeatherLoading(true);
    setWeatherError(false);

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${selectedCity.lat}&longitude=${selectedCity.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m`;

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error('Weather fetch failed');
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const curr = data.current;
        setWeather({
          temperatureC: curr.temperature_2m,
          apparentC: curr.apparent_temperature,
          humidity: curr.relative_humidity_2m,
          windKmh: curr.wind_speed_10m,
          weatherCode: curr.weather_code,
        });
        setWeatherLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setWeatherError(true);
        setWeatherLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCity.lat, selectedCity.lon]);

  const solarDetails = useMemo(() => {
    const times = SunCalc.getTimes(
      now.toJSDate(),
      selectedCity.lat,
      selectedCity.lon
    );
    const fmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

    const formatOrFallback = (d: Date | null | undefined) => {
      if (!d) return 'N/A';
      const zoned = DateTime.fromJSDate(d).setZone(selectedCity.iana);
      return zoned.isValid ? zoned.toFormat(fmt) : 'N/A';
    };

    let progress = 0;
    let dayLengthStr = 'N/A';

    if (times.sunrise && times.sunset) {
      const startMs = times.sunrise.getTime();
      const endMs = times.sunset.getTime();
      const nowMs = now.toMillis();

      if (endMs > startMs) {
        progress = Math.min(
          1,
          Math.max(0, (nowMs - startMs) / (endMs - startMs))
        );
        const totalMins = Math.round((endMs - startMs) / 60000);
        const h = Math.floor(totalMins / 60);
        const m = totalMins % 60;
        dayLengthStr = `${h}h ${m}m`;
      }
    }

    return {
      dawn: formatOrFallback(times.dawn),
      sunrise: formatOrFallback(times.sunrise),
      solarNoon: formatOrFallback(times.solarNoon),
      goldenHour: formatOrFallback(times.goldenHour),
      sunset: formatOrFallback(times.sunset),
      dusk: formatOrFallback(times.dusk),
      dayLength: dayLengthStr,
      dayProgress: progress,
    };
  }, [now, selectedCity, settings.use24Hour]);

  const solarPhase = getSolarPhase(now, selectedCity.lat, selectedCity.lon);
  const dstAlert = getDstAlert(now, selectedCity.iana);
  const isFavorite = settings.favoriteCityIds.includes(selectedCity.id);
  const isHome = selectedCity.id === homeCity.id;

  const arcAngle = Math.PI * (1 - solarDetails.dayProgress);
  const sunX = 150 + 120 * Math.cos(arcAngle);
  const sunY = 125 - 95 * Math.sin(arcAngle);

  const formatTemp = (celsius: number) =>
    useFahrenheit
      ? `${Math.round((celsius * 9) / 5 + 32)}°F`
      : `${Math.round(celsius)}°C`;

  return (
    <div className="space-y-6">
      {/* Header & City Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            City Information
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Live weather, astronomical daylight arc, great-circle flight
            distance, and time-zone metadata.
          </p>
        </div>

        <select
          value={selectedCity.id}
          onChange={(e) => setSearchParams({ city: e.target.value })}
          aria-label="Select city to inspect"
          className="wc-input px-3.5 py-2 text-xs font-medium"
        >
          {allCities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}, {c.country} ({c.airportCode})
            </option>
          ))}
        </select>
      </div>

      {/* Hero City Clock & Quick Actions */}
      <section
        className="wc-card p-6"
        style={{ borderColor: 'var(--accent-primary)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <MapPin className="h-3.5 w-3.5" />
                {selectedCity.region.toUpperCase()}
              </span>
              <span
                className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                {getUtcOffsetString(now, selectedCity.iana)}
              </span>
              {isHome && (
                <span
                  className="rounded-lg px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--status-success-soft)',
                    color: 'var(--status-success)',
                  }}
                >
                  HOME CITY
                </span>
              )}
            </div>

            <h2
              className="text-3xl font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              <span className="mr-2" aria-hidden="true">
                {countryCodeToFlag(selectedCity.countryCode)}
              </span>
              {selectedCity.name},{' '}
              <span
                className="font-normal"
                style={{ color: 'var(--text-secondary)' }}
              >
                {selectedCity.country}
              </span>
            </h2>

            <div
              className="wc-clock text-4xl font-extrabold tracking-tight sm:text-5xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatCityTime(
                now,
                selectedCity.iana,
                settings.use24Hour,
                settings.showSeconds
              )}
            </div>

            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {formatCityDate(now, selectedCity.iana)} •{' '}
              {getRelativeOffsetLabel(now, selectedCity.iana, homeCity.iana)}
            </p>
          </div>

          <div className="flex flex-col items-end gap-4">
            <AnalogClock
              now={now}
              iana={selectedCity.iana}
              isDaytime={solarPhase === 'day'}
              size={104}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => toggleFavoriteCity(selectedCity.id)}
                className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{
                  color: isFavorite
                    ? 'var(--status-warning)'
                    : 'var(--text-primary)',
                }}
              >
                <Star
                  className="h-3.5 w-3.5"
                  fill={isFavorite ? 'currentColor' : 'none'}
                />
                {isFavorite ? 'Pinned' : 'Pin City'}
              </button>

              {!isHome && (
                <button
                  onClick={() => setHomeCity(selectedCity.id)}
                  className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <Home
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  Set Home
                </button>
              )}

              <Link
                to={`/converter?from=${homeCity.id}&to=${selectedCity.id}`}
                className="wc-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Compare Time
              </Link>
            </div>
          </div>
        </div>

        {dstAlert && dstAlert.hasUpcomingShift && (
          <div
            className="mt-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--status-warning-soft)',
              color: 'var(--status-warning)',
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Upcoming Daylight Saving Time shift: Clocks move{' '}
              <strong>
                {dstAlert.direction} {dstAlert.diffMinutes} minutes
              </strong>{' '}
              on <strong>{dstAlert.shiftDate}</strong>.
            </span>
          </div>
        )}
      </section>

      {/* Great-Circle Distance & Direct Flight Estimator Card */}
      <section className="wc-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Navigation
              className="h-5 w-5"
              style={{ color: 'var(--accent-primary)' }}
            />
            <div>
              <h3
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Great-Circle Distance & Direct Flight Estimator
              </h3>
              <p
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Haversine spherical distance and approximate commercial jet time
                (~850 km/h cruise + 35m taxi/approach).
              </p>
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>From:</span>
            <select
              value={distanceOriginCity.id}
              onChange={(e) => setDistanceOriginId(e.target.value)}
              className="wc-input px-3 py-1.5 text-xs"
            >
              {allCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.countryCode}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="wc-elevated p-3.5">
            <span
              className="text-[11px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Great-Circle Distance
            </span>
            <div
              className="wc-clock mt-1 text-xl font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              {flightEstimate.distanceKm.toLocaleString()} km
            </div>
            <span
              className="font-mono text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {flightEstimate.distanceMiles.toLocaleString()} miles
            </span>
          </div>

          <div className="wc-elevated p-3.5">
            <span
              className="text-[11px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Est. Non-Stop Flight Time
            </span>
            <div
              className="wc-clock mt-1 text-xl font-extrabold"
              style={{ color: 'var(--accent-primary)' }}
            >
              {flightEstimate.formattedDuration}
            </div>
            <span
              className="text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {distanceOriginCity.airportCode} → {selectedCity.airportCode}
            </span>
          </div>

          <div className="wc-elevated p-3.5">
            <span
              className="text-[11px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Time-Zone Shift
            </span>
            <div
              className="mt-1 text-base font-bold"
              style={{ color: 'var(--status-success)' }}
            >
              {getRelativeOffsetLabel(
                now,
                selectedCity.iana,
                distanceOriginCity.iana
              )}
            </div>
            <span
              className="text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {distanceOriginCity.name} → {selectedCity.name}
            </span>
          </div>
        </div>
      </section>

      {/* Main Grid: Solar Almanac + Live Weather */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Solar Trajectory & Daylight Almanac */}
        <div className="wc-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sun
                className="h-5 w-5"
                style={{ color: 'var(--status-warning)' }}
              />
              <div>
                <h3
                  className="text-base font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Sun & Daylight Almanac
                </h3>
                <span
                  className="text-[10px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Calculated astronomically via SunCalc
                </span>
              </div>
            </div>
            <span
              className="rounded-lg px-2.5 py-1 font-mono text-xs font-semibold"
              style={{
                backgroundColor: 'var(--status-warning-soft)',
                color: 'var(--status-warning)',
              }}
            >
              Daylight: {solarDetails.dayLength}
            </span>
          </div>

          {/* Interactive SVG Sun Arc */}
          <div className="wc-elevated mt-4 p-3">
            <svg
              viewBox="0 0 300 145"
              className="mx-auto h-36 w-full max-w-sm select-none"
              aria-label="Solar path from sunrise to sunset"
            >
              <line
                x1="15"
                y1="125"
                x2="285"
                y2="125"
                stroke="var(--border-strong)"
                strokeWidth="1.5"
              />
              <path
                d="M 30 125 A 120 95 0 0 1 270 125"
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <circle cx="30" cy="125" r="4" fill="var(--status-warning)" />
              <circle cx="270" cy="125" r="4" fill="var(--status-warning)" />

              {solarPhase !== 'night' ? (
                <g transform={`translate(${sunX}, ${sunY})`}>
                  <circle
                    r="14"
                    fill="var(--status-warning)"
                    fillOpacity="0.22"
                  />
                  <circle
                    r="7"
                    fill="var(--status-warning)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.5"
                  />
                </g>
              ) : (
                <text
                  x="150"
                  y="82"
                  textAnchor="middle"
                  fill="var(--accent-primary)"
                  fontSize="11"
                  fontWeight="600"
                >
                  Sun is currently below horizon (Night)
                </text>
              )}

              <text
                x="30"
                y="140"
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="9"
              >
                Sunrise
              </text>
              <text
                x="150"
                y="140"
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="9"
              >
                Solar Noon
              </text>
              <text
                x="270"
                y="140"
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="9"
              >
                Sunset
              </text>
            </svg>
          </div>

          {/* 6 Sun Event Cards */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              { label: 'Civil Dawn', value: solarDetails.dawn },
              {
                label: 'Sunrise',
                value: solarDetails.sunrise,
                icon: <Sunrise className="h-3.5 w-3.5" />,
              },
              { label: 'Solar Noon', value: solarDetails.solarNoon },
              { label: 'Golden Hour', value: solarDetails.goldenHour },
              {
                label: 'Sunset',
                value: solarDetails.sunset,
                icon: <Sunset className="h-3.5 w-3.5" />,
              },
              { label: 'Civil Dusk', value: solarDetails.dusk },
            ].map((item) => (
              <div key={item.label} className="wc-elevated p-3">
                <div
                  className="flex items-center gap-1 text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </div>
                <div
                  className="wc-clock mt-1 text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Weather & Geographic Metadata */}
        <div className="flex flex-col justify-between gap-6">
          {/* Weather Card */}
          <div className="wc-card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CloudSun
                  className="h-5 w-5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <div>
                  <h3
                    className="text-base font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Live Local Weather
                  </h3>
                  <span
                    className="text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Online data via Open-Meteo API
                  </span>
                </div>
              </div>

              <button
                onClick={() => setUseFahrenheit((prev) => !prev)}
                className="wc-btn-secondary px-2.5 py-1 font-mono text-xs"
              >
                {useFahrenheit ? '°F' : '°C'}
              </button>
            </div>

            {weatherLoading ? (
              <div
                className="wc-elevated mt-5 p-6 text-center text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Fetching live atmospheric data for {selectedCity.name}...
              </div>
            ) : weatherError || !weather ? (
              <div
                className="wc-elevated mt-5 p-6 text-center text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Live weather is temporarily unavailable offline.
              </div>
            ) : (
              <div className="wc-elevated mt-4 flex items-center justify-between p-4">
                <div>
                  <div
                    className="wc-clock text-4xl font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatTemp(weather.temperatureC)}
                  </div>
                  <div
                    className="mt-1 text-xs font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {describeWmoCode(weather.weatherCode)}
                  </div>
                </div>

                <div
                  className="space-y-1.5 text-right text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <div className="flex items-center justify-end gap-1.5">
                    <Thermometer
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--status-warning)' }}
                    />
                    <span>Feels like {formatTemp(weather.apparentC)}</span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <Droplets
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                    <span>Humidity {weather.humidity}%</span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <Wind
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--status-success)' }}
                    />
                    <span>Wind {Math.round(weather.windKmh)} km/h</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Time Zone & Geographic Metadata */}
          <div className="wc-card p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe
                  className="h-5 w-5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <h3
                  className="text-base font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Time Zone & City Profile
                </h3>
              </div>

              <Link
                to="/map"
                className="inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Compass className="h-3.5 w-3.5" />
                World Map
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="wc-elevated p-3">
                <span style={{ color: 'var(--text-secondary)' }}>
                  IANA Time Zone
                </span>
                <div
                  className="mt-1 font-mono font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {selectedCity.iana}
                </div>
              </div>

              <div className="wc-elevated p-3">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Coordinates
                </span>
                <div
                  className="mt-1 font-mono font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {selectedCity.lat.toFixed(2)}°, {selectedCity.lon.toFixed(2)}°
                </div>
              </div>

              <div className="wc-elevated p-3">
                <div
                  className="flex items-center gap-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Plane className="h-3.5 w-3.5" />
                  <span>Primary Airport</span>
                </div>
                <div
                  className="mt-1 font-mono font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {selectedCity.airportCode}
                </div>
              </div>

              <div className="wc-elevated p-3">
                <div
                  className="flex items-center gap-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>Local Currency</span>
                </div>
                <div
                  className="mt-1 font-mono font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {selectedCity.currency} ({selectedCity.countryCode})
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};