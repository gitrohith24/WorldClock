import React, { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Globe,
  Search,
  Sparkles,
  Info,
  Moon,
  Plus,
  Trash2,
  Bookmark,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import {
  ASTRONOMICAL_SEASONS,
  ECLIPSES_CATALOG,
  getMoonPhaseEmoji,
  getMoonPhaseName,
} from '../data/astronomy';
import { useSettings } from '../context/SettingsContext';
import { useLiveTime } from '../hooks/useLiveTime';
import { generateIcsContent, getDayRelationLabel } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface HolidayItem {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  types: string[];
}

interface PersonalCalendarEvent {
  id: string;
  dateIso: string;
  title: string;
  kind: 'Event' | 'Birthday' | 'Reminder';
}

const PERSONAL_EVENTS_KEY = 'worldclock_calendar_events_v1';

const FALLBACK_HOLIDAYS: Record<string, (year: number) => HolidayItem[]> = {
  IN: (year) => [
    { date: `${year}-01-26`, localName: 'गणतंत्र दिवस', name: 'Republic Day', countryCode: 'IN', types: ['Public', 'National'] },
    { date: `${year}-05-01`, localName: 'मई दिवस', name: 'Labour Day / Maharashtra Day', countryCode: 'IN', types: ['Public'] },
    { date: `${year}-08-15`, localName: 'स्वतंत्रता दिवस', name: 'Independence Day', countryCode: 'IN', types: ['Public', 'National'] },
    { date: `${year}-10-02`, localName: 'गांधी जयंती', name: 'Gandhi Jayanti', countryCode: 'IN', types: ['Public', 'National'] },
    { date: `${year}-12-25`, localName: 'क्रिसमस', name: 'Christmas Day', countryCode: 'IN', types: ['Public'] },
  ],
  AE: (year) => [
    { date: `${year}-01-01`, localName: 'رأس السنة الميلادية', name: "New Year's Day", countryCode: 'AE', types: ['Public'] },
    { date: `${year}-12-02`, localName: 'اليوم الوطني', name: 'UAE National Day', countryCode: 'AE', types: ['Public', 'National'] },
    { date: `${year}-12-03`, localName: 'عطلة اليوم الوطني', name: 'UAE National Day Holiday', countryCode: 'AE', types: ['Public'] },
  ],
  SA: (year) => [
    { date: `${year}-02-22`, localName: 'يوم التأسيس', name: 'Saudi Founding Day', countryCode: 'SA', types: ['Public', 'National'] },
    { date: `${year}-09-23`, localName: 'اليوم الوطني', name: 'Saudi National Day', countryCode: 'SA', types: ['Public', 'National'] },
  ],
};

export const GlobalCalendar: React.FC = () => {
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];
  const homeNow = now.setZone(homeCity.iana);

  const countryOptions = useMemo(() => {
    const map = new Map<string, string>();
    allCities.forEach((c) => {
      if (!map.has(c.countryCode)) {
        map.set(c.countryCode, c.country);
      }
    });
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allCities]);

  const [countryCode, setCountryCode] = useState<string>(homeCity.countryCode);
  const [year, setYear] = useState<number>(homeNow.year);
  const [month, setMonth] = useState<number>(homeNow.month);
  const [selectedDayIso, setSelectedDayIso] = useState<string>(() =>
    homeNow.toFormat('yyyy-MM-dd')
  );
  const [showAstronomyLayer, setShowAstronomyLayer] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<'all' | 'upcoming'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Personal Events & Birthdays (localStorage)
  const [personalEvents, setPersonalEvents] = useState<PersonalCalendarEvent[]>(
    () => {
      try {
        const raw = localStorage.getItem(PERSONAL_EVENTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Ignore storage errors
      }
      return [];
    }
  );
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventKind, setNewEventKind] =
    useState<PersonalCalendarEvent['kind']>('Event');

  useEffect(() => {
    try {
      localStorage.setItem(PERSONAL_EVENTS_KEY, JSON.stringify(personalEvents));
    } catch {
      // Ignore quota errors
    }
  }, [personalEvents]);

  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [holidaySource, setHolidaySource] = useState<string>(
    'Nager.Date Public Holiday API'
  );
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`)
      .then((res) => {
        if (!res.ok) throw new Error('Country not in Nager.Date');
        return res.json();
      })
      .then((data: HolidayItem[]) => {
        if (cancelled) return;
        if (Array.isArray(data) && data.length > 0) {
          setHolidays(data);
          setHolidaySource('Nager.Date Public Holiday API');
        } else {
          const fallbackFn = FALLBACK_HOLIDAYS[countryCode];
          setHolidays(fallbackFn ? fallbackFn(year) : []);
          setHolidaySource('Curated National Holiday Fallback');
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        const fallbackFn = FALLBACK_HOLIDAYS[countryCode];
        setHolidays(
          fallbackFn
            ? fallbackFn(year)
            : [
                {
                  date: `${year}-01-01`,
                  localName: "New Year's Day",
                  name: "New Year's Day",
                  countryCode,
                  types: ['Public'],
                },
              ]
        );
        setHolidaySource('Curated Offline Fallback');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [countryCode, year]);

  const todayIso = homeNow.toFormat('yyyy-MM-dd');

  const holidayMap = useMemo(() => {
    const map = new Map<string, HolidayItem[]>();
    holidays.forEach((h) => {
      const existing = map.get(h.date) ?? [];
      existing.push(h);
      map.set(h.date, existing);
    });
    return map;
  }, [holidays]);

  // Index Seasons & Eclipses by local date in Home City
  const astroByDate = useMemo(() => {
    const map = new Map<string, { label: string; type: 'season' | 'eclipse' }[]>();
    ASTRONOMICAL_SEASONS.forEach((s) => {
      const dateIso = DateTime.fromISO(s.utcIso)
        .setZone(homeCity.iana)
        .toFormat('yyyy-MM-dd');
      const arr = map.get(dateIso) ?? [];
      arr.push({ label: s.label, type: 'season' });
      map.set(dateIso, arr);
    });
    ECLIPSES_CATALOG.forEach((e) => {
      const dateIso = DateTime.fromISO(e.peakUtcIso)
        .setZone(homeCity.iana)
        .toFormat('yyyy-MM-dd');
      const arr = map.get(dateIso) ?? [];
      arr.push({ label: e.title, type: 'eclipse' });
      map.set(dateIso, arr);
    });
    return map;
  }, [homeCity.iana]);

  const personalByDate = useMemo(() => {
    const map = new Map<string, PersonalCalendarEvent[]>();
    personalEvents.forEach((ev) => {
      const arr = map.get(ev.dateIso) ?? [];
      arr.push(ev);
      map.set(ev.dateIso, arr);
    });
    return map;
  }, [personalEvents]);

  const monthDt = useMemo(
    () => DateTime.fromObject({ year, month, day: 1 }),
    [year, month]
  );

  const weekdayHeaders =
    settings.firstDayOfWeek === 'sunday'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const calendarCells = useMemo(() => {
    const leadingBlanks =
      settings.firstDayOfWeek === 'sunday'
        ? monthDt.weekday % 7
        : monthDt.weekday - 1;
    const daysInMonth = monthDt.daysInMonth ?? 30;
    const cells: (DateTime | null)[] = [];

    for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(DateTime.fromObject({ year, month, day: d, hour: 12 }));
    }
    return cells;
  }, [monthDt, settings.firstDayOfWeek, year, month]);

  const handleStepMonth = (delta: number) => {
    const next = monthDt.plus({ months: delta });
    setYear(next.year);
    setMonth(next.month);
  };

  const handleAddPersonalEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    const item: PersonalCalendarEvent = {
      id: `ev-${Date.now().toString(36)}`,
      dateIso: selectedDayIso,
      title: newEventTitle.trim(),
      kind: newEventKind,
    };
    setPersonalEvents((prev) => [item, ...prev]);
    setNewEventTitle('');
  };

  const pinnedCities: City[] = useMemo(
    () =>
      settings.favoriteCityIds
        .map((id) => findCityById(id))
        .filter((c): c is City => Boolean(c))
        .slice(0, 6),
    [settings.favoriteCityIds, findCityById]
  );

  const nextUpcomingHoliday = useMemo(() => {
    const upcoming = holidays
      .filter((h) => h.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (upcoming.length === 0) return null;

    const next = upcoming[0];
    const diffDays = Math.ceil(
      DateTime.fromISO(next.date).diff(homeNow.startOf('day'), 'days').days
    );
    return { ...next, diffDays };
  }, [holidays, todayIso, homeNow]);

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return holidays.filter((h) => {
      const matchesTime = filterMode === 'all' || h.date >= todayIso;
      const matchesQuery =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.localName.toLowerCase().includes(q);
      return matchesTime && matchesQuery;
    });
  }, [holidays, filterMode, searchQuery, todayIso]);

  const selectedDayDt = useMemo(
    () => DateTime.fromISO(selectedDayIso).set({ hour: 12 }),
    [selectedDayIso]
  );

  const selectedDayMoon = useMemo(() => {
    if (!selectedDayDt.isValid) return null;
    const illum = SunCalc.getMoonIllumination(selectedDayDt.toJSDate());
    return {
      emoji: getMoonPhaseEmoji(illum.phase),
      name: getMoonPhaseName(illum.phase),
      pct: Math.round(illum.fraction * 100),
    };
  }, [selectedDayDt]);

  const selectedDayHolidays = holidayMap.get(selectedDayIso) ?? [];
  const selectedDayAstro = astroByDate.get(selectedDayIso) ?? [];
  const selectedDayPersonal = personalByDate.get(selectedDayIso) ?? [];

  const handleDownloadIcs = (title: string, desc: string, dateIso: string) => {
    const startUtc = DateTime.fromISO(dateIso, { zone: 'UTC' }).set({
      hour: 9,
      minute: 0,
    });
    const ics = generateIcsContent({
      title,
      description: desc,
      startUtc,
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

  const selectedCountryName =
    countryOptions.find((c) => c.code === countryCode)?.name ?? countryCode;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Global &amp; Astronomical Calendar
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Monthly calendar with live moon phases, solstices, eclipses,
            international public holidays, and personal events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowAstronomyLayer((p) => !p)}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            style={{
              borderColor: showAstronomyLayer
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
              color: showAstronomyLayer
                ? 'var(--accent-primary)'
                : 'var(--text-secondary)',
            }}
          >
            <Moon className="h-3.5 w-3.5" />
            Sky &amp; Moon Layer
          </button>

          <select
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            aria-label="Select country"
            className="wc-input px-3.5 py-2 text-xs font-medium"
          >
            {countryOptions.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Select year"
            className="wc-input px-3 py-2 font-mono text-xs font-medium"
          >
            {[2026, 2027, 2028, 2029, 2030].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Multi-City Current Calendar Dates Strip */}
      <section className="wc-card p-4">
        <div
          className="mb-3 text-xs font-bold uppercase tracking-wider"
          style={{ color: 'var(--text-secondary)' }}
        >
          Current Calendar Date Across Your Pinned Cities
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {pinnedCities.map((city) => {
            const z = now.setZone(city.iana);
            const rel = getDayRelationLabel(now, city.iana, homeCity.iana);
            return (
              <div
                key={city.id}
                className="wc-elevated flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
              >
                <div>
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
                    {z.toFormat('EEEE, MMM d, yyyy')}
                  </div>
                </div>
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor:
                      rel === 'Tomorrow'
                        ? 'var(--status-success-soft)'
                        : rel === 'Yesterday'
                        ? 'var(--status-warning-soft)'
                        : 'var(--bg-surface)',
                    color:
                      rel === 'Tomorrow'
                        ? 'var(--status-success)'
                        : rel === 'Yesterday'
                        ? 'var(--status-warning)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {rel}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Monthly Grid + Selected Day Inspector */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="wc-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-lg font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {monthDt.toFormat('MMMM yyyy')}
              </h2>
              <span
                className="font-mono text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {year} is{' '}
                {monthDt.isInLeapYear
                  ? 'a Leap Year (366 days)'
                  : 'a Standard Year (365 days)'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleStepMonth(-1)}
                aria-label="Previous month"
                className="wc-btn-secondary p-2"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  setYear(homeNow.year);
                  setMonth(homeNow.month);
                  setSelectedDayIso(todayIso);
                }}
                className="wc-btn-secondary px-3 py-1.5 text-xs"
              >
                Today
              </button>
              <button
                onClick={() => handleStepMonth(1)}
                aria-label="Next month"
                className="wc-btn-secondary p-2"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
            {weekdayHeaders.map((dayName) => (
              <div
                key={dayName}
                className="py-1 text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {dayName}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {calendarCells.map((cellDt, idx) => {
              if (!cellDt) {
                return <div key={`empty-${idx}`} className="h-16" />;
              }
              const iso = cellDt.toFormat('yyyy-MM-dd');
              const isToday = iso === todayIso;
              const isSelected = iso === selectedDayIso;
              const dayHolidays = holidayMap.get(iso) ?? [];
              const dayAstro = astroByDate.get(iso) ?? [];
              const dayPersonal = personalByDate.get(iso) ?? [];
              const moonEmoji = showAstronomyLayer
                ? getMoonPhaseEmoji(
                    SunCalc.getMoonIllumination(cellDt.toJSDate()).phase
                  )
                : '';

              return (
                <button
                  key={iso}
                  onClick={() => setSelectedDayIso(iso)}
                  className="flex h-16 flex-col items-center justify-between rounded-xl p-1.5 text-xs transition-all"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent-primary)'
                      : isToday
                      ? 'var(--accent-soft)'
                      : dayHolidays.length > 0
                      ? 'var(--status-success-soft)'
                      : 'var(--bg-elevated)',
                    color: isSelected
                      ? '#ffffff'
                      : isToday
                      ? 'var(--accent-primary)'
                      : 'var(--text-primary)',
                    border: isSelected
                      ? '1px solid var(--accent-primary)'
                      : '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex w-full items-center justify-between px-0.5">
                    <span className="font-mono text-xs font-bold">
                      {cellDt.day}
                    </span>
                    {showAstronomyLayer && (
                      <span className="text-[11px] leading-none">
                        {moonEmoji}
                      </span>
                    )}
                  </div>

                  {/* Marker Dots: Holiday (Mint), Astro (Coral), Personal (Blue) */}
                  <div className="flex items-center gap-1">
                    {dayHolidays.length > 0 && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: isSelected
                            ? '#ffffff'
                            : 'var(--status-success)',
                        }}
                        title="Public Holiday"
                      />
                    )}
                    {showAstronomyLayer && dayAstro.length > 0 && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: isSelected
                            ? '#fde68a'
                            : 'var(--status-warning)',
                        }}
                        title="Season / Eclipse"
                      />
                    )}
                    {dayPersonal.length > 0 && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: isSelected
                            ? '#bfdbfe'
                            : 'var(--accent-primary)',
                        }}
                        title="Personal Event"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Dot Legend */}
          <div
            className="mt-3 flex flex-wrap items-center gap-4 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--status-success)' }}
              />
              Public Holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--status-warning)' }}
              />
              Solstice / Equinox / Eclipse
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              Personal Event / Birthday
            </span>
          </div>
        </div>

        {/* Right Panel: Selected Day Details + Personal Event Form */}
        <div className="flex flex-col justify-between gap-4">
          <div className="wc-card space-y-4 p-5">
            <div>
              <span
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--accent-primary)' }}
              >
                Selected Date Details
              </span>
              {selectedDayDt.isValid && (
                <>
                  <div
                    className="mt-1 text-lg font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedDayDt.toFormat('EEEE, MMMM d, yyyy')}
                  </div>
                  <div
                    className="mt-1 font-mono text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    ISO Week W{selectedDayDt.weekNumber} • Day{' '}
                    {selectedDayDt.ordinal} of {selectedDayDt.daysInYear}
                  </div>
                </>
              )}
            </div>

            {/* Lunar Phase on Selected Date */}
            {selectedDayMoon && (
              <div className="wc-elevated flex items-center justify-between px-3 py-2.5 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="text-base">{selectedDayMoon.emoji}</span>
                  <span style={{ color: 'var(--text-primary)' }}>
                    {selectedDayMoon.name}
                  </span>
                </span>
                <span
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {selectedDayMoon.pct}% lit
                </span>
              </div>
            )}

            {/* Astronomical Events on Selected Date */}
            {selectedDayAstro.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayAstro.map((ev, i) => (
                  <div
                    key={i}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--status-warning-soft)',
                      color: 'var(--status-warning)',
                    }}
                  >
                    ✦ {ev.label}
                  </div>
                ))}
              </div>
            )}

            {/* Holidays on Selected Date */}
            {selectedDayHolidays.length > 0 && (
              <div className="space-y-1.5">
                {selectedDayHolidays.map((h, i) => (
                  <div
                    key={i}
                    className="wc-elevated flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--status-success)' }}
                    >
                      {h.name}
                    </span>
                    <button
                      onClick={() =>
                        handleDownloadIcs(
                          `${h.name} (${h.countryCode})`,
                          `Public Holiday: ${h.name}`,
                          h.date
                        )
                      }
                      className="wc-btn-secondary px-2 py-1 text-[10px]"
                    >
                      .ics
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Personal Events & Birthdays on Selected Date */}
            <div
              className="pt-3"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div
                className="mb-2 flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <span>Personal Events &amp; Birthdays</span>
              </div>

              {selectedDayPersonal.length > 0 && (
                <div className="mb-3 space-y-1.5">
                  {selectedDayPersonal.map((ev) => (
                    <div
                      key={ev.id}
                      className="wc-elevated flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div>
                        <span
                          className="mr-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          {ev.kind}
                        </span>
                        <span
                          className="font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {ev.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            handleDownloadIcs(
                              `${ev.kind}: ${ev.title}`,
                              `${ev.kind} saved in WorldClock`,
                              ev.dateIso
                            )
                          }
                          className="wc-btn-secondary px-1.5 py-0.5 text-[10px]"
                        >
                          .ics
                        </button>
                        <button
                          onClick={() =>
                            setPersonalEvents((prev) =>
                              prev.filter((item) => item.id !== ev.id)
                            )
                          }
                          aria-label={`Delete ${ev.title}`}
                          className="p-1"
                          style={{ color: 'var(--status-warning)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddPersonalEvent} className="space-y-2">
                <div className="flex gap-1.5">
                  <select
                    value={newEventKind}
                    onChange={(e) =>
                      setNewEventKind(
                        e.target.value as PersonalCalendarEvent['kind']
                      )
                    }
                    className="wc-input px-2 py-1.5 text-[11px]"
                  >
                    <option value="Event">Event</option>
                    <option value="Birthday">Birthday</option>
                    <option value="Reminder">Reminder</option>
                  </select>
                  <input
                    type="text"
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="Add to selected date..."
                    className="wc-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="wc-btn-primary px-2.5 py-1.5"
                    aria-label="Add personal event"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </div>

          {nextUpcomingHoliday && (
            <div
              className="wc-card p-5"
              style={{ borderColor: 'var(--status-success)' }}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <Sparkles
                  className="h-4 w-4"
                  style={{ color: 'var(--status-success)' }}
                />
                <span style={{ color: 'var(--status-success)' }}>
                  Next Holiday in {selectedCountryName}
                </span>
              </div>
              <div
                className="mt-1.5 text-base font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {nextUpcomingHoliday.name}
              </div>
              <div
                className="mt-0.5 flex items-center justify-between text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>
                  {DateTime.fromISO(nextUpcomingHoliday.date).toFormat(
                    'EEE, MMM d, yyyy'
                  )}
                </span>
                <span
                  className="wc-clock font-bold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {nextUpcomingHoliday.diffDays === 0
                    ? 'TODAY'
                    : `${nextUpcomingHoliday.diffDays}d away`}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-secondary)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter holidays by name..."
            className="wc-input w-full py-2 pl-10 pr-3 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setFilterMode('all')}
            className="rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                filterMode === 'all'
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface)',
              color:
                filterMode === 'all' ? '#ffffff' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            All ({holidays.length})
          </button>
          <button
            onClick={() => setFilterMode('upcoming')}
            className="rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                filterMode === 'upcoming'
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface)',
              color:
                filterMode === 'upcoming' ? '#ffffff' : 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            Upcoming Only
          </button>
        </div>
      </div>

      {/* Holidays List */}
      {loading ? (
        <div
          className="wc-card p-10 text-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          Loading {year} holidays for {selectedCountryName}...
        </div>
      ) : filteredHolidays.length === 0 ? (
        <div
          className="wc-card p-10 text-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          No holidays matched your filter criteria.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredHolidays.map((holiday, idx) => {
            const dt = DateTime.fromISO(holiday.date);
            const isPast = holiday.date < todayIso;

            return (
              <div
                key={`${holiday.date}-${idx}`}
                className={`wc-card flex flex-col justify-between p-4 ${
                  isPast ? 'opacity-70' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 font-mono text-xs font-bold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <CalendarIcon className="h-3.5 w-3.5" />
                      {dt.toFormat('MMM d, yyyy')}
                    </span>
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {dt.toFormat('EEEE')}
                    </span>
                  </div>

                  <h3
                    className="mt-2.5 text-base font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {holiday.name}
                  </h3>
                  {holiday.localName !== holiday.name && (
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {holiday.localName}
                    </p>
                  )}
                </div>

                <div
                  className="mt-4 flex items-center justify-between pt-3"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex flex-wrap gap-1">
                    {(holiday.types ?? ['Public']).map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--status-success-soft)',
                          color: 'var(--status-success)',
                        }}
                      >
                        <Globe className="h-2.5 w-2.5" />
                        {t}
                      </span>
                    ))}
                  </div>

                  <button
                    onClick={() =>
                      handleDownloadIcs(
                        `${holiday.name} (${holiday.countryCode})`,
                        `Public Holiday: ${holiday.name} (${holiday.localName})`,
                        holiday.date
                      )
                    }
                    title="Export .ics calendar event"
                    className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                  >
                    <CalendarPlus className="h-3 w-3" />
                    .ics
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Attribution */}
      <div
        className="flex items-center gap-1.5 text-[11px]"
        style={{ color: 'var(--text-muted)' }}
      >
        <Info className="h-3.5 w-3.5 shrink-0" />
        <span>
          Holiday region: <strong>{selectedCountryName}</strong> ({countryCode})
          • Source: <strong>{holidaySource}</strong> • Sky data via SunCalc
          &amp; NASA Eclipse Canon.
        </span>
      </div>
    </div>
  );
};