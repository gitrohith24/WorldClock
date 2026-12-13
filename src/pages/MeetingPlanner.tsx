import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  CalendarPlus,
  Share2,
  Check,
  Plus,
  Trash2,
  Sparkles,
  Copy,
  Users,
  Bookmark,
  FileText,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City, SavedMeetingPlan } from '../types';
import { useSettings } from '../context/SettingsContext';
import {
  generateIcsContent,
  getUtcOffsetString,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

const SAVED_MEETINGS_KEY = 'worldclock_saved_meetings_v1';

export const MeetingPlanner: React.FC = () => {
  const { settings, allCities, findCityById } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const initialCities = useMemo(() => {
    const paramCities = searchParams.get('cities');
    if (paramCities) {
      const parsed = paramCities
        .split(',')
        .map((id) => id.trim())
        .filter((id) => Boolean(findCityById(id)));
      if (parsed.length >= 2) return parsed;
    }
    return Array.from(
      new Set([homeCity.id, 'london', 'new-york', 'singapore'])
    );
  }, [searchParams, findCityById, homeCity.id]);

  const [participantIds, setParticipantIds] = useState<string[]>(initialCities);
  const [meetingTitle, setMeetingTitle] = useState<string>(
    () => searchParams.get('title') ?? 'Global Team Sync'
  );
  const [meetingNotes, setMeetingNotes] = useState<string>('');
  const [meetingDate, setMeetingDate] = useState<string>(
    () =>
      searchParams.get('date') ??
      DateTime.now().setZone(homeCity.iana).plus({ days: 1 }).toFormat('yyyy-MM-dd')
  );
  const [selectedHour, setSelectedHour] = useState<number>(() => {
    const h = Number(searchParams.get('hour'));
    return !Number.isNaN(h) && h >= 0 && h <= 23 ? h : 14;
  });
  const [durationMinutes, setDurationMinutes] = useState<number>(() => {
    const d = Number(searchParams.get('dur'));
    return [30, 45, 60, 90, 120].includes(d) ? d : 60;
  });

  const [savedPlans, setSavedPlans] = useState<SavedMeetingPlan[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_MEETINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  const [cityToAdd, setCityToAdd] = useState<string>('');
  const [copiedState, setCopiedState] = useState<
    'link' | 'invite' | 'saved' | null
  >(null);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_MEETINGS_KEY, JSON.stringify(savedPlans));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPlans]);

  const participants = useMemo(
    () =>
      participantIds
        .map((id) => findCityById(id))
        .filter((c): c is City => Boolean(c)),
    [participantIds, findCityById]
  );

  const baseAnchorCity = participants[0] ?? homeCity;

  const dayStartInAnchor = useMemo(() => {
    const parsed = DateTime.fromISO(meetingDate, { zone: baseAnchorCity.iana });
    return parsed.isValid
      ? parsed.startOf('day')
      : DateTime.now().setZone(baseAnchorCity.iana).startOf('day');
  }, [meetingDate, baseAnchorCity.iana]);

  const getSlotStatus = (localHour: number): 'work' | 'stretch' | 'night' => {
    if (
      localHour >= settings.workStartHour &&
      localHour < settings.workEndHour
    ) {
      return 'work';
    }
    if (
      (localHour >= 7 && localHour < settings.workStartHour) ||
      (localHour >= settings.workEndHour && localHour <= 21)
    ) {
      return 'stretch';
    }
    return 'night';
  };

  // Compute all 24 hour columns, penalize weekends & quiet periods, and generate clear explanations
  const hourlyMatrix = useMemo(() => {
    return Array.from({ length: 24 }).map((_, anchorHour) => {
      const slotInstant = dayStartInAnchor.plus({ hours: anchorHour });
      let score = 0;
      let workCount = 0;
      let stretchCount = 0;
      let nightCount = 0;
      let weekendCount = 0;

      const cells = participants.map((city) => {
        const localDt = slotInstant.setZone(city.iana);
        const isWeekend = localDt.weekday >= 6;
        const status = getSlotStatus(localDt.hour);

        if (isWeekend) weekendCount += 1;

        if (status === 'work') {
          workCount += 1;
          score += isWeekend ? 1 : 3;
        } else if (status === 'stretch') {
          stretchCount += 1;
          score += isWeekend ? 0.5 : 1.5;
        } else {
          nightCount += 1;
        }

        return {
          city,
          localDt,
          status,
          isWeekend,
        };
      });

      const reasons: string[] = [];
      if (workCount === participants.length) {
        reasons.push(`All ${participants.length} cities in core work hours`);
      } else {
        reasons.push(`${workCount}/${participants.length} in core work hours`);
      }
      if (stretchCount > 0) {
        reasons.push(`${stretchCount} in early/late stretch`);
      }
      if (nightCount === 0) {
        reasons.push('avoids quiet night hours');
      } else {
        reasons.push(`${nightCount} in night/quiet hours`);
      }
      if (weekendCount > 0) {
        reasons.push(`falls on weekend for ${weekendCount} location(s)`);
      }

      return {
        anchorHour,
        slotInstant,
        score,
        maxScore: participants.length * 3,
        workCount,
        nightCount,
        weekendCount,
        explanation: reasons.join(' • '),
        cells,
      };
    });
  }, [
    dayStartInAnchor,
    participants,
    settings.workStartHour,
    settings.workEndHour,
  ]);

  const topRecommendedHours = useMemo(() => {
    return [...hourlyMatrix]
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.nightCount - b.nightCount ||
          a.anchorHour - b.anchorHour
      )
      .slice(0, 3);
  }, [hourlyMatrix]);

  const activeSlot = hourlyMatrix[selectedHour] ?? hourlyMatrix[14];

  const handleAddParticipant = () => {
    if (!cityToAdd || participantIds.includes(cityToAdd)) return;
    setParticipantIds((prev) => [...prev, cityToAdd]);
    setCityToAdd('');
  };

  const handleRemoveParticipant = (id: string) => {
    if (participantIds.length <= 2) return;
    setParticipantIds((prev) => prev.filter((item) => item !== id));
  };

  const handleSavePlan = () => {
    const newPlan: SavedMeetingPlan = {
      id: `plan-${Date.now().toString(36)}`,
      title: meetingTitle.trim() || 'Untitled Meeting',
      participantCityIds: participantIds,
      dateIso: meetingDate,
      anchorHour: selectedHour,
      durationMinutes,
      notes: meetingNotes.trim() || undefined,
      createdAt: DateTime.now().toISO() ?? '',
    };
    setSavedPlans((prev) => [newPlan, ...prev]);
    setCopiedState('saved');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleLoadPlan = (plan: SavedMeetingPlan) => {
    const validIds = plan.participantCityIds.filter((id) =>
      Boolean(findCityById(id))
    );
    if (validIds.length >= 2) setParticipantIds(validIds);
    setMeetingTitle(plan.title);
    setMeetingDate(plan.dateIso);
    setSelectedHour(plan.anchorHour);
    setDurationMinutes(plan.durationMinutes);
    setMeetingNotes(plan.notes ?? '');
  };

  const handleCopyShareLink = () => {
    const params = new URLSearchParams({
      cities: participantIds.join(','),
      date: meetingDate,
      hour: String(selectedHour),
      dur: String(durationMinutes),
      title: meetingTitle,
    });
    setSearchParams(params);
    const shareUrl = `${window.location.origin}/planner?${params.toString()}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedState('link');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const buildInviteSummaryText = () => {
    const fmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';
    const lines = activeSlot.cells.map(({ city, localDt }) => {
      const endLocal = localDt.plus({ minutes: durationMinutes });
      return `• ${city.name} (${getUtcOffsetString(
        localDt,
        city.iana
      )}): ${localDt.toFormat(fmt)} – ${endLocal.toFormat(
        fmt
      )} (${localDt.toFormat('EEE, MMM d')})`;
    });
    const noteLine = meetingNotes.trim()
      ? `\n\nNotes: ${meetingNotes.trim()}`
      : '';
    return `${meetingTitle} (${durationMinutes} min)\n\n${lines.join(
      '\n'
    )}${noteLine}`;
  };

  const handleCopyInviteText = () => {
    navigator.clipboard.writeText(buildInviteSummaryText());
    setCopiedState('invite');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleDownloadIcs = () => {
    const icsData = generateIcsContent({
      title: meetingTitle || 'Global Meeting',
      description: buildInviteSummaryText(),
      startUtc: activeSlot.slotInstant.toUTC(),
      durationMinutes,
    });

    const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${
      meetingTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'meeting'
    }.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const availableCities = useMemo(
    () => allCities.filter((c) => !participantIds.includes(c.id)),
    [allCities, participantIds]
  );

  const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

  return (
    <div className="space-y-6">
      {/* Header & Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Meeting Planner
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Rank fair overlap windows respecting work hours and weekends, save
            reusable plans, or export .ics invites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSavePlan}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copiedState === 'saved' ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Plan Saved!
              </>
            ) : (
              <>
                <Bookmark
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                Save Plan
              </>
            )}
          </button>

          <button
            onClick={handleCopyShareLink}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copiedState === 'link' ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Link Copied!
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
            onClick={handleDownloadIcs}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <CalendarPlus className="h-4 w-4" />
            Download .ics Invite
          </button>
        </div>
      </div>

      {/* Meeting Configuration Card */}
      <div className="wc-card grid gap-4 p-5 lg:grid-cols-4">
        <div>
          <label
            className="block text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Meeting Title
          </label>
          <input
            type="text"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            placeholder="e.g., Sprint Planning"
            className="wc-input mt-1.5 w-full px-3.5 py-2 text-xs"
          />
        </div>

        <div>
          <label
            className="block text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Date ({baseAnchorCity.name})
          </label>
          <input
            type="date"
            value={meetingDate}
            onChange={(e) => setMeetingDate(e.target.value)}
            className="wc-input mt-1.5 w-full px-3.5 py-2 font-mono text-xs"
          />
        </div>

        <div>
          <label
            className="block text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Duration
          </label>
          <select
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="wc-input mt-1.5 w-full px-3.5 py-2 text-xs"
          >
            <option value={30}>30 minutes</option>
            <option value={45}>45 minutes</option>
            <option value={60}>1 hour (60 min)</option>
            <option value={90}>1.5 hours (90 min)</option>
            <option value={120}>2 hours (120 min)</option>
          </select>
        </div>

        <div>
          <label
            className="block text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Agenda Notes (Included in .ics)
          </label>
          <input
            type="text"
            value={meetingNotes}
            onChange={(e) => setMeetingNotes(e.target.value)}
            placeholder="Optional call link or agenda..."
            className="wc-input mt-1.5 w-full px-3.5 py-2 text-xs"
          />
        </div>
      </div>

      {/* Top Ranked Slots with Transparent Explanations */}
      <section className="wc-card p-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
          <Sparkles
            className="h-4 w-4"
            style={{ color: 'var(--status-warning)' }}
          />
          <span style={{ color: 'var(--text-primary)' }}>
            Top Ranked Meeting Slots ({baseAnchorCity.name} Time)
          </span>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {topRecommendedHours.map((slot, rankIdx) => {
            const isSelected = slot.anchorHour === selectedHour;
            const matchPct = Math.round((slot.score / slot.maxScore) * 100);
            return (
              <button
                key={slot.anchorHour}
                onClick={() => setSelectedHour(slot.anchorHour)}
                className="rounded-xl p-3.5 text-left transition-all"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--accent-soft)'
                    : 'var(--bg-elevated)',
                  border: isSelected
                    ? '1px solid var(--accent-primary)'
                    : '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="wc-clock text-base font-extrabold"
                    style={{
                      color: isSelected
                        ? 'var(--accent-primary)'
                        : 'var(--text-primary)',
                    }}
                  >
                    #{rankIdx + 1} • {slot.slotInstant.toFormat(timeFmt)}
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[10px] font-bold"
                    style={{
                      backgroundColor: 'var(--status-success-soft)',
                      color: 'var(--status-success)',
                    }}
                  >
                    {matchPct}% fit
                  </span>
                </div>
                <p
                  className="mt-1.5 text-[11px] leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {slot.explanation}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Add Participant Bar + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={cityToAdd}
            onChange={(e) => setCityToAdd(e.target.value)}
            className="wc-input px-3 py-2 text-xs"
          >
            <option value="">+ Add participant city...</option>
            {availableCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country}
              </option>
            ))}
          </select>
          <button
            onClick={handleAddParticipant}
            disabled={!cityToAdd}
            className="wc-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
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
            Quiet / Night
          </span>
        </div>
      </div>

      {/* Interactive 24-Hour Matrix Table */}
      <div className="wc-card overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <th
                className="sticky left-0 z-10 min-w-[180px] px-4 py-3 font-semibold"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="flex items-center gap-1.5">
                  <Users
                    className="h-3.5 w-3.5"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  <span>Participant City</span>
                </div>
              </th>
              {hourlyMatrix.map((col) => {
                const isSelected = col.anchorHour === selectedHour;
                return (
                  <th
                    key={col.anchorHour}
                    onClick={() => setSelectedHour(col.anchorHour)}
                    className="cursor-pointer px-1.5 py-2.5 text-center font-mono text-[11px] transition-colors"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--accent-primary)'
                        : 'transparent',
                      color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {col.anchorHour.toString().padStart(2, '0')}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {participants.map((city, rowIdx) => (
              <tr
                key={city.id}
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <td
                  className="sticky left-0 z-10 px-4 py-3"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderRight: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className="truncate font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {countryCodeToFlag(city.countryCode)} {city.name}
                      </div>
                      <div
                        className="font-mono text-[10px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {getUtcOffsetString(dayStartInAnchor, city.iana)}
                      </div>
                    </div>
                    {participants.length > 2 && rowIdx > 0 && (
                      <button
                        onClick={() => handleRemoveParticipant(city.id)}
                        title="Remove participant"
                        aria-label={`Remove ${city.name}`}
                        className="rounded p-1"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>

                {hourlyMatrix.map((col) => {
                  const cell = col.cells[rowIdx];
                  const isSelected = col.anchorHour === selectedHour;

                  const bg =
                    cell.status === 'work'
                      ? 'var(--status-success-soft)'
                      : cell.status === 'stretch'
                      ? 'var(--status-warning-soft)'
                      : 'var(--bg-elevated)';

                  const fg =
                    cell.status === 'work'
                      ? 'var(--status-success)'
                      : cell.status === 'stretch'
                      ? 'var(--status-warning)'
                      : 'var(--text-muted)';

                  return (
                    <td
                      key={col.anchorHour}
                      onClick={() => setSelectedHour(col.anchorHour)}
                      className="cursor-pointer p-1 text-center"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--accent-soft)'
                          : 'transparent',
                      }}
                    >
                      <div
                        className="rounded-md py-1.5 font-mono text-[11px] font-semibold"
                        style={{
                          backgroundColor: bg,
                          color: fg,
                          border: isSelected
                            ? '1.5px solid var(--accent-primary)'
                            : '1px solid var(--border-subtle)',
                        }}
                      >
                        {cell.localDt.hour.toString().padStart(2, '0')}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Selected Time Slot Summary Card */}
      <div
        className="wc-card p-5"
        style={{ borderColor: 'var(--status-success)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--status-success)' }}
            >
              Selected Window • {durationMinutes} Minutes •{' '}
              {activeSlot.explanation}
            </span>
            <h2
              className="mt-0.5 text-lg font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              {meetingTitle}
            </h2>
          </div>

          <button
            onClick={handleCopyInviteText}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {copiedState === 'invite' ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Copied Schedule!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Invite Text
              </>
            )}
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {activeSlot.cells.map(({ city, localDt, status, isWeekend }) => {
            const endDt = localDt.plus({ minutes: durationMinutes });
            return (
              <div key={city.id} className="wc-elevated p-3.5">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="truncate text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {countryCodeToFlag(city.countryCode)} {city.name}
                  </span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor:
                        status === 'work'
                          ? 'var(--status-success-soft)'
                          : status === 'stretch'
                          ? 'var(--status-warning-soft)'
                          : 'var(--bg-surface)',
                      color:
                        status === 'work'
                          ? 'var(--status-success)'
                          : status === 'stretch'
                          ? 'var(--status-warning)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {status === 'work'
                      ? 'Work'
                      : status === 'stretch'
                      ? 'Off-Peak'
                      : 'Quiet'}
                  </span>
                </div>
                <div
                  className="wc-clock mt-1.5 text-sm font-bold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {localDt.toFormat(timeFmt)} – {endDt.toFormat(timeFmt)}
                </div>
                <div
                  className="mt-0.5 flex items-center justify-between text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{localDt.toFormat('EEE, MMM d, yyyy')}</span>
                  {isWeekend && (
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--status-warning)' }}
                    >
                      Weekend
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Saved Meeting Plans History */}
      {savedPlans.length > 0 && (
        <section className="wc-card p-5">
          <div className="flex items-center gap-2">
            <FileText
              className="h-4 w-4"
              style={{ color: 'var(--accent-primary)' }}
            />
            <h3
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Saved Meeting Plans ({savedPlans.length})
            </h3>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedPlans.map((plan) => (
              <div
                key={plan.id}
                className="wc-elevated flex flex-col justify-between gap-3 p-3.5"
              >
                <div>
                  <div
                    className="text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {plan.title}
                  </div>
                  <div
                    className="mt-0.5 font-mono text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {plan.dateIso} • {plan.anchorHour.toString().padStart(2, '0')}
                    :00 ({plan.durationMinutes}m)
                  </div>
                  <div
                    className="mt-1 text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {plan.participantCityIds.length} cities
                    {plan.notes ? ` • ${plan.notes}` : ''}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleLoadPlan(plan)}
                    className="wc-btn-primary px-3 py-1.5 text-[11px]"
                  >
                    Load Plan
                  </button>
                  <button
                    onClick={() =>
                      setSavedPlans((prev) =>
                        prev.filter((p) => p.id !== plan.id)
                      )
                    }
                    aria-label={`Delete ${plan.title}`}
                    className="wc-btn-secondary p-1.5"
                    style={{ color: 'var(--status-warning)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};