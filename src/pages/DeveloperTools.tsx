import React, { useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import {
  Terminal,
  Clock,
  Code2,
  Globe,
  CalendarClock,
  Copy,
  Check,
  RefreshCw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { getUtcOffsetString } from '../utils/timeUtils';

type DevTab = 'epoch' | 'iso' | 'iana-dst' | 'cron';

const FALLBACK_ZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Zurich',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Africa/Johannesburg',
];

function getAllIanaZones(): string[] {
  try {
    const intlObj = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
    };
    const zones = intlObj.supportedValuesOf?.('timeZone');
    if (Array.isArray(zones) && zones.length > 0) return zones;
  } catch {
    // Fallback list
  }
  return FALLBACK_ZONES;
}

interface DstTransitionRecord {
  dateUtcIso: string;
  localBefore: string;
  localAfter: string;
  offsetBefore: string;
  offsetAfter: string;
  direction: 'Spring Forward' | 'Fall Back';
  deltaMinutes: number;
}

function findDstTransitionsForYear(
  iana: string,
  year: number
): DstTransitionRecord[] {
  const transitions: DstTransitionRecord[] = [];
  const start = DateTime.utc(year, 1, 1, 0, 0).setZone(iana);
  if (!start.isValid) return transitions;

  let prev = start;
  const endUtc = DateTime.utc(year + 1, 1, 1, 0, 0);

  // Coarse scan every 6 hours, then refine to the exact minute when offset changes
  let cursorUtc = DateTime.utc(year, 1, 1, 6, 0);
  while (cursorUtc <= endUtc) {
    const curr = cursorUtc.setZone(iana);
    if (!curr.isValid) break;

    if (curr.offset !== prev.offset) {
      let lowMs = cursorUtc.minus({ hours: 6 }).toMillis();
      let highMs = cursorUtc.toMillis();
      while (highMs - lowMs > 60000) {
        const midMs = Math.floor((lowMs + highMs) / 2);
        const midDt = DateTime.fromMillis(midMs, { zone: iana });
        if (midDt.offset === prev.offset) {
          lowMs = midMs;
        } else {
          highMs = midMs;
        }
      }
      const beforeDt = DateTime.fromMillis(lowMs, { zone: iana });
      const afterDt = DateTime.fromMillis(highMs, { zone: iana });
      const deltaMinutes = afterDt.offset - beforeDt.offset;

      transitions.push({
        dateUtcIso: afterDt.toUTC().toFormat('yyyy-MM-dd HH:mm') + ' UTC',
        localBefore: beforeDt.toFormat('EEE, MMM d, HH:mm'),
        localAfter: afterDt.toFormat('EEE, MMM d, HH:mm'),
        offsetBefore: getUtcOffsetString(beforeDt, iana),
        offsetAfter: getUtcOffsetString(afterDt, iana),
        direction: deltaMinutes > 0 ? 'Spring Forward' : 'Fall Back',
        deltaMinutes,
      });
    }
    prev = curr;
    cursorUtc = cursorUtc.plus({ hours: 6 });
  }

  return transitions;
}

function parseCronField(
  field: string,
  min: number,
  max: number,
  isDow = false
): Set<number> | null {
  const result = new Set<number>();
  const parts = field.split(',');

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) return null;

    const [rangeStr, stepStr] = part.split('/');
    const step = stepStr !== undefined ? Number(stepStr) : 1;
    if (
      stepStr !== undefined &&
      (!Number.isInteger(step) || step <= 0 || step > max - min + 1)
    ) {
      return null;
    }

    let start = min;
    let end = max;

    if (rangeStr === '*') {
      start = min;
      end = max;
    } else if (rangeStr.includes('-')) {
      const [aStr, bStr] = rangeStr.split('-');
      const a = Number(aStr);
      const b = Number(bStr);
      if (
        !Number.isInteger(a) ||
        !Number.isInteger(b) ||
        a < min ||
        b > max ||
        a > b
      ) {
        return null;
      }
      start = a;
      end = b;
    } else {
      const single = Number(rangeStr);
      if (!Number.isInteger(single) || single < min || single > max) {
        return null;
      }
      start = single;
      end = stepStr !== undefined ? max : single;
    }

    for (let v = start; v <= end; v += step) {
      result.add(isDow && v === 7 ? 0 : v);
    }
  }

  return result.size > 0 ? result : null;
}

function computeNextCronRuns(
  expression: string,
  iana: string,
  count = 8
): { runs: DateTime[]; summary: string; error: string | null } {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) {
    return {
      runs: [],
      summary: '',
      error:
        'Standard cron requires 5 space-separated fields: minute hour day-of-month month day-of-week.',
    };
  }

  const [minF, hourF, domF, monF, dowF] = fields;
  const minutes = parseCronField(minF, 0, 59);
  const hours = parseCronField(hourF, 0, 23);
  const doms = parseCronField(domF, 1, 31);
  const months = parseCronField(monF, 1, 12);
  const dows = parseCronField(dowF, 0, 7, true);

  if (!minutes || !hours || !doms || !months || !dows) {
    return {
      runs: [],
      summary: '',
      error:
        'Invalid numeric range or step syntax. Use numbers, *, ranges (1-5), lists (1,15), or steps (*/15).',
    };
  }

  const domWild = domF === '*';
  const dowWild = dowF === '*';

  let cursor = DateTime.now()
    .setZone(iana)
    .set({ second: 0, millisecond: 0 })
    .plus({ minutes: 1 });

  if (!cursor.isValid) {
    return { runs: [], summary: '', error: 'Selected IANA zone is invalid.' };
  }

  const runs: DateTime[] = [];
  let iterations = 0;
  const maxIterations = 25000;

  while (runs.length < count && iterations < maxIterations) {
    iterations += 1;

    if (!months.has(cursor.month)) {
      cursor = cursor
        .plus({ months: 1 })
        .set({ day: 1, hour: 0, minute: 0 });
      continue;
    }

    const cronDow = cursor.weekday === 7 ? 0 : cursor.weekday;
    const domMatch = doms.has(cursor.day);
    const dowMatch = dows.has(cronDow);
    const dayMatches =
      domWild && dowWild
        ? true
        : domWild
        ? dowMatch
        : dowWild
        ? domMatch
        : domMatch || dowMatch;

    if (!dayMatches) {
      cursor = cursor.plus({ days: 1 }).set({ hour: 0, minute: 0 });
      continue;
    }

    if (!hours.has(cursor.hour)) {
      cursor = cursor.plus({ hours: 1 }).set({ minute: 0 });
      continue;
    }

    if (!minutes.has(cursor.minute)) {
      cursor = cursor.plus({ minutes: 1 });
      continue;
    }

    runs.push(cursor);
    cursor = cursor.plus({ minutes: 1 });
  }

  const summary = `Minute [${minF}] • Hour [${hourF}] • Day [${domF}] • Month [${monF}] • Weekday [${dowF}] in ${iana}`;
  return {
    runs,
    summary,
    error:
      runs.length === 0
        ? 'No matching execution times found within the next several years.'
        : null,
  };
}

export const DeveloperTools: React.FC = () => {
  const now = useLiveTime();
  const { settings, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];
  const allZones = useMemo(() => getAllIanaZones(), []);

  const [activeTab, setActiveTab] = useState<DevTab>('epoch');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tab 1: Epoch Converter
  const [epochInput, setEpochInput] = useState<string>(() =>
    String(Math.floor(Date.now() / 1000))
  );
  const [epochTargetZone, setEpochTargetZone] = useState<string>(homeCity.iana);
  const [reverseDateIso, setReverseDateIso] = useState<string>(() =>
    DateTime.now().setZone(homeCity.iana).toFormat("yyyy-MM-dd'T'HH:mm")
  );
  const [reverseZone, setReverseZone] = useState<string>(homeCity.iana);

  // Tab 2: ISO 8601 Parser
  const [isoInput, setIsoInput] = useState<string>(
    () => DateTime.utc().toISO({ suppressMilliseconds: true }) ?? ''
  );

  // Tab 3: IANA Explorer & DST Checker
  const [zoneSearch, setZoneSearch] = useState<string>('');
  const [selectedDstZone, setSelectedDstZone] =
    useState<string>('America/New_York');
  const [dstYear, setDstYear] = useState<number>(DateTime.now().year);

  // Tab 4: Cron Schedule Helper
  const [cronExpr, setCronExpr] = useState<string>('0 9 * * 1-5');
  const [cronZone, setCronZone] = useState<string>(homeCity.iana);

  const copyValue = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  // Parsed Epoch Evaluation
  const parsedEpoch = useMemo(() => {
    const trimmed = epochInput.trim();
    if (!trimmed || !/^-?\d+$/.test(trimmed)) return null;
    const rawNum = Number(trimmed);
    const isMillis = Math.abs(rawNum) >= 1e12;
    const dt = isMillis
      ? DateTime.fromMillis(rawNum, { zone: 'UTC' })
      : DateTime.fromSeconds(rawNum, { zone: 'UTC' });
    if (!dt.isValid) return null;
    return {
      isMillis,
      dtUtc: dt,
      dtTarget: dt.setZone(epochTargetZone),
    };
  }, [epochInput, epochTargetZone]);

  // Reverse Date -> Epoch
  const reverseEpoch = useMemo(() => {
    const dt = DateTime.fromISO(reverseDateIso, { zone: reverseZone });
    if (!dt.isValid) return null;
    return {
      seconds: Math.floor(dt.toSeconds()),
      millis: dt.toMillis(),
      isoUtc: dt.toUTC().toISO(),
    };
  }, [reverseDateIso, reverseZone]);

  // Parsed ISO 8601 Evaluation
  const parsedIso = useMemo(() => {
    const trimmed = isoInput.trim();
    if (!trimmed) return null;
    const dt = DateTime.fromISO(trimmed, { setZone: true });
    if (!dt.isValid) return null;
    return {
      dt,
      utc: dt.toUTC(),
      home: dt.setZone(homeCity.iana),
      ny: dt.setZone('America/New_York'),
      london: dt.setZone('Europe/London'),
      tokyo: dt.setZone('Asia/Tokyo'),
    };
  }, [isoInput, homeCity.iana]);

  // Filtered IANA Zones
  const filteredZones = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    return allZones
      .filter((z) => !q || z.toLowerCase().includes(q))
      .slice(0, 60);
  }, [allZones, zoneSearch]);

  // DST Transitions
  const dstTransitions = useMemo(
    () => findDstTransitionsForYear(selectedDstZone, dstYear),
    [selectedDstZone, dstYear]
  );

  // Cron Runs
  const cronResult = useMemo(
    () => computeNextCronRuns(cronExpr, cronZone, 8),
    [cronExpr, cronZone]
  );

  const liveEpochSec = Math.floor(now.toSeconds());
  const liveEpochMs = now.toMillis();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Developer Tools
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Deterministic Unix timestamps, ISO 8601 formatting, IANA zone
            lookup, DST transition inspection, and cron scheduling.
          </p>
        </div>

        {/* Live Epoch Quick Pill */}
        <div className="wc-card flex items-center gap-3 px-4 py-2.5">
          <Terminal
            className="h-4 w-4"
            style={{ color: 'var(--accent-primary)' }}
          />
          <div>
            <div
              className="text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Current Unix Epoch
            </div>
            <div
              className="wc-clock text-sm font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {liveEpochSec}
            </div>
          </div>
          <button
            onClick={() => copyValue('live-sec', String(liveEpochSec))}
            className="wc-btn-secondary p-1.5"
            title="Copy current Unix seconds"
          >
            {copiedKey === 'live-sec' ? (
              <Check
                className="h-3.5 w-3.5"
                style={{ color: 'var(--status-success)' }}
              />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        className="flex flex-wrap gap-2 pb-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        {(
          [
            { id: 'epoch', label: 'Unix / Epoch & UTC', icon: Clock },
            { id: 'iso', label: 'ISO 8601 Parser', icon: Code2 },
            { id: 'iana-dst', label: 'IANA & DST Checker', icon: Globe },
            { id: 'cron', label: 'Cron Schedule Helper', icon: CalendarClock },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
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

      {/* ==================== TAB 1: UNIX / EPOCH ==================== */}
      {activeTab === 'epoch' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Epoch -> Human Date */}
          <section className="wc-card space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Unix Timestamp → Date & Time
              </h2>
              <button
                onClick={() => setEpochInput(String(liveEpochSec))}
                className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <RefreshCw className="h-3 w-3" />
                Use Now
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Timestamp (Seconds or Milliseconds)
                <input
                  type="text"
                  value={epochInput}
                  onChange={(e) => setEpochInput(e.target.value)}
                  placeholder="e.g., 1765432100"
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>

              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Target IANA Zone
                <select
                  value={epochTargetZone}
                  onChange={(e) => setEpochTargetZone(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                >
                  {allZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!parsedEpoch ? (
              <div
                className="rounded-xl p-3 text-xs"
                style={{
                  backgroundColor: 'var(--status-warning-soft)',
                  color: 'var(--status-warning)',
                }}
              >
                Enter a valid integer Unix timestamp (10 digits for seconds, 13
                digits for milliseconds).
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--status-success)' }}
                >
                  Auto-detected unit:{' '}
                  {parsedEpoch.isMillis ? 'Milliseconds (ms)' : 'Seconds (s)'}
                </div>

                {[
                  {
                    key: 'ep-utc',
                    label: 'UTC (ISO 8601)',
                    val: parsedEpoch.dtUtc.toISO() ?? '',
                  },
                  {
                    key: 'ep-rfc',
                    label: 'RFC 2822 (UTC)',
                    val: parsedEpoch.dtUtc.toRFC2822() ?? '',
                  },
                  {
                    key: 'ep-target',
                    label: `Target (${epochTargetZone})`,
                    val: parsedEpoch.dtTarget.toFormat(
                      'EEE, yyyy-MM-dd HH:mm:ss ZZZZ'
                    ),
                  },
                  {
                    key: 'ep-rel',
                    label: 'Relative to Now',
                    val: parsedEpoch.dtUtc.toRelative() ?? 'Just now',
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="wc-elevated flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {row.label}
                      </div>
                      <div
                        className="truncate font-mono font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {row.val}
                      </div>
                    </div>
                    <button
                      onClick={() => copyValue(row.key, row.val)}
                      className="wc-btn-secondary shrink-0 p-1.5"
                      aria-label={`Copy ${row.label}`}
                    >
                      {copiedKey === row.key ? (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--status-success)' }}
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Human Date -> Epoch */}
          <section className="wc-card space-y-4 p-5">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Date & Time → Unix Epoch
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Local Date & Time
                <input
                  type="datetime-local"
                  value={reverseDateIso}
                  onChange={(e) => setReverseDateIso(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>

              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Input Time Zone
                <select
                  value={reverseZone}
                  onChange={(e) => setReverseZone(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                >
                  {allZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {reverseEpoch && (
              <div className="space-y-2.5 text-xs">
                {[
                  {
                    key: 'rev-sec',
                    label: 'Unix Seconds',
                    val: String(reverseEpoch.seconds),
                  },
                  {
                    key: 'rev-ms',
                    label: 'Unix Milliseconds',
                    val: String(reverseEpoch.millis),
                  },
                  {
                    key: 'rev-iso',
                    label: 'UTC ISO 8601',
                    val: reverseEpoch.isoUtc ?? '',
                  },
                  {
                    key: 'live-ms',
                    label: 'Live Current Milliseconds',
                    val: String(liveEpochMs),
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="wc-elevated flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {row.label}
                      </div>
                      <div
                        className="truncate font-mono font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {row.val}
                      </div>
                    </div>
                    <button
                      onClick={() => copyValue(row.key, row.val)}
                      className="wc-btn-secondary shrink-0 p-1.5"
                    >
                      {copiedKey === row.key ? (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--status-success)' }}
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: ISO 8601 PARSER ==================== */}
      {activeTab === 'iso' && (
        <section className="wc-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                ISO 8601 Validator & Multi-Zone Formatter
              </h2>
              <p
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Parse timestamps with offsets (e.g.{' '}
                <code className="font-mono">2026-12-11T11:30:00+05:30</code>)
                or UTC Zulu strings (<code className="font-mono">Z</code>).
              </p>
            </div>

            <button
              onClick={() =>
                setIsoInput(
                  DateTime.now().setZone(homeCity.iana).toISO() ?? ''
                )
              }
              className="wc-btn-secondary px-3 py-1.5 text-xs"
            >
              Insert Current ISO
            </button>
          </div>

          <input
            type="text"
            value={isoInput}
            onChange={(e) => setIsoInput(e.target.value)}
            placeholder="2026-12-11T06:00:00Z"
            className="wc-input w-full px-3.5 py-2.5 font-mono text-sm"
          />

          {!parsedIso ? (
            <div
              className="flex items-center gap-2 rounded-xl p-3.5 text-xs"
              style={{
                backgroundColor: 'var(--status-warning-soft)',
                color: 'var(--status-warning)',
              }}
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Invalid ISO 8601 string. Example:{' '}
                <code className="font-mono">2026-12-11T09:00:00Z</code>
              </span>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {[
                {
                  key: 'iso-utc',
                  label: 'Canonical UTC',
                  val: parsedIso.utc.toISO() ?? '',
                },
                {
                  key: 'iso-home',
                  label: `Home (${homeCity.name})`,
                  val: parsedIso.home.toISO() ?? '',
                },
                {
                  key: 'iso-ny',
                  label: 'America/New_York',
                  val: parsedIso.ny.toISO() ?? '',
                },
                {
                  key: 'iso-lon',
                  label: 'Europe/London',
                  val: parsedIso.london.toISO() ?? '',
                },
                {
                  key: 'iso-tyo',
                  label: 'Asia/Tokyo',
                  val: parsedIso.tokyo.toISO() ?? '',
                },
                {
                  key: 'iso-meta',
                  label: 'Calendar Metadata',
                  val: `ISO Week ${parsedIso.utc.weekNumber} • Day ${parsedIso.utc.ordinal} of ${
                    parsedIso.utc.daysInYear
                  } • Leap Year: ${parsedIso.utc.isInLeapYear ? 'Yes' : 'No'}`,
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="wc-elevated flex items-center justify-between gap-2 p-3"
                >
                  <div className="min-w-0">
                    <div
                      className="text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {item.label}
                    </div>
                    <div
                      className="truncate font-mono text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.val}
                    </div>
                  </div>
                  <button
                    onClick={() => copyValue(item.key, item.val)}
                    className="wc-btn-secondary shrink-0 p-1.5"
                  >
                    {copiedKey === item.key ? (
                      <Check
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--status-success)' }}
                      />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 3: IANA EXPLORER & DST CHECKER ==================== */}
      {activeTab === 'iana-dst' && (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Left: DST Transition Scanner */}
          <section className="wc-card space-y-4 p-5 lg:col-span-2">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              DST Transition Checker
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Inspect exact spring-forward and fall-back transitions for any
              IANA identifier.
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              <label
                className="text-xs font-medium sm:col-span-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                IANA Identifier
                <select
                  value={selectedDstZone}
                  onChange={(e) => setSelectedDstZone(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                >
                  {allZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </label>

              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Year
                <input
                  type="number"
                  min={2000}
                  max={2050}
                  value={dstYear}
                  onChange={(e) => setDstYear(Number(e.target.value))}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>
            </div>

            {dstTransitions.length === 0 ? (
              <div
                className="wc-elevated p-4 text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>
                  {selectedDstZone}
                </strong>{' '}
                does not observe Daylight Saving Time transitions in {dstYear}.
                Constant offset:{' '}
                <span className="font-mono font-bold">
                  {getUtcOffsetString(
                    DateTime.utc(dstYear, 6, 1),
                    selectedDstZone
                  )}
                </span>
                .
              </div>
            ) : (
              <div className="space-y-3">
                {dstTransitions.map((tr, idx) => (
                  <div key={idx} className="wc-elevated space-y-1 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span
                        className="font-bold"
                        style={{
                          color:
                            tr.deltaMinutes > 0
                              ? 'var(--status-warning)'
                              : 'var(--accent-primary)',
                        }}
                      >
                        {tr.direction} (
                        {tr.deltaMinutes > 0
                          ? `+${tr.deltaMinutes}m`
                          : `${tr.deltaMinutes}m`}
                        )
                      </span>
                      <span
                        className="font-mono text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {tr.offsetBefore} → {tr.offsetAfter}
                      </span>
                    </div>
                    <div
                      className="font-mono text-[11px]"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {tr.localBefore} → {tr.localAfter}
                    </div>
                    <div
                      className="font-mono text-[10px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Exact UTC instant: {tr.dateUtcIso}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right: Searchable IANA Zone Database */}
          <section className="wc-card space-y-4 p-5 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                IANA Zone Explorer ({allZones.length} runtime zones)
              </h2>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--text-secondary)' }}
              />
              <input
                type="text"
                value={zoneSearch}
                onChange={(e) => setZoneSearch(e.target.value)}
                placeholder="Filter IANA zones (e.g., America/, Europe/, Pacific/, Kolkata)..."
                className="wc-input w-full py-2 pl-10 pr-3 font-mono text-xs"
              />
            </div>

            <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
              {filteredZones.map((zone) => {
                const zDt = now.setZone(zone);
                const isSelected = zone === selectedDstZone;
                return (
                  <div
                    key={zone}
                    onClick={() => setSelectedDstZone(zone)}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-soft)'
                        : 'var(--bg-elevated)',
                      border: isSelected
                        ? '1px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div
                        className="truncate font-mono font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {zone}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {zDt.offsetNameLong} ({getUtcOffsetString(now, zone)})
                      </div>
                    </div>

                    <div className="ml-3 flex shrink-0 items-center gap-2">
                      <span
                        className="wc-clock font-bold"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {zDt.toFormat('HH:mm:ss')}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyValue(`z-${zone}`, zone);
                        }}
                        className="wc-btn-secondary p-1"
                        title="Copy IANA ID"
                      >
                        {copiedKey === `z-${zone}` ? (
                          <Check
                            className="h-3 w-3"
                            style={{ color: 'var(--status-success)' }}
                          />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: CRON SCHEDULE HELPER ==================== */}
      {activeTab === 'cron' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <section className="wc-card space-y-4 p-5 lg:col-span-2">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Cron Expression & Zone
            </h2>

            <label
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              5-Field Cron Expression (min hour dom mon dow)
              <input
                type="text"
                value={cronExpr}
                onChange={(e) => setCronExpr(e.target.value)}
                placeholder="0 9 * * 1-5"
                className="wc-input mt-1 w-full px-3.5 py-2.5 font-mono text-sm font-bold"
              />
            </label>

            <label
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Execution Time Zone
              <select
                value={cronZone}
                onChange={(e) => setCronZone(e.target.value)}
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
              >
                {allZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <span
                className="block text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Common Presets
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[
                  { label: 'Every 15 min', expr: '*/15 * * * *' },
                  { label: 'Hourly (:00)', expr: '0 * * * *' },
                  { label: 'Weekdays 9 AM', expr: '0 9 * * 1-5' },
                  { label: 'Daily Midnight', expr: '0 0 * * *' },
                  { label: 'Mon 08:30', expr: '30 8 * * 1' },
                  { label: '1st of Month', expr: '0 0 1 * *' },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={() => setCronExpr(p.expr)}
                    className="wc-btn-secondary px-2.5 py-2 text-left text-[11px]"
                  >
                    <div style={{ color: 'var(--text-primary)' }}>
                      {p.label}
                    </div>
                    <div
                      className="font-mono text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {p.expr}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="wc-card space-y-4 p-5 lg:col-span-3">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Next 8 Scheduled Executions
            </h2>

            {cronResult.error ? (
              <div
                className="flex items-center gap-2 rounded-xl p-3.5 text-xs"
                style={{
                  backgroundColor: 'var(--status-warning-soft)',
                  color: 'var(--status-warning)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{cronResult.error}</span>
              </div>
            ) : (
              <>
                <div
                  className="wc-elevated px-3.5 py-2 font-mono text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {cronResult.summary}
                </div>

                <div className="space-y-2">
                  {cronResult.runs.map((runDt, idx) => (
                    <div
                      key={idx}
                      className="wc-elevated flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          #{idx + 1}
                        </span>
                        <span
                          className="font-mono font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {runDt.toFormat('EEE, yyyy-MM-dd HH:mm')} (
                          {getUtcOffsetString(runDt, cronZone)})
                        </span>
                      </div>

                      <span
                        className="font-mono text-[11px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        UTC: {runDt.toUTC().toFormat('yyyy-MM-dd HH:mm')}Z
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};