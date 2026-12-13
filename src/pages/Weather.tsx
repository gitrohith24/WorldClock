import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  CloudSun,
  Sun,
  Moon,
  Cloud,
  CloudRain,
  CloudDrizzle,
  CloudSnow,
  CloudLightning,
  CloudFog,
  Wind,
  Droplets,
  Thermometer,
  Gauge,
  Umbrella,
  Sunrise,
  Sunset,
  RefreshCw,
  AlertTriangle,
  ArrowUpRight,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface CurrentWeather {
  time: string;
  temperatureC: number;
  apparentC: number;
  humidity: number;
  isDay: boolean;
  precipitationMm: number;
  weatherCode: number;
  cloudCover: number;
  pressureHpa: number;
  windKmh: number;
  windDirectionDeg: number;
}

interface HourlyForecastItem {
  timeIso: string;
  hourLabel: string;
  tempC: number;
  precipProb: number;
  weatherCode: number;
  isDay: boolean;
}

interface DailyForecastItem {
  dateIso: string;
  dayLabel: string;
  weatherCode: number;
  maxC: number;
  minC: number;
  sunriseIso: string;
  sunsetIso: string;
  uvMax: number;
  precipProbMax: number;
  windMaxKmh: number;
}

interface AirQualityData {
  usAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  uvIndex: number | null;
}

interface FullWeatherPayload {
  current: CurrentWeather;
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  airQuality: AirQualityData | null;
  fetchedAt: string;
}

interface PinnedMiniWeather {
  tempC: number;
  weatherCode: number;
  isDay: boolean;
}

function describeWmo(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1) return 'Mainly Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog & Mist';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing Rain';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code === 85 || code === 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed Conditions';
}

function renderWeatherIcon(
  code: number,
  isDay: boolean,
  className = 'h-5 w-5'
): React.ReactNode {
  if (code === 0 || code === 1) {
    return isDay ? (
      <Sun className={className} style={{ color: '#fbbf24' }} />
    ) : (
      <Moon className={className} style={{ color: '#8fa9d6' }} />
    );
  }
  if (code === 2) {
    return <CloudSun className={className} style={{ color: '#fbbf24' }} />;
  }
  if (code === 3) {
    return <Cloud className={className} style={{ color: '#94a3b8' }} />;
  }
  if (code === 45 || code === 48) {
    return <CloudFog className={className} style={{ color: '#94a3b8' }} />;
  }
  if (code >= 51 && code <= 57) {
    return <CloudDrizzle className={className} style={{ color: '#60a5fa' }} />;
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={className} style={{ color: '#3b82f6' }} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return <CloudSnow className={className} style={{ color: '#bae6fd' }} />;
  }
  if (code >= 95) {
    return <CloudLightning className={className} style={{ color: '#f59e0b' }} />;
  }
  return <CloudSun className={className} style={{ color: '#8fa9d6' }} />;
}

function degreesToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((deg % 360) / 45)) % 8;
  return dirs[idx < 0 ? idx + 8 : idx];
}

function getAqiCategory(aqi: number): {
  label: string;
  color: string;
  bg: string;
} {
  if (aqi <= 50) {
    return {
      label: 'Good',
      color: 'var(--status-success)',
      bg: 'var(--status-success-soft)',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      color: '#eab308',
      bg: 'rgba(234, 179, 8, 0.14)',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Sensitive Groups',
      color: 'var(--status-warning)',
      bg: 'var(--status-warning-soft)',
    };
  }
  return {
    label: 'Unhealthy',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.14)',
  };
}

function getUvLabel(uv: number): string {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very High';
  return 'Extreme';
}

export const Weather: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const selectedCity: City = useMemo(() => {
    const param = searchParams.get('city');
    if (param) {
      const found = findCityById(param);
      if (found) return found;
    }
    return homeCity;
  }, [searchParams, findCityById, homeCity]);

  const [useFahrenheit, setUseFahrenheit] = useState<boolean>(false);
  const [weather, setWeather] = useState<FullWeatherPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [pinnedSnapshots, setPinnedSnapshots] = useState<
    Record<string, PinnedMiniWeather>
  >({});

  const pinnedCities: City[] = useMemo(
    () =>
      settings.favoriteCityIds
        .map((id) => findCityById(id))
        .filter((c): c is City => Boolean(c))
        .slice(0, 6),
    [settings.favoriteCityIds, findCityById]
  );

  const fetchCityWeather = useCallback(async (city: City) => {
    setLoading(true);
    setError(null);

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m` +
      `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max` +
      `&timezone=auto&forecast_days=7`;

    const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}&current=us_aqi,pm2_5,pm10,uv_index`;

    try {
      const [forecastRes, aqRes] = await Promise.all([
        fetch(forecastUrl),
        fetch(aqUrl).catch(() => null),
      ]);

      if (!forecastRes.ok) {
        throw new Error('Forecast service unavailable');
      }

      const data = await forecastRes.json();
      const curr = data.current;

      const current: CurrentWeather = {
        time: curr.time,
        temperatureC: curr.temperature_2m,
        apparentC: curr.apparent_temperature,
        humidity: curr.relative_humidity_2m,
        isDay: curr.is_day === 1,
        precipitationMm: curr.precipitation ?? 0,
        weatherCode: curr.weather_code,
        cloudCover: curr.cloud_cover ?? 0,
        pressureHpa: curr.surface_pressure ?? 1013,
        windKmh: curr.wind_speed_10m,
        windDirectionDeg: curr.wind_direction_10m ?? 0,
      };

      // Slice 24 hours starting at the city's current local hour
      const hourlyTimes: string[] = data.hourly?.time ?? [];
      const currentHourPrefix = String(curr.time ?? '').slice(0, 13);
      let startIdx = hourlyTimes.findIndex((t) => t >= currentHourPrefix);
      if (startIdx < 0) startIdx = 0;

      const hourly: HourlyForecastItem[] = hourlyTimes
        .slice(startIdx, startIdx + 24)
        .map((iso, idx) => {
          const realIdx = startIdx + idx;
          const dt = DateTime.fromISO(iso);
          return {
            timeIso: iso,
            hourLabel:
              idx === 0
                ? 'Now'
                : dt.isValid
                ? dt.toFormat(settings.use24Hour ? 'HH:mm' : 'ha')
                : iso.slice(11, 16),
            tempC: data.hourly.temperature_2m[realIdx],
            precipProb: data.hourly.precipitation_probability?.[realIdx] ?? 0,
            weatherCode: data.hourly.weather_code[realIdx],
            isDay: (data.hourly.is_day?.[realIdx] ?? 1) === 1,
          };
        });

      const dailyTimes: string[] = data.daily?.time ?? [];
      const daily: DailyForecastItem[] = dailyTimes.map((dateIso, idx) => {
        const dt = DateTime.fromISO(dateIso);
        return {
          dateIso,
          dayLabel:
            idx === 0
              ? 'Today'
              : dt.isValid
              ? dt.toFormat('EEE, MMM d')
              : dateIso,
          weatherCode: data.daily.weather_code[idx],
          maxC: data.daily.temperature_2m_max[idx],
          minC: data.daily.temperature_2m_min[idx],
          sunriseIso: data.daily.sunrise?.[idx] ?? '',
          sunsetIso: data.daily.sunset?.[idx] ?? '',
          uvMax: data.daily.uv_index_max?.[idx] ?? 0,
          precipProbMax: data.daily.precipitation_probability_max?.[idx] ?? 0,
          windMaxKmh: data.daily.wind_speed_10m_max?.[idx] ?? 0,
        };
      });

      let airQuality: AirQualityData | null = null;
      if (aqRes && aqRes.ok) {
        const aqData = await aqRes.json();
        if (aqData?.current) {
          airQuality = {
            usAqi:
              typeof aqData.current.us_aqi === 'number'
                ? Math.round(aqData.current.us_aqi)
                : null,
            pm25:
              typeof aqData.current.pm2_5 === 'number'
                ? Number(aqData.current.pm2_5.toFixed(1))
                : null,
            pm10:
              typeof aqData.current.pm10 === 'number'
                ? Number(aqData.current.pm10.toFixed(1))
                : null,
            uvIndex:
              typeof aqData.current.uv_index === 'number'
                ? Number(aqData.current.uv_index.toFixed(1))
                : null,
          };
        }
      }

      setWeather({
        current,
        hourly,
        daily,
        airQuality,
        fetchedAt: DateTime.now().toFormat('HH:mm:ss'),
      });
      setLoading(false);
    } catch {
      setError(
        'Could not reach live weather servers. Check your internet connection and retry.'
      );
      setLoading(false);
    }
  }, [settings.use24Hour]);

  useEffect(() => {
    fetchCityWeather(selectedCity);
  }, [selectedCity, fetchCityWeather]);

  // Fetch compact weather cards for pinned cities
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      pinnedCities.map(async (city) => {
        try {
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,is_day`
          );
          if (!res.ok) return null;
          const json = await res.json();
          return {
            id: city.id,
            snap: {
              tempC: json.current.temperature_2m,
              weatherCode: json.current.weather_code,
              isDay: json.current.is_day === 1,
            } as PinnedMiniWeather,
          };
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const next: Record<string, PinnedMiniWeather> = {};
      results.forEach((r) => {
        if (r) next[r.id] = r.snap;
      });
      setPinnedSnapshots(next);
    });

    return () => {
      cancelled = true;
    };
  }, [pinnedCities]);

  const formatTemp = (celsius: number) =>
    useFahrenheit
      ? `${Math.round((celsius * 9) / 5 + 32)}°F`
      : `${Math.round(celsius)}°C`;

  const formatShortTemp = (celsius: number) =>
    useFahrenheit
      ? `${Math.round((celsius * 9) / 5 + 32)}°`
      : `${Math.round(celsius)}°`;

  const formatWind = (kmh: number) =>
    useFahrenheit
      ? `${Math.round(kmh * 0.621371)} mph`
      : `${Math.round(kmh)} km/h`;

  const weekBounds = useMemo(() => {
    if (!weather || weather.daily.length === 0) return { min: 0, max: 35 };
    const mins = weather.daily.map((d) => d.minC);
    const maxs = weather.daily.map((d) => d.maxC);
    const min = Math.min(...mins);
    const max = Math.max(...maxs);
    return { min, max: max === min ? min + 1 : max };
  }, [weather]);

  const todayDaily = weather?.daily[0] ?? null;
  const activeUv = weather?.airQuality?.uvIndex ?? todayDaily?.uvMax ?? 0;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Global Weather
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Live conditions, 24-hour hourly breakdown, 7-day forecast, and air
            quality synced to each city&apos;s local time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCity.id}
            onChange={(e) => setSearchParams({ city: e.target.value })}
            aria-label="Select city for weather forecast"
            className="wc-input px-3.5 py-2 text-xs font-medium"
          >
            {allCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} ({c.airportCode})
              </option>
            ))}
          </select>

          <button
            onClick={() => setUseFahrenheit((prev) => !prev)}
            className="wc-btn-secondary px-3 py-2 font-mono text-xs"
            title="Switch between Metric (°C, km/h) and Imperial (°F, mph)"
          >
            {useFahrenheit ? '°F / mph' : '°C / km/h'}
          </button>

          <button
            onClick={() => fetchCityWeather(selectedCity)}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            title="Refresh live weather"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Quick Pinned City Switcher Pills */}
      {pinnedCities.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {pinnedCities.map((city) => {
            const active = city.id === selectedCity.id;
            const snap = pinnedSnapshots[city.id];
            return (
              <button
                key={city.id}
                onClick={() => setSearchParams({ city: city.id })}
                className="flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active
                    ? 'var(--accent-primary)'
                    : 'var(--bg-surface)',
                  color: active ? '#ffffff' : 'var(--text-primary)',
                  border: active
                    ? '1px solid var(--accent-primary)'
                    : '1px solid var(--border-subtle)',
                }}
              >
                <span aria-hidden="true">
                  {countryCodeToFlag(city.countryCode)}
                </span>
                <span>{city.name}</span>
                {snap && (
                  <span className="ml-1 inline-flex items-center gap-1 font-mono opacity-90">
                    {renderWeatherIcon(
                      snap.weatherCode,
                      snap.isDay,
                      'h-3.5 w-3.5'
                    )}
                    {formatShortTemp(snap.tempC)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Loading / Error States */}
      {loading && !weather ? (
        <div
          className="wc-card p-12 text-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          Fetching live atmospheric forecast for {selectedCity.name}...
        </div>
      ) : error && !weather ? (
        <div
          className="wc-card flex flex-col items-center gap-3 p-10 text-center"
          style={{ borderColor: 'var(--status-warning)' }}
        >
          <AlertTriangle
            className="h-8 w-8"
            style={{ color: 'var(--status-warning)' }}
          />
          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {error}
          </p>
          <button
            onClick={() => fetchCityWeather(selectedCity)}
            className="wc-btn-primary px-4 py-2 text-xs"
          >
            Try Again
          </button>
        </div>
      ) : weather ? (
        <>
          {/* Hero Current Conditions + Local Clock */}
          <section
            className="wc-card p-6"
            style={{ borderColor: 'var(--accent-primary)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {countryCodeToFlag(selectedCity.countryCode)}{' '}
                    {selectedCity.name}, {selectedCity.country}
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {getUtcOffsetString(now, selectedCity.iana)}
                  </span>
                </div>

                <div className="flex items-center gap-4 pt-1">
                  <div className="wc-elevated flex h-16 w-16 items-center justify-center rounded-2xl">
                    {renderWeatherIcon(
                      weather.current.weatherCode,
                      weather.current.isDay,
                      'h-10 w-10'
                    )}
                  </div>
                  <div>
                    <div
                      className="wc-clock text-5xl font-extrabold tracking-tight"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatTemp(weather.current.temperatureC)}
                    </div>
                    <div
                      className="mt-0.5 text-sm font-semibold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {describeWmo(weather.current.weatherCode)}
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-4 pt-1 text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5" />
                    Feels like{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {formatTemp(weather.current.apparentC)}
                    </strong>
                  </span>
                  {todayDaily && (
                    <span className="font-mono">
                      H:{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatShortTemp(todayDaily.maxC)}
                      </strong>{' '}
                      • L:{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatShortTemp(todayDaily.minC)}
                      </strong>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5" />
                    {formatWind(weather.current.windKmh)}{' '}
                    {degreesToCompass(weather.current.windDirectionDeg)}
                  </span>
                </div>
              </div>

              {/* Right Side: Live Local Time & City Link */}
              <div className="wc-elevated flex min-w-[230px] flex-col justify-between gap-3 p-4">
                <div>
                  <div
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Live Local Time ({selectedCity.name})
                  </div>
                  <div
                    className="wc-clock mt-1 text-2xl font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatCityTime(
                      now,
                      selectedCity.iana,
                      settings.use24Hour,
                      settings.showSeconds
                    )}
                  </div>
                  <div
                    className="text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {formatCityDate(now, selectedCity.iana)}
                  </div>
                </div>

                <Link
                  to={`/city-info?city=${selectedCity.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Open Solar & Flight Almanac
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </section>

          {/* 24-Hour Hourly Forecast Strip */}
          <section className="wc-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                24-Hour Forecast ({selectedCity.name} Local Time)
              </h2>
              <span
                className="font-mono text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                Updated {weather.fetchedAt}
              </span>
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {weather.hourly.map((hr, idx) => (
                <div
                  key={hr.timeIso}
                  className="flex min-w-[78px] shrink-0 flex-col items-center gap-1.5 rounded-xl px-3 py-3 text-center"
                  style={{
                    backgroundColor:
                      idx === 0 ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                    border:
                      idx === 0
                        ? '1px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                  }}
                >
                  <span
                    className="font-mono text-[11px] font-semibold"
                    style={{
                      color:
                        idx === 0
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {hr.hourLabel}
                  </span>
                  <div className="my-0.5">
                    {renderWeatherIcon(hr.weatherCode, hr.isDay, 'h-5 w-5')}
                  </div>
                  <span
                    className="wc-clock text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatShortTemp(hr.tempC)}
                  </span>
                  <span
                    className="inline-flex items-center gap-0.5 font-mono text-[10px]"
                    style={{
                      color:
                        hr.precipProb >= 30
                          ? '#60a5fa'
                          : 'var(--text-muted)',
                    }}
                  >
                    <Droplets className="h-2.5 w-2.5" />
                    {hr.precipProb}%
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* 7-Day Forecast + Atmospheric & Air Quality Details */}
          <div className="grid gap-6 lg:grid-cols-5">
            {/* 7-Day Daily Forecast */}
            <section className="wc-card p-5 lg:col-span-3">
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                7-Day Forecast
              </h2>

              <div className="mt-4 space-y-2.5">
                {weather.daily.map((day) => {
                  const leftPct =
                    ((day.minC - weekBounds.min) /
                      (weekBounds.max - weekBounds.min)) *
                    100;
                  const widthPct = Math.max(
                    10,
                    ((day.maxC - day.minC) /
                      (weekBounds.max - weekBounds.min)) *
                      100
                  );

                  return (
                    <div
                      key={day.dateIso}
                      className="wc-elevated grid grid-cols-[110px_1fr_auto] items-center gap-3 px-3.5 py-2.5 text-xs sm:grid-cols-[125px_135px_1fr_auto]"
                    >
                      <div
                        className="font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {day.dayLabel}
                      </div>

                      <div className="hidden items-center gap-2 sm:flex">
                        {renderWeatherIcon(day.weatherCode, true, 'h-4 w-4')}
                        <span
                          className="truncate text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {describeWmo(day.weatherCode)}
                        </span>
                      </div>

                      {/* Temperature Range Bar */}
                      <div className="flex items-center gap-2">
                        <span
                          className="wc-clock w-8 text-right text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {formatShortTemp(day.minC)}
                        </span>
                        <div
                          className="relative h-2 flex-1 overflow-hidden rounded-full"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div
                            className="absolute inset-y-0 rounded-full"
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              background:
                                'linear-gradient(90deg, #5685f7 0%, #75c9a5 50%, #e99a83 100%)',
                            }}
                          />
                        </div>
                        <span
                          className="wc-clock w-8 text-[11px] font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatShortTemp(day.maxC)}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-1 font-mono text-[11px]"
                        style={{
                          color:
                            day.precipProbMax >= 30
                              ? '#60a5fa'
                              : 'var(--text-muted)',
                        }}
                      >
                        <Umbrella className="h-3 w-3" />
                        <span>{day.precipProbMax}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right Column: Air Quality & Atmospheric Metrics */}
            <section className="space-y-4 lg:col-span-2">
              {/* Air Quality Card */}
              <div className="wc-card p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className="h-5 w-5"
                      style={{ color: 'var(--status-success)' }}
                    />
                    <h2
                      className="text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Air Quality (US AQI)
                    </h2>
                  </div>

                  {weather.airQuality?.usAqi !== null &&
                    weather.airQuality?.usAqi !== undefined && (
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: getAqiCategory(
                            weather.airQuality.usAqi
                          ).bg,
                          color: getAqiCategory(weather.airQuality.usAqi).color,
                        }}
                      >
                        {getAqiCategory(weather.airQuality.usAqi).label}
                      </span>
                    )}
                </div>

                {weather.airQuality?.usAqi !== null &&
                weather.airQuality?.usAqi !== undefined ? (
                  <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                    <div className="wc-elevated p-3">
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        US AQI
                      </div>
                      <div
                        className="wc-clock mt-1 text-xl font-extrabold"
                        style={{
                          color: getAqiCategory(weather.airQuality.usAqi).color,
                        }}
                      >
                        {weather.airQuality.usAqi}
                      </div>
                    </div>
                    <div className="wc-elevated p-3">
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        PM2.5
                      </div>
                      <div
                        className="wc-clock mt-1 text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {weather.airQuality.pm25 ?? '--'}
                      </div>
                      <div
                        className="text-[9px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        µg/m³
                      </div>
                    </div>
                    <div className="wc-elevated p-3">
                      <div
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        PM10
                      </div>
                      <div
                        className="wc-clock mt-1 text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {weather.airQuality.pm10 ?? '--'}
                      </div>
                      <div
                        className="text-[9px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        µg/m³
                      </div>
                    </div>
                  </div>
                ) : (
                  <p
                    className="mt-3 text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Air quality telemetry is temporarily unavailable for this
                    location.
                  </p>
                )}
              </div>

              {/* Atmospheric Details 2x3 Grid */}
              <div className="wc-card p-5">
                <h2
                  className="text-base font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Atmospheric Details
                </h2>

                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Sun className="h-3.5 w-3.5" />
                      <span>UV Index</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {activeUv.toFixed(1)} • {getUvLabel(activeUv)}
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Droplets className="h-3.5 w-3.5" />
                      <span>Humidity</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {weather.current.humidity}%
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Wind className="h-3.5 w-3.5" />
                      <span>Wind</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatWind(weather.current.windKmh)}{' '}
                      {degreesToCompass(weather.current.windDirectionDeg)}
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Gauge className="h-3.5 w-3.5" />
                      <span>Pressure</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {Math.round(weather.current.pressureHpa)} hPa
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      <span>Cloud Cover</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {weather.current.cloudCover}%
                    </div>
                  </div>

                  <div className="wc-elevated p-3">
                    <div
                      className="flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Umbrella className="h-3.5 w-3.5" />
                      <span>Precipitation</span>
                    </div>
                    <div
                      className="wc-clock mt-1 text-base font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {weather.current.precipitationMm.toFixed(1)} mm
                    </div>
                  </div>
                </div>

                {/* Sunrise / Sunset Footer */}
                {todayDaily && todayDaily.sunriseIso && todayDaily.sunsetIso && (
                  <div
                    className="mt-3 flex items-center justify-between pt-3 font-mono text-xs"
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sunrise
                        className="h-4 w-4"
                        style={{ color: 'var(--status-warning)' }}
                      />
                      {DateTime.fromISO(todayDaily.sunriseIso).toFormat(
                        settings.use24Hour ? 'HH:mm' : 'hh:mm a'
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sunset
                        className="h-4 w-4"
                        style={{ color: 'var(--status-warning)' }}
                      />
                      {DateTime.fromISO(todayDaily.sunsetIso).toFormat(
                        settings.use24Hour ? 'HH:mm' : 'hh:mm a'
                      )}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Attribution Footer */}
          <div
            className="text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Live meteorological and air quality data provided by{' '}
            <strong>Open-Meteo Forecast &amp; Air Quality API</strong> (online
            source).
          </div>
        </>
      ) : null}
    </div>
  );
};