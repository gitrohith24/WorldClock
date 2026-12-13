import React, { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import {
  PlaneTakeoff,
  PlaneLanding,
  Navigation,
  Sun,
  Moon,
  Info,
  CalendarPlus,
  Bookmark,
  Trash2,
  Check,
  Sparkles,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { SavedTrip } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import {
  formatCityTime,
  generateIcsContent,
  getUtcOffsetString,
} from '../utils/timeUtils';
import { countryCodeToFlag, estimateDirectFlight } from '../utils/geoUtils';

const TRIPS_STORAGE_KEY = 'worldclock_trips_v1';

function formatTripCountdown(target: DateTime, now: DateTime): string {
  const diffSec = Math.floor(target.diff(now, 'seconds').seconds);
  if (diffSec <= 0) return 'Departed / In Progress';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `In ${days}d ${hours}h ${minutes}m`;
  return `In ${hours}h ${minutes}m`;
}

export const TravelIntelligence: React.FC = () => {
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [tripTitle, setTripTitle] = useState('International Flight');
  const [originCityId, setOriginCityId] = useState<string>(homeCity.id);
  const [destCityId, setDestCityId] = useState<string>('london');
  const [departureIso, setDepartureIso] = useState<string>(() =>
    DateTime.now()
      .setZone(homeCity.iana)
      .plus({ days: 5 })
      .set({ hour: 10, minute: 30 })
      .toFormat("yyyy-MM-dd'T'HH:mm")
  );
  const [flightDurationHours, setFlightDurationHours] = useState<number>(10.5);
  const [notes, setNotes] = useState('');
  const [savedToast, setSavedToast] = useState(false);

  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>(() => {
    try {
      const raw = localStorage.getItem(TRIPS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(TRIPS_STORAGE_KEY, JSON.stringify(savedTrips));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedTrips]);

  const originCity = findCityById(originCityId) ?? homeCity;
  const destCity = findCityById(destCityId) ?? CITIES[1];

  const geoEstimate = useMemo(
    () =>
      estimateDirectFlight(
        originCity.lat,
        originCity.lon,
        destCity.lat,
        destCity.lon
      ),
    [originCity, destCity]
  );

  const itinerary = useMemo(() => {
    const parsedDep = DateTime.fromISO(departureIso, { zone: originCity.iana });
    const depDt = parsedDep.isValid
      ? parsedDep
      : DateTime.now().setZone(originCity.iana);

    const arrDt = depDt
      .plus({ minutes: Math.round(flightDurationHours * 60) })
      .setZone(destCity.iana);

    const offsetShiftHours = (arrDt.offset - depDt.offset) / 60;
    const absShift = Math.abs(offsetShiftHours);
    const direction =
      offsetShiftHours > 0
        ? 'Eastbound'
        : offsetShiftHours < 0
        ? 'Westbound'
        : 'No Zone Shift';

    const dayChange = Math.round(
      arrDt.startOf('day').diff(depDt.startOf('day'), 'days').days
    );
    const dayChangeLabel =
      dayChange === 0
        ? 'Same calendar day'
        : dayChange > 0
        ? `+${dayChange} day arrival`
        : `${dayChange} day arrival`;

    const estimatedAdjustDays =
      absShift === 0
        ? 0
        : Math.max(1, Math.ceil(absShift / (offsetShiftHours > 0 ? 1.5 : 2)));

    return {
      depDt,
      arrDt,
      offsetShiftHours,
      absShift,
      direction,
      dayChangeLabel,
      estimatedAdjustDays,
      countdown: formatTripCountdown(depDt, now),
    };
  }, [departureIso, originCity.iana, destCity.iana, flightDurationHours, now]);

  const handleAutoEstimateDuration = () => {
    if (geoEstimate.estimatedHours > 0) {
      setFlightDurationHours(geoEstimate.estimatedHours);
    }
  };

  const handleSaveTrip = () => {
    const newTrip: SavedTrip = {
      id: `trip-${Date.now().toString(36)}`,
      title:
        tripTitle.trim() || `${originCity.airportCode} → ${destCity.airportCode}`,
      originCityId: originCity.id,
      destCityId: destCity.id,
      departureIso,
      flightDurationHours,
      notes: notes.trim() || undefined,
    };
    setSavedTrips((prev) => [newTrip, ...prev]);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleLoadTrip = (trip: SavedTrip) => {
    setTripTitle(trip.title);
    setOriginCityId(trip.originCityId);
    setDestCityId(trip.destCityId);
    setDepartureIso(trip.departureIso);
    setFlightDurationHours(trip.flightDurationHours);
    setNotes(trip.notes ?? '');
  };

  const handleExportTripIcs = () => {
    const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';
    const desc = [
      `Route: ${originCity.name} (${originCity.airportCode}) -> ${destCity.name} (${destCity.airportCode})`,
      `Departure: ${itinerary.depDt.toFormat(`${timeFmt}, EEE MMM d yyyy`)} (${originCity.iana})`,
      `Arrival: ${itinerary.arrDt.toFormat(`${timeFmt}, EEE MMM d yyyy`)} (${destCity.iana})`,
      notes.trim() ? `Notes: ${notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const ics = generateIcsContent({
      title: `${tripTitle} (${originCity.airportCode} → ${destCity.airportCode})`,
      description: desc,
      startUtc: itinerary.depDt.toUTC(),
      durationMinutes: Math.round(flightDurationHours * 60),
    });

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${originCity.airportCode.toLowerCase()}-${destCity.airportCode.toLowerCase()}-flight.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const timeFmt = settings.use24Hour ? 'HH:mm' : 'hh:mm a';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Travel Intelligence
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Compare departure and arrival time zones, save upcoming trips with
            live countdowns, and review gradual jet-lag adjustment tips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSaveTrip}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            {savedToast ? (
              <>
                <Check
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--status-success)' }}
                />
                Itinerary Saved!
              </>
            ) : (
              <>
                <Bookmark
                  className="h-3.5 w-3.5"
                  style={{ color: 'var(--accent-primary)' }}
                />
                Save Trip
              </>
            )}
          </button>

          <button
            onClick={handleExportTripIcs}
            className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <CalendarPlus className="h-4 w-4" />
            Export .ics Flight
          </button>
        </div>
      </div>

      {/* Trip Builder Form */}
      <section className="wc-card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Trip Title
            <input
              type="text"
              value={tripTitle}
              onChange={(e) => setTripTitle(e.target.value)}
              placeholder="e.g., Summit in London"
              className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
            />
          </label>

          <label
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Origin City
            <select
              value={originCity.id}
              onChange={(e) => setOriginCityId(e.target.value)}
              className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
            >
              {allCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.country} ({c.airportCode})
                </option>
              ))}
            </select>
          </label>

          <label
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Destination City
            <select
              value={destCity.id}
              onChange={(e) => setDestCityId(e.target.value)}
              className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
            >
              {allCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.country} ({c.airportCode})
                </option>
              ))}
            </select>
          </label>

          <label
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Departure ({originCity.name} Local)
            <input
              type="datetime-local"
              value={departureIso}
              onChange={(e) => setDepartureIso(e.target.value)}
              className="wc-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Flight Duration (Hours)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="number"
                min={0.5}
                max={36}
                step={0.5}
                value={flightDurationHours}
                onChange={(e) =>
                  setFlightDurationHours(Math.max(0.5, Number(e.target.value)))
                }
                className="wc-input w-full px-3 py-2 font-mono text-xs"
              />
              <button
                type="button"
                onClick={handleAutoEstimateDuration}
                title="Auto-fill using great-circle flight estimator"
                className="wc-btn-secondary shrink-0 px-3 py-2 text-[11px]"
              >
                Auto ({geoEstimate.estimatedHours}h)
              </button>
            </div>
          </div>

          <label
            className="text-xs font-medium sm:col-span-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            Flight Number / Notes
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Terminal 2, seat 14A, hotel check-in 3 PM"
              className="wc-input mt-1.5 w-full px-3 py-2 text-xs"
            />
          </label>
        </div>
      </section>

      {/* Flight Timeline & Destination Live Clock */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div
          className="wc-card p-6 lg:col-span-2"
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
              {itinerary.countdown}
            </span>
            <span
              className="rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              {itinerary.dayChangeLabel}
            </span>
          </div>

          <div className="mt-5 grid items-center gap-4 sm:grid-cols-3">
            {/* Departure */}
            <div>
              <div
                className="flex items-center gap-1.5 text-xs font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PlaneTakeoff className="h-3.5 w-3.5" />
                <span>DEPARTURE ({originCity.airportCode})</span>
              </div>
              <div
                className="mt-1 text-lg font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {countryCodeToFlag(originCity.countryCode)} {originCity.name}
              </div>
              <div
                className="wc-clock mt-0.5 text-base font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {itinerary.depDt.toFormat(timeFmt)}
              </div>
              <div
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                {itinerary.depDt.toFormat('EEE, MMM d, yyyy')} (
                {getUtcOffsetString(itinerary.depDt, originCity.iana)})
              </div>
            </div>

            {/* Flight Arc Info */}
            <div className="wc-elevated flex flex-col items-center p-3 text-center">
              <span
                className="font-mono text-xs font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {flightDurationHours}h flight
              </span>
              <ArrowRight
                className="my-1.5 h-5 w-5"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span
                className="text-[11px] font-semibold"
                style={{ color: 'var(--status-warning)' }}
              >
                {itinerary.direction} (
                {itinerary.offsetShiftHours >= 0
                  ? `+${itinerary.offsetShiftHours}h`
                  : `${itinerary.offsetShiftHours}h`}
                )
              </span>
              <span
                className="mt-0.5 font-mono text-[10px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {geoEstimate.distanceKm.toLocaleString()} km
              </span>
            </div>

            {/* Arrival */}
            <div className="sm:text-right">
              <div
                className="flex items-center gap-1.5 text-xs font-semibold sm:justify-end"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PlaneLanding className="h-3.5 w-3.5" />
                <span>LOCAL ARRIVAL ({destCity.airportCode})</span>
              </div>
              <div
                className="mt-1 text-lg font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {countryCodeToFlag(destCity.countryCode)} {destCity.name}
              </div>
              <div
                className="wc-clock mt-0.5 text-base font-bold"
                style={{ color: 'var(--status-success)' }}
              >
                {itinerary.arrDt.toFormat(timeFmt)}
              </div>
              <div
                className="text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                {itinerary.arrDt.toFormat('EEE, MMM d, yyyy')} (
                {getUtcOffsetString(itinerary.arrDt, destCity.iana)})
              </div>
            </div>
          </div>

          {/* General Jet-Lag Adjustment Guidance */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="wc-elevated p-3.5">
              <div
                className="flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--status-warning)' }}
              >
                <Sun className="h-4 w-4" />
                <span>Daylight Timing Tip</span>
              </div>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {itinerary.offsetShiftHours > 0
                  ? `Heading eastbound shifts clocks ahead by ${itinerary.absShift}h. Getting morning outdoor sunlight in ${destCity.name} helps cue an earlier body clock.`
                  : itinerary.offsetShiftHours < 0
                  ? `Heading westbound shifts clocks back by ${itinerary.absShift}h. Late-afternoon outdoor daylight in ${destCity.name} helps you stay awake until local evening.`
                  : 'No significant time-zone change—stick to your regular daylight routine.'}
              </p>
            </div>

            <div className="wc-elevated p-3.5">
              <div
                className="flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Moon className="h-4 w-4" />
                <span>Gradual Sleep Shift (~{itinerary.estimatedAdjustDays}d)</span>
              </div>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {itinerary.absShift === 0
                  ? 'No pre-departure sleep shift needed.'
                  : `2–3 days before flying, consider nudging bedtime ${
                      itinerary.offsetShiftHours > 0
                        ? '45 minutes earlier'
                        : '45 minutes later'
                    } per night and matching meal times to ${destCity.name} on arrival.`}
              </p>
            </div>
          </div>

          <div
            className="mt-3 flex items-center gap-1.5 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>
              General circadian travel tips for informational planning only—not
              medical advice.
            </span>
          </div>
        </div>

        {/* Live Destination Snapshot Card */}
        <div className="wc-card flex flex-col justify-between p-5">
          <div>
            <div
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Clock
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span>Destination Right Now</span>
            </div>

            <div
              className="mt-2 text-lg font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              {countryCodeToFlag(destCity.countryCode)} {destCity.name},{' '}
              {destCity.country}
            </div>

            <div
              className="wc-clock mt-2 text-3xl font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatCityTime(
                now,
                destCity.iana,
                settings.use24Hour,
                settings.showSeconds
              )}
            </div>
            <div
              className="mt-0.5 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              {now.setZone(destCity.iana).toFormat('EEEE, MMM d, yyyy')}
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="wc-elevated flex items-center justify-between px-3 py-2">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Time Zone
                </span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {destCity.iana}
                </span>
              </div>
              <div className="wc-elevated flex items-center justify-between px-3 py-2">
                <span style={{ color: 'var(--text-secondary)' }}>Currency</span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {destCity.currency}
                </span>
              </div>
              <div className="wc-elevated flex items-center justify-between px-3 py-2">
                <span style={{ color: 'var(--text-secondary)' }}>Airport</span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {destCity.airportCode}
                </span>
              </div>
              <div className="wc-elevated flex items-center justify-between px-3 py-2">
                <span style={{ color: 'var(--text-secondary)' }}>Distance</span>
                <span
                  className="font-mono font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {geoEstimate.distanceKm.toLocaleString()} km (
                  {geoEstimate.distanceMiles.toLocaleString()} mi)
                </span>
              </div>
            </div>
          </div>

          <div
            className="mt-4 flex items-center gap-1.5 pt-3 text-[11px]"
            style={{
              borderTop: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" />
            <span>
              Coordinates: {destCity.lat.toFixed(2)}°, {destCity.lon.toFixed(2)}°
            </span>
          </div>
        </div>
      </section>

      {/* Saved Upcoming Trips List */}
      <section className="wc-card p-5">
        <h2
          className="text-base font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          Saved Itineraries ({savedTrips.length})
        </h2>

        {savedTrips.length === 0 ? (
          <p
            className="mt-2 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            No saved itineraries yet. Configure a trip above and click{' '}
            <strong>Save Trip</strong> to track multiple upcoming journeys with
            live countdowns.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedTrips.map((trip) => {
              const orig = findCityById(trip.originCityId) ?? homeCity;
              const dst = findCityById(trip.destCityId) ?? CITIES[1];
              const dep = DateTime.fromISO(trip.departureIso, {
                zone: orig.iana,
              });
              const countdown = dep.isValid
                ? formatTripCountdown(dep, now)
                : 'Invalid date';

              return (
                <div
                  key={trip.id}
                  className="wc-elevated flex flex-col justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="truncate text-sm font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {trip.title}
                      </span>
                      <span
                        className="shrink-0 rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {countdown}
                      </span>
                    </div>
                    <div
                      className="mt-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {countryCodeToFlag(orig.countryCode)} {orig.name} →{' '}
                      {countryCodeToFlag(dst.countryCode)} {dst.name}
                    </div>
                    <div
                      className="mt-0.5 font-mono text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {dep.isValid ? dep.toFormat('EEE, MMM d • HH:mm') : 'N/A'}{' '}
                      ({trip.flightDurationHours}h)
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleLoadTrip(trip)}
                      className="wc-btn-primary px-3 py-1.5 text-[11px]"
                    >
                      Load Itinerary
                    </button>
                    <button
                      onClick={() =>
                        setSavedTrips((prev) =>
                          prev.filter((t) => t.id !== trip.id)
                        )
                      }
                      aria-label={`Delete ${trip.title}`}
                      className="wc-btn-secondary p-1.5"
                      style={{ color: 'var(--status-warning)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};