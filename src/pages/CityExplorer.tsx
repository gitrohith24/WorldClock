import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DateTime } from 'luxon';
import {
  Search,
  Plus,
  Star,
  ArrowUpRight,
  RefreshCw,
  CalendarRange,
  Trash2,
  X,
  Check,
  Sunrise,
  Sunset,
  MapPin,
} from 'lucide-react';
import type { City } from '../types';
import { CITIES } from '../data/cities';
import { useSettings } from '../context/SettingsContext';
import { useLiveTime } from '../hooks/useLiveTime';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getCitySunTimes,
  getDstAlert,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

const REGIONS: ('All' | 'Popular' | 'Custom' | City['region'])[] = [
  'All',
  'Popular',
  'Custom',
  'Americas',
  'Europe',
  'Asia',
  'Oceania',
  'Middle East & Africa',
];

const FALLBACK_IANA_ZONES = [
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

function getSupportedIanaZones(): string[] {
  try {
    const intlWithZones = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
    };
    const zones = intlWithZones.supportedValuesOf?.('timeZone');
    if (Array.isArray(zones) && zones.length > 0) return zones;
  } catch {
    // Fallback if runtime lacks Intl.supportedValuesOf
  }
  return FALLBACK_IANA_ZONES;
}

export const CityExplorer: React.FC = () => {
  const {
    settings,
    allCities,
    customCities,
    findCityById,
    addCustomCity,
    removeCustomCity,
    toggleFavoriteCity,
  } = useSettings();
  const now = useLiveTime();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [search, setSearch] = useState('');
  const [regionTab, setRegionTab] =
    useState<(typeof REGIONS)[number]>('All');
  const [creatorOpen, setCreatorOpen] = useState(false);

  // Custom City Form State
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [region, setRegion] = useState<City['region']>('Asia');
  const [iana, setIana] = useState('Asia/Kolkata');
  const [lat, setLat] = useState('12.97');
  const [lon, setLon] = useState('77.59');
  const [airportCode, setAirportCode] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const ianaZones = useMemo(() => getSupportedIanaZones(), []);

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCities.filter((city) => {
      const matchesTab =
        regionTab === 'All'
          ? true
          : regionTab === 'Popular'
          ? (city.tier ?? 1) === 1
          : regionTab === 'Custom'
          ? Boolean(city.isCustom)
          : city.region === regionTab;

      const matchesQuery =
        !q ||
        city.name.toLowerCase().includes(q) ||
        city.country.toLowerCase().includes(q) ||
        city.iana.toLowerCase().includes(q) ||
        city.airportCode.toLowerCase().includes(q);

      return matchesTab && matchesQuery;
    });
  }, [allCities, search, regionTab]);

  const handleCreateCustomCity = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedName = name.trim();
    const trimmedCountry = country.trim();
    const parsedLat = Number(lat);
    const parsedLon = Number(lon);

    if (!trimmedName || !trimmedCountry) {
      setFormError('Please enter both a city name and country name.');
      return;
    }

    if (!DateTime.now().setZone(iana).isValid) {
      setFormError(`"${iana}" is not a valid IANA time zone identifier.`);
      return;
    }

    if (
      Number.isNaN(parsedLat) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      Number.isNaN(parsedLon) ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      setFormError(
        'Latitude must be between -90 and 90, and Longitude between -180 and 180.'
      );
      return;
    }

    const created = addCustomCity({
      name: trimmedName,
      country: trimmedCountry,
      countryCode: countryCode.trim().toUpperCase().slice(0, 2) || 'UN',
      region,
      iana,
      lat: parsedLat,
      lon: parsedLon,
      airportCode:
        airportCode.trim().toUpperCase().slice(0, 4) ||
        trimmedName.slice(0, 3).toUpperCase(),
      currency: currency.trim().toUpperCase().slice(0, 3) || 'USD',
    });

    setFormSuccess(
      `Added ${created.name} (${created.iana}) and pinned it to your Dashboard.`
    );
    setName('');
    setCountry('');
    setAirportCode('');
    setRegionTab('Custom');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            City Explorer
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Browse {allCities.length} global and custom cities by region or IANA
            zone, or create your own saved location.
          </p>
        </div>

        <button
          onClick={() => {
            setCreatorOpen((prev) => !prev);
            setFormError(null);
            setFormSuccess(null);
          }}
          className="wc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
        >
          {creatorOpen ? (
            <>
              <X className="h-4 w-4" />
              Close Creator
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Add Custom City
            </>
          )}
        </button>
      </div>

      {/* Custom City Creator Panel */}
      {creatorOpen && (
        <form
          onSubmit={handleCreateCustomCity}
          className="wc-card space-y-4 p-5"
          style={{ borderColor: 'var(--accent-primary)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin
                className="h-4 w-4"
                style={{ color: 'var(--accent-primary)' }}
              />
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Custom City Creator
              </h2>
            </div>
            <span
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Saved locally across all pages
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              City / Town Name *
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kochi or Austin"
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Country Name *
              <input
                type="text"
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g., India"
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              ISO Country Code (2 letters)
              <input
                type="text"
                maxLength={2}
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                placeholder="IN"
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs uppercase"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Region
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as City['region'])}
                className="wc-input mt-1 w-full px-3 py-2 text-xs"
              >
                <option value="Asia">Asia</option>
                <option value="Europe">Europe</option>
                <option value="Americas">Americas</option>
                <option value="Oceania">Oceania</option>
                <option value="Middle East & Africa">
                  Middle East & Africa
                </option>
              </select>
            </label>

            <label
              className="text-xs font-medium lg:col-span-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              IANA Time Zone *
              <select
                value={iana}
                onChange={(e) => setIana(e.target.value)}
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
              >
                {ianaZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Latitude (-90 to 90)
              <input
                type="number"
                step="0.0001"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Longitude (-180 to 180)
              <input
                type="number"
                step="0.0001"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Airport / Short Code
              <input
                type="text"
                maxLength={4}
                value={airportCode}
                onChange={(e) => setAirportCode(e.target.value.toUpperCase())}
                placeholder="e.g., COK"
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs uppercase"
              />
            </label>

            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Currency Code
              <input
                type="text"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                placeholder="INR"
                className="wc-input mt-1 w-full px-3 py-2 font-mono text-xs uppercase"
              />
            </label>
          </div>

          {formError && (
            <div
              className="rounded-xl px-3.5 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--status-warning-soft)',
                color: 'var(--status-warning)',
              }}
            >
              {formError}
            </div>
          )}

          {formSuccess && (
            <div
              className="flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--status-success-soft)',
                color: 'var(--status-success)',
              }}
            >
              <Check className="h-4 w-4" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreatorOpen(false)}
              className="wc-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="wc-btn-primary px-5 py-2 text-xs">
              Save & Pin City
            </button>
          </div>
        </form>
      )}

      {/* Search & Region Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-secondary)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by city, country, airport code, or IANA zone (e.g., Europe/Zurich)..."
            className="wc-input w-full py-3 pl-11 pr-4 text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {REGIONS.map((tab) => {
            const active = regionTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setRegionTab(tab)}
                className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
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
                {tab}
                {tab === 'Custom' && (
                  <span className="ml-1.5 rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
                    {customCities.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Directory */}
      {filteredCities.length === 0 ? (
        <div className="wc-card p-10 text-center">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {regionTab === 'Custom'
              ? 'You have not created any custom cities yet. Click "Add Custom City" above to add your hometown or office.'
              : 'No cities matched your search query.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredCities.map((city) => {
            const isFavorite = settings.favoriteCityIds.includes(city.id);
            const sun = getCitySunTimes(
              now,
              city.lat,
              city.lon,
              city.iana,
              settings.use24Hour
            );
            const dst = getDstAlert(now, city.iana);

            return (
              <div
                key={city.id}
                className="wc-card flex flex-col justify-between gap-4 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-lg" aria-hidden="true">
                        {countryCodeToFlag(city.countryCode)}
                      </span>
                      <h3
                        className="truncate text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {city.name}
                      </h3>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {getUtcOffsetString(now, city.iana)}
                      </span>
                      {city.isCustom && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--status-success-soft)',
                            color: 'var(--status-success)',
                          }}
                        >
                          CUSTOM
                        </span>
                      )}
                    </div>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {city.country} •{' '}
                      <span className="font-mono">{city.iana}</span>
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <div
                      className="wc-clock text-xl font-extrabold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatCityTime(
                        now,
                        city.iana,
                        settings.use24Hour,
                        false
                      )}
                    </div>
                    <div
                      className="text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatCityDate(now, city.iana)}
                    </div>
                  </div>
                </div>

                {/* Sun & DST Quick Metadata */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div className="flex items-center gap-3 font-mono">
                    <span className="inline-flex items-center gap-1">
                      <Sunrise
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--status-warning)' }}
                      />
                      {sun.sunrise}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sunset
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--status-warning)' }}
                      />
                      {sun.sunset}
                    </span>
                    <span>Daylight: {sun.dayLength}</span>
                  </div>

                  {dst && dst.hasUpcomingShift && (
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--status-warning)' }}
                    >
                      DST {dst.shiftDate}
                    </span>
                  )}
                </div>

                {/* Cross-Tool Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => toggleFavoriteCity(city.id)}
                      className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                      style={{
                        color: isFavorite
                          ? 'var(--status-warning)'
                          : 'var(--text-primary)',
                      }}
                    >
                      <Star
                        className="h-3 w-3"
                        fill={isFavorite ? 'currentColor' : 'none'}
                      />
                      {isFavorite ? 'Pinned' : 'Pin'}
                    </button>

                    <Link
                      to={`/converter?from=${homeCity.id}&to=${city.id}`}
                      className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Convert
                    </Link>

                    <Link
                      to={`/planner?cities=${homeCity.id},${city.id}`}
                      className="wc-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px]"
                    >
                      <CalendarRange className="h-3 w-3" />
                      Meet
                    </Link>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {city.isCustom && (
                      <button
                        onClick={() => removeCustomCity(city.id)}
                        title="Delete custom city"
                        className="wc-btn-secondary p-1.5"
                        style={{ color: 'var(--status-warning)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <Link
                      to={`/city-info?city=${city.id}`}
                      className="wc-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                    >
                      Details
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};