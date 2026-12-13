import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutGrid,
  Orbit,
  Globe,
  CloudSun,
  Compass,
  MoonStar,
  Leaf,
  Moon,
  Eclipse,
  RefreshCw,
  SlidersHorizontal,
  CalendarRange,
  Users,
  PlaneTakeoff,
  Terminal,
  Sun,
  Calendar,
  Wrench,
  TrendingUp,
  Settings,
  Sparkles,
  ArrowRight,
  CornerDownLeft,
  X,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useLiveTime } from '../hooks/useLiveTime';
import {
  formatCityTime,
  getUtcOffsetString,
  parseNaturalTimeQuery,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Pages' | 'Cities';
  title: string;
  subtitle: string;
  rightLabel?: string;
  icon?: React.ReactNode;
  flag?: string;
  path: string;
}

const PAGE_COMMANDS: Omit<PaletteItem, 'group'>[] = [
  {
    id: 'page-dashboard',
    title: 'Dashboard',
    subtitle: 'Live clocks, favorite cities & world overview',
    icon: <LayoutGrid className="h-4 w-4" />,
    path: '/',
  },
  {
    id: 'page-globe',
    title: '3D Globe & Solar Space',
    subtitle: 'Photorealistic Earth globe, Sun, Moon, planets & starfield',
    icon: <Orbit className="h-4 w-4" />,
    path: '/globe',
  },
  {
    id: 'page-map',
    title: 'Interactive World Map',
    subtitle: '25x zoomable map, day/night terminator & UTC meridians',
    icon: <Globe className="h-4 w-4" />,
    path: '/map',
  },
  {
    id: 'page-weather',
    title: 'Global Weather',
    subtitle: '24-hour & 7-day forecasts, air quality (AQI) & UV index',
    icon: <CloudSun className="h-4 w-4" />,
    path: '/weather',
  },
  {
    id: 'page-seasons',
    title: 'Seasons, Equinoxes & Solstices',
    subtitle: 'Hemisphere seasons, exact turning points & live countdowns',
    icon: <Leaf className="h-4 w-4" />,
    path: '/seasons',
  },
  {
    id: 'page-moon',
    title: 'Moon Phases & Lunar Calendar',
    subtitle: 'Live illumination, moonrise/moonset & monthly lunar calendar',
    icon: <Moon className="h-4 w-4" />,
    path: '/moon-phases',
  },
  {
    id: 'page-eclipses',
    title: 'Solar & Lunar Eclipses (2026–2030)',
    subtitle: 'Verified NASA eclipse catalog, peak countdowns & visibility',
    icon: <Eclipse className="h-4 w-4" />,
    path: '/eclipses',
  },
  {
    id: 'page-calendar',
    title: 'Global & Astronomical Calendar',
    subtitle: 'Monthly grid with moon phases, holidays & personal events',
    icon: <Calendar className="h-4 w-4" />,
    path: '/calendar',
  },
  {
    id: 'page-cities',
    title: 'City Explorer & Custom City Creator',
    subtitle: 'Browse 85+ cities or create custom saved locations',
    icon: <Compass className="h-4 w-4" />,
    path: '/cities',
  },
  {
    id: 'page-day-night',
    title: 'Day & Night Solar Explorer',
    subtitle: 'Seasonal daylight, equinox/solstice & sunrise/sunset now',
    icon: <MoonStar className="h-4 w-4" />,
    path: '/day-night',
  },
  {
    id: 'page-city-info',
    title: 'City Information',
    subtitle: 'Sunrise, sunset, live weather & flight distance estimator',
    icon: <Sun className="h-4 w-4" />,
    path: '/city-info',
  },
  {
    id: 'page-converter',
    title: 'Time Zone Converter',
    subtitle: 'Multi-city instant conversion, swap & DST warnings',
    icon: <RefreshCw className="h-4 w-4" />,
    path: '/converter',
  },
  {
    id: 'page-compare',
    title: 'Time Comparison Timeline',
    subtitle: 'Synchronized 24-hour horizontal timeline with shared marker',
    icon: <SlidersHorizontal className="h-4 w-4" />,
    path: '/compare',
  },
  {
    id: 'page-planner',
    title: 'Meeting Planner',
    subtitle: 'Ranked overlap slots, saved plans & .ics invites',
    icon: <CalendarRange className="h-4 w-4" />,
    path: '/planner',
  },
  {
    id: 'page-team',
    title: 'Team Dashboard',
    subtitle: 'Teammate schedules, status & 24h availability heatmap',
    icon: <Users className="h-4 w-4" />,
    path: '/team',
  },
  {
    id: 'page-travel',
    title: 'Travel Intelligence',
    subtitle: 'Flight itineraries, trip countdowns & jet-lag guide',
    icon: <PlaneTakeoff className="h-4 w-4" />,
    path: '/travel',
  },
  {
    id: 'page-dev',
    title: 'Developer Tools',
    subtitle: 'Unix/Epoch, ISO 8601, IANA, DST checker & cron helper',
    icon: <Terminal className="h-4 w-4" />,
    path: '/developer-tools',
  },
  {
    id: 'page-markets',
    title: 'Global Markets',
    subtitle: 'Live stock exchange sessions & countdowns',
    icon: <TrendingUp className="h-4 w-4" />,
    path: '/markets',
  },
  {
    id: 'page-tools',
    title: 'Time Tools',
    subtitle: 'Stopwatch, timer, alarms, date calc & fullscreen clock',
    icon: <Wrench className="h-4 w-4" />,
    path: '/tools',
  },
  {
    id: 'page-settings',
    title: 'Settings & Personalization',
    subtitle: 'Themes, home city, clock format & saved data',
    icon: <Settings className="h-4 w-4" />,
    path: '/settings',
  },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
}) => {
  const navigate = useNavigate();
  const { settings, allCities } = useSettings();
  const now = useLiveTime();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const naturalResult = useMemo(
    () => parseNaturalTimeQuery(query, allCities, settings.use24Hour),
    [query, allCities, settings.use24Hour]
  );

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedPages: PaletteItem[] = PAGE_COMMANDS.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    ).map((p) => ({ ...p, group: 'Pages' }));

    const matchedCities: PaletteItem[] = allCities
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.airportCode.toLowerCase().includes(q) ||
          c.iana.toLowerCase().includes(q)
      )
      .slice(0, q ? 8 : 5)
      .map((c) => ({
        id: `city-${c.id}`,
        group: 'Cities',
        title: `${c.name}, ${c.country}`,
        subtitle: `${c.iana} • ${getUtcOffsetString(now, c.iana)}`,
        rightLabel: formatCityTime(now, c.iana, settings.use24Hour, false),
        flag: countryCodeToFlag(c.countryCode),
        path: `/city-info?city=${c.id}`,
      }));

    return [...matchedPages, ...matchedCities];
  }, [query, allCities, now, settings.use24Hour]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleSelectPath = (path: string) => {
    navigate(path);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev + 1) % items.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (naturalResult) {
          handleSelectPath(
            `/converter?from=${naturalResult.sourceCity.id}&to=${naturalResult.targetCity.id}`
          );
          return;
        }
        const chosen = items[selectedIndex];
        if (chosen) handleSelectPath(chosen.path);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, selectedIndex, naturalResult, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Global Quick Jump"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <Search
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--accent-primary)' }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Jump to a page, search cities, or type "3 pm Tokyo to London"...'
            className="w-full bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear query"
              className="rounded-md p-1 transition-colors"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd
            className="hidden rounded px-1.5 py-0.5 font-mono text-[10px] sm:inline-block"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            ESC
          </kbd>
        </div>

        {naturalResult && (
          <button
            onClick={() =>
              handleSelectPath(
                `/converter?from=${naturalResult.sourceCity.id}&to=${naturalResult.targetCity.id}`
              )
            }
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors"
            style={{
              backgroundColor: 'var(--status-success-soft)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2.5">
              <Sparkles
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--status-success)' }}
              />
              <div className="text-xs">
                <div
                  className="font-semibold"
                  style={{ color: 'var(--status-success)' }}
                >
                  Instant Time Conversion
                </div>
                <div
                  className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span>
                    {naturalResult.sourceFormatted} (
                    {naturalResult.sourceCity.name})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>
                    {naturalResult.targetFormatted} (
                    {naturalResult.targetCity.name})
                  </span>
                </div>
              </div>
            </div>
            <span
              className="text-[11px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Open Converter ↵
            </span>
          </button>
        )}

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div
              className="py-8 text-center text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              No matching pages or cities found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleSelectPath(item.path)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors"
                  style={{
                    backgroundColor: active
                      ? 'var(--accent-soft)'
                      : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-3 truncate">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: active
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {item.flag ? item.flag : item.icon}
                    </span>
                    <div className="truncate">
                      <div
                        className="truncate text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title}
                      </div>
                      <div
                        className="truncate text-[11px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="ml-3 flex shrink-0 items-center gap-2">
                    {item.rightLabel && (
                      <span
                        className="font-mono text-xs font-bold"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {item.rightLabel}
                      </span>
                    )}
                    {active && (
                      <CornerDownLeft
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className="flex items-center justify-between px-4 py-2 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderTop: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span>Use ↑ ↓ to navigate, Enter to jump</span>
          <span className="font-mono">{allCities.length} cities indexed</span>
        </div>
      </div>
    </div>
  );
};