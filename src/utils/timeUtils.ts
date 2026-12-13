import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';
import type { City } from '../types';

export interface DstAlertInfo {
  hasUpcomingShift: boolean;
  shiftDate: string;
  direction: 'forward' | 'back';
  diffMinutes: number;
}

export interface DstAnomalyInfo {
  type: 'gap' | 'overlap';
  message: string;
  resolvedLocal: string;
}

export interface NaturalConversionResult {
  sourceCity: City;
  targetCity: City;
  sourceFormatted: string;
  targetFormatted: string;
  dayDiffLabel: string;
}

export function formatCityTime(
  now: DateTime,
  iana: string,
  use24Hour: boolean,
  showSeconds: boolean
): string {
  const zoned = now.setZone(iana);
  if (use24Hour) {
    return zoned.toFormat(showSeconds ? 'HH:mm:ss' : 'HH:mm');
  }
  return zoned.toFormat(showSeconds ? 'hh:mm:ss a' : 'hh:mm a');
}

export function formatCityDate(now: DateTime, iana: string): string {
  return now.setZone(iana).toFormat('EEE, MMM d, yyyy');
}

export function getUtcOffsetString(now: DateTime, iana: string): string {
  const zoned = now.setZone(iana);
  const offsetMinutes = zoned.offset;
  if (offsetMinutes === 0) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${mins.toString().padStart(2, '0')}`;
}

export function getRelativeOffsetLabel(
  now: DateTime,
  targetIana: string,
  homeIana: string
): string {
  const targetOffset = now.setZone(targetIana).offset;
  const homeOffset = now.setZone(homeIana).offset;
  const diff = targetOffset - homeOffset;

  if (diff === 0) return 'Same time as home';

  const sign = diff > 0 ? '+' : '-';
  const abs = Math.abs(diff);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const direction = diff > 0 ? 'ahead' : 'behind';

  const durationStr = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return `${sign}${durationStr} (${direction})`;
}

export function getDayRelationLabel(
  now: DateTime,
  targetIana: string,
  homeIana: string
): 'Today' | 'Tomorrow' | 'Yesterday' {
  const targetDay = now.setZone(targetIana).startOf('day');
  const homeDay = now.setZone(homeIana).startOf('day');
  const diffDays = Math.round(targetDay.diff(homeDay, 'days').days);

  if (diffDays > 0) return 'Tomorrow';
  if (diffDays < 0) return 'Yesterday';
  return 'Today';
}

export function getDstAlert(now: DateTime, iana: string): DstAlertInfo | null {
  const start = now.setZone(iana);
  if (!start.isValid) return null;
  let prevOffset = start.offset;

  for (let hoursAhead = 6; hoursAhead <= 168; hoursAhead += 6) {
    const probe = start.plus({ hours: hoursAhead });
    if (probe.offset !== prevOffset) {
      const diffMinutes = probe.offset - prevOffset;
      return {
        hasUpcomingShift: true,
        shiftDate: probe.toFormat('MMM d'),
        direction: diffMinutes > 0 ? 'forward' : 'back',
        diffMinutes: Math.abs(diffMinutes),
      };
    }
    prevOffset = probe.offset;
  }

  return null;
}

/**
 * Checks whether a requested wall-clock date + time in an IANA zone falls inside:
 * 1) A DST spring-forward gap (nonexistent local time), or
 * 2) A DST fall-back overlap (ambiguous local time that occurs twice).
 */
export function checkLocalTimeDstAnomaly(
  isoDate: string,
  time24: string,
  iana: string
): DstAnomalyInfo | null {
  const [yStr, mStr, dStr] = isoDate.split('-');
  const [hStr, minStr] = time24.split(':');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hStr);
  const minute = Number(minStr);

  if (
    [year, month, day, hour, minute].some((n) => Number.isNaN(n)) ||
    !iana
  ) {
    return null;
  }

  const constructed = DateTime.fromObject(
    { year, month, day, hour, minute, second: 0, millisecond: 0 },
    { zone: iana }
  );

  if (!constructed.isValid) return null;

  // 1. Nonexistent local time (Spring-forward gap): Luxon shifts wall clock forward
  if (
    constructed.year !== year ||
    constructed.month !== month ||
    constructed.day !== day ||
    constructed.hour !== hour ||
    constructed.minute !== minute
  ) {
    return {
      type: 'gap',
      message: `${time24} on ${isoDate} does not exist in ${iana} due to a Daylight Saving Time spring-forward jump. Adjusted to ${constructed.toFormat(
        'HH:mm'
      )} (${constructed.offsetNameShort}).`,
      resolvedLocal: constructed.toFormat('HH:mm'),
    };
  }

  // 2. Ambiguous local time (Fall-back overlap): Same wall-clock time occurs twice
  const utcPlus1 = constructed.toUTC().plus({ hours: 1 }).setZone(iana);
  const utcMinus1 = constructed.toUTC().minus({ hours: 1 }).setZone(iana);

  const matchesWallClock = (dt: DateTime) =>
    dt.year === year &&
    dt.month === month &&
    dt.day === day &&
    dt.hour === hour &&
    dt.minute === minute &&
    dt.offset !== constructed.offset;

  if (matchesWallClock(utcPlus1) || matchesWallClock(utcMinus1)) {
    const alt = matchesWallClock(utcPlus1) ? utcPlus1 : utcMinus1;
    return {
      type: 'overlap',
      message: `${time24} on ${isoDate} occurs twice in ${iana} due to a Daylight Saving Time fall-back transition (${constructed.offsetNameShort} and ${alt.offsetNameShort}). Verify the UTC offset before confirming schedules.`,
      resolvedLocal: constructed.toFormat('HH:mm'),
    };
  }

  return null;
}

export function getSolarPhase(
  now: DateTime,
  lat: number,
  lon: number
): 'day' | 'twilight' | 'night' {
  const pos = SunCalc.getPosition(now.toJSDate(), lat, lon);
  if (pos.altitude > 0) return 'day';
  if (pos.altitude > -6) return 'twilight';
  return 'night';
}

export function getCitySunTimes(
  now: DateTime,
  lat: number,
  lon: number,
  iana: string,
  use24Hour: boolean
) {
  const times = SunCalc.getTimes(now.toJSDate(), lat, lon);
  const fmt = use24Hour ? 'HH:mm' : 'hh:mm a';

  const sunriseDt = times.sunrise
    ? DateTime.fromJSDate(times.sunrise).setZone(iana)
    : null;
  const sunsetDt = times.sunset
    ? DateTime.fromJSDate(times.sunset).setZone(iana)
    : null;
  const solarNoonDt = DateTime.fromJSDate(times.solarNoon).setZone(iana);

  const dayLengthMs =
    times.sunrise && times.sunset
      ? times.sunset.getTime() - times.sunrise.getTime()
      : 0;
  const totalMinutes = Math.max(0, Math.round(dayLengthMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return {
    sunrise: sunriseDt && sunriseDt.isValid ? sunriseDt.toFormat(fmt) : 'N/A',
    sunset: sunsetDt && sunsetDt.isValid ? sunsetDt.toFormat(fmt) : 'N/A',
    solarNoon: solarNoonDt.isValid ? solarNoonDt.toFormat(fmt) : 'N/A',
    dayLength: times.sunrise && times.sunset ? `${hours}h ${minutes}m` : 'N/A',
  };
}

export function parseNaturalTimeQuery(
  rawQuery: string,
  cities: City[],
  use24Hour: boolean
): NaturalConversionResult | null {
  const cleaned = rawQuery.trim().toLowerCase();
  if (!cleaned) return null;

  const regex =
    /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+([a-z\s.-]+?)\s+(?:to|in|->)\s+([a-z\s.-]+)$/i;
  const match = cleaned.match(regex);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = match[3]?.toLowerCase();
  const sourceTerm = match[4].trim();
  const targetTerm = match[5].trim();

  if (minute > 59 || hour > 23) return null;

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem === 'pm' && hour !== 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
  }

  const findCity = (term: string) =>
    cities.find(
      (c) =>
        c.name.toLowerCase() === term ||
        c.id.toLowerCase() === term ||
        c.airportCode.toLowerCase() === term ||
        c.name.toLowerCase().startsWith(term)
    );

  const sourceCity = findCity(sourceTerm);
  const targetCity = findCity(targetTerm);
  if (!sourceCity || !targetCity) return null;

  const sourceDt = DateTime.now()
    .setZone(sourceCity.iana)
    .set({ hour, minute, second: 0, millisecond: 0 });
  const targetDt = sourceDt.setZone(targetCity.iana);

  const fmt = use24Hour ? 'HH:mm' : 'hh:mm a';
  const dayDiff = Math.round(
    targetDt.startOf('day').diff(sourceDt.startOf('day'), 'days').days
  );

  let dayDiffLabel = 'Same day';
  if (dayDiff === 1) dayDiffLabel = 'Next day (+1d)';
  else if (dayDiff === -1) dayDiffLabel = 'Previous day (-1d)';
  else if (dayDiff > 1) dayDiffLabel = `+${dayDiff} days`;
  else if (dayDiff < -1) dayDiffLabel = `${dayDiff} days`;

  return {
    sourceCity,
    targetCity,
    sourceFormatted: sourceDt.toFormat(fmt),
    targetFormatted: targetDt.toFormat(fmt),
    dayDiffLabel,
  };
}

export function generateIcsContent(params: {
  title: string;
  description: string;
  startUtc: DateTime;
  durationMinutes: number;
}): string {
  const { title, description, startUtc, durationMinutes } = params;
  const endUtc = startUtc.plus({ minutes: durationMinutes });

  const formatIcsDate = (dt: DateTime) =>
    dt.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WorldClock//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now()}@worldclock.app`,
    `DTSTAMP:${formatIcsDate(DateTime.utc())}`,
    `DTSTART:${formatIcsDate(startUtc)}`,
    `DTEND:${formatIcsDate(endUtc)}`,
    `SUMMARY:${title.replace(/\n/g, ' ')}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}