import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  Globe,
  Orbit,
  Compass,
  CloudSun,
  Sun,
  MoonStar,
  Leaf,
  Moon,
  Eclipse,
  RefreshCw,
  SlidersHorizontal,
  Calendar,
  TrendingUp,
  CalendarRange,
  Users,
  PlaneTakeoff,
  Terminal,
  Wrench,
  Settings,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useSettings } from '../context/SettingsContext';
import { useLiveTime } from '../hooks/useLiveTime';
import { CITIES } from '../data/cities';
import { formatCityTime, getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const NAV_GROUPS = [
  {
    heading: 'Explore',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutGrid },
      { to: '/globe', label: 'Globe', icon: Orbit },
      { to: '/map', label: 'World Map', icon: Globe },
      { to: '/weather', label: 'Weather', icon: CloudSun },
      { to: '/cities', label: 'City Explorer', icon: Compass },
      { to: '/day-night', label: 'Day & Night', icon: MoonStar },
      { to: '/city-info', label: 'City Information', icon: Sun },
    ],
  },
  {
    heading: 'Sky & Astronomy',
    items: [
      { to: '/seasons', label: 'Seasons', icon: Leaf },
      { to: '/moon-phases', label: 'Moon Phases', icon: Moon },
      { to: '/eclipses', label: 'Eclipses', icon: Eclipse },
      { to: '/calendar', label: 'Calendar', icon: Calendar },
    ],
  },
  {
    heading: 'Convert',
    items: [
      { to: '/converter', label: 'Time Converter', icon: RefreshCw },
      { to: '/compare', label: 'Time Comparison', icon: SlidersHorizontal },
      { to: '/markets', label: 'Global Markets', icon: TrendingUp },
    ],
  },
  {
    heading: 'Connect & Tools',
    items: [
      { to: '/planner', label: 'Meeting Planner', icon: CalendarRange },
      { to: '/team', label: 'Team Dashboard', icon: Users },
      { to: '/travel', label: 'Travel', icon: PlaneTakeoff },
      { to: '/developer-tools', label: 'Developer Tools', icon: Terminal },
      { to: '/tools', label: 'Time Tools', icon: Wrench },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onClose }) => {
  const { settings, updateSettings, findCityById } = useSettings();
  const now = useLiveTime();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];
  const homeTime = formatCityTime(
    now,
    homeCity.iana,
    settings.use24Hour,
    settings.showSeconds
  );
  const homeOffset = getUtcOffsetString(now, homeCity.iana);

  const sidebarContent = (
    <div
      className="flex h-full flex-col justify-between px-3.5 py-4"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-subtle)',
      }}
    >
      <div className="overflow-y-auto pr-0.5">
        {/* Brand Header with Custom WorldClock Logo */}
        <div
          className="flex items-center justify-between px-2 pb-4"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <BrandLogo size="md" shape="circle" />
            <div>
              <span
                className="block text-base font-extrabold tracking-tight"
                style={{
                  fontFamily: 'Manrope, sans-serif',
                  color: 'var(--text-primary)',
                }}
              >
                WorldClock
              </span>
              <span
                className="block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Global Time Platform
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 lg:hidden"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="wc-elevated mt-4 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span
              className="truncate font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              {countryCodeToFlag(homeCity.countryCode)}{' '}
              {homeCity.name.toUpperCase()}
            </span>
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              {homeOffset}
            </span>
          </div>
          <div
            className="wc-clock mt-1 text-xl font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {homeTime}
          </div>
        </div>

        <nav className="mt-5 space-y-5" aria-label="Primary Navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <div
                className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onClose}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
                      style={({ isActive }) => ({
                        backgroundColor: isActive
                          ? 'var(--accent-soft)'
                          : 'transparent',
                        color: isActive
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                        border: isActive
                          ? '1px solid var(--accent-primary)'
                          : '1px solid transparent',
                      })}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div
        className="mt-4 pt-3"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="wc-elevated flex items-center justify-between px-3 py-2">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Clock Format
          </span>
          <button
            onClick={() =>
              updateSettings({ use24Hour: !settings.use24Hour })
            }
            className="rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            {settings.use24Hour ? '24-HOUR' : '12-HOUR'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};