import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Plus,
  Trash2,
  Sparkles,
  CalendarRange,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  Coffee,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City, TeamMember } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { formatCityTime, getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

const TEAM_STORAGE_KEY = 'worldclock_team_v1';

const DEFAULT_TEAM: TeamMember[] = [
  {
    id: 'tm-1',
    name: 'Aarav Nair',
    role: 'Engineering Lead',
    cityId: 'bengaluru',
    workStartHour: 10,
    workEndHour: 18,
    workDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'tm-2',
    name: 'Clara Bennett',
    role: 'Product Designer',
    cityId: 'london',
    workStartHour: 9,
    workEndHour: 17,
    workDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'tm-3',
    name: 'Marcus Chen',
    role: 'Backend Architect',
    cityId: 'new-york',
    workStartHour: 9,
    workEndHour: 17,
    workDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'tm-4',
    name: 'Yuki Sato',
    role: 'Frontend Engineer',
    cityId: 'tokyo',
    workStartHour: 9,
    workEndHour: 18,
    workDays: [1, 2, 3, 4, 5],
  },
];

const WEEKDAY_OPTIONS = [
  { day: 1, short: 'Mon' },
  { day: 2, short: 'Tue' },
  { day: 3, short: 'Wed' },
  { day: 4, short: 'Thu' },
  { day: 5, short: 'Fri' },
  { day: 6, short: 'Sat' },
  { day: 7, short: 'Sun' },
];

export const TeamDashboard: React.FC = () => {
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [members, setMembers] = useState<TeamMember[]>(() => {
    try {
      const saved = localStorage.getItem(TEAM_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback to default sample team
    }
    return DEFAULT_TEAM;
  });

  // Add Member Form
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [cityId, setCityId] = useState<string>(homeCity.id);
  const [workStartHour, setWorkStartHour] = useState<number>(9);
  const [workEndHour, setWorkEndHour] = useState<number>(17);
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(members));
    } catch {
      // Ignore storage quota issues
    }
  }, [members]);

  const resolvedMembers = useMemo(() => {
    return members.map((member) => {
      const city: City = findCityById(member.cityId) ?? CITIES[0];
      const localDt = now.setZone(city.iana);
      const isWorkDay = member.workDays.includes(localDt.weekday);
      const isWorkingNow =
        isWorkDay &&
        localDt.hour >= member.workStartHour &&
        localDt.hour < member.workEndHour;

      let status: 'working' | 'outside' | 'off-day' = 'outside';
      if (!isWorkDay) status = 'off-day';
      else if (isWorkingNow) status = 'working';

      return {
        member,
        city,
        localDt,
        status,
      };
    });
  }, [members, findCityById, now]);

  const workingCount = useMemo(
    () => resolvedMembers.filter((m) => m.status === 'working').length,
    [resolvedMembers]
  );

  // Build 24-hour availability heatmap anchored to Home City's current day
  const homeDayStart = useMemo(
    () => now.setZone(homeCity.iana).startOf('day'),
    [now, homeCity.iana]
  );

  const heatmapHours = useMemo(() => {
    return Array.from({ length: 24 }).map((_, homeHour) => {
      const slotInstant = homeDayStart.plus({ hours: homeHour });
      const activeMembers: string[] = [];

      resolvedMembers.forEach(({ member, city }) => {
        const local = slotInstant.setZone(city.iana);
        if (
          member.workDays.includes(local.weekday) &&
          local.hour >= member.workStartHour &&
          local.hour < member.workEndHour
        ) {
          activeMembers.push(member.name);
        }
      });

      const ratio =
        resolvedMembers.length > 0
          ? activeMembers.length / resolvedMembers.length
          : 0;

      return {
        homeHour,
        slotInstant,
        activeCount: activeMembers.length,
        activeMembers,
        ratio,
      };
    });
  }, [homeDayStart, resolvedMembers]);

  const peakOverlapHours = useMemo(() => {
    if (resolvedMembers.length === 0) return [];
    const maxCount = Math.max(...heatmapHours.map((h) => h.activeCount));
    if (maxCount === 0) return [];
    return heatmapHours.filter((h) => h.activeCount === maxCount);
  }, [heatmapHours, resolvedMembers.length]);

  const uniqueTeamCityIds = useMemo(
    () => Array.from(new Set(resolvedMembers.map((m) => m.city.id))),
    [resolvedMembers]
  );

  const toggleWorkDay = (dayNum: number) => {
    setWorkDays((prev) =>
      prev.includes(dayNum)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayNum)
          : prev
        : [...prev, dayNum].sort((a, b) => a - b)
    );
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const safeEnd = Math.max(workStartHour + 1, workEndHour);

    const newMember: TeamMember = {
      id: `tm-${Date.now().toString(36)}`,
      name: name.trim(),
      role: role.trim() || 'Team Member',
      cityId,
      workStartHour,
      workEndHour: safeEnd,
      workDays,
    };

    setMembers((prev) => [...prev, newMember]);
    setName('');
    setRole('');
    setFormOpen(false);
  };

  const handleRemoveMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const handleCopyTeamSnapshot = () => {
    const lines = resolvedMembers.map(({ member, city, status }) => {
      const time = formatCityTime(now, city.iana, settings.use24Hour, false);
      const label =
        status === 'working'
          ? 'In scheduled work hours'
          : status === 'off-day'
          ? 'Scheduled day off'
          : 'Outside work hours';
      return `• ${member.name} (${member.role}) — ${city.name}: ${time} [${label}]`;
    });

    const overlapNote =
      peakOverlapHours.length > 0
        ? `\nPeak Overlap (${homeCity.name} time): ${peakOverlapHours
            .map((h) => `${h.homeHour.toString().padStart(2, '0')}:00`)
            .join(', ')}`
        : '';

    navigator.clipboard.writeText(
      `Team Schedule Snapshot:\n${lines.join('\n')}${overlapNote}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const currentHomeHour = now.setZone(homeCity.iana).hour;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Team Dashboard
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Track teammate time zones, scheduled work hours, and 24-hour team
            overlap windows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopyTeamSnapshot}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copied ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Snapshot Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Snapshot
              </>
            )}
          </button>

          {uniqueTeamCityIds.length >= 2 && (
            <Link
              to={`/planner?cities=${uniqueTeamCityIds.join(',')}&title=Team%20Sync`}
              className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <CalendarRange
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-primary)' }}
              />
              Plan Team Meeting
            </Link>
          )}

          <button
            onClick={() => setFormOpen((prev) => !prev)}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            Add Member
          </button>
        </div>
      </div>

      {/* Privacy Transparency Notice */}
      <div
        className="wc-elevated flex items-center gap-2.5 px-4 py-2.5 text-xs"
        style={{ color: 'var(--text-secondary)' }}
      >
        <ShieldCheck
          className="h-4 w-4 shrink-0"
          style={{ color: 'var(--status-success)' }}
        />
        <span>
          <strong>Schedule-based status only:</strong> Availability indicators
          are calculated purely from configured working hours and days stored
          locally on your device—no live activity tracking or surveillance.
        </span>
      </div>

      {/* Add Team Member Form */}
      {formOpen && (
        <form
          onSubmit={handleAddMember}
          className="wc-card space-y-4 p-5"
          style={{ borderColor: 'var(--accent-primary)' }}
        >
          <h2
            className="text-base font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Add Team Member
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Full Name *
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Priya Sharma"
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Role / Team
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g., Design Systems"
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Location / Time Zone
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              >
                {allCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country} ({getUtcOffsetString(now, c.iana)})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Work Start
                <select
                  value={workStartHour}
                  onChange={(e) => setWorkStartHour(Number(e.target.value))}
                  className="wc-input mt-1 w-full px-2 py-2 font-mono text-xs"
                >
                  {Array.from({ length: 16 }).map((_, i) => {
                    const h = i + 5;
                    return (
                      <option key={h} value={h}>
                        {h.toString().padStart(2, '0')}:00
                      </option>
                    );
                  })}
                </select>
              </label>

              <label
                className="text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Work End
                <select
                  value={workEndHour}
                  onChange={(e) => setWorkEndHour(Number(e.target.value))}
                  className="wc-input mt-1 w-full px-2 py-2 font-mono text-xs"
                >
                  {Array.from({ length: 14 }).map((_, i) => {
                    const h = i + 10;
                    return (
                      <option key={h} value={h}>
                        {h.toString().padStart(2, '0')}:00
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
          </div>

          <div>
            <span
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Working Days
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {WEEKDAY_OPTIONS.map((opt) => {
                const active = workDays.includes(opt.day);
                return (
                  <button
                    key={opt.day}
                    type="button"
                    onClick={() => toggleWorkDay(opt.day)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-primary)'
                        : 'var(--bg-elevated)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="wc-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="wc-btn-primary px-5 py-2 text-xs">
              Save Member
            </button>
          </div>
        </form>
      )}

      {/* Top KPI Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="wc-card p-4">
          <div
            className="flex items-center gap-2 text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Users
              className="h-4 w-4"
              style={{ color: 'var(--accent-primary)' }}
            />
            <span>Scheduled Active Now</span>
          </div>
          <div
            className="wc-clock mt-2 text-2xl font-extrabold"
            style={{ color: 'var(--status-success)' }}
          >
            {workingCount} / {resolvedMembers.length}
          </div>
          <p
            className="mt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Across {uniqueTeamCityIds.length} distinct cities
          </p>
        </div>

        <div className="wc-card p-4">
          <div
            className="flex items-center gap-2 text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Sparkles
              className="h-4 w-4"
              style={{ color: 'var(--status-warning)' }}
            />
            <span>Peak Collaboration Window</span>
          </div>
          <div
            className="wc-clock mt-2 text-lg font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            {peakOverlapHours.length > 0
              ? `${peakOverlapHours[0].homeHour
                  .toString()
                  .padStart(2, '0')}:00 – ${(
                  (peakOverlapHours[peakOverlapHours.length - 1].homeHour + 1) %
                  24
                )
                  .toString()
                  .padStart(2, '0')}:00`
              : 'No overlap today'}
          </div>
          <p
            className="mt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            In {homeCity.name} time ({peakOverlapHours[0]?.activeCount ?? 0}{' '}
            members overlapping)
          </p>
        </div>

        <div className="wc-card p-4">
          <div
            className="flex items-center gap-2 text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Coffee
              className="h-4 w-4"
              style={{ color: 'var(--accent-secondary)' }}
            />
            <span>Focus-Time Coverage</span>
          </div>
          <div
            className="wc-clock mt-2 text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            {heatmapHours.filter((h) => h.activeCount > 0).length} hrs / 24h
          </div>
          <p
            className="mt-0.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Hours per day with at least one teammate on schedule
          </p>
        </div>
      </section>

      {/* 24-Hour Working-Hours Heatmap */}
      <section className="wc-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              24-Hour Team Availability Heatmap ({homeCity.name} Time)
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Darker mint cells indicate more teammates within their configured
              working hours. Current hour is outlined in electric blue.
            </p>
          </div>
          <div
            className="flex items-center gap-3 text-[11px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>Low</span>
            <div className="flex gap-1">
              {[0.12, 0.35, 0.65, 1].map((opacity) => (
                <span
                  key={opacity}
                  className="h-3 w-4 rounded"
                  style={{
                    backgroundColor: 'var(--status-success)',
                    opacity,
                  }}
                />
              ))}
            </div>
            <span>Full Team</span>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div className="grid min-w-[740px] grid-cols-24 gap-1.5">
            {heatmapHours.map((slot) => {
              const isNow = slot.homeHour === currentHomeHour;
              const bgOpacity =
                slot.activeCount === 0
                  ? 0
                  : Math.max(0.22, slot.ratio * 0.95);

              return (
                <div
                  key={slot.homeHour}
                  title={`${slot.homeHour
                    .toString()
                    .padStart(2, '0')}:00 ${homeCity.name} — ${
                    slot.activeCount
                  }/${resolvedMembers.length} working${
                    slot.activeMembers.length > 0
                      ? ` (${slot.activeMembers.join(', ')})`
                      : ''
                  }`}
                  className="flex flex-col items-center rounded-lg p-1.5 text-center"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: isNow
                      ? '2px solid var(--accent-primary)'
                      : '1px solid var(--border-subtle)',
                  }}
                >
                  <span
                    className="font-mono text-[10px]"
                    style={{
                      color: isNow
                        ? 'var(--accent-primary)'
                        : 'var(--text-muted)',
                      fontWeight: isNow ? 800 : 500,
                    }}
                  >
                    {slot.homeHour.toString().padStart(2, '0')}
                  </span>

                  <div
                    className="mt-1.5 flex h-9 w-full items-center justify-center rounded-md font-mono text-xs font-bold"
                    style={{
                      backgroundColor:
                        slot.activeCount > 0
                          ? `color-mix(in srgb, var(--status-success) ${Math.round(
                              bgOpacity * 100
                            )}%, transparent)`
                          : 'var(--bg-surface)',
                      color:
                        slot.ratio >= 0.65
                          ? '#0b141a'
                          : slot.activeCount > 0
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {slot.activeCount}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Team Members Roster Grid */}
      {resolvedMembers.length === 0 ? (
        <div className="wc-card p-10 text-center">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Your team roster is empty. Click <strong>Add Member</strong> above
            to add teammates and generate your overlap heatmap.
          </p>
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {resolvedMembers.map(({ member, city, localDt, status }) => {
            const statusText =
              status === 'working'
                ? 'In Work Hours'
                : status === 'off-day'
                ? 'Scheduled Off Day'
                : 'Outside Work Hours';

            return (
              <article
                key={member.id}
                className="wc-card flex flex-col justify-between gap-4 p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className="truncate text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {member.name}
                      </h3>
                      <span
                        className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor:
                            status === 'working'
                              ? 'var(--status-success-soft)'
                              : status === 'off-day'
                              ? 'var(--bg-elevated)'
                              : 'var(--status-warning-soft)',
                          color:
                            status === 'working'
                              ? 'var(--status-success)'
                              : status === 'off-day'
                              ? 'var(--text-muted)'
                              : 'var(--status-warning)',
                        }}
                      >
                        {statusText}
                      </span>
                    </div>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {member.role} • {countryCodeToFlag(city.countryCode)}{' '}
                      {city.name}, {city.country}
                    </p>
                  </div>

                  <button
                    onClick={() => handleRemoveMember(member.id)}
                    aria-label={`Remove ${member.name}`}
                    className="wc-btn-secondary p-1.5"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="wc-elevated flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div>
                    <div
                      className="wc-clock flex items-center gap-1.5 text-xl font-extrabold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Clock
                        className="h-4 w-4"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      {formatCityTime(
                        now,
                        city.iana,
                        settings.use24Hour,
                        false
                      )}
                    </div>
                    <div
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {localDt.toFormat('EEE, MMM d')} •{' '}
                      {getUtcOffsetString(now, city.iana)}
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className="font-mono text-xs font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {member.workStartHour.toString().padStart(2, '0')}:00 –{' '}
                      {member.workEndHour.toString().padStart(2, '0')}:00
                    </div>
                    <div
                      className="mt-0.5 text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {member.workDays
                        .map(
                          (d) =>
                            WEEKDAY_OPTIONS.find((w) => w.day === d)?.short ??
                            ''
                        )
                        .join(', ')}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};