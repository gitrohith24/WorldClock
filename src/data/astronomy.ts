import { DateTime } from 'luxon';
import * as SunCalc from 'suncalc';

export interface SeasonEvent {
  id: string;
  year: number;
  kind: 'march-equinox' | 'june-solstice' | 'september-equinox' | 'december-solstice';
  label: string;
  northSeason: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  southSeason: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  utcIso: string; // Exact UTC instant
  description: string;
}

export interface EclipseEvent {
  id: string;
  category: 'Solar' | 'Lunar';
  kind: 'Total' | 'Annular' | 'Partial' | 'Penumbral';
  title: string;
  peakUtcIso: string; // Greatest eclipse in UTC
  totalityDuration?: string;
  visibility: string;
  highlight?: string;
}

export interface MajorMoonPhase {
  name: 'New Moon' | 'First Quarter' | 'Full Moon' | 'Last Quarter';
  emoji: string;
  targetPhase: number;
  utcDt: DateTime;
}

/**
 * Exact astronomical Equinox & Solstice instants (UTC) for 2026–2030.
 */
export const ASTRONOMICAL_SEASONS: SeasonEvent[] = [
  // 2026
  {
    id: '2026-mar',
    year: 2026,
    kind: 'march-equinox',
    label: 'March Equinox',
    northSeason: 'Spring',
    southSeason: 'Autumn',
    utcIso: '2026-03-20T14:46:00Z',
    description: 'Sun crosses the celestial equator heading northward; nearly equal day and night worldwide.',
  },
  {
    id: '2026-jun',
    year: 2026,
    kind: 'june-solstice',
    label: 'June Solstice',
    northSeason: 'Summer',
    southSeason: 'Winter',
    utcIso: '2026-06-21T08:24:00Z',
    description: 'Sun reaches its northernmost declination (+23.4°); longest day in the North, shortest in the South.',
  },
  {
    id: '2026-sep',
    year: 2026,
    kind: 'september-equinox',
    label: 'September Equinox',
    northSeason: 'Autumn',
    southSeason: 'Spring',
    utcIso: '2026-09-23T00:05:00Z',
    description: 'Sun crosses the celestial equator heading southward into the Southern Hemisphere.',
  },
  {
    id: '2026-dec',
    year: 2026,
    kind: 'december-solstice',
    label: 'December Solstice',
    northSeason: 'Winter',
    southSeason: 'Summer',
    utcIso: '2026-12-21T20:50:00Z',
    description: 'Sun reaches its southernmost declination (-23.4°); shortest day in the North, longest in the South.',
  },
  // 2027
  {
    id: '2027-mar',
    year: 2027,
    kind: 'march-equinox',
    label: 'March Equinox',
    northSeason: 'Spring',
    southSeason: 'Autumn',
    utcIso: '2027-03-20T20:24:00Z',
    description: 'Sun crosses the celestial equator heading northward; nearly equal day and night worldwide.',
  },
  {
    id: '2027-jun',
    year: 2027,
    kind: 'june-solstice',
    label: 'June Solstice',
    northSeason: 'Summer',
    southSeason: 'Winter',
    utcIso: '2027-06-21T14:10:00Z',
    description: 'Sun reaches its northernmost declination (+23.4°); longest day in the North, shortest in the South.',
  },
  {
    id: '2027-sep',
    year: 2027,
    kind: 'september-equinox',
    label: 'September Equinox',
    northSeason: 'Autumn',
    southSeason: 'Spring',
    utcIso: '2027-09-23T06:01:00Z',
    description: 'Sun crosses the celestial equator heading southward into the Southern Hemisphere.',
  },
  {
    id: '2027-dec',
    year: 2027,
    kind: 'december-solstice',
    label: 'December Solstice',
    northSeason: 'Winter',
    southSeason: 'Summer',
    utcIso: '2027-12-22T02:42:00Z',
    description: 'Sun reaches its southernmost declination (-23.4°); shortest day in the North, longest in the South.',
  },
  // 2028
  {
    id: '2028-mar',
    year: 2028,
    kind: 'march-equinox',
    label: 'March Equinox',
    northSeason: 'Spring',
    southSeason: 'Autumn',
    utcIso: '2028-03-20T02:17:00Z',
    description: 'Sun crosses the celestial equator heading northward; leap-year shift moves it earlier.',
  },
  {
    id: '2028-jun',
    year: 2028,
    kind: 'june-solstice',
    label: 'June Solstice',
    northSeason: 'Summer',
    southSeason: 'Winter',
    utcIso: '2028-06-20T20:02:00Z',
    description: 'Sun reaches its northernmost declination (+23.4°); longest day in the North, shortest in the South.',
  },
  {
    id: '2028-sep',
    year: 2028,
    kind: 'september-equinox',
    label: 'September Equinox',
    northSeason: 'Autumn',
    southSeason: 'Spring',
    utcIso: '2028-09-22T11:45:00Z',
    description: 'Sun crosses the celestial equator heading southward into the Southern Hemisphere.',
  },
  {
    id: '2028-dec',
    year: 2028,
    kind: 'december-solstice',
    label: 'December Solstice',
    northSeason: 'Winter',
    southSeason: 'Summer',
    utcIso: '2028-12-21T08:19:00Z',
    description: 'Sun reaches its southernmost declination (-23.4°); shortest day in the North, longest in the South.',
  },
  // 2029
  {
    id: '2029-mar',
    year: 2029,
    kind: 'march-equinox',
    label: 'March Equinox',
    northSeason: 'Spring',
    southSeason: 'Autumn',
    utcIso: '2029-03-20T08:02:00Z',
    description: 'Sun crosses the celestial equator heading northward; nearly equal day and night worldwide.',
  },
  {
    id: '2029-jun',
    year: 2029,
    kind: 'june-solstice',
    label: 'June Solstice',
    northSeason: 'Summer',
    southSeason: 'Winter',
    utcIso: '2029-06-21T01:48:00Z',
    description: 'Sun reaches its northernmost declination (+23.4°); longest day in the North, shortest in the South.',
  },
  {
    id: '2029-sep',
    year: 2029,
    kind: 'september-equinox',
    label: 'September Equinox',
    northSeason: 'Autumn',
    southSeason: 'Spring',
    utcIso: '2029-09-22T17:38:00Z',
    description: 'Sun crosses the celestial equator heading southward into the Southern Hemisphere.',
  },
  {
    id: '2029-dec',
    year: 2029,
    kind: 'december-solstice',
    label: 'December Solstice',
    northSeason: 'Winter',
    southSeason: 'Summer',
    utcIso: '2029-12-21T14:14:00Z',
    description: 'Sun reaches its southernmost declination (-23.4°); shortest day in the North, longest in the South.',
  },
  // 2030
  {
    id: '2030-mar',
    year: 2030,
    kind: 'march-equinox',
    label: 'March Equinox',
    northSeason: 'Spring',
    southSeason: 'Autumn',
    utcIso: '2030-03-20T13:51:00Z',
    description: 'Sun crosses the celestial equator heading northward; nearly equal day and night worldwide.',
  },
  {
    id: '2030-jun',
    year: 2030,
    kind: 'june-solstice',
    label: 'June Solstice',
    northSeason: 'Summer',
    southSeason: 'Winter',
    utcIso: '2030-06-21T07:31:00Z',
    description: 'Sun reaches its northernmost declination (+23.4°); longest day in the North, shortest in the South.',
  },
  {
    id: '2030-sep',
    year: 2030,
    kind: 'september-equinox',
    label: 'September Equinox',
    northSeason: 'Autumn',
    southSeason: 'Spring',
    utcIso: '2030-09-22T23:26:00Z',
    description: 'Sun crosses the celestial equator heading southward into the Southern Hemisphere.',
  },
  {
    id: '2030-dec',
    year: 2030,
    kind: 'december-solstice',
    label: 'December Solstice',
    northSeason: 'Winter',
    southSeason: 'Summer',
    utcIso: '2030-12-21T20:09:00Z',
    description: 'Sun reaches its southernmost declination (-23.4°); shortest day in the North, longest in the South.',
  },
];

/**
 * Verified Solar & Lunar Eclipses (2026–2030) from NASA Five Millennium Canon.
 */
export const ECLIPSES_CATALOG: EclipseEvent[] = [
  {
    id: '2026-02-17-solar',
    category: 'Solar',
    kind: 'Annular',
    title: 'Annular Solar Eclipse',
    peakUtcIso: '2026-02-17T12:12:00Z',
    visibility: 'Annular in Antarctica; partial in southern Chile, Argentina, and southern Africa.',
  },
  {
    id: '2026-03-03-lunar',
    category: 'Lunar',
    kind: 'Total',
    title: 'Total Lunar Eclipse (Blood Moon)',
    peakUtcIso: '2026-03-03T11:34:00Z',
    totalityDuration: '58 min',
    visibility: 'East Asia, Australia, Pacific, and North & South America.',
  },
  {
    id: '2026-08-12-solar',
    category: 'Solar',
    kind: 'Total',
    title: 'Total Solar Eclipse',
    peakUtcIso: '2026-08-12T17:47:00Z',
    totalityDuration: '2m 18s',
    visibility: 'Totality across Greenland, Iceland, and northern Spain; partial across Europe & North America.',
  },
  {
    id: '2026-08-28-lunar',
    category: 'Lunar',
    kind: 'Partial',
    title: 'Partial Lunar Eclipse',
    peakUtcIso: '2026-08-28T04:13:00Z',
    visibility: 'North & South America, Europe, and Africa.',
  },
  {
    id: '2027-02-06-solar',
    category: 'Solar',
    kind: 'Annular',
    title: 'Annular Solar Eclipse (Ring of Fire)',
    peakUtcIso: '2027-02-06T16:00:00Z',
    visibility: 'Annular across southern Chile, Argentina, and West Africa; partial across South America & Atlantic.',
    highlight: 'First major Ring of Fire eclipse of 2027.',
  },
  {
    id: '2027-02-20-lunar',
    category: 'Lunar',
    kind: 'Penumbral',
    title: 'Penumbral Lunar Eclipse',
    peakUtcIso: '2027-02-20T23:13:00Z',
    visibility: 'Americas, Europe, Africa, and western Asia.',
  },
  {
    id: '2027-07-18-lunar',
    category: 'Lunar',
    kind: 'Penumbral',
    title: 'Penumbral Lunar Eclipse',
    peakUtcIso: '2027-07-18T16:03:00Z',
    visibility: 'East Africa, Asia, Australia, and the Pacific.',
  },
  {
    id: '2027-08-02-solar',
    category: 'Solar',
    kind: 'Total',
    title: 'Total Solar Eclipse',
    peakUtcIso: '2027-08-02T10:07:00Z',
    totalityDuration: '6m 22s',
    visibility: 'Totality over southern Spain, North Africa (Egypt/Luxor), and Middle East; partial across Europe & South Asia.',
    highlight: 'One of the longest land-visible total solar eclipses of the 21st century.',
  },
  {
    id: '2027-08-17-lunar',
    category: 'Lunar',
    kind: 'Penumbral',
    title: 'Penumbral Lunar Eclipse',
    peakUtcIso: '2027-08-17T07:14:00Z',
    visibility: 'Pacific and North & South America.',
  },
  {
    id: '2028-01-12-lunar',
    category: 'Lunar',
    kind: 'Partial',
    title: 'Partial Lunar Eclipse',
    peakUtcIso: '2028-01-12T04:13:00Z',
    visibility: 'North & South America, Europe, and Africa.',
  },
  {
    id: '2028-01-26-solar',
    category: 'Solar',
    kind: 'Annular',
    title: 'Annular Solar Eclipse',
    peakUtcIso: '2028-01-26T15:08:00Z',
    visibility: 'Annular over Ecuador, Peru, Brazil, and Spain; partial in eastern North America & western Europe.',
  },
  {
    id: '2028-07-06-lunar',
    category: 'Lunar',
    kind: 'Partial',
    title: 'Partial Lunar Eclipse',
    peakUtcIso: '2028-07-06T18:20:00Z',
    visibility: 'Europe, Africa, Asia, and Australia.',
  },
  {
    id: '2028-07-22-solar',
    category: 'Solar',
    kind: 'Total',
    title: 'Total Solar Eclipse',
    peakUtcIso: '2028-07-22T02:56:00Z',
    totalityDuration: '5m 10s',
    visibility: 'Totality across Australia (including Sydney) and New Zealand; partial in Southeast Asia & Indonesia.',
    highlight: 'Passes directly over Sydney, Australia.',
  },
  {
    id: '2028-12-31-lunar',
    category: 'Lunar',
    kind: 'Total',
    title: 'Total Lunar Eclipse (New Year’s Eve Blood Moon)',
    peakUtcIso: '2028-12-31T16:52:00Z',
    totalityDuration: '1h 11m',
    visibility: 'Europe, Africa, Asia, Australia, and the Pacific.',
    highlight: 'Rare New Year’s Eve Blue Moon total lunar eclipse.',
  },
  {
    id: '2029-01-14-solar',
    category: 'Solar',
    kind: 'Partial',
    title: 'Partial Solar Eclipse',
    peakUtcIso: '2029-01-14T17:13:00Z',
    visibility: 'North America and Central America.',
  },
  {
    id: '2029-06-12-solar',
    category: 'Solar',
    kind: 'Partial',
    title: 'Partial Solar Eclipse',
    peakUtcIso: '2029-06-12T04:05:00Z',
    visibility: 'Arctic, Scandinavia, Alaska, northern Asia, and northern Canada.',
  },
  {
    id: '2029-06-26-lunar',
    category: 'Lunar',
    kind: 'Total',
    title: 'Total Lunar Eclipse',
    peakUtcIso: '2029-06-26T03:22:00Z',
    totalityDuration: '1h 42m',
    visibility: 'Americas, Europe, Africa, and the Middle East.',
    highlight: 'Deepest and longest total lunar eclipse of the decade (102 min totality).',
  },
  {
    id: '2029-07-11-solar',
    category: 'Solar',
    kind: 'Partial',
    title: 'Partial Solar Eclipse',
    peakUtcIso: '2029-07-11T15:36:00Z',
    visibility: 'Southern Chile and southern Argentina.',
  },
  {
    id: '2029-12-05-solar',
    category: 'Solar',
    kind: 'Partial',
    title: 'Partial Solar Eclipse',
    peakUtcIso: '2029-12-05T15:03:00Z',
    visibility: 'Southern Argentina, southern Chile, and Antarctica.',
  },
  {
    id: '2029-12-20-lunar',
    category: 'Lunar',
    kind: 'Total',
    title: 'Total Lunar Eclipse',
    peakUtcIso: '2029-12-20T22:42:00Z',
    totalityDuration: '54 min',
    visibility: 'Americas, Europe, Africa, and Asia.',
  },
  {
    id: '2030-06-01-solar',
    category: 'Solar',
    kind: 'Annular',
    title: 'Annular Solar Eclipse',
    peakUtcIso: '2030-06-01T06:28:00Z',
    visibility: 'Annular across North Africa, Europe, Asia, and Japan; partial in Middle East & Arctic.',
  },
  {
    id: '2030-06-15-lunar',
    category: 'Lunar',
    kind: 'Partial',
    title: 'Partial Lunar Eclipse',
    peakUtcIso: '2030-06-15T18:33:00Z',
    visibility: 'Europe, Africa, Asia, and Australia.',
  },
  {
    id: '2030-11-25-solar',
    category: 'Solar',
    kind: 'Total',
    title: 'Total Solar Eclipse',
    peakUtcIso: '2030-11-25T06:50:00Z',
    totalityDuration: '3m 44s',
    visibility: 'Totality across southern Africa, Indian Ocean, and Australia; partial in Indonesia & Antarctica.',
  },
  {
    id: '2030-12-09-lunar',
    category: 'Lunar',
    kind: 'Penumbral',
    title: 'Penumbral Lunar Eclipse',
    peakUtcIso: '2030-12-09T22:28:00Z',
    visibility: 'Americas, Europe, Africa, and Asia.',
  },
];

export function getMoonPhaseName(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return 'New Moon';
  if (phase < 0.22) return 'Waxing Crescent';
  if (phase < 0.28) return 'First Quarter';
  if (phase < 0.47) return 'Waxing Gibbous';
  if (phase < 0.53) return 'Full Moon';
  if (phase < 0.72) return 'Waning Gibbous';
  if (phase < 0.78) return 'Last Quarter';
  return 'Waning Crescent';
}

export function getMoonPhaseEmoji(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return '🌑';
  if (phase < 0.22) return '🌒';
  if (phase < 0.28) return '🌓';
  if (phase < 0.47) return '🌔';
  if (phase < 0.53) return '🌕';
  if (phase < 0.72) return '🌖';
  if (phase < 0.78) return '🌗';
  return '🌘';
}

/**
 * Finds the next exact UTC instant for each of the 4 major lunar phases
 * (New Moon, First Quarter, Full Moon, Last Quarter) using SunCalc phase scanning.
 */
export function getUpcomingMajorMoonPhases(fromUtc: DateTime): MajorMoonPhase[] {
  const targets: {
    name: MajorMoonPhase['name'];
    emoji: string;
    targetPhase: number;
  }[] = [
    { name: 'New Moon', emoji: '🌑', targetPhase: 0 },
    { name: 'First Quarter', emoji: '🌓', targetPhase: 0.25 },
    { name: 'Full Moon', emoji: '🌕', targetPhase: 0.5 },
    { name: 'Last Quarter', emoji: '🌗', targetPhase: 0.75 },
  ];

  const startMs = fromUtc.toMillis();
  const stepMs = 3 * 3600 * 1000; // 3-hour scan over next 32 days
  const maxSteps = Math.ceil((32 * 24) / 3);

  const angularDist = (a: number, b: number) => {
    const d = Math.abs(a - b);
    return Math.min(d, 1 - d);
  };

  return targets
    .map((t) => {
      let bestMs = startMs;
      let bestErr = 1;

      for (let i = 1; i <= maxSteps; i += 1) {
        const ms = startMs + i * stepMs;
        const p = SunCalc.getMoonIllumination(new Date(ms)).phase;
        const err = angularDist(p, t.targetPhase);
        if (err < bestErr) {
          bestErr = err;
          bestMs = ms;
        }
      }

      // Refine to the nearest 10 minutes around the minimum
      let refinedMs = bestMs;
      let refinedErr = bestErr;
      const tenMinMs = 10 * 60 * 1000;
      for (let offset = -18; offset <= 18; offset += 1) {
        const ms = bestMs + offset * tenMinMs;
        if (ms <= startMs) continue;
        const p = SunCalc.getMoonIllumination(new Date(ms)).phase;
        const err = angularDist(p, t.targetPhase);
        if (err < refinedErr) {
          refinedErr = err;
          refinedMs = ms;
        }
      }

      return {
        ...t,
        utcDt: DateTime.fromMillis(refinedMs, { zone: 'UTC' }),
      };
    })
    .sort((a, b) => a.utcDt.toMillis() - b.utcDt.toMillis());
}