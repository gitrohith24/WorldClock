import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import {
  Sun,
  Moon,
  Sunset,
  Sunrise,
  Globe,
  RotateCcw,
  Search,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { formatCityTime, getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

type PhaseFilter = 'all' | 'day' | 'twilight' | 'night';

interface EvaluatedSolarCity {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  iana: string;
  phase: 'day' | 'twilight' | 'night';
  altitudeDeg: number;
  sunrise: string;
  sunset: string;
  dayLength: string;
  remainingDaylight: string;
  nearTransition: boolean;
}

export const DayNight: React.FC = () => {
  const now = useLiveTime();
  const { settings, allCities } = useSettings();

  const [useCustomInstant, setUseCustomInstant] = useState(false);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() =>
    DateTime.utc().toFormat('yyyy-MM-dd')
  );
  const [utcMinuteOfDay, setUtcMinuteOfDay] = useState<number>(
    () => DateTime.utc().hour * 60 + DateTime.utc().minute
  );
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [search, setSearch] = useState('');

  const activeUtc = useMemo(() => {
    if (!useCustomInstant) return now.toUTC();
    const base = DateTime.fromISO(selectedDateIso, { zone: 'UTC' });
    if (!base.isValid) return now.toUTC();
    return base.startOf('day').plus({ minutes: utcMinuteOfDay });
  }, [useCustomInstant, selectedDateIso, utcMinuteOfDay, now]);

  // Approximate Subsolar Point (where Sun is directly overhead)
  const subsolarPoint = useMemo(() => {
    const dayOfYear = activeUtc.ordinal;
    const declLat =
      23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
    const utcHours = activeUtc.hour + activeUtc.minute / 60;
    let lon = (12 - utcHours) * 15;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return {
      lat: declLat,
      lon,
    };
  }, [activeUtc]);

  const evaluatedCities: EvaluatedSolarCity[] = useMemo(() => {
    const jsDate = activeUtc.toJSDate();
    const fmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

    return allCities.map((city) => {
      const pos = SunCalc.getPosition(jsDate, city.lat, city.lon);
      const altitudeDeg = (pos.altitude * 180) / Math.PI;
      const phase: 'day' | 'twilight' | 'night' =
        altitudeDeg > 0 ? 'day' : altitudeDeg >= -6 ? 'twilight' : 'night';

      const times = SunCalc.getTimes(jsDate, city.lat, city.lon);
      const sunriseDt = times.sunrise
        ? DateTime.fromJSDate(times.sunrise).setZone(city.iana)
        : null;
      const sunsetDt = times.sunset
        ? DateTime.fromJSDate(times.sunset).setZone(city.iana)
        : null;

      let dayLength = 'N/A';
      let remainingDaylight = '—';

      if (times.sunrise && times.sunset) {
        const lenMins = Math.max(
          0,
          Math.round((times.sunset.getTime() - times.sunrise.getTime()) / 60000)
        );
        dayLength = `${Math.floor(lenMins / 60)}h ${lenMins % 60}m`;

        if (phase === 'day') {
          const remMins = Math.max(
            0,
            Math.round((times.sunset.getTime() - jsDate.getTime()) / 60000)
          );
          remainingDaylight = `${Math.floor(remMins / 60)}h ${remMins % 60}m left`;
        }
      }

      const nearTransition = altitudeDeg >= -6 && altitudeDeg <= 6;

      return {
        id: city.id,
        name: city.name,
        country: city.country,
        countryCode: city.countryCode,
        iana: city.iana,
        phase,
        altitudeDeg,
        sunrise: sunriseDt && sunriseDt.isValid ? sunriseDt.toFormat(fmt) : 'N/A',
        sunset: sunsetDt && sunsetDt.isValid ? sunsetDt.toFormat(fmt) : 'N/A',
        dayLength,
        remainingDaylight,
        nearTransition,
      };
    });
  }, [activeUtc, allCities, settings.use24Hour]);

  const counts = useMemo(() => {
    let day = 0;
    let twilight = 0;
    let night = 0;
    evaluatedCities.forEach((c) => {
      if (c.phase === 'day') day += 1;
      else if (c.phase === 'twilight') twilight += 1;
      else night += 1;
    });
    return { day, twilight, night };
  }, [evaluatedCities]);

  const sunriseSunsetNow = useMemo(
    () => evaluatedCities.filter((c) => c.nearTransition).slice(0, 6),
    [evaluatedCities]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluatedCities.filter((c) => {
      const matchesPhase = phaseFilter === 'all' || c.phase === phaseFilter;
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.iana.toLowerCase().includes(q);
      return matchesPhase && matchesSearch;
    });
  }, [evaluatedCities, phaseFilter, search]);

  const applySeasonPreset = (monthDay: string) => {
    setUseCustomInstant(true);
    setSelectedDateIso(`${DateTime.utc().year}-${monthDay}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Day & Night Solar Explorer
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Explore global daylight, seasonal equinox/solstice shifts, and
            cities experiencing sunrise or sunset right now.
          </p>
        </div>

        <Link
          to="/map"
          className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
        >
          <Globe className="h-4 w-4" />
          Open Interactive Terminator Map
        </Link>
      </div>

      {/* Seasonal Date & UTC Time Scrubber */}
      <section
        className="wc-card space-y-4 p-5"
        style={{ borderColor: 'var(--accent-primary)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-primary)' }}
            >
              {useCustomInstant
                ? 'Seasonal Simulation Mode'
                : 'Live Astronomical Now'}
            </span>
            <div
              className="wc-clock mt-0.5 text-lg font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              {activeUtc.toFormat('EEE, MMM d, yyyy • HH:mm')} UTC
            </div>
            <div
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Subsolar overhead point: {subsolarPoint.lat.toFixed(1)}°
              {subsolarPoint.lat >= 0 ? 'N' : 'S'},{' '}
              {Math.abs(subsolarPoint.lon).toFixed(1)}°
              {subsolarPoint.lon >= 0 ? 'E' : 'W'} • Calculated via SunCalc
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={activeUtc.toFormat('yyyy-MM-dd')}
              onChange={(e) => {
                setUseCustomInstant(true);
                setSelectedDateIso(e.target.value);
              }}
              className="wc-input px-3 py-1.5 font-mono text-xs"
            />
            {useCustomInstant && (
              <button
                onClick={() => setUseCustomInstant(false)}
                className="wc-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Live Now
              </button>
            )}
          </div>
        </div>

        {/* UTC Time-of-Day Scrubber */}
        <div>
          <input
            type="range"
            min={0}
            max={1425}
            step={15}
            value={activeUtc.hour * 60 + activeUtc.minute}
            onChange={(e) => {
              setUseCustomInstant(true);
              setUtcMinuteOfDay(Number(e.target.value));
            }}
            aria-label="Scrub UTC time across 24 hours"
            className="h-2.5 w-full cursor-pointer appearance-none rounded-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              accentColor: 'var(--accent-primary)',
            }}
          />
          <div
            className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>Seasonal Presets:</span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Mar Equinox', md: '03-20' },
                { label: 'Jun Solstice', md: '06-21' },
                { label: 'Sep Equinox', md: '09-22' },
                { label: 'Dec Solstice', md: '12-21' },
              ].map((s) => (
                <button
                  key={s.label}
                  onClick={() => applySeasonPreset(s.md)}
                  className="wc-btn-secondary px-2.5 py-1 text-[11px]"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Solar Distribution KPIs */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="wc-card p-4">
          <div
            className="flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--status-success)' }}
          >
            <Sun className="h-4 w-4" />
            <span>Cities in Daylight</span>
          </div>
          <div
            className="wc-clock mt-1.5 text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            {counts.day}
          </div>
        </div>

        <div className="wc-card p-4">
          <div
            className="flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--status-warning)' }}
          >
            <Sunset className="h-4 w-4" />
            <span>Cities in Civil Twilight</span>
          </div>
          <div
            className="wc-clock mt-1.5 text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            {counts.twilight}
          </div>
        </div>

        <div className="wc-card p-4">
          <div
            className="flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--accent-primary)' }}
          >
            <Moon className="h-4 w-4" />
            <span>Cities in Night</span>
          </div>
          <div
            className="wc-clock mt-1.5 text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            {counts.night}
          </div>
        </div>
      </section>

      {/* Sunrise / Sunset Happening Now Spotlight */}
      {sunriseSunsetNow.length > 0 && (
        <section className="wc-card p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <Sparkles
              className="h-4 w-4"
              style={{ color: 'var(--status-warning)' }}
            />
            <span style={{ color: 'var(--text-primary)' }}>
              Experiencing Sunrise or Sunset Right Now
            </span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sunriseSunsetNow.map((c) => (
              <Link
                key={c.id}
                to={`/city-info?city=${c.id}`}
                className="wc-elevated flex items-center justify-between gap-2 p-3 transition-colors"
              >
                <div>
                  <div
                    className="text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {countryCodeToFlag(c.countryCode)} {c.name}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Sun elevation: {c.altitudeDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="text-right font-mono text-xs font-bold">
                  <div style={{ color: 'var(--status-warning)' }}>
                    {formatCityTime(activeUtc, c.iana, settings.use24Hour, false)}
                  </div>
                  <div
                    className="text-[10px] font-normal"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {c.sunrise} / {c.sunset}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Search & Phase Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-secondary)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cities in solar directory..."
            className="wc-input w-full py-2 pl-10 pr-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${evaluatedCities.length})` },
              { id: 'day', label: `Daylight (${counts.day})` },
              { id: 'twilight', label: `Twilight (${counts.twilight})` },
              { id: 'night', label: `Night (${counts.night})` },
            ] as const
          ).map((tab) => {
            const active = phaseFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setPhaseFilter(tab.id)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors"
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
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accessible Textual Solar Table */}
      <div className="wc-card overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <th className="px-4 py-3 font-semibold">City</th>
              <th className="px-4 py-3 font-semibold">Local Time</th>
              <th className="px-4 py-3 font-semibold">Phase</th>
              <th className="px-4 py-3 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Sunrise className="h-3.5 w-3.5" /> Sunrise
                </span>
              </th>
              <th className="px-4 py-3 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Sunset className="h-3.5 w-3.5" /> Sunset
                </span>
              </th>
              <th className="px-4 py-3 font-semibold">Daylight</th>
              <th className="px-4 py-3 font-semibold">Remaining</th>
              <th className="px-4 py-3 text-right font-semibold">Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.map((city) => (
              <tr
                key={city.id}
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <td className="px-4 py-3">
                  <div
                    className="font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {countryCodeToFlag(city.countryCode)} {city.name}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {city.country} • {getUtcOffsetString(activeUtc, city.iana)}
                  </div>
                </td>
                <td
                  className="wc-clock px-4 py-3 font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatCityTime(activeUtc, city.iana, settings.use24Hour, false)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase"
                    style={{
                      backgroundColor:
                        city.phase === 'day'
                          ? 'var(--status-success-soft)'
                          : city.phase === 'twilight'
                          ? 'var(--status-warning-soft)'
                          : 'var(--accent-soft)',
                      color:
                        city.phase === 'day'
                          ? 'var(--status-success)'
                          : city.phase === 'twilight'
                          ? 'var(--status-warning)'
                          : 'var(--accent-primary)',
                    }}
                  >
                    {city.phase}
                  </span>
                </td>
                <td
                  className="wc-clock px-4 py-3"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {city.sunrise}
                </td>
                <td
                  className="wc-clock px-4 py-3"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {city.sunset}
                </td>
                <td
                  className="wc-clock px-4 py-3"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {city.dayLength}
                </td>
                <td
                  className="wc-clock px-4 py-3 font-semibold"
                  style={{ color: 'var(--status-success)' }}
                >
                  {city.remainingDaylight}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/city-info?city=${city.id}`}
                    className="inline-flex items-center gap-1 font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Inspect
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};