import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import {
  Timer,
  Hourglass,
  Bell,
  CalendarDays,
  PlaneTakeoff,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  RotateCcw,
  Flag,
  Plus,
  Trash2,
  Volume2,
  BellRing,
  Sun,
  Moon,
  ArrowRight,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { AlarmItem } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { AnalogClock } from '../components/AnalogClock';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getSolarPhase,
} from '../utils/timeUtils';
import { playChime } from '../utils/soundUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

type ToolTab =
  | 'fullscreen'
  | 'stopwatch'
  | 'timer'
  | 'alarms'
  | 'date-calc'
  | 'jet-lag';

interface LapRecord {
  lapNumber: number;
  lapMs: number;
  totalMs: number;
}

const ALARMS_STORAGE_KEY = 'chronosphere_alarms_v1';

function formatStopwatchMs(ms: number): string {
  const totalCentiseconds = Math.floor(ms / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const base = `${minutes.toString().padStart(2, '0')}:${seconds
    .toString()
    .padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`;

  return hours > 0 ? `${hours.toString().padStart(2, '0')}:${base}` : base;
}

function formatCountdownSeconds(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

export const TimeTools: React.FC = () => {
  const { settings, allCities, findCityById } = useSettings();
  const now = useLiveTime();
  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [activeTab, setActiveTab] = useState<ToolTab>('stopwatch');

  // ==================== 0. FULLSCREEN CLOCK STATE ====================
  const [fsCityId, setFsCityId] = useState<string>(homeCity.id);
  const [fsOverlayOpen, setFsOverlayOpen] = useState<boolean>(false);
  const [fsShowAnalog, setFsShowAnalog] = useState<boolean>(false);

  const fsCity = findCityById(fsCityId) ?? homeCity;

  const enterFullscreenClock = () => {
    setFsOverlayOpen(true);
    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {
          // Overlay still works even if Fullscreen API is blocked
        });
      }
    } catch {
      // Ignore fullscreen API errors
    }
  };

  const exitFullscreenClock = () => {
    setFsOverlayOpen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen API errors
    }
  };

  useEffect(() => {
    if (!fsOverlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitFullscreenClock();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fsOverlayOpen]);

  // ==================== 1. STOPWATCH STATE ====================
  const [swRunning, setSwRunning] = useState<boolean>(false);
  const [swAccumulatedMs, setSwAccumulatedMs] = useState<number>(0);
  const [swStartMs, setSwStartMs] = useState<number | null>(null);
  const [swDisplayMs, setSwDisplayMs] = useState<number>(0);
  const [laps, setLaps] = useState<LapRecord[]>([]);

  useEffect(() => {
    if (!swRunning || swStartMs === null) return;
    const id = window.setInterval(() => {
      setSwDisplayMs(swAccumulatedMs + (Date.now() - swStartMs));
    }, 30);
    return () => window.clearInterval(id);
  }, [swRunning, swStartMs, swAccumulatedMs]);

  const handleSwToggle = () => {
    if (swRunning) {
      const elapsed = swStartMs ? Date.now() - swStartMs : 0;
      const total = swAccumulatedMs + elapsed;
      setSwAccumulatedMs(total);
      setSwDisplayMs(total);
      setSwStartMs(null);
      setSwRunning(false);
    } else {
      setSwStartMs(Date.now());
      setSwRunning(true);
    }
  };

  const handleSwReset = () => {
    setSwRunning(false);
    setSwAccumulatedMs(0);
    setSwStartMs(null);
    setSwDisplayMs(0);
    setLaps([]);
  };

  const handleSwLap = () => {
    if (!swRunning) return;
    const currentTotal = swDisplayMs;
    const prevTotal = laps.length > 0 ? laps[0].totalMs : 0;
    const lapMs = Math.max(0, currentTotal - prevTotal);
    setLaps((prev) => [
      { lapNumber: prev.length + 1, lapMs, totalMs: currentTotal },
      ...prev,
    ]);
  };

  const { fastestLapNum, slowestLapNum } = useMemo(() => {
    if (laps.length < 2) return { fastestLapNum: null, slowestLapNum: null };
    let min = laps[0];
    let max = laps[0];
    laps.forEach((l) => {
      if (l.lapMs < min.lapMs) min = l;
      if (l.lapMs > max.lapMs) max = l;
    });
    return { fastestLapNum: min.lapNumber, slowestLapNum: max.lapNumber };
  }, [laps]);

  // ==================== 2. COUNTDOWN TIMER STATE ====================
  const [timerHours, setTimerHours] = useState<number>(0);
  const [timerMinutes, setTimerMinutes] = useState<number>(5);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [timerInitialSec, setTimerInitialSec] = useState<number>(300);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(300);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerFinished, setTimerFinished] = useState<boolean>(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerFinished(true);
          playChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const applyCustomTimer = (h: number, m: number, s: number) => {
    const safeH = Math.max(0, Math.min(99, h));
    const safeM = Math.max(0, Math.min(59, m));
    const safeS = Math.max(0, Math.min(59, s));
    const total = safeH * 3600 + safeM * 60 + safeS;
    setTimerHours(safeH);
    setTimerMinutes(safeM);
    setTimerSeconds(safeS);
    setTimerRunning(false);
    setTimerFinished(false);
    setTimerInitialSec(total);
    setTimerRemainingSec(total);
  };

  const timerProgressPct =
    timerInitialSec > 0
      ? Math.round((timerRemainingSec / timerInitialSec) * 100)
      : 0;

  // ==================== 3. MULTI-ZONE ALARMS STATE ====================
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => {
    try {
      const saved = localStorage.getItem(ALARMS_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback
    }
    return [
      {
        id: 'default-1',
        label: 'Morning Standup',
        time24: '09:00',
        cityIana: homeCity.iana,
        enabled: true,
      },
    ];
  });

  const [newAlarmLabel, setNewAlarmLabel] = useState<string>('Global Sync');
  const [newAlarmTime, setNewAlarmTime] = useState<string>('08:30');
  const [newAlarmCityId, setNewAlarmCityId] = useState<string>(homeCity.id);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const lastTriggeredRef = useRef<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(ALARMS_STORAGE_KEY, JSON.stringify(alarms));
    } catch {
      // Ignore storage quota issues
    }
  }, [alarms]);

  useEffect(() => {
    alarms.forEach((alarm) => {
      if (!alarm.enabled) return;
      const cityNow = now.setZone(alarm.cityIana);
      const currentHHmm = cityNow.toFormat('HH:mm');
      const triggerKey = `${alarm.id}-${cityNow.toFormat('yyyy-MM-dd-HH:mm')}`;

      if (
        currentHHmm === alarm.time24 &&
        cityNow.second === 0 &&
        lastTriggeredRef.current !== triggerKey
      ) {
        lastTriggeredRef.current = triggerKey;
        setRingingAlarm(alarm);
        playChime();
      }
    });
  }, [now, alarms]);

  const handleAddAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    const city = findCityById(newAlarmCityId) ?? homeCity;
    const item: AlarmItem = {
      id: `alarm-${Date.now()}`,
      label: newAlarmLabel.trim() || 'World Alarm',
      time24: newAlarmTime,
      cityIana: city.iana,
      enabled: true,
    };
    setAlarms((prev) => [item, ...prev]);
    setNewAlarmLabel('');
  };

  // ==================== 4. DATE CALCULATOR STATE ====================
  const todayStr = DateTime.now().setZone(homeCity.iana).toFormat('yyyy-MM-dd');
  const [diffStart, setDiffStart] = useState<string>(todayStr);
  const [diffEnd, setDiffEnd] = useState<string>(
    DateTime.now().setZone(homeCity.iana).plus({ days: 45 }).toFormat('yyyy-MM-dd')
  );

  const [offsetBaseDate, setOffsetBaseDate] = useState<string>(todayStr);
  const [offsetDirection, setOffsetDirection] = useState<'add' | 'sub'>('add');
  const [offsetYears, setOffsetYears] = useState<number>(0);
  const [offsetMonths, setOffsetMonths] = useState<number>(0);
  const [offsetWeeks, setOffsetWeeks] = useState<number>(2);
  const [offsetDays, setOffsetDays] = useState<number>(0);

  const dateDiffResult = useMemo(() => {
    const raw1 = DateTime.fromISO(diffStart);
    const raw2 = DateTime.fromISO(diffEnd);
    if (!raw1.isValid || !raw2.isValid) return null;

    const d1 = raw1.startOf('day');
    const d2 = raw2.startOf('day');
    const start = d1 <= d2 ? d1 : d2;
    const end = d1 <= d2 ? d2 : d1;

    const totalDays = Math.round(end.diff(start, 'days').days);
    const totalWeeks = Math.floor(totalDays / 7);
    const remDaysAfterWeeks = totalDays % 7;
    const ymd = end.diff(start, ['years', 'months', 'days']).toObject();

    let weekdays = 0;
    let cursor = start;
    while (cursor < end) {
      if (cursor.weekday <= 5) weekdays += 1;
      cursor = cursor.plus({ days: 1 });
    }

    return {
      totalDays,
      totalWeeks,
      remDaysAfterWeeks,
      years: Math.floor(ymd.years ?? 0),
      months: Math.floor(ymd.months ?? 0),
      days: Math.round(ymd.days ?? 0),
      weekdays,
      totalHours: totalDays * 24,
    };
  }, [diffStart, diffEnd]);

  const dateOffsetResult = useMemo(() => {
    const base = DateTime.fromISO(offsetBaseDate);
    if (!base.isValid) return null;
    const delta = {
      years: offsetYears,
      months: offsetMonths,
      weeks: offsetWeeks,
      days: offsetDays,
    };
    return offsetDirection === 'add' ? base.plus(delta) : base.minus(delta);
  }, [
    offsetBaseDate,
    offsetDirection,
    offsetYears,
    offsetMonths,
    offsetWeeks,
    offsetDays,
  ]);

  // ==================== 5. JET LAG PLANNER STATE ====================
  const [originCityId, setOriginCityId] = useState<string>(homeCity.id);
  const [destCityId, setDestCityId] = useState<string>('new-york');
  const [departureLocalIso, setDepartureLocalIso] = useState<string>(() =>
    DateTime.now()
      .setZone(homeCity.iana)
      .plus({ days: 3 })
      .set({ hour: 10, minute: 0 })
      .toFormat("yyyy-MM-dd'T'HH:mm")
  );
  const [flightDurationHours, setFlightDurationHours] = useState<number>(15.5);

  const jetLagAnalysis = useMemo(() => {
    const origin = findCityById(originCityId) ?? homeCity;
    const dest = findCityById(destCityId) ?? CITIES[2];

    const depDt = DateTime.fromISO(departureLocalIso, { zone: origin.iana });
    const safeDep = depDt.isValid
      ? depDt
      : DateTime.now().setZone(origin.iana);

    const arrivalDt = safeDep
      .plus({ minutes: Math.round(flightDurationHours * 60) })
      .setZone(dest.iana);

    const offsetDiffHours = (arrivalDt.offset - safeDep.offset) / 60;
    const absShift = Math.abs(offsetDiffHours);
    const direction =
      offsetDiffHours > 0
        ? 'Eastbound'
        : offsetDiffHours < 0
        ? 'Westbound'
        : 'Same Time Zone';

    const recoveryDays =
      absShift === 0
        ? 0
        : Math.max(
            1,
            Math.ceil(absShift / (offsetDiffHours > 0 ? 1.5 : 2))
          );

    return {
      origin,
      dest,
      safeDep,
      arrivalDt,
      offsetDiffHours,
      absShift,
      direction,
      recoveryDays,
    };
  }, [
    originCityId,
    destCityId,
    departureLocalIso,
    flightDurationHours,
    homeCity,
    findCityById,
  ]);

  const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';
  const fsSolarPhase = getSolarPhase(now, fsCity.lat, fsCity.lon);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Time Tools
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Precision stopwatch, countdown timer, multi-zone alarms, date
            calculator, jet lag helper, and fullscreen studio clock.
          </p>
        </div>

        <button
          onClick={enterFullscreenClock}
          className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Launch Fullscreen Clock
        </button>
      </div>

      {/* Ringing Alarm Banner */}
      {ringingAlarm && (
        <div
          className="wc-card flex flex-wrap items-center justify-between gap-4 p-4"
          style={{
            borderColor: 'var(--status-warning)',
            backgroundColor: 'var(--status-warning-soft)',
          }}
        >
          <div className="flex items-center gap-3">
            <BellRing
              className="h-6 w-6 animate-bounce"
              style={{ color: 'var(--status-warning)' }}
            />
            <div>
              <div
                className="text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                ALARM RINGING: {ringingAlarm.label}
              </div>
              <div
                className="font-mono text-xs"
                style={{ color: 'var(--status-warning)' }}
              >
                {ringingAlarm.time24} ({ringingAlarm.cityIana})
              </div>
            </div>
          </div>

          <button
            onClick={() => setRingingAlarm(null)}
            className="wc-btn-primary px-4 py-2 text-xs"
          >
            Dismiss Alarm
          </button>
        </div>
      )}

      {/* Tool Switcher Tabs */}
      <div
        className="flex flex-wrap gap-2 pb-3"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        {(
          [
            { id: 'stopwatch', label: 'Stopwatch', icon: Timer },
            { id: 'timer', label: 'Countdown Timer', icon: Hourglass },
            { id: 'alarms', label: 'World Alarms', icon: Bell },
            { id: 'date-calc', label: 'Date Calculator', icon: CalendarDays },
            { id: 'jet-lag', label: 'Jet Lag Helper', icon: PlaneTakeoff },
            { id: 'fullscreen', label: 'Fullscreen Clock', icon: Maximize2 },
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

      {/* ==================== TAB: FULLSCREEN STUDIO CLOCK ==================== */}
      {activeTab === 'fullscreen' && (
        <section className="wc-card space-y-6 p-6 text-center">
          <div className="flex flex-wrap items-center justify-between gap-3 text-left">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={fsCity.id}
                onChange={(e) => setFsCityId(e.target.value)}
                aria-label="Select fullscreen clock city"
                className="wc-input px-3.5 py-2 text-xs font-medium"
              >
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country} ({getUtcOffsetString(now, c.iana)})
                  </option>
                ))}
              </select>

              <label
                className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                <input
                  type="checkbox"
                  checked={fsShowAnalog}
                  onChange={(e) => setFsShowAnalog(e.target.checked)}
                />
                Show Analog Watch Face
              </label>
            </div>

            <button
              onClick={enterFullscreenClock}
              className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Enter Fullscreen Mode
            </button>
          </div>

          <div className="wc-elevated flex flex-col items-center justify-center py-12 px-4">
            <div
              className="text-sm font-bold uppercase tracking-widest"
              style={{ color: 'var(--accent-primary)' }}
            >
              {countryCodeToFlag(fsCity.countryCode)} {fsCity.name},{' '}
              {fsCity.country}
            </div>

            {fsShowAnalog && (
              <div className="mt-5">
                <AnalogClock
                  now={now}
                  iana={fsCity.iana}
                  isDaytime={fsSolarPhase === 'day'}
                  size={150}
                />
              </div>
            )}

            <div
              className="wc-clock mt-4 text-5xl font-extrabold tracking-tight sm:text-7xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatCityTime(now, fsCity.iana, settings.use24Hour, true)}
            </div>

            <div
              className="mt-3 text-sm font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              {formatCityDate(now, fsCity.iana)} • {fsCity.iana} (
              {getUtcOffsetString(now, fsCity.iana)})
            </div>
          </div>
        </section>
      )}

      {/* ==================== TAB 1: STOPWATCH ==================== */}
      {activeTab === 'stopwatch' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="wc-card flex flex-col items-center justify-center p-8 text-center lg:col-span-3">
            <span
              className="rounded-lg px-3 py-1 font-mono text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              HIGH-PRECISION CHRONOGRAPH
            </span>

            <div
              className="wc-clock my-6 text-5xl font-extrabold tracking-tight sm:text-6xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatStopwatchMs(swDisplayMs)}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={handleSwToggle}
                className="wc-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
                style={{
                  backgroundColor: swRunning
                    ? 'var(--status-warning)'
                    : 'var(--status-success)',
                  color: '#0b141a',
                }}
              >
                {swRunning ? (
                  <>
                    <Pause className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    {swDisplayMs > 0 ? 'Resume' : 'Start'}
                  </>
                )}
              </button>

              <button
                onClick={handleSwLap}
                disabled={!swRunning}
                className="wc-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm disabled:opacity-40"
              >
                <Flag
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-primary)' }}
                />
                Lap
              </button>

              <button
                onClick={handleSwReset}
                disabled={swDisplayMs === 0}
                className="wc-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
            </div>
          </div>

          <div className="wc-card p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2
                className="text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Recorded Laps ({laps.length})
              </h2>
              {laps.length >= 2 && (
                <span
                  className="text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Best vs Slowest highlighted
                </span>
              )}
            </div>

            {laps.length === 0 ? (
              <div
                className="wc-elevated mt-6 p-8 text-center text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Start the stopwatch and click <strong>Lap</strong> to record
                split intervals.
              </div>
            ) : (
              <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {laps.map((lap) => {
                  const isFastest = lap.lapNumber === fastestLapNum;
                  const isSlowest = lap.lapNumber === slowestLapNum;
                  return (
                    <div
                      key={lap.lapNumber}
                      className="flex items-center justify-between rounded-xl px-3 py-2 font-mono text-xs"
                      style={{
                        backgroundColor: isFastest
                          ? 'var(--status-success-soft)'
                          : isSlowest
                          ? 'var(--status-warning-soft)'
                          : 'var(--bg-elevated)',
                        color: isFastest
                          ? 'var(--status-success)'
                          : isSlowest
                          ? 'var(--status-warning)'
                          : 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span>
                        Lap #{lap.lapNumber.toString().padStart(2, '0')}
                        {isFastest && ' • Fastest'}
                        {isSlowest && ' • Slowest'}
                      </span>
                      <div className="text-right">
                        <div className="font-bold">
                          +{formatStopwatchMs(lap.lapMs)}
                        </div>
                        <div className="text-[10px] opacity-75">
                          Total: {formatStopwatchMs(lap.totalMs)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: COUNTDOWN TIMER ==================== */}
      {activeTab === 'timer' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="wc-card flex flex-col items-center justify-center p-8 text-center lg:col-span-3">
            {timerFinished && (
              <div
                className="mb-3 rounded-lg px-4 py-1 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--status-success-soft)',
                  color: 'var(--status-success)',
                }}
              >
                TIME IS UP!
              </div>
            )}

            <div
              className="wc-clock text-5xl font-extrabold tracking-tight sm:text-6xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatCountdownSeconds(timerRemainingSec)}
            </div>

            <div
              className="mt-5 h-2.5 w-full max-w-md overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${timerProgressPct}%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => {
                  setTimerFinished(false);
                  setTimerRunning((prev) => !prev);
                }}
                disabled={timerRemainingSec === 0}
                className="wc-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm disabled:opacity-40"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-4 w-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Start Timer
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setTimerRunning(false);
                  setTimerFinished(false);
                  setTimerRemainingSec(timerInitialSec);
                }}
                className="wc-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>

              <button
                onClick={playChime}
                className="wc-btn-secondary inline-flex items-center gap-1.5 px-4 py-3 text-xs"
              >
                <Volume2
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-primary)' }}
                />
                Test Chime
              </button>
            </div>
          </div>

          <div className="wc-card space-y-4 p-5 lg:col-span-2">
            <div>
              <h2
                className="text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Quick Presets
              </h2>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {[
                  { label: '1 min', m: 1 },
                  { label: '5 min', m: 5 },
                  { label: '10 min', m: 10 },
                  { label: '15 min', m: 15 },
                  { label: '25m Focus', m: 25 },
                  { label: '45 min', m: 45 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => applyCustomTimer(0, preset.m, 0)}
                    className="wc-btn-secondary py-2 text-xs"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="pt-4"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <h3
                className="text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Custom Duration
              </h3>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <label
                  className="text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Hours
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={timerHours}
                    onChange={(e) =>
                      applyCustomTimer(
                        Number(e.target.value),
                        timerMinutes,
                        timerSeconds
                      )
                    }
                    className="wc-input mt-1 w-full px-3 py-2 font-mono text-sm"
                  />
                </label>

                <label
                  className="text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Minutes
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={timerMinutes}
                    onChange={(e) =>
                      applyCustomTimer(
                        timerHours,
                        Number(e.target.value),
                        timerSeconds
                      )
                    }
                    className="wc-input mt-1 w-full px-3 py-2 font-mono text-sm"
                  />
                </label>

                <label
                  className="text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Seconds
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={timerSeconds}
                    onChange={(e) =>
                      applyCustomTimer(
                        timerHours,
                        timerMinutes,
                        Number(e.target.value)
                      )
                    }
                    className="wc-input mt-1 w-full px-3 py-2 font-mono text-sm"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: WORLD ALARMS ==================== */}
      {activeTab === 'alarms' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleAddAlarm}
            className="wc-card space-y-4 p-5 lg:col-span-2"
          >
            <div className="flex items-center justify-between">
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Add Time-Zone Alarm
              </h2>
              <button
                type="button"
                onClick={playChime}
                className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Test Sound
              </button>
            </div>

            <label
              className="block text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Alarm Label
              <input
                type="text"
                value={newAlarmLabel}
                onChange={(e) => setNewAlarmLabel(e.target.value)}
                placeholder="e.g., Tokyo Market Open"
                className="wc-input mt-1 w-full px-3.5 py-2 text-xs"
              />
            </label>

            <label
              className="block text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Target City Time Zone
              <select
                value={newAlarmCityId}
                onChange={(e) => setNewAlarmCityId(e.target.value)}
                className="wc-input mt-1 w-full px-3.5 py-2 text-xs"
              >
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country} ({getUtcOffsetString(now, c.iana)})
                  </option>
                ))}
              </select>
            </label>

            <label
              className="block text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Alarm Time (City Local Time)
              <input
                type="time"
                value={newAlarmTime}
                onChange={(e) => setNewAlarmTime(e.target.value)}
                required
                className="wc-input mt-1 w-full px-3.5 py-2 font-mono text-sm"
              />
            </label>

            <button
              type="submit"
              className="wc-btn-primary inline-flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              Create World Alarm
            </button>
          </form>

          <div className="space-y-3 lg:col-span-3">
            {alarms.length === 0 ? (
              <div
                className="wc-card p-10 text-center text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                No active world alarms yet. Add one on the left to trigger at
                any city&apos;s local clock time.
              </div>
            ) : (
              alarms.map((alarm) => {
                const matchedCity = allCities.find(
                  (c) => c.iana === alarm.cityIana
                );
                const liveInZone = formatCityTime(
                  now,
                  alarm.cityIana,
                  settings.use24Hour,
                  false
                );

                return (
                  <div
                    key={alarm.id}
                    className={`wc-card flex flex-wrap items-center justify-between gap-4 p-4 ${
                      alarm.enabled ? '' : 'opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        <Bell className="h-5 w-5" />
                      </div>
                      <div>
                        <div
                          className="wc-clock text-2xl font-extrabold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {alarm.time24}
                        </div>
                        <div
                          className="text-xs font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {alarm.label} •{' '}
                          <span style={{ color: 'var(--accent-primary)' }}>
                            {matchedCity ? matchedCity.name : alarm.cityIana}
                          </span>
                        </div>
                        <div
                          className="text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Current time there: {liveInZone}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setAlarms((prev) =>
                            prev.map((a) =>
                              a.id === alarm.id
                                ? { ...a, enabled: !a.enabled }
                                : a
                            )
                          )
                        }
                        className="rounded-xl px-3 py-1.5 text-xs font-bold transition-colors"
                        style={{
                          backgroundColor: alarm.enabled
                            ? 'var(--status-success-soft)'
                            : 'var(--bg-elevated)',
                          color: alarm.enabled
                            ? 'var(--status-success)'
                            : 'var(--text-muted)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {alarm.enabled ? 'ON' : 'OFF'}
                      </button>

                      <button
                        onClick={() =>
                          setAlarms((prev) =>
                            prev.filter((a) => a.id !== alarm.id)
                          )
                        }
                        aria-label="Delete alarm"
                        className="wc-btn-secondary p-2"
                        style={{ color: 'var(--status-warning)' }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: DATE CALCULATOR ==================== */}
      {activeTab === 'date-calc' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="wc-card space-y-4 p-5">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Duration Between Two Dates
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Start Date
                <input
                  type="date"
                  value={diffStart}
                  onChange={(e) => setDiffStart(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>

              <label
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                End Date
                <input
                  type="date"
                  value={diffEnd}
                  onChange={(e) => setDiffEnd(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>
            </div>

            {dateDiffResult && (
              <div className="space-y-3 pt-2">
                <div
                  className="wc-elevated p-4"
                  style={{ borderColor: 'var(--accent-primary)' }}
                >
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Exact Calendar Span
                  </span>
                  <div
                    className="mt-1 text-xl font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {dateDiffResult.years} years, {dateDiffResult.months}{' '}
                    months, {dateDiffResult.days} days
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="wc-elevated p-3">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Total Days
                    </span>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {dateDiffResult.totalDays.toLocaleString()} days
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Weeks + Days
                    </span>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {dateDiffResult.totalWeeks}w{' '}
                      {dateDiffResult.remDaysAfterWeeks}d
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Business Weekdays
                    </span>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--status-success)' }}
                    >
                      {dateDiffResult.weekdays.toLocaleString()} days
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Total Hours
                    </span>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {dateDiffResult.totalHours.toLocaleString()} hrs
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="wc-card space-y-4 p-5">
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Add or Subtract Time from Date
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Reference Date
                <input
                  type="date"
                  value={offsetBaseDate}
                  onChange={(e) => setOffsetBaseDate(e.target.value)}
                  className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </label>

              <label
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Operation
                <select
                  value={offsetDirection}
                  onChange={(e) =>
                    setOffsetDirection(e.target.value as 'add' | 'sub')
                  }
                  className="wc-input mt-1 w-full px-3 py-2 text-xs"
                >
                  <option value="add">Add (+)</option>
                  <option value="sub">Subtract (-)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Years', val: offsetYears, set: setOffsetYears },
                { label: 'Months', val: offsetMonths, set: setOffsetMonths },
                { label: 'Weeks', val: offsetWeeks, set: setOffsetWeeks },
                { label: 'Days', val: offsetDays, set: setOffsetDays },
              ].map((field) => (
                <label
                  key={field.label}
                  className="text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {field.label}
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={field.val}
                    onChange={(e) =>
                      field.set(Math.max(0, Number(e.target.value)))
                    }
                    className="wc-input mt-1 w-full px-2.5 py-2 font-mono text-xs"
                  />
                </label>
              ))}
            </div>

            {dateOffsetResult && (
              <div
                className="wc-elevated p-4"
                style={{ borderColor: 'var(--status-success)' }}
              >
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--status-success)' }}
                >
                  Resulting Target Date
                </span>
                <div
                  className="mt-1 text-xl font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {dateOffsetResult.toFormat('EEEE, MMMM d, yyyy')}
                </div>
                <div
                  className="mt-1 font-mono text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  ISO: {dateOffsetResult.toFormat('yyyy-MM-dd')} • Week{' '}
                  {dateOffsetResult.weekNumber}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 5: JET LAG HELPER ==================== */}
      {activeTab === 'jet-lag' && (
        <div className="space-y-6">
          <div className="wc-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Departure City
              <select
                value={originCityId}
                onChange={(e) => setOriginCityId(e.target.value)}
                className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
              >
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.airportCode})
                  </option>
                ))}
              </select>
            </label>

            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Arrival City
              <select
                value={destCityId}
                onChange={(e) => setDestCityId(e.target.value)}
                className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
              >
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.airportCode})
                  </option>
                ))}
              </select>
            </label>

            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Departure Date & Local Time
              <input
                type="datetime-local"
                value={departureLocalIso}
                onChange={(e) => setDepartureLocalIso(e.target.value)}
                className="wc-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
            </label>

            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Flight Duration (Hours)
              <input
                type="number"
                min={0.5}
                max={36}
                step={0.5}
                value={flightDurationHours}
                onChange={(e) =>
                  setFlightDurationHours(Math.max(0.5, Number(e.target.value)))
                }
                className="wc-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              />
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div
              className="wc-card p-5 lg:col-span-2"
              style={{ borderColor: 'var(--accent-primary)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Departure ({jetLagAnalysis.origin.airportCode})
                  </span>
                  <div
                    className="mt-1 text-lg font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {jetLagAnalysis.origin.name}
                  </div>
                  <div
                    className="wc-clock text-sm font-bold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {jetLagAnalysis.safeDep.toFormat(`${timeFmt}, EEE MMM d`)}
                  </div>
                </div>

                <div className="flex flex-col items-center">
                  <span
                    className="rounded px-2.5 py-0.5 font-mono text-[11px]"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {flightDurationHours}h flight
                  </span>
                  <ArrowRight
                    className="my-1 h-5 w-5"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    {jetLagAnalysis.direction}
                  </span>
                </div>

                <div className="text-right">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Local Arrival ({jetLagAnalysis.dest.airportCode})
                  </span>
                  <div
                    className="mt-1 text-lg font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {jetLagAnalysis.dest.name}
                  </div>
                  <div
                    className="wc-clock text-sm font-bold"
                    style={{ color: 'var(--status-success)' }}
                  >
                    {jetLagAnalysis.arrivalDt.toFormat(`${timeFmt}, EEE MMM d`)}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="wc-elevated p-3.5">
                  <div
                    className="flex items-center gap-1.5 text-xs font-bold"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    <Sun className="h-4 w-4" />
                    <span>Light Exposure Strategy</span>
                  </div>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {jetLagAnalysis.offsetDiffHours > 0
                      ? `Traveling eastbound advances your body clock by ${jetLagAnalysis.absShift}h. Seek bright outdoor sunlight during your first morning in ${jetLagAnalysis.dest.name}.`
                      : jetLagAnalysis.offsetDiffHours < 0
                      ? `Traveling westbound delays your body clock by ${jetLagAnalysis.absShift}h. Late-afternoon outdoor daylight in ${jetLagAnalysis.dest.name} helps stay awake until local bedtime.`
                      : 'No time-zone shift detected—maintain your normal daily light and meal routine.'}
                  </p>
                </div>

                <div className="wc-elevated p-3.5">
                  <div
                    className="flex items-center gap-1.5 text-xs font-bold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Moon className="h-4 w-4" />
                    <span>Pre-Flight Sleep Shift</span>
                  </div>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {jetLagAnalysis.absShift === 0
                      ? 'Zero circadian adjustment needed before takeoff.'
                      : `Starting 2–3 days before departure, gently shift bedtime ${
                          jetLagAnalysis.offsetDiffHours > 0
                            ? '45 minutes earlier'
                            : '45 minutes later'
                        } per night. Informational planning only—not medical advice.`}
                  </p>
                </div>
              </div>
            </div>

            <div className="wc-card flex flex-col justify-between p-5">
              <div>
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Body Clock Shift
                </span>
                <div
                  className="wc-clock mt-2 text-3xl font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {jetLagAnalysis.offsetDiffHours >= 0
                    ? `+${jetLagAnalysis.offsetDiffHours}h`
                    : `${jetLagAnalysis.offsetDiffHours}h`}
                </div>
                <p
                  className="mt-1 text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  General adjustment window:{' '}
                  <strong style={{ color: 'var(--status-success)' }}>
                    ~{jetLagAnalysis.recoveryDays}{' '}
                    {jetLagAnalysis.recoveryDays === 1 ? 'day' : 'days'}
                  </strong>
                </p>
              </div>

              <div
                className="wc-elevated mt-4 p-3 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                For multi-trip itineraries and live flight countdowns, visit the
                dedicated <strong>Travel</strong> workspace in the sidebar.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FULLSCREEN OVERLAY MODAL ==================== */}
      {fsOverlayOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center"
          style={{
            backgroundColor: 'var(--bg-app)',
            color: 'var(--text-primary)',
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen World Clock"
        >
          <button
            onClick={exitFullscreenClock}
            className="wc-btn-secondary fixed right-6 top-6 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Minimize2 className="h-4 w-4" />
            Exit Fullscreen (ESC)
          </button>

          <div
            className="text-base font-bold uppercase tracking-widest sm:text-lg"
            style={{ color: 'var(--accent-primary)' }}
          >
            {countryCodeToFlag(fsCity.countryCode)} {fsCity.name},{' '}
            {fsCity.country}
          </div>

          {fsShowAnalog && (
            <div className="my-6">
              <AnalogClock
                now={now}
                iana={fsCity.iana}
                isDaytime={fsSolarPhase === 'day'}
                size={180}
              />
            </div>
          )}

          <div className="wc-clock mt-4 text-6xl font-extrabold tracking-tight sm:text-8xl md:text-9xl">
            {formatCityTime(now, fsCity.iana, settings.use24Hour, true)}
          </div>

          <div
            className="mt-4 text-base font-medium sm:text-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            {formatCityDate(now, fsCity.iana)} • {fsCity.iana} (
            {getUtcOffsetString(now, fsCity.iana)})
          </div>
        </div>
      )}
    </div>
  );
};