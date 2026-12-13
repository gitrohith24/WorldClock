import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  ArrowLeftRight,
  ArrowUpDown,
  Share2,
  Sun,
  Moon,
  Sunset,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useSettings } from '../context/SettingsContext';
import {
  getUtcOffsetString,
  getRelativeOffsetLabel,
  getSolarPhase,
  checkLocalTimeDstAnomaly,
  type DstAnomalyInfo,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

export const Converter: React.FC = () => {
  const { settings, allCities, findCityById } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const initialCityIds = useMemo(() => {
    const citiesParam = searchParams.get('cities');
    if (citiesParam) {
      const parsed = citiesParam
        .split(',')
        .map((id) => id.trim())
        .filter((id) => Boolean(findCityById(id)));
      if (parsed.length >= 2) return parsed;
    }

    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    if (
      fromParam &&
      toParam &&
      findCityById(fromParam) &&
      findCityById(toParam)
    ) {
      return Array.from(new Set([fromParam, toParam, homeCity.id]));
    }
    return Array.from(new Set([homeCity.id, 'new-york', 'london', 'tokyo']));
  }, [searchParams, findCityById, homeCity.id]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialCityIds);
  const [anchorCityId, setAnchorCityId] = useState<string>(() => {
    const anchorParam = searchParams.get('anchor');
    if (anchorParam && initialCityIds.includes(anchorParam)) {
      return anchorParam;
    }
    return initialCityIds[0] ?? homeCity.id;
  });

  const [utcMillis, setUtcMillis] = useState<number>(() => {
    const tsParam = Number(searchParams.get('ts'));
    if (!Number.isNaN(tsParam) && tsParam > 0) return tsParam;
    return DateTime.now().set({ second: 0, millisecond: 0 }).toMillis();
  });

  const [dstWarning, setDstWarning] = useState<DstAnomalyInfo | null>(null);
  const [cityToAdd, setCityToAdd] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedCities = useMemo(
    () =>
      selectedIds
        .map((id) => findCityById(id))
        .filter((c): c is City => Boolean(c)),
    [selectedIds, findCityById]
  );

  const anchorCity =
    findCityById(anchorCityId) ?? selectedCities[0] ?? CITIES[0];

  const baseDateTime = useMemo(
    () => DateTime.fromMillis(utcMillis),
    [utcMillis]
  );

  const anchorZoned = useMemo(
    () => baseDateTime.setZone(anchorCity.iana),
    [baseDateTime, anchorCity.iana]
  );

  const sliderMinutes = anchorZoned.hour * 60 + anchorZoned.minute;

  const handleSliderChange = (minutesOfDay: number) => {
    const hour = Math.floor(minutesOfDay / 60);
    const minute = minutesOfDay % 60;
    const dateStr = anchorZoned.toFormat('yyyy-MM-dd');
    const timeStr = `${hour.toString().padStart(2, '0')}:${minute
      .toString()
      .padStart(2, '0')}`;

    setDstWarning(checkLocalTimeDstAnomaly(dateStr, timeStr, anchorCity.iana));

    const updated = DateTime.fromObject(
      {
        year: anchorZoned.year,
        month: anchorZoned.month,
        day: anchorZoned.day,
        hour,
        minute,
        second: 0,
        millisecond: 0,
      },
      { zone: anchorCity.iana }
    );
    if (updated.isValid) {
      setUtcMillis(updated.toMillis());
    }
  };

  const handleCityTimeEdit = (city: City, time24Value: string) => {
    const [hStr, mStr] = time24Value.split(':');
    const hour = parseInt(hStr, 10);
    const minute = parseInt(mStr, 10);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return;

    const currentInCity = baseDateTime.setZone(city.iana);
    const dateStr = currentInCity.toFormat('yyyy-MM-dd');

    setDstWarning(checkLocalTimeDstAnomaly(dateStr, time24Value, city.iana));

    const updated = DateTime.fromObject(
      {
        year: currentInCity.year,
        month: currentInCity.month,
        day: currentInCity.day,
        hour,
        minute,
        second: 0,
        millisecond: 0,
      },
      { zone: city.iana }
    );
    if (updated.isValid) {
      setUtcMillis(updated.toMillis());
    }
  };

  const handleDateEdit = (isoDate: string) => {
    const [yStr, mStr, dStr] = isoDate.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);
    if ([year, month, day].some((n) => Number.isNaN(n))) return;

    const timeStr = anchorZoned.toFormat('HH:mm');
    setDstWarning(checkLocalTimeDstAnomaly(isoDate, timeStr, anchorCity.iana));

    const updated = DateTime.fromObject(
      {
        year,
        month,
        day,
        hour: anchorZoned.hour,
        minute: anchorZoned.minute,
        second: 0,
        millisecond: 0,
      },
      { zone: anchorCity.iana }
    );
    if (updated.isValid) {
      setUtcMillis(updated.toMillis());
    }
  };

  const handleSwapPrimary = () => {
    if (selectedIds.length < 2) return;
    const nextIds = [...selectedIds];
    const currentAnchorIdx = nextIds.indexOf(anchorCity.id);
    const targetIdx = currentAnchorIdx === 0 ? 1 : 0;
    const swapId = nextIds[targetIdx];

    // Swap positions and switch anchor
    if (currentAnchorIdx !== -1) {
      const temp = nextIds[currentAnchorIdx];
      nextIds[currentAnchorIdx] = nextIds[targetIdx];
      nextIds[targetIdx] = temp;
      setSelectedIds(nextIds);
    }
    setAnchorCityId(swapId);
    setDstWarning(null);
  };

  const handleAddCity = () => {
    if (!cityToAdd || selectedIds.includes(cityToAdd)) return;
    setSelectedIds((prev) => [...prev, cityToAdd]);
    setCityToAdd('');
  };

  const handleRemoveCity = (id: string) => {
    if (selectedIds.length <= 2) return;
    const next = selectedIds.filter((item) => item !== id);
    setSelectedIds(next);
    if (anchorCityId === id) {
      setAnchorCityId(next[0]);
    }
  };

  const availableCities = useMemo(
    () => allCities.filter((c) => !selectedIds.includes(c.id)),
    [allCities, selectedIds]
  );

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCopyAllSummary = () => {
    const fmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';
    const lines = selectedCities.map((c) => {
      const z = baseDateTime.setZone(c.iana);
      return `• ${c.name} (${getUtcOffsetString(baseDateTime, c.iana)}): ${z.toFormat(
        `${fmt}, EEE MMM d`
      )}`;
    });
    copyText('all', `WorldClock Time Conversion:\n${lines.join('\n')}`);
  };

  const handleShareLink = () => {
    const params = new URLSearchParams({
      cities: selectedIds.join(','),
      anchor: anchorCity.id,
      ts: String(utcMillis),
    });
    setSearchParams(params);
    const url = `${window.location.origin}/converter?${params.toString()}`;
    copyText('share', url);
  };

  const timeFormat = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Time Zone Converter
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Convert across multiple cities with full IANA daylight-saving rules,
            one-click swapping, and shareable links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSwapPrimary}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Swap Primary
          </button>

          <button
            onClick={() => {
              setUtcMillis(
                DateTime.now().set({ second: 0, millisecond: 0 }).toMillis()
              );
              setDstWarning(null);
            }}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Snap to Now
          </button>

          <button
            onClick={handleShareLink}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
          >
            {copiedId === 'share' ? (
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
            onClick={handleCopyAllSummary}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copiedId === 'all' ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied Summary
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy All
              </>
            )}
          </button>
        </div>
      </div>

      {/* DST Gap / Overlap Warning Banner */}
      {dstWarning && (
        <div
          className="wc-card flex items-start gap-3 p-4 text-xs"
          style={{
            borderColor: 'var(--status-warning)',
            backgroundColor: 'var(--status-warning-soft)',
            color: 'var(--status-warning)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold uppercase tracking-wider">
              {dstWarning.type === 'gap'
                ? 'DST Spring-Forward Gap Detected'
                : 'DST Fall-Back Ambiguous Time Detected'}
            </div>
            <p className="mt-0.5 leading-relaxed">{dstWarning.message}</p>
          </div>
        </div>
      )}

      {/* Master Scrubber & Date Control Card */}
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
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--accent-primary)' }}
              >
                Source Anchor City
              </span>
              <div
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {countryCodeToFlag(anchorCity.countryCode)} {anchorCity.name},{' '}
                {anchorCity.country} •{' '}
                <span
                  className="wc-clock"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {anchorZoned.toFormat(timeFormat)}
                </span>
              </div>
            </div>
          </div>

          <label
            className="flex items-center gap-2 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>Date:</span>
            <input
              type="date"
              value={anchorZoned.toFormat('yyyy-MM-dd')}
              onChange={(e) => handleDateEdit(e.target.value)}
              className="wc-input px-3 py-1.5 font-mono text-xs"
            />
          </label>
        </div>

        {/* 15-Minute Increment Slider */}
        <div className="mt-4">
          <input
            type="range"
            min={0}
            max={1425}
            step={15}
            value={sliderMinutes}
            onChange={(e) => handleSliderChange(parseInt(e.target.value, 10))}
            aria-label="Scrub time in 15 minute intervals"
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
            <span>12:00 (Noon)</span>
            <span>18:00</span>
            <span>23:45</span>
          </div>
        </div>
      </section>

      {/* Add City Bar */}
      <div className="wc-card flex flex-wrap items-center gap-2 p-3">
        <select
          value={cityToAdd}
          onChange={(e) => setCityToAdd(e.target.value)}
          className="wc-input min-w-[220px] flex-1 px-3.5 py-2 text-xs"
        >
          <option value="">+ Add destination city to compare...</option>
          {availableCities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}, {c.country} ({getUtcOffsetString(baseDateTime, c.iana)})
            </option>
          ))}
        </select>
        <button
          onClick={handleAddCity}
          disabled={!cityToAdd}
          className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          Add City
        </button>
      </div>

      {/* Converted Cities Stack */}
      <div className="space-y-3">
        {selectedCities.map((city) => {
          const zoned = baseDateTime.setZone(city.iana);
          const isAnchor = city.id === anchorCity.id;
          const utcOffset = getUtcOffsetString(baseDateTime, city.iana);
          const relDiff = getRelativeOffsetLabel(
            baseDateTime,
            city.iana,
            anchorCity.iana
          );
          const solarPhase = getSolarPhase(baseDateTime, city.lat, city.lon);

          const dayDiff = Math.round(
            zoned.startOf('day').diff(anchorZoned.startOf('day'), 'days').days
          );
          const dayBadge =
            dayDiff === 0
              ? 'Same day'
              : dayDiff > 0
              ? `+${dayDiff} day`
              : `${dayDiff} day`;

          const formattedSingle = `${city.name}: ${zoned.toFormat(
            `${timeFormat}, EEE MMM d`
          )} (${utcOffset})`;

          return (
            <div
              key={city.id}
              className="wc-card flex flex-wrap items-center justify-between gap-4 p-4"
              style={{
                borderColor: isAnchor
                  ? 'var(--accent-primary)'
                  : 'var(--border-subtle)',
              }}
            >
              {/* Left: City Info */}
              <div className="min-w-[215px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span aria-hidden="true">
                    {countryCodeToFlag(city.countryCode)}
                  </span>
                  <h3
                    className="text-base font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {city.name}
                  </h3>
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {utcOffset}
                  </span>
                  {isAnchor && (
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      SOURCE
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {city.country} • {isAnchor ? city.iana : relDiff}
                </p>
              </div>

              {/* Center: Formatted Clock + Direct Time Input */}
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <div
                    className="wc-clock text-2xl font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {zoned.toFormat(timeFormat)}
                  </div>
                  <div
                    className="mt-0.5 flex items-center gap-2 text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>{zoned.toFormat('EEE, MMM d, yyyy')}</span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor:
                          dayDiff > 0
                            ? 'var(--status-success-soft)'
                            : dayDiff < 0
                            ? 'var(--status-warning-soft)'
                            : 'var(--bg-elevated)',
                        color:
                          dayDiff > 0
                            ? 'var(--status-success)'
                            : dayDiff < 0
                            ? 'var(--status-warning)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {dayBadge}
                    </span>
                  </div>
                </div>

                {/* Direct Editable Time Input */}
                <label
                  className="flex flex-col text-[10px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>Edit local time</span>
                  <input
                    type="time"
                    value={zoned.toFormat('HH:mm')}
                    onChange={(e) => handleCityTimeEdit(city, e.target.value)}
                    className="wc-input mt-0.5 px-2.5 py-1 font-mono text-xs"
                  />
                </label>
              </div>

              {/* Right: Solar Phase & Row Actions */}
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      solarPhase === 'day'
                        ? 'var(--status-success-soft)'
                        : solarPhase === 'twilight'
                        ? 'var(--status-warning-soft)'
                        : 'var(--accent-soft)',
                    color:
                      solarPhase === 'day'
                        ? 'var(--status-success)'
                        : solarPhase === 'twilight'
                        ? 'var(--status-warning)'
                        : 'var(--accent-primary)',
                  }}
                >
                  {solarPhase === 'day' && <Sun className="h-3 w-3" />}
                  {solarPhase === 'twilight' && <Sunset className="h-3 w-3" />}
                  {solarPhase === 'night' && <Moon className="h-3 w-3" />}
                  {solarPhase === 'day'
                    ? 'Day'
                    : solarPhase === 'twilight'
                    ? 'Twilight'
                    : 'Night'}
                </span>

                {!isAnchor && (
                  <button
                    onClick={() => {
                      setAnchorCityId(city.id);
                      setDstWarning(null);
                    }}
                    title="Make Source Anchor"
                    aria-label={`Set ${city.name} as source`}
                    className="wc-btn-secondary p-2"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  onClick={() => copyText(city.id, formattedSingle)}
                  title="Copy city time"
                  aria-label={`Copy ${city.name} time`}
                  className="wc-btn-secondary p-2"
                >
                  {copiedId === city.id ? (
                    <Check
                      className="h-3.5 w-3.5"
                      style={{ color: 'var(--status-success)' }}
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>

                {selectedCities.length > 2 && (
                  <button
                    onClick={() => handleRemoveCity(city.id)}
                    title="Remove city"
                    aria-label={`Remove ${city.name}`}
                    className="wc-btn-secondary p-2"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};