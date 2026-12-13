export interface City {
  id: string;
  name: string;
  country: string;
  countryCode: string; // ISO 3166-1 alpha-2 (e.g., 'IN', 'US', 'GB')
  region: 'Americas' | 'Europe' | 'Asia' | 'Oceania' | 'Middle East & Africa';
  iana: string; // IANA Time Zone identifier
  lat: number;
  lon: number;
  airportCode: string;
  currency: string;
  tier?: 1 | 2 | 3; // 1 = Global Hub, 2 = Major City, 3 = Regional City
  isCustom?: boolean;
  isPopular?: boolean;
}

export interface StockExchange {
  id: string;
  mic: string;
  name: string;
  shortName: string;
  cityId: string;
  iana: string;
  openHour: number;
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  tradingDays: number[]; // 1 = Monday ... 5 = Friday (Luxon weekday)
  currency: string;
}

export interface AlarmItem {
  id: string;
  label: string;
  time24: string; // "HH:mm"
  cityIana: string;
  enabled: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  cityId: string;
  workStartHour: number;
  workEndHour: number;
  workDays: number[]; // 1 = Mon .. 7 = Sun
}

export interface SavedTrip {
  id: string;
  title: string;
  originCityId: string;
  destCityId: string;
  departureIso: string; // Local ISO string in origin zone
  flightDurationHours: number;
  notes?: string;
}

export interface SavedMeetingPlan {
  id: string;
  title: string;
  participantCityIds: string[];
  dateIso: string;
  anchorHour: number;
  durationMinutes: number;
  notes?: string;
  createdAt: string;
}

export type ThemeMode = 'dark' | 'light' | 'system' | 'midnight';

export interface AppSettings {
  favoriteCityIds: string[];
  homeCityId: string;
  use24Hour: boolean;
  showSeconds: boolean;
  showAnalogClocks: boolean;
  theme: ThemeMode;
  workStartHour: number;
  workEndHour: number;
  firstDayOfWeek: 'monday' | 'sunday';
}