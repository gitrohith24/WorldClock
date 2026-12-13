import React, { useMemo, useRef, useState } from 'react';
import {
  Home,
  Clock,
  Palette,
  Briefcase,
  Star,
  Search,
  RotateCcw,
  Download,
  Upload,
  Trash2,
  Check,
  Sun,
  Moon,
  Monitor,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { AppSettings, ThemeMode } from '../types';
import { useSettings } from '../context/SettingsContext';
import { getUtcOffsetString } from '../utils/timeUtils';
import { useLiveTime } from '../hooks/useLiveTime';
import { countryCodeToFlag } from '../utils/geoUtils';

export const Settings: React.FC = () => {
  const {
    settings,
    resolvedTheme,
    allCities,
    customCities,
    findCityById,
    setHomeCity,
    toggleFavoriteCity,
    updateSettings,
    resetSettings,
    clearAllSavedData,
  } = useSettings();
  const now = useLiveTime();

  const [citySearch, setCitySearch] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return allCities;
    return allCities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.airportCode.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.iana.toLowerCase().includes(q)
    );
  }, [allCities, citySearch]);

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      customCities,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'worldclock-backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice('Backup exported as worldclock-backup.json.');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming: Partial<AppSettings> = parsed.settings ?? parsed;
        if (incoming && typeof incoming === 'object') {
          updateSettings({
            homeCityId:
              typeof incoming.homeCityId === 'string'
                ? incoming.homeCityId
                : settings.homeCityId,
            favoriteCityIds: Array.isArray(incoming.favoriteCityIds)
              ? incoming.favoriteCityIds
              : settings.favoriteCityIds,
            use24Hour:
              typeof incoming.use24Hour === 'boolean'
                ? incoming.use24Hour
                : settings.use24Hour,
            showSeconds:
              typeof incoming.showSeconds === 'boolean'
                ? incoming.showSeconds
                : settings.showSeconds,
            showAnalogClocks:
              typeof incoming.showAnalogClocks === 'boolean'
                ? incoming.showAnalogClocks
                : settings.showAnalogClocks,
            theme:
              incoming.theme === 'dark' ||
              incoming.theme === 'light' ||
              incoming.theme === 'system'
                ? incoming.theme
                : settings.theme,
            workStartHour:
              typeof incoming.workStartHour === 'number'
                ? incoming.workStartHour
                : settings.workStartHour,
            workEndHour:
              typeof incoming.workEndHour === 'number'
                ? incoming.workEndHour
                : settings.workEndHour,
            firstDayOfWeek:
              incoming.firstDayOfWeek === 'sunday' ||
              incoming.firstDayOfWeek === 'monday'
                ? incoming.firstDayOfWeek
                : settings.firstDayOfWeek,
          });
          showNotice('Preferences imported successfully.');
        }
      } catch {
        showNotice('Could not read JSON file. Please select a valid backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
            Settings and Personalization
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Configure your appearance theme, home city, clock display, calendar
            preferences, and local guest data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportBackup}
            className="hidden"
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>

          <button
            onClick={handleExportBackup}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Download
              className="h-3.5 w-3.5"
              style={{ color: 'var(--accent-primary)' }}
            />
            Export Backup
          </button>

          <button
            onClick={() => {
              resetSettings();
              showNotice('Display preferences reset to defaults.');
            }}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className="wc-card flex items-center gap-2 px-4 py-3 text-xs font-semibold"
          style={{
            borderColor: 'var(--status-success)',
            backgroundColor: 'var(--status-success-soft)',
            color: 'var(--status-success)',
          }}
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Top Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Primary Home City */}
        <div className="wc-card p-5">
          <div className="flex items-center gap-2">
            <Home
              className="h-5 w-5"
              style={{ color: 'var(--accent-primary)' }}
            />
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Primary Home City
            </h2>
          </div>
          <p
            className="mt-1 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            All relative offsets, market session conversions, and default
            planner anchors calculate from your home city.
          </p>

          <select
            value={homeCity.id}
            onChange={(e) => setHomeCity(e.target.value)}
            aria-label="Select primary home city"
            className="wc-input mt-4 w-full px-3.5 py-2.5 text-sm"
          >
            {allCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country} ({getUtcOffsetString(now, c.iana)})
              </option>
            ))}
          </select>
        </div>

        {/* 2. Appearance Theme (Dark / True Daylight Light / System) */}
        <div className="wc-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette
                className="h-5 w-5"
                style={{ color: 'var(--status-warning)' }}
              />
              <h2
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Appearance Theme
              </h2>
            </div>
            <span
              className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              Active: {resolvedTheme}
            </span>
          </div>
          <p
            className="mt-1 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            Switch between Midnight Navy dark mode, True Daylight light mode, or
            automatic OS sync.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'dark',
                  label: 'Midnight Navy',
                  sub: 'Dark mode',
                  icon: Moon,
                },
                {
                  id: 'light',
                  label: 'True Daylight',
                  sub: 'Light mode',
                  icon: Sun,
                },
                {
                  id: 'system',
                  label: 'System Auto',
                  sub: 'Matches OS',
                  icon: Monitor,
                },
              ] as {
                id: ThemeMode;
                label: string;
                sub: string;
                icon: React.FC<{ className?: string }>;
              }[]
            ).map((opt) => {
              const Icon = opt.icon;
              const active =
                settings.theme === opt.id ||
                (opt.id === 'dark' && settings.theme === 'midnight');
              return (
                <button
                  key={opt.id}
                  onClick={() => updateSettings({ theme: opt.id })}
                  className="flex flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-all"
                  style={{
                    backgroundColor: active
                      ? 'var(--accent-soft)'
                      : 'var(--bg-elevated)',
                    border: active
                      ? '1.5px solid var(--accent-primary)'
                      : '1px solid var(--border-subtle)',
                    color: active
                      ? 'var(--accent-primary)'
                      : 'var(--text-primary)',
                  }}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-xs font-bold">{opt.label}</span>
                  <span
                    className="text-[10px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {opt.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Clock Display Preferences */}
        <div className="wc-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Clock
              className="h-5 w-5"
              style={{ color: 'var(--status-success)' }}
            />
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Clock Display Options
            </h2>
          </div>

          <div className="space-y-3">
            {[
              {
                key: 'use24Hour' as const,
                title: '24-Hour Military Format',
                desc: 'Display 17:30 instead of 05:30 PM across all pages',
                checked: settings.use24Hour,
              },
              {
                key: 'showSeconds' as const,
                title: 'Show Live Seconds',
                desc: 'Include ticking :SS digits on dashboard and city clocks',
                checked: settings.showSeconds,
              },
              {
                key: 'showAnalogClocks' as const,
                title: 'Show Analog Watch Dials',
                desc: 'Render day/night analog watch faces alongside digital clocks',
                checked: settings.showAnalogClocks,
              },
            ].map((item) => (
              <label
                key={item.key}
                className="wc-elevated flex cursor-pointer items-center justify-between px-4 py-3"
              >
                <div>
                  <div
                    className="text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {item.title}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {item.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) =>
                    updateSettings({ [item.key]: e.target.checked })
                  }
                  className="h-4 w-4"
                  style={{ accentColor: 'var(--accent-primary)' }}
                />
              </label>
            ))}
          </div>
        </div>

        {/* 4. Working Hours & Calendar First Day of Week */}
        <div className="wc-card space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Briefcase
              className="h-5 w-5"
              style={{ color: 'var(--accent-primary)' }}
            />
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Working Hours & Calendar Week
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Workday Start Hour
              <select
                value={settings.workStartHour}
                onChange={(e) =>
                  updateSettings({ workStartHour: Number(e.target.value) })
                }
                className="wc-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              >
                {Array.from({ length: 13 }).map((_, idx) => {
                  const h = idx + 5;
                  return (
                    <option key={h} value={h}>
                      {h.toString().padStart(2, '0')}:00
                    </option>
                  );
                })}
              </select>
            </label>

            <label
              className="text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Workday End Hour
              <select
                value={settings.workEndHour}
                onChange={(e) =>
                  updateSettings({ workEndHour: Number(e.target.value) })
                }
                className="wc-input mt-1.5 w-full px-3 py-2 font-mono text-xs"
              >
                {Array.from({ length: 12 }).map((_, idx) => {
                  const h = idx + 12;
                  return (
                    <option key={h} value={h}>
                      {h.toString().padStart(2, '0')}:00
                    </option>
                  );
                })}
              </select>
            </label>
          </div>

          <div
            className="pt-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div
              className="mb-2 flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              <Calendar
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-primary)' }}
              />
              <span>Calendar First Day of Week</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['monday', 'sunday'] as const).map((day) => {
                const active = settings.firstDayOfWeek === day;
                return (
                  <button
                    key={day}
                    onClick={() => updateSettings({ firstDayOfWeek: day })}
                    className="rounded-xl py-2 text-xs font-semibold capitalize transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-soft)'
                        : 'var(--bg-elevated)',
                      color: active
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)',
                      border: active
                        ? '1px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    Starts on {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pinned Favourite Cities Manager */}
      <div className="wc-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Star
              className="h-5 w-5"
              style={{ color: 'var(--status-warning)' }}
              fill="currentColor"
            />
            <h2
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Pinned Dashboard Cities ({settings.favoriteCityIds.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-secondary)' }}
            />
            <input
              type="text"
              value={citySearch}
              onChange={(e) => setCitySearch(e.target.value)}
              placeholder={`Search ${allCities.length} cities to pin...`}
              className="wc-input w-full py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="mt-4 grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
          {filteredCities.map((city) => {
            const pinned = settings.favoriteCityIds.includes(city.id);
            return (
              <button
                key={city.id}
                onClick={() => toggleFavoriteCity(city.id)}
                className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-all"
                style={{
                  backgroundColor: pinned
                    ? 'var(--status-warning-soft)'
                    : 'var(--bg-elevated)',
                  border: pinned
                    ? '1px solid var(--status-warning)'
                    : '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="truncate pr-2">
                  <div className="truncate font-semibold">
                    {countryCodeToFlag(city.countryCode)} {city.name}
                  </div>
                  <div
                    className="text-[10px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {city.country} • {getUtcOffsetString(now, city.iana)}
                  </div>
                </div>
                <Star
                  className="h-4 w-4 shrink-0"
                  style={{
                    color: pinned
                      ? 'var(--status-warning)'
                      : 'var(--text-muted)',
                  }}
                  fill={pinned ? 'currentColor' : 'none'}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Local Data & Privacy Danger Zone */}
      <div
        className="wc-card flex flex-wrap items-center justify-between gap-4 p-5"
        style={{ borderColor: 'var(--status-warning)' }}
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            style={{ color: 'var(--status-warning)' }}
          />
          <div>
            <h2
              className="text-sm font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Guest Storage & Delete All Saved Data
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              WorldClock runs in guest mode with zero mandatory account signup.
              Deleting local data permanently clears custom cities, saved
              meetings, alarms, team schedules, and saved trips from this
              browser.
            </p>
          </div>
        </div>

        {!confirmClear ? (
          <button
            onClick={() => setConfirmClear(true)}
            className="wc-btn-secondary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 text-xs"
            style={{ color: 'var(--status-warning)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete All Local Data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setConfirmClear(false)}
              className="wc-btn-secondary px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                clearAllSavedData();
                setConfirmClear(false);
                showNotice('All locally stored WorldClock data has been deleted.');
              }}
              className="rounded-xl px-4 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--status-warning)' }}
            >
              Confirm Permanent Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
};