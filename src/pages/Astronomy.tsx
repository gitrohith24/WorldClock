import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import {
  Leaf,
  Moon,
  Eclipse,
  Sun,
  CalendarPlus,
  Clock,
  Sparkles,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Sunrise,
  Sunset,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import {
  ASTRONOMICAL_SEASONS,
  ECLIPSES_CATALOG,
  getMoonPhaseName,
  getMoonPhaseEmoji,
  getUpcomingMajorMoonPhases,
  type EclipseEvent,
} from '../data/astronomy';
import {
  RealisticSun3D,
  RealisticMoon3D,
  RealisticEclipse3D,
  RealisticEclipseThumb,
} from '../components/RealisticCelestial';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import {
  generateIcsContent,
  getCitySunTimes,
  getUtcOffsetString,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

export type AstronomyTab = 'seasons' | 'moon' | 'eclipses';

interface AstronomyProps {
  initialTab?: AstronomyTab;
}

function formatCountdown(target: DateTime, now: DateTime): string {
  const diffSec = Math.floor(target.diff(now, 'seconds').seconds);
  if (diffSec <= 0) return 'Happening / Passed';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return `${days}d ${hours.toString().padStart(2, '0')}h ${minutes
    .toString()
    .padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;
}

export const Astronomy: React.FC<AstronomyProps> = ({
  initialTab = 'seasons',
}) => {
  const navigate = useNavigate();
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [activeTab, setActiveTab] = useState<AstronomyTab>(initialTab);
  const [selectedCityId, setSelectedCityId] = useState<string>(homeCity.id);
  const [seasonYear, setSeasonYear] = useState<number>(
    Math.min(2030, Math.max(2026, now.year))
  );
  const [moonMonth, setMoonMonth] = useState<DateTime>(() =>
    now.setZone(homeCity.iana).startOf('month')
  );
  const [previewMoonPhase, setPreviewMoonPhase] = useState<number | null>(null);

  const [eclipseFilter, setEclipseFilter] = useState<
    'upcoming' | 'all' | 'solar' | 'lunar' | 'major'
  >('upcoming');
  const [selectedEclipseId, setSelectedEclipseId] = useState<string | null>(
    null
  );
  const [eclipseProgress, setEclipseProgress] = useState<number>(0);
  const [eclipsePlaying, setEclipsePlaying] = useState<boolean>(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Smoothly animate the 3D eclipse timeline when Play is active
  useEffect(() => {
    if (!eclipsePlaying) return;
    const id = window.setInterval(() => {
      setEclipseProgress((prev) => {
        const next = prev + 0.012;
        return next > 1 ? -1 : Number(next.toFixed(3));
      });
    }, 35);
    return () => window.clearInterval(id);
  }, [eclipsePlaying]);

  const selectedCity = findCityById(selectedCityId) ?? homeCity;
  const isNorthHemisphere = selectedCity.lat >= 0;
  const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

  const handleTabSwitch = (tab: AstronomyTab) => {
    setActiveTab(tab);
    const routeMap: Record<AstronomyTab, string> = {
      seasons: '/seasons',
      moon: '/moon-phases',
      eclipses: '/eclipses',
    };
    navigate(routeMap[tab]);
  };

  const downloadIcsEvent = (title: string, desc: string, utcDt: DateTime) => {
    const ics = generateIcsContent({
      title,
      description: desc,
      startUtc: utcDt.toUTC(),
      durationMinutes: 60,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ==================== SEASONS COMPUTATION ====================
  const nextSeasonEvent = useMemo(() => {
    const nowMs = now.toMillis();
    const upcoming = ASTRONOMICAL_SEASONS.find(
      (s) => DateTime.fromISO(s.utcIso).toMillis() > nowMs
    );
    return upcoming ?? ASTRONOMICAL_SEASONS[ASTRONOMICAL_SEASONS.length - 1];
  }, [now]);

  const currentSeasonInfo = useMemo(() => {
    const nowMs = now.toMillis();
    const past = ASTRONOMICAL_SEASONS.filter(
      (s) => DateTime.fromISO(s.utcIso).toMillis() <= nowMs
    );
    const latest = past[past.length - 1] ?? ASTRONOMICAL_SEASONS[0];
    return {
      north: latest.northSeason,
      south: latest.southSeason,
      startedAt: DateTime.fromISO(latest.utcIso).setZone(selectedCity.iana),
      triggerLabel: latest.label,
    };
  }, [now, selectedCity.iana]);

  const seasonsForYear = useMemo(
    () => ASTRONOMICAL_SEASONS.filter((s) => s.year === seasonYear),
    [seasonYear]
  );

  // ==================== MOON PHASES COMPUTATION ====================
  const liveMoon = useMemo(() => {
    const jsNow = now.toJSDate();
    const illum = SunCalc.getMoonIllumination(jsNow);
    const pos = SunCalc.getMoonPosition(
      jsNow,
      selectedCity.lat,
      selectedCity.lon
    );
    const times = SunCalc.getMoonTimes(jsNow, selectedCity.lat, selectedCity.lon);

    const formatDateOpt = (d?: Date) => {
      if (!d || Number.isNaN(d.getTime())) return '—';
      const z = DateTime.fromJSDate(d).setZone(selectedCity.iana);
      return z.isValid ? z.toFormat(timeFmt) : '—';
    };

    const ageDays = Number((illum.phase * 29.530588).toFixed(1));

    return {
      phase: illum.phase,
      fractionPct: Math.round(illum.fraction * 100),
      name: getMoonPhaseName(illum.phase),
      emoji: getMoonPhaseEmoji(illum.phase),
      ageDays,
      altitudeDeg: ((pos.altitude * 180) / Math.PI).toFixed(1),
      distanceKm: Math.round(pos.distance).toLocaleString(),
      moonrise: times.alwaysUp
        ? 'Always up'
        : times.alwaysDown
        ? 'Below horizon'
        : formatDateOpt(times.rise),
      moonset: times.alwaysUp
        ? 'Always up'
        : times.alwaysDown
        ? 'Below horizon'
        : formatDateOpt(times.set),
    };
  }, [now, selectedCity.lat, selectedCity.lon, selectedCity.iana, timeFmt]);

  const displayedMoonPhase = previewMoonPhase ?? liveMoon.phase;
  const displayedMoonPct =
    previewMoonPhase !== null
      ? Math.round(((1 - Math.cos(previewMoonPhase * Math.PI * 2)) / 2) * 100)
      : liveMoon.fractionPct;

  const currentUtcHourKey = now.toUTC().toFormat('yyyy-MM-dd-HH');
  const upcomingMajorPhases = useMemo(
    () => getUpcomingMajorMoonPhases(DateTime.utc()),
    [currentUtcHourKey]
  );

  const lunarCalendarDays = useMemo(() => {
    const daysInMonth = moonMonth.daysInMonth ?? 30;
    const leadingBlanks =
      settings.firstDayOfWeek === 'sunday'
        ? moonMonth.weekday % 7
        : moonMonth.weekday - 1;
    const cells: (null | {
      day: number;
      iso: string;
      phase: number;
      pct: number;
      emoji: string;
      name: string;
    })[] = [];

    for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = moonMonth.set({ day: d, hour: 12, minute: 0 });
      const illum = SunCalc.getMoonIllumination(dt.toJSDate());
      cells.push({
        day: d,
        iso: dt.toFormat('yyyy-MM-dd'),
        phase: illum.phase,
        pct: Math.round(illum.fraction * 100),
        emoji: getMoonPhaseEmoji(illum.phase),
        name: getMoonPhaseName(illum.phase),
      });
    }
    return cells;
  }, [moonMonth, settings.firstDayOfWeek]);

  // ==================== ECLIPSES COMPUTATION ====================
  const nextEclipse = useMemo(() => {
    const nowMs = now.toMillis();
    return (
      ECLIPSES_CATALOG.find(
        (e) => DateTime.fromISO(e.peakUtcIso).toMillis() > nowMs
      ) ?? ECLIPSES_CATALOG[ECLIPSES_CATALOG.length - 1]
    );
  }, [now]);

  const featuredEclipse: EclipseEvent = useMemo(() => {
    if (selectedEclipseId) {
      const found = ECLIPSES_CATALOG.find((e) => e.id === selectedEclipseId);
      if (found) return found;
    }
    return nextEclipse;
  }, [selectedEclipseId, nextEclipse]);

  const filteredEclipses = useMemo(() => {
    const nowMs = now.toMillis();
    return ECLIPSES_CATALOG.filter((e) => {
      const isFuture = DateTime.fromISO(e.peakUtcIso).toMillis() >= nowMs;
      if (eclipseFilter === 'upcoming') return isFuture;
      if (eclipseFilter === 'solar') return e.category === 'Solar';
      if (eclipseFilter === 'lunar') return e.category === 'Lunar';
      if (eclipseFilter === 'major') {
        return e.kind === 'Total' || e.kind === 'Annular';
      }
      return true;
    });
  }, [eclipseFilter, now]);

  const weekdayHeaders =
    settings.firstDayOfWeek === 'sunday'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const todayIso = now.setZone(selectedCity.iana).toFormat('yyyy-MM-dd');

  return (
    <div className="space-y-6">
      {/* Header & City Context Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Seasons, Moon Phases &amp; Eclipses
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Photorealistic 3D Sun, NASA cratered Moon, live solar &amp; lunar
            eclipse simulator, and astronomical schedules.
          </p>
        </div>

        <select
          value={selectedCity.id}
          onChange={(e) => setSelectedCityId(e.target.value)}
          aria-label="Select city time zone for astronomical times"
          className="wc-input px-3.5 py-2 text-xs font-medium"
        >
          {allCities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}, {c.country} ({getUtcOffsetString(now, c.iana)})
            </option>
          ))}
        </select>
      </div>

      {/* Section Switcher Tabs */}
      <div
        className="flex flex-wrap gap-2 pb-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        {(
          [
            { id: 'seasons', label: 'Seasons & Solstices', icon: Leaf },
            { id: 'moon', label: 'Moon Phases', icon: Moon },
            { id: 'eclipses', label: 'Solar & Lunar Eclipses', icon: Eclipse },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabSwitch(tab.id)}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: active
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
                border: active
                  ? '1px solid var(--accent-primary)'
                  : '1px solid var(--border-subtle)',
              }}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: SEASONS WITH 3D SUN ==================== */}
      {activeTab === 'seasons' && (
        <div className="space-y-6">
          <section className="grid gap-4 lg:grid-cols-12">
            {/* Realistic 3D Solar Stage */}
            <div
              className="wc-card relative overflow-hidden p-3 lg:col-span-5"
              style={{ borderColor: 'var(--status-warning)' }}
            >
              <RealisticSun3D className="h-60 w-full sm:h-64" />
              <div className="pointer-events-none absolute bottom-5 left-5 rounded-lg border border-white/10 bg-[#050914]/75 px-2.5 py-1 text-[10px] text-amber-200 backdrop-blur-sm">
                Live 3D Solar Photosphere • Drag to orbit
              </div>
            </div>

            {/* Next Turning Point + Hemisphere Status */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-7">
              <div
                className="wc-card p-6"
                style={{ borderColor: 'var(--accent-primary)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    NEXT ASTRONOMICAL TURNING POINT
                  </span>
                  <span
                    className="font-mono text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {countryCodeToFlag(selectedCity.countryCode)}{' '}
                    {selectedCity.name} (
                    {isNorthHemisphere ? 'North' : 'South'} Hemisphere)
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2
                      className="text-2xl font-extrabold sm:text-3xl"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {nextSeasonEvent.label} ({nextSeasonEvent.year})
                    </h2>
                    <p
                      className="mt-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Begins{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {isNorthHemisphere
                          ? nextSeasonEvent.northSeason
                          : nextSeasonEvent.southSeason}
                      </strong>{' '}
                      in {selectedCity.name} •{' '}
                      {DateTime.fromISO(nextSeasonEvent.utcIso)
                        .setZone(selectedCity.iana)
                        .toFormat(`EEE, MMM d, yyyy • ${timeFmt}`)}
                    </p>
                  </div>

                  <div className="text-right">
                    <div
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Live Countdown
                    </div>
                    <div
                      className="wc-clock mt-0.5 text-2xl font-extrabold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {formatCountdown(
                        DateTime.fromISO(nextSeasonEvent.utcIso),
                        now
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="wc-card grid gap-3 p-4 sm:grid-cols-2">
                <div className="wc-elevated flex items-center justify-between p-3 text-xs">
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Compass
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--status-success)' }}
                    />
                    Northern Hemisphere
                  </span>
                  <span
                    className="font-bold"
                    style={{ color: 'var(--status-success)' }}
                  >
                    {currentSeasonInfo.north}
                  </span>
                </div>
                <div className="wc-elevated flex items-center justify-between p-3 text-xs">
                  <span
                    className="inline-flex items-center gap-1.5"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Compass
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--status-warning)' }}
                    />
                    Southern Hemisphere
                  </span>
                  <span
                    className="font-bold"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    {currentSeasonInfo.south}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Year Selector & 4 Turning Points Cards */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Equinoxes &amp; Solstices in {seasonYear} ({selectedCity.name}{' '}
              Time)
            </h2>

            <div className="flex items-center gap-1.5">
              {[2026, 2027, 2028, 2029, 2030].map((yr) => (
                <button
                  key={yr}
                  onClick={() => setSeasonYear(yr)}
                  className="rounded-xl px-3 py-1.5 font-mono text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor:
                      seasonYear === yr
                        ? 'var(--accent-primary)'
                        : 'var(--bg-surface)',
                    color:
                      seasonYear === yr ? '#ffffff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {seasonsForYear.map((season) => {
              const utcDt = DateTime.fromISO(season.utcIso);
              const localDt = utcDt.setZone(selectedCity.iana);
              const sunInfo = getCitySunTimes(
                localDt.set({ hour: 12 }),
                selectedCity.lat,
                selectedCity.lon,
                selectedCity.iana,
                settings.use24Hour
              );

              return (
                <article
                  key={season.id}
                  className="wc-card flex flex-col justify-between gap-4 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                          style={{
                            backgroundColor: 'var(--status-success-soft)',
                            color: 'var(--status-success)',
                          }}
                        >
                          North: {season.northSeason} • South:{' '}
                          {season.southSeason}
                        </span>
                        <h3
                          className="mt-2 text-lg font-extrabold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {season.label}
                        </h3>
                      </div>

                      <button
                        onClick={() =>
                          downloadIcsEvent(
                            `${season.label} ${season.year}`,
                            season.description,
                            utcDt
                          )
                        }
                        className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                        title="Add to calendar (.ics)"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        .ics
                      </button>
                    </div>

                    <div className="wc-elevated mt-3 space-y-1 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {selectedCity.name} Local:
                        </span>
                        <span
                          className="wc-clock font-bold"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {localDt.toFormat(`EEE, MMM d • ${timeFmt}`)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Universal Time (UTC):
                        </span>
                        <span
                          className="wc-clock font-mono"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {utcDt.toFormat('MMM d, HH:mm')} UTC
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Daylight in {selectedCity.name}:
                        </span>
                        <span
                          className="wc-clock font-semibold"
                          style={{ color: 'var(--status-warning)' }}
                        >
                          {sunInfo.dayLength} ({sunInfo.sunrise} –{' '}
                          {sunInfo.sunset})
                        </span>
                      </div>
                    </div>
                  </div>

                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {season.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MOON PHASES WITH 3D NASA MOON ==================== */}
      {activeTab === 'moon' && (
        <div className="space-y-6">
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Realistic 3D Moon Showcase + Telemetry */}
            <div
              className="wc-card grid gap-5 p-5 sm:grid-cols-12 lg:col-span-8"
              style={{ borderColor: 'var(--accent-primary)' }}
            >
              <div className="relative sm:col-span-6">
                <RealisticMoon3D
                  phase={displayedMoonPhase}
                  isSouthHemisphere={!isNorthHemisphere}
                  className="h-64 w-full sm:h-72"
                />
                <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/10 bg-[#050914]/75 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-sm">
                  NASA Lunar Surface • Drag to inspect craters
                </div>
              </div>

              <div className="flex flex-col justify-between gap-4 sm:col-span-6">
                <div className="space-y-1.5">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {getMoonPhaseEmoji(displayedMoonPhase)}{' '}
                    {previewMoonPhase !== null
                      ? 'SIMULATED PHASE PREVIEW'
                      : 'LIVE LUNAR TELEMETRY'}
                  </span>
                  <h2
                    className="text-2xl font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {getMoonPhaseName(displayedMoonPhase)}
                  </h2>
                  <div
                    className="wc-clock text-lg font-bold"
                    style={{ color: 'var(--status-success)' }}
                  >
                    {displayedMoonPct}% Illuminated
                  </div>
                  <p
                    className="text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Age: <strong>{liveMoon.ageDays}d</strong> / 29.5d •
                    Distance: {liveMoon.distanceKm} km
                  </p>
                </div>

                {/* Phase Preview Scrubber */}
                <div className="wc-elevated space-y-2 p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Scrub Lunar Cycle
                    </span>
                    {previewMoonPhase !== null && (
                      <button
                        onClick={() => setPreviewMoonPhase(null)}
                        className="inline-flex items-center gap-1 font-semibold"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Live Now
                      </button>
                    )}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={displayedMoonPhase}
                    onChange={(e) =>
                      setPreviewMoonPhase(Number(e.target.value))
                    }
                    aria-label="Preview lunar phase illumination"
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      accentColor: 'var(--accent-primary)',
                    }}
                  />
                  <div
                    className="flex justify-between font-mono text-[9px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>New</span>
                    <span>1st Qtr</span>
                    <span>Full</span>
                    <span>Last Qtr</span>
                    <span>New</span>
                  </div>
                </div>

                {/* Rise / Set / Altitude */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="wc-elevated p-2.5 text-center">
                    <div
                      className="flex items-center justify-center gap-1 text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Sunrise className="h-3 w-3" />
                      Rise
                    </div>
                    <div
                      className="wc-clock mt-1 font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {liveMoon.moonrise}
                    </div>
                  </div>
                  <div className="wc-elevated p-2.5 text-center">
                    <div
                      className="flex items-center justify-center gap-1 text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Sunset className="h-3 w-3" />
                      Set
                    </div>
                    <div
                      className="wc-clock mt-1 font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {liveMoon.moonset}
                    </div>
                  </div>
                  <div className="wc-elevated p-2.5 text-center">
                    <div
                      className="text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Elev
                    </div>
                    <div
                      className="wc-clock mt-1 font-bold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {liveMoon.altitudeDeg}°
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Next 4 Major Phases */}
            <div className="wc-card p-5 lg:col-span-4">
              <h3
                className="text-sm font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Upcoming Major Phases
              </h3>
              <div className="mt-3 space-y-2.5">
                {upcomingMajorPhases.map((mp) => {
                  const local = mp.utcDt.setZone(selectedCity.iana);
                  const daysAway = Math.max(
                    0,
                    Math.ceil(mp.utcDt.diff(now, 'days').days)
                  );
                  return (
                    <div
                      key={mp.name}
                      className="wc-elevated flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <button
                        onClick={() => setPreviewMoonPhase(mp.targetPhase)}
                        className="flex items-center gap-2.5 text-left"
                        title={`Preview ${mp.name} in 3D`}
                      >
                        <span className="text-lg">{mp.emoji}</span>
                        <div>
                          <div
                            className="font-bold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {mp.name}
                          </div>
                          <div
                            className="font-mono text-[10px]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {local.toFormat(`MMM d • ${timeFmt}`)}
                          </div>
                        </div>
                      </button>
                      <button
                        onClick={() =>
                          downloadIcsEvent(
                            mp.name,
                            `${mp.name} lunar phase peak`,
                            mp.utcDt
                          )
                        }
                        className="wc-btn-secondary px-2 py-1 font-mono text-[10px]"
                        title="Export .ics"
                      >
                        {daysAway}d • .ics
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Monthly Lunar Phase Calendar */}
          <section className="wc-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  className="text-lg font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Lunar Calendar — {moonMonth.toFormat('MMMM yyyy')}
                </h2>
                <p
                  className="text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Click any day below to preview that exact lunar illumination
                  on the 3D Moon above.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setMoonMonth((m) => m.minus({ months: 1 }))}
                  aria-label="Previous month"
                  className="wc-btn-secondary p-2"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    setMoonMonth(
                      now.setZone(selectedCity.iana).startOf('month')
                    );
                    setPreviewMoonPhase(null);
                  }}
                  className="wc-btn-secondary px-3 py-1.5 text-xs"
                >
                  This Month
                </button>
                <button
                  onClick={() => setMoonMonth((m) => m.plus({ months: 1 }))}
                  aria-label="Next month"
                  className="wc-btn-secondary p-2"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
              {weekdayHeaders.map((w) => (
                <div
                  key={w}
                  className="py-1 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {lunarCalendarDays.map((cell, idx) => {
                if (!cell) return <div key={`b-${idx}`} className="h-20" />;
                const isToday = cell.iso === todayIso;
                const isMajor =
                  cell.name === 'Full Moon' || cell.name === 'New Moon';

                return (
                  <button
                    key={cell.iso}
                    onClick={() => setPreviewMoonPhase(cell.phase)}
                    title={`${cell.iso}: ${cell.name} (${cell.pct}%) — click to view in 3D`}
                    className="flex h-20 flex-col items-center justify-between rounded-xl p-1.5 text-center transition-all hover:scale-[1.02]"
                    style={{
                      backgroundColor: isToday
                        ? 'var(--accent-soft)'
                        : isMajor
                        ? 'var(--status-warning-soft)'
                        : 'var(--bg-elevated)',
                      border: isToday
                        ? '1.5px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      className="font-mono text-[11px] font-bold"
                      style={{
                        color: isToday
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {cell.day}
                    </span>
                    <span className="text-lg leading-none">{cell.emoji}</span>
                    <span
                      className="font-mono text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {cell.pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: ECLIPSES WITH 3D SIMULATOR ==================== */}
      {activeTab === 'eclipses' && (
        <div className="space-y-6">
          {/* Interactive 3D Eclipse Simulator Hero */}
          <section
            className="wc-card grid gap-5 p-5 lg:grid-cols-12"
            style={{ borderColor: 'var(--status-warning)' }}
          >
            {/* 3D WebGL Eclipse Viewport */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="relative">
                <RealisticEclipse3D
                  eclipse={featuredEclipse}
                  progress={eclipseProgress}
                  className="h-60 w-full sm:h-64"
                />
                <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/10 bg-[#04070f]/80 px-2.5 py-1 text-[10px] text-slate-200 backdrop-blur-sm">
                  3D {featuredEclipse.kind} {featuredEclipse.category} Simulation
                </div>
              </div>

              {/* Eclipse Phase Timeline Scrubber */}
              <div className="wc-elevated flex items-center gap-2.5 px-3 py-2">
                <button
                  onClick={() => setEclipsePlaying((p) => !p)}
                  aria-label={
                    eclipsePlaying ? 'Pause simulation' : 'Play simulation'
                  }
                  className="wc-btn-primary p-1.5"
                >
                  {eclipsePlaying ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  value={eclipseProgress}
                  onChange={(e) => {
                    setEclipsePlaying(false);
                    setEclipseProgress(Number(e.target.value));
                  }}
                  aria-label="Scrub eclipse from start to totality to end"
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-lg"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    accentColor: 'var(--status-warning)',
                  }}
                />
                <button
                  onClick={() => {
                    setEclipsePlaying(false);
                    setEclipseProgress(0);
                  }}
                  className="wc-btn-secondary px-2 py-1 font-mono text-[10px]"
                  title="Jump to Greatest Eclipse peak"
                >
                  Peak
                </button>
              </div>
            </div>

            {/* Eclipse Details & Countdown */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--status-warning-soft)',
                      color: 'var(--status-warning)',
                    }}
                  >
                    <Sparkles className="h-3 w-3" />
                    {featuredEclipse.id === nextEclipse.id
                      ? 'NEXT UPCOMING ECLIPSE'
                      : 'SELECTED ECLIPSE PREVIEW'}{' '}
                    • {featuredEclipse.kind} {featuredEclipse.category}
                  </span>

                  {featuredEclipse.totalityDuration && (
                    <span
                      className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--status-success-soft)',
                        color: 'var(--status-success)',
                      }}
                    >
                      Totality: {featuredEclipse.totalityDuration}
                    </span>
                  )}
                </div>

                <h2
                  className="mt-2 text-2xl font-extrabold sm:text-3xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {featuredEclipse.title}
                </h2>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="wc-elevated p-3 text-xs">
                    <div
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Greatest Eclipse ({selectedCity.name})
                    </div>
                    <div
                      className="wc-clock mt-1 text-sm font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {DateTime.fromISO(featuredEclipse.peakUtcIso)
                        .setZone(selectedCity.iana)
                        .toFormat(`EEE, MMM d, yyyy • ${timeFmt}`)}
                    </div>
                    <div
                      className="mt-0.5 font-mono text-[10px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {DateTime.fromISO(featuredEclipse.peakUtcIso).toFormat(
                        'HH:mm'
                      )}{' '}
                      UTC
                    </div>
                  </div>

                  <div className="wc-elevated p-3 text-xs">
                    <div
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Countdown to Peak
                    </div>
                    <div
                      className="wc-clock mt-1 text-lg font-extrabold"
                      style={{ color: 'var(--status-warning)' }}
                    >
                      {formatCountdown(
                        DateTime.fromISO(featuredEclipse.peakUtcIso),
                        now
                      )}
                    </div>
                  </div>
                </div>

                <p
                  className="mt-3 flex items-start gap-2 text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Eye
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  <span>{featuredEclipse.visibility}</span>
                </p>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 pt-3"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <span
                  className="text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Click any eclipse card below to simulate it in 3D above.
                </span>

                <button
                  onClick={() =>
                    downloadIcsEvent(
                      featuredEclipse.title,
                      `Visibility: ${featuredEclipse.visibility}`,
                      DateTime.fromISO(featuredEclipse.peakUtcIso)
                    )
                  }
                  className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Save Reminder (.ics)
                </button>
              </div>
            </div>
          </section>

          {/* Eye Safety Banner */}
          <div
            className="wc-elevated flex items-center gap-2.5 px-4 py-2.5 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <AlertTriangle
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--status-warning)' }}
            />
            <span>
              <strong>Solar Eye Safety:</strong> Never look directly at a solar
              eclipse without certified ISO 12312-2 solar viewing glasses. Lunar
              eclipses are always safe to view with the naked eye.
            </span>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'upcoming', label: 'Upcoming (2027–2030)' },
                  { id: 'major', label: 'Total & Annular Only' },
                  { id: 'solar', label: 'Solar Eclipses' },
                  { id: 'lunar', label: 'Lunar Eclipses' },
                  {
                    id: 'all',
                    label: `All 2026–2030 (${ECLIPSES_CATALOG.length})`,
                  },
                ] as const
              ).map((f) => {
                const active = eclipseFilter === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setEclipseFilter(f.id)}
                    className="rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-primary)'
                        : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <span
              className="font-mono text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              Source: NASA Five Millennium Canon
            </span>
          </div>

          {/* Clickable Eclipse Cards Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            {filteredEclipses.map((eclipse) => {
              const peakUtc = DateTime.fromISO(eclipse.peakUtcIso);
              const peakLocal = peakUtc.setZone(selectedCity.iana);
              const isPast = peakUtc.toMillis() < now.toMillis();
              const isSelected = eclipse.id === featuredEclipse.id;

              return (
                <article
                  key={eclipse.id}
                  onClick={() => {
                    setSelectedEclipseId(eclipse.id);
                    setEclipseProgress(0);
                    setEclipsePlaying(false);
                  }}
                  className={`wc-card flex cursor-pointer flex-col justify-between gap-3 p-5 transition-all ${
                    isPast && !isSelected ? 'opacity-70' : ''
                  }`}
                  style={{
                    borderColor: isSelected
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <RealisticEclipseThumb eclipse={eclipse} />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="rounded px-2 py-0.5 text-[10px] font-bold uppercase"
                              style={{
                                backgroundColor:
                                  eclipse.category === 'Solar'
                                    ? 'var(--status-warning-soft)'
                                    : 'var(--accent-soft)',
                                color:
                                  eclipse.category === 'Solar'
                                    ? 'var(--status-warning)'
                                    : 'var(--accent-primary)',
                              }}
                            >
                              {eclipse.kind} {eclipse.category}
                            </span>
                            {eclipse.totalityDuration && (
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--status-success-soft)',
                                  color: 'var(--status-success)',
                                }}
                              >
                                Totality: {eclipse.totalityDuration}
                              </span>
                            )}
                          </div>
                          <h3
                            className="mt-1 text-base font-extrabold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {eclipse.title}
                          </h3>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadIcsEvent(
                            eclipse.title,
                            `Visibility: ${eclipse.visibility}`,
                            peakUtc
                          );
                        }}
                        className="wc-btn-secondary shrink-0 p-2"
                        title="Export .ics reminder"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="wc-elevated mt-3 space-y-1 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span
                          className="inline-flex items-center gap-1"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Clock className="h-3 w-3" />
                          {selectedCity.name} Peak:
                        </span>
                        <span
                          className="wc-clock font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {peakLocal.toFormat(`EEE, MMM d, yyyy • ${timeFmt}`)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          Greatest Eclipse (UTC):
                        </span>
                        <span
                          className="wc-clock font-mono"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {peakUtc.toFormat('MMM d, yyyy • HH:mm')} UTC
                        </span>
                      </div>
                    </div>

                    <p
                      className="mt-3 text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <strong style={{ color: 'var(--text-primary)' }}>
                        Visibility:
                      </strong>{' '}
                      {eclipse.visibility}
                    </p>

                    {eclipse.highlight && (
                      <div
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--status-success-soft)',
                          color: 'var(--status-success)',
                        }}
                      >
                        <Sun className="h-3 w-3" />
                        <span>{eclipse.highlight}</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};