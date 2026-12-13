import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  SlidersHorizontal,
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Share2,
  Check,
  Clock,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useSettings } from '../context/SettingsContext';
import {
  getUtcOffsetString,
  getRelativeOffsetLabel,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

export const TimeComparison: React.FC = () => {
  const { settings, allCities, findCityById } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const initialCityIds = useMemo(() => {
    const param = searchParams.get('cities');
    if (param) {
      const valid = param
        .split(',')
        .map((id) => id.trim())
        .filter((id) => Boolean(findCityById(id)));
      if (valid.length >= 2) return valid;
    }
    return Array.from(
      new Set([homeCity.id, 'london', 'new-york', 'tokyo', 'sydney'])
    );
  }, [searchParams, findCityById, homeCity.id]);

  const [cityIds, setCityIds] = useState<string[]>(initialCityIds);
  const [selectedDate, setSelectedDate] = useState<string>(
    () =>
      searchParams.get('date') ??
      DateTime.now().setZone(homeCity.iana).toFormat('yyyy-MM-dd')
  );
  const [minuteOfDay, setMinuteOfDay] = useState<number>(() => {
    const m = Number(searchParams.get('min'));
    if (!Number.isNaN(m) && m >= 0 && m <= 1425) return m;
    const localNow = DateTime.now().setZone(homeCity.iana);
    return localNow.hour * 60 + Math.floor(localNow.minute / 15) * 15;
  });
  const [cityToAdd, setCityToAdd] = useState('');
  const [copiedState, setCopiedState] = useState<'summary' | 'link' | null>(
    null
  );

  const comparedCities: City[] = useMemo(
    () =>
      cityIds
        .map((id) => findCityById(id))
        .filter((c): c is City => Boolean(c)),
    [cityIds, findCityById]
  );

  const anchorCity = comparedCities[0] ?? homeCity;

  const anchorDayStart = useMemo(() => {
    const parsed = DateTime.fromISO(selectedDate, { zone: anchorCity.iana });
    return parsed.isValid
      ? parsed.startOf('day')
      : DateTime.now().setZone(anchorCity.iana).startOf('day');
  }, [selectedDate, anchorCity.iana]);

  const activeInstant = useMemo(
    () => anchorDayStart.plus({ minutes: minuteOfDay }),
    [anchorDayStart, minuteOfDay]
  );

  const activeHourIndex = Math.floor(minuteOfDay / 60);
  const markerPercent = ((minuteOfDay + 30) / 1440) * 100;

  const getBandType = (hour: number): 'work' | 'stretch' | 'night' => {
    if (hour >= settings.workStartHour && hour < settings.workEndHour) {
      return 'work';
    }
    if (
      (hour >= 7 && hour < settings.workStartHour) ||
      (hour >= settings.workEndHour && hour <= 21)
    ) {
      return 'stretch';
    }
    return 'night';
  };

  const handleSnapToNow = () => {
    const nowInAnchor = DateTime.now().setZone(anchorCity.iana);
    setSelectedDate(nowInAnchor.toFormat('yyyy-MM-dd'));
    setMinuteOfDay(
      nowInAnchor.hour * 60 + Math.floor(nowInAnchor.minute / 15) * 15
    );
  };

  const handleAddCity = () => {
    if (!cityToAdd || cityIds.includes(cityToAdd)) return;
    setCityIds((prev) => [...prev, cityToAdd]);
    setCityToAdd('');
  };

  const handleRemoveCity = (id: string) => {
    if (cityIds.length <= 2) return;
    setCityIds((prev) => prev.filter((item) => item !== id));
  };

  const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

  const handleCopyComparison = () => {
    const lines = comparedCities.map((c) => {
      const z = activeInstant.setZone(c.iana);
      return `• ${c.name} (${getUtcOffsetString(
        activeInstant,
        c.iana
      )}): ${z.toFormat(`${timeFmt}, EEE MMM d`)}`;
    });
    navigator.clipboard.writeText(
      `WorldClock Timeline Comparison:\n${lines.join('\n')}`
    );
    setCopiedState('summary');
    setTimeout(() => setCopiedState(null), 1800);
  };

  const handleShareLink = () => {
    const params = new URLSearchParams({
      cities: cityIds.join(','),
      date: selectedDate,
      min: String(minuteOfDay),
    });
    setSearchParams(params);
    const url = `${window.location.origin}/compare?${params.toString()}`;
    navigator.clipboard.writeText(url);
    setCopiedState('link');
    setTimeout(() => setCopiedState(null), 1800);
  };

  const availableCities = useMemo(
    () => allCities.filter((c) => !cityIds.includes(c.id)),
    [allCities, cityIds]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Time Comparison Timeline
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Drag the synchronized 24-hour marker to inspect work hours, sleep
            hours, and date changes side-by-side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSnapToNow}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Now
          </button>

          <button
            onClick={handleShareLink}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            {copiedState === 'link' ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Link Copied
              </>
            ) : (
              <>
                <Share2
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                Share Link
              </>
            )}
          </button>

          <button
            onClick={handleCopyComparison}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copiedState === 'summary' ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Summary
              </>
            )}
          </button>
        </div>
      </div>

      {/* Shared Timeline Marker Controller */}
      <section
        className="wc-card p-5"
        style={{ borderColor: 'var(--accent-primary)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--accent-primary)' }}
              >
                Shared Marker • {anchorCity.name} Reference
              </div>
              <div
                className="wc-clock text-lg font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {activeInstant.setZone(anchorCity.iana).toFormat(timeFmt)}{' '}
                <span
                  className="text-xs font-normal"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  • {activeInstant.toUTC().toFormat('HH:mm')} UTC
                </span>
              </div>
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>Reference Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="wc-input px-3 py-1.5 font-mono text-xs"
            />
          </label>
        </div>

        <div className="mt-4">
          <input
            type="range"
            min={0}
            max={1425}
            step={15}
            value={minuteOfDay}
            onChange={(e) => setMinuteOfDay(Number(e.target.value))}
            aria-label="Drag synchronized timeline marker across 24 hours"
            className="h-2.5 w-full cursor-pointer appearance-none rounded-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              accentColor: 'var(--accent-primary)',
            }}
          />
          <div
            className="mt-1.5 flex justify-between font-mono text-[10px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:45</span>
          </div>
        </div>
      </section>

      {/* Add City + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={cityToAdd}
            onChange={(e) => setCityToAdd(e.target.value)}
            className="wc-input min-w-[220px] px-3 py-2 text-xs"
          >
            <option value="">+ Add city to timeline...</option>
            {availableCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} ({getUtcOffsetString(activeInstant, c.iana)})
              </option>
            ))}
          </select>
          <button
            onClick={handleAddCity}
            disabled={!cityToAdd}
            className="wc-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Add City
          </button>
        </div>

        <div
          className="flex flex-wrap items-center gap-4 text-[11px]"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded"
              style={{
                backgroundColor: 'var(--status-success-soft)',
                border: '1px solid var(--status-success)',
              }}
            />
            Work ({settings.workStartHour}:00–{settings.workEndHour}:00)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded"
              style={{
                backgroundColor: 'var(--status-warning-soft)',
                border: '1px solid var(--status-warning)',
              }}
            />
            Early / Late
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
              }}
            />
            Night / Sleep
          </span>
        </div>
      </div>

      {/* Synchronized Horizontal 24-Hour Timeline */}
      <section className="wc-card overflow-x-auto p-4">
        <div className="min-w-[820px] space-y-3">
          {comparedCities.map((city, rowIdx) => {
            const localNow = activeInstant.setZone(city.iana);
            const anchorDay = activeInstant
              .setZone(anchorCity.iana)
              .startOf('day');
            const dayDiff = Math.round(
              localNow.startOf('day').diff(anchorDay, 'days').days
            );
            const dayTag =
              dayDiff === 0
                ? 'Same day'
                : dayDiff > 0
                ? `+${dayDiff}d`
                : `${dayDiff}d`;

            return (
              <div
                key={city.id}
                className="grid grid-cols-[210px_1fr] items-center gap-4 rounded-xl p-2.5"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {/* City Header Column */}
                <div className="flex items-center justify-between gap-2 pr-1">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden="true">
                        {countryCodeToFlag(city.countryCode)}
                      </span>
                      <span
                        className="truncate text-xs font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {city.name}
                      </span>
                      <span
                        className="rounded px-1 py-0.5 font-mono text-[9px] font-semibold"
                        style={{
                          backgroundColor:
                            dayDiff > 0
                              ? 'var(--status-success-soft)'
                              : dayDiff < 0
                              ? 'var(--status-warning-soft)'
                              : 'var(--bg-surface)',
                          color:
                            dayDiff > 0
                              ? 'var(--status-success)'
                              : dayDiff < 0
                              ? 'var(--status-warning)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        {dayTag}
                      </span>
                    </div>
                    <div
                      className="wc-clock mt-0.5 text-sm font-extrabold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {localNow.toFormat(timeFmt)}
                    </div>
                    <div
                      className="text-[10px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {getUtcOffsetString(activeInstant, city.iana)} •{' '}
                      {rowIdx === 0
                        ? 'Reference'
                        : getRelativeOffsetLabel(
                            activeInstant,
                            city.iana,
                            anchorCity.iana
                          )}
                    </div>
                  </div>

                  {comparedCities.length > 2 && rowIdx > 0 && (
                    <button
                      onClick={() => handleRemoveCity(city.id)}
                      aria-label={`Remove ${city.name}`}
                      className="rounded-lg p-1.5 transition-colors"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* 24-Hour Horizontal Bar with Shared Indicator */}
                <div className="relative">
                  <div className="grid grid-cols-24 gap-1">
                    {Array.from({ length: 24 }).map((_, colIdx) => {
                      const cellInstant = anchorDayStart.plus({
                        hours: colIdx,
                      });
                      const cellLocal = cellInstant.setZone(city.iana);
                      const band = getBandType(cellLocal.hour);
                      const isCurrentCol = colIdx === activeHourIndex;

                      const bg =
                        band === 'work'
                          ? 'var(--status-success-soft)'
                          : band === 'stretch'
                          ? 'var(--status-warning-soft)'
                          : 'var(--bg-surface)';

                      const fg =
                        band === 'work'
                          ? 'var(--status-success)'
                          : band === 'stretch'
                          ? 'var(--status-warning)'
                          : 'var(--text-muted)';

                      return (
                        <button
                          key={colIdx}
                          onClick={() => setMinuteOfDay(colIdx * 60)}
                          title={`${city.name}: ${cellLocal.toFormat(
                            'HH:mm, EEE MMM d'
                          )}`}
                          className="rounded py-2 text-center font-mono text-[10px] font-semibold transition-all"
                          style={{
                            backgroundColor: isCurrentCol
                              ? 'var(--accent-primary)'
                              : bg,
                            color: isCurrentCol ? '#ffffff' : fg,
                            border: isCurrentCol
                              ? '1px solid var(--accent-primary)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {cellLocal.hour.toString().padStart(2, '0')}
                        </button>
                      );
                    })}
                  </div>

                  {/* Thin vertical alignment guide line */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-0.5 rounded-full"
                    style={{
                      left: `${Math.min(99, Math.max(1, markerPercent))}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Accessible Text & Mobile Side-by-Side Breakdown */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {comparedCities.map((city) => {
          const z = activeInstant.setZone(city.iana);
          const band = getBandType(z.hour);
          return (
            <div key={city.id} className="wc-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span aria-hidden="true">
                    {countryCodeToFlag(city.countryCode)}
                  </span>
                  <span
                    className="text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {city.name}
                  </span>
                </div>
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor:
                      band === 'work'
                        ? 'var(--status-success-soft)'
                        : band === 'stretch'
                        ? 'var(--status-warning-soft)'
                        : 'var(--bg-elevated)',
                    color:
                      band === 'work'
                        ? 'var(--status-success)'
                        : band === 'stretch'
                        ? 'var(--status-warning)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {band === 'work'
                    ? 'Working Hours'
                    : band === 'stretch'
                    ? 'Off-Peak'
                    : 'Night'}
                </span>
              </div>

              <div
                className="wc-clock mt-2 flex items-center gap-2 text-xl font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Clock
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-primary)' }}
                />
                {z.toFormat(timeFmt)}
              </div>
              <div
                className="mt-0.5 text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                {z.toFormat('EEEE, MMM d, yyyy')} •{' '}
                {getUtcOffsetString(activeInstant, city.iana)}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};