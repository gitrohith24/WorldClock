import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import {
  Clock,
  TrendingUp,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  ArrowUpRight,
  SlidersHorizontal,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import { STOCK_EXCHANGES } from '../data/exchanges';
import {
  ECLIPSES_CATALOG,
  getMoonPhaseName,
} from '../data/astronomy';
import type { City, StockExchange } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { AnalogClock } from '../components/AnalogClock';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { RouteLoader } from '../components/RouteLoader';
import {
  formatCityTime,
  getUtcOffsetString,
} from '../utils/timeUtils';

const DashboardGlobe = lazy(() =>
  import('../components/DashboardGlobe').then((m) => ({
    default: m.DashboardGlobe,
  }))
);

interface CityWeatherBrief {
  tempC: number;
  humidity: number;
  condition: string;
}

function shortCondition(code: number): string {
  if (code === 0 || code === 1) return 'Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 67) return 'Light Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Storm';
  return 'Clear';
}

function getDaySegmentInfo(hour: number): {
  label: string;
  accent: string;
  barGradient: string;
  icon: React.ReactNode;
} {
  if (hour >= 5 && hour < 12) {
    return {
      label: 'Morning',
      accent: '#22d3ee',
      barGradient: 'linear-gradient(90deg, #06b6d4 0%, #38bdf8 100%)',
      icon: <Sunrise className="h-3.5 w-3.5 text-amber-400" />,
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      label: 'Afternoon',
      accent: '#38bdf8',
      barGradient: 'linear-gradient(90deg, #0ea5e9 0%, #fbbf24 100%)',
      icon: <Sun className="h-3.5 w-3.5 text-amber-400" />,
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      label: 'Evening',
      accent: '#f59e0b',
      barGradient: 'linear-gradient(90deg, #f59e0b 0%, #fb7185 100%)',
      icon: <Sunset className="h-3.5 w-3.5 text-amber-400" />,
    };
  }
  return {
    label: 'Night',
    accent: '#64748b',
    barGradient: 'linear-gradient(90deg, #3b82f6 0%, #6366f1 100%)',
    icon: <Moon className="h-3.5 w-3.5 text-indigo-300" />,
  };
}

function evaluateExchangeMini(exchange: StockExchange, now: DateTime) {
  const localNow = now.setZone(exchange.iana);
  const openDt = localNow.set({
    hour: exchange.openHour,
    minute: exchange.openMinute,
    second: 0,
    millisecond: 0,
  });
  const closeDt = localNow.set({
    hour: exchange.closeHour,
    minute: exchange.closeMinute,
    second: 0,
    millisecond: 0,
  });
  const isTradingDay = exchange.tradingDays.includes(localNow.weekday);
  const isOpen = isTradingDay && localNow >= openDt && localNow < closeDt;

  let subLabel = '';
  let progressPct = 0;

  if (isOpen) {
    const remMins = Math.max(
      1,
      Math.round(closeDt.diff(localNow, 'minutes').minutes)
    );
    const h = Math.floor(remMins / 60);
    const m = remMins % 60;
    subLabel = `Closes ${h}h ${m}m`;
    const total = closeDt.diff(openDt, 'minutes').minutes;
    const elapsed = localNow.diff(openDt, 'minutes').minutes;
    progressPct = Math.min(
      100,
      Math.max(0, Math.round((elapsed / total) * 100))
    );
  } else {
    let nextOpen =
      localNow < openDt && isTradingDay ? openDt : openDt.plus({ days: 1 });
    while (
      nextOpen.isValid &&
      !exchange.tradingDays.includes(nextOpen.weekday)
    ) {
      nextOpen = nextOpen.plus({ days: 1 });
    }
    const hrs = Math.max(1, Math.round(nextOpen.diff(localNow, 'hours').hours));
    subLabel = hrs >= 24 ? `Opens ${Math.floor(hrs / 24)}d` : `Opens ${hrs}h`;
  }

  return {
    exchange,
    isOpen,
    localTime: localNow.toFormat('HH:mm'),
    subLabel,
    progressPct,
  };
}

const SPARKLINE_PATHS = [
  'M 2 22 L 16 18 L 28 20 L 42 13 L 58 15 L 74 8 L 90 11 L 106 5',
  'M 2 20 L 18 17 L 32 14 L 46 18 L 62 12 L 78 14 L 92 7 L 106 9',
  'M 2 23 L 18 19 L 34 15 L 48 16 L 64 9 L 80 11 L 94 6 L 106 4',
  'M 2 10 L 18 13 L 34 11 L 48 18 L 64 16 L 80 21 L 94 18 L 106 23',
];

const MoonThumbSvg: React.FC<{ phase: number }> = ({ phase }) => {
  const r = 24;
  const cx = 28;
  const cy = 28;
  const isWaxing = phase <= 0.5;
  const isNew = phase < 0.02 || phase > 0.98;
  const isFull = Math.abs(phase - 0.5) < 0.02;
  const rx = Math.max(0.2, Math.abs(Math.cos(phase * 2 * Math.PI)) * r);
  const outerSweep = isWaxing ? 1 : 0;
  const innerSweep = isWaxing ? (phase < 0.25 ? 0 : 1) : phase < 0.75 ? 0 : 1;
  const litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${
    cy + r
  } A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

  return (
    <svg width={52} height={52} viewBox="0 0 56 56" className="shrink-0">
      <defs>
        <radialGradient id="dashMoonGrad" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="70%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </radialGradient>
      </defs>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#0b1324"
        stroke="rgba(148,163,184,0.3)"
      />
      {isFull ? (
        <circle cx={cx} cy={cy} r={r} fill="url(#dashMoonGrad)" />
      ) : !isNew ? (
        <path d={litPath} fill="url(#dashMoonGrad)" />
      ) : null}
    </svg>
  );
};

export const Dashboard: React.FC = () => {
  const now = useLiveTime();
  const { settings, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const featuredCities: City[] = useMemo(() => {
    const pinned = settings.favoriteCityIds
      .map((id) => findCityById(id))
      .filter((c): c is City => Boolean(c));

    const fallbackDefaults = ['new-york', 'london', 'mumbai', 'tokyo']
      .map((id) => findCityById(id))
      .filter((c): c is City => Boolean(c));

    const merged = Array.from(new Set([...pinned, ...fallbackDefaults]));
    return merged.slice(0, 4);
  }, [settings.favoriteCityIds, findCityById]);

  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [weatherMap, setWeatherMap] = useState<
    Record<string, CityWeatherBrief>
  >({});

  const weatherTargets = useMemo(() => {
    const list = [...featuredCities];
    if (!list.some((c) => c.id === homeCity.id)) list.push(homeCity);
    return list;
  }, [featuredCities, homeCity]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      weatherTargets.map(async (city) => {
        try {
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,weather_code`
          );
          if (!res.ok) return null;
          const json = await res.json();
          return {
            id: city.id,
            brief: {
              tempC: Math.round(json.current.temperature_2m),
              humidity: Math.round(json.current.relative_humidity_2m),
              condition: shortCondition(json.current.weather_code),
            } as CityWeatherBrief,
          };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, CityWeatherBrief> = {};
      results.forEach((item) => {
        if (item) next[item.id] = item.brief;
      });
      setWeatherMap(next);
    });

    return () => {
      cancelled = true;
    };
  }, [weatherTargets]);

  const marketCards = useMemo(() => {
    const targetIds = ['nyse', 'lse', 'nse', 'tse'];
    return targetIds
      .map((id) => STOCK_EXCHANGES.find((e) => e.id === id))
      .filter((ex): ex is StockExchange => Boolean(ex))
      .map((ex) => evaluateExchangeMini(ex, now));
  }, [now]);

  const astroSummary = useMemo(() => {
    const jsNow = now.toJSDate();
    const moon = SunCalc.getMoonIllumination(jsNow);
    const sunPos = SunCalc.getPosition(jsNow, homeCity.lat, homeCity.lon);
    const elevDeg = (sunPos.altitude * 180) / Math.PI;

    let twilightLabel = 'Night';
    if (elevDeg > 0) twilightLabel = 'Daylight';
    else if (elevDeg > -6) twilightLabel = 'Civil';
    else if (elevDeg > -12) twilightLabel = 'Nautical';
    else if (elevDeg > -18) twilightLabel = 'Astronomical';

    const nextEclipse =
      ECLIPSES_CATALOG.find(
        (e) => DateTime.fromISO(e.peakUtcIso).toMillis() > now.toMillis()
      ) ?? ECLIPSES_CATALOG[ECLIPSES_CATALOG.length - 1];

    return {
      moonPhase: moon.phase,
      moonName: getMoonPhaseName(moon.phase),
      moonPct: Math.round(moon.fraction * 100),
      solarElev: `${elevDeg >= 0 ? '+' : ''}${elevDeg.toFixed(1)}°`,
      twilightLabel,
      nextEclipseShort: `${nextEclipse.category} · ${DateTime.fromISO(
        nextEclipse.peakUtcIso
      ).toFormat('MMM yyyy')}`,
    };
  }, [now, homeCity.lat, homeCity.lon]);

  const homeWeather = weatherMap[homeCity.id];

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {/* LEFT COLUMN: Isolated Lazy 3D Globe Command Stage */}
      <section className="xl:col-span-7">
        <ErrorBoundary
          compact
          title="3D Globe Unavailable"
          fallbackMessage="WebGL rendering could not start on this browser or GPU. All live clocks, markets, and weather panels remain fully active."
        >
          <Suspense
            fallback={<RouteLoader compact label="Initializing 3D WebGL Earth..." />}
          >
            <DashboardGlobe
              featuredCities={featuredCities}
              selectedCityId={selectedCityId}
              onSelectCity={(id) => setSelectedCityId(id)}
            />
          </Suspense>
        </ErrorBoundary>
      </section>

      {/* RIGHT COLUMN: 3 Stacked Intelligence Panels */}
      <aside className="flex flex-col gap-4 xl:col-span-5">
        {/* PANEL 1: LIVE CITY CLOCKS */}
        <section className="wc-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Clock
                className="h-4 w-4"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span style={{ color: 'var(--text-primary)' }}>
                Live City Clocks
              </span>
            </div>
            <Link
              to="/cities"
              className="inline-flex items-center gap-1 text-[11px] font-semibold transition-colors hover:opacity-80"
              style={{ color: 'var(--accent-primary)' }}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Manage Cities
            </Link>
          </div>

          <div className="space-y-2.5">
            {featuredCities.map((city) => {
              const zoned = now.setZone(city.iana);
              const seg = getDaySegmentInfo(zoned.hour);
              const dayPct = Math.round(
                ((zoned.hour * 60 + zoned.minute) / 1440) * 100
              );
              const wx = weatherMap[city.id];
              const isSelected = selectedCityId === city.id;
              const zoneAbbr =
                zoned.offsetNameShort &&
                !zoned.offsetNameShort.startsWith('GMT')
                  ? zoned.offsetNameShort
                  : city.airportCode;

              return (
                <div
                  key={city.id}
                  onClick={() => setSelectedCityId(city.id)}
                  className="wc-elevated flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition-all"
                  style={{
                    borderColor: isSelected
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <AnalogClock
                      now={now}
                      iana={city.iana}
                      size={44}
                      accentColor={seg.accent}
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {city.name}
                        </span>
                        <Link
                          to={`/city-info?city=${city.id}`}
                          onClick={(e) => e.stopPropagation()}
                          title={`Open ${city.name} details`}
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <ArrowUpRight className="h-3 w-3 hover:text-cyan-400" />
                        </Link>
                      </div>
                      <div
                        className="wc-clock text-lg font-extrabold leading-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {formatCityTime(
                          now,
                          city.iana,
                          settings.use24Hour,
                          settings.showSeconds
                        )}
                      </div>
                      <div
                        className="font-mono text-[10px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {zoneAbbr} ({getUtcOffsetString(now, city.iana)})
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-[132px] flex-col items-end gap-1.5">
                    <div className="flex items-center gap-1.5">{seg.icon}</div>
                    <div
                      className="text-right text-[11px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {seg.label}
                      {wx ? ` · ${wx.tempC}°C ${wx.condition}` : ''}
                    </div>
                    <div
                      className="h-1.5 w-28 overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, dayPct)}%`,
                          background: seg.barGradient,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* PANEL 2: GLOBAL MARKETS */}
        <section className="wc-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <TrendingUp
                className="h-4 w-4"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span style={{ color: 'var(--text-primary)' }}>
                Global Markets
              </span>
            </div>
            <Link
              to="/markets"
              className="inline-flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              All Markets
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {marketCards.map((m, idx) => {
              const strokeColor = m.isOpen ? '#34d399' : '#f87171';
              return (
                <Link
                  key={m.exchange.id}
                  to="/markets"
                  className="wc-elevated flex flex-col justify-between p-2.5 transition-colors hover:border-cyan-400/50"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-xs font-extrabold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {m.exchange.shortName.replace(' India', '')}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider"
                      style={{
                        backgroundColor: m.isOpen
                          ? 'var(--status-success-soft)'
                          : 'var(--status-danger-soft)',
                        color: m.isOpen
                          ? 'var(--status-success)'
                          : 'var(--status-danger)',
                      }}
                    >
                      {m.isOpen ? 'OPEN' : 'CLOSED'}
                    </span>
                  </div>

                  <svg
                    viewBox="0 0 108 28"
                    className="my-2 h-7 w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <path
                      d={SPARKLINE_PATHS[idx % SPARKLINE_PATHS.length]}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <div>
                    <div
                      className="wc-clock text-xs font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {m.localTime}{' '}
                      <span
                        className="text-[10px] font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {m.exchange.currency}
                      </span>
                    </div>
                    <div
                      className="truncate font-mono text-[10px] font-semibold"
                      style={{
                        color: m.isOpen
                          ? 'var(--status-success)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {m.subLabel}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* PANEL 3: SKY & ASTRONOMY · MOON PHASE */}
        <section className="wc-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              <Moon
                className="h-4 w-4"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span style={{ color: 'var(--text-primary)' }}>
                Sky &amp; Astronomy · Moon Phase
              </span>
            </div>
            <Link
              to="/moon-phases"
              className="inline-flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              Explore Sky
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="grid items-center gap-3 sm:grid-cols-3">
            <Link
              to="/moon-phases"
              className="flex items-center gap-3 transition-opacity hover:opacity-90"
            >
              <MoonThumbSvg phase={astroSummary.moonPhase} />
              <div className="min-w-0">
                <div
                  className="truncate text-sm font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {astroSummary.moonName}
                </div>
                <div
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {astroSummary.moonPct}% Illuminated
                </div>
              </div>
            </Link>

            <Link
              to="/eclipses"
              className="space-y-1 text-[11px] transition-opacity hover:opacity-90"
              style={{ color: 'var(--text-secondary)' }}
            >
              <div>
                Solar Elevation:{' '}
                <strong
                  className="font-mono"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {astroSummary.solarElev}
                </strong>
              </div>
              <div>
                Next Eclipse:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {astroSummary.nextEclipseShort}
                </strong>
              </div>
              <div>
                Twilight:{' '}
                <strong style={{ color: 'var(--accent-primary)' }}>
                  {astroSummary.twilightLabel}
                </strong>
              </div>
            </Link>

            <Link
              to={`/weather?city=${homeCity.id}`}
              className="wc-elevated block p-3 text-xs transition-colors hover:border-cyan-400/50"
            >
              <div
                className="font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {homeCity.name}:
              </div>
              <div
                className="mt-1 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                {homeWeather
                  ? `${homeWeather.tempC}°C ${homeWeather.condition}, Humidity ${homeWeather.humidity}%`
                  : 'Loading live weather...'}
              </div>
            </Link>
          </div>
        </section>
      </aside>
    </div>
  );
};