import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Monitor,
  Settings,
  ChevronDown,
  Sparkles,
  Orbit,
  CloudSun,
  Compass,
  MoonStar,
  Leaf,
  Eclipse,
  Calendar,
  SlidersHorizontal,
  Users,
  PlaneTakeoff,
  Terminal,
  Wrench,
  LayoutGrid,
  Globe,
  RefreshCw,
  CalendarRange,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FloatingMiniClock } from './FloatingMiniClock';
import { CommandPalette } from './CommandPalette';
import { useSettings } from '../context/SettingsContext';
import { useLiveTime } from '../hooks/useLiveTime';
import { CITIES } from '../data/cities';
import type { ThemeMode } from '../types';

interface LayoutProps {
  children: React.ReactNode;
}

const PRIMARY_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/map', label: 'World Map', icon: Globe },
  { to: '/converter', label: 'Converter', icon: RefreshCw },
  { to: '/planner', label: 'Meeting Planner', icon: CalendarRange },
  { to: '/markets', label: 'Global Markets', icon: TrendingUp },
  { to: '/moon-phases', label: 'Sky & Astronomy', icon: Moon },
];

const MORE_NAV = [
  { to: '/globe', label: '3D Globe & Solar Space', icon: Orbit },
  { to: '/weather', label: 'Global Weather & AQI', icon: CloudSun },
  { to: '/seasons', label: 'Seasons & Solstices', icon: Leaf },
  { to: '/eclipses', label: 'Solar & Lunar Eclipses', icon: Eclipse },
  { to: '/calendar', label: 'Global Calendar', icon: Calendar },
  { to: '/cities', label: 'City Explorer', icon: Compass },
  { to: '/day-night', label: 'Day & Night Explorer', icon: MoonStar },
  { to: '/city-info', label: 'City Information', icon: Sun },
  { to: '/compare', label: 'Time Comparison', icon: SlidersHorizontal },
  { to: '/team', label: 'Team Dashboard', icon: Users },
  { to: '/travel', label: 'Travel Intelligence', icon: PlaneTakeoff },
  { to: '/developer-tools', label: 'Developer Tools', icon: Terminal },
  { to: '/tools', label: 'Time Tools & Fullscreen', icon: Wrench },
  { to: '/intro', label: 'Replay Intro Slideshow', icon: Sparkles },
];

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();
  const now = useLiveTime();
  const { settings, updateSettings, findCityById } = useSettings();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];
  const homeZoned = now.setZone(homeCity.iana);
  const utcTimeStr = now.toUTC().toFormat('HH:mm:ss');
  const homeTimeStr = homeZoned.toFormat('HH:mm:ss');
  const homeAbbr =
    homeZoned.offsetNameShort && !homeZoned.offsetNameShort.startsWith('GMT')
      ? homeZoned.offsetNameShort
      : homeCity.airportCode;

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close More dropdown on outside click or route change
  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const currentIdx = order.indexOf(
      settings.theme === 'midnight' ? 'dark' : settings.theme
    );
    updateSettings({ theme: order[(currentIdx + 1) % order.length] });
  };

  const isAstroActive =
    location.pathname === '/moon-phases' ||
    location.pathname === '/seasons' ||
    location.pathname === '/eclipses';

  const isMoreActive = MORE_NAV.some(
    (item) =>
      item.to === location.pathname &&
      item.to !== '/seasons' &&
      item.to !== '/eclipses'
  );

  return (
    <div
      className="flex min-h-screen flex-col"
      style={{
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Top Horizontal Command Navigation Bar */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div className="mx-auto flex max-w-[1560px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          {/* Left: Brand Logo + WorldClock Split Wordmark */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="wc-btn-secondary p-2 xl:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <Link to="/" className="flex shrink-0 items-center gap-2.5">
              <BrandLogo size="sm" shape="circle" />
              <span
                className="text-lg font-extrabold tracking-tight"
                style={{ fontFamily: 'Manrope, sans-serif' }}
              >
                <span style={{ color: 'var(--text-primary)' }}>World</span>
                <span style={{ color: 'var(--accent-primary)' }}>Clock</span>
              </span>
            </Link>

            {/* Primary Horizontal Pill Nav Bar (Desktop) */}
            <nav
              aria-label="Primary Navigation"
              className="ml-2 hidden items-center gap-1 rounded-full p-1 xl:flex"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {PRIMARY_NAV.map((item) => {
                const isCustomActive =
                  item.to === '/moon-phases' && isAstroActive;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        isActive || isCustomActive
                          ? 'wc-nav-active'
                          : 'hover:opacity-90'
                      }`
                    }
                    style={({ isActive }) =>
                      isActive || isCustomActive
                        ? undefined
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {item.label}
                  </NavLink>
                );
              })}

              {/* More Modules Dropdown */}
              <div ref={moreRef} className="relative">
                <button
                  onClick={() => setMoreOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                    isMoreActive ? 'wc-nav-active' : ''
                  }`}
                  style={
                    isMoreActive
                      ? undefined
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <span>More</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      moreOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {moreOpen && (
                  <div
                    className="absolute left-0 top-full mt-2 grid w-[440px] grid-cols-2 gap-1 rounded-2xl p-2 shadow-2xl"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    {MORE_NAV.map((sub) => {
                      const Icon = sub.icon;
                      return (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors"
                          style={({ isActive }) => ({
                            backgroundColor: isActive
                              ? 'var(--accent-soft)'
                              : 'transparent',
                            color: isActive
                              ? 'var(--accent-primary)'
                              : 'var(--text-secondary)',
                          })}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          </div>

          {/* Right: Search Input, Live UTC & Local Time Badges, Theme & Settings */}
          <div className="flex items-center gap-2">
            {/* Search Pill (Opens Ctrl+K Palette) */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="wc-elevated hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs md:flex lg:w-56"
              style={{ color: 'var(--text-secondary)' }}
              aria-label="Search cities, timezones, coordinates"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 truncate text-left">
                Search cities, timezones...
              </span>
            </button>

            <button
              onClick={() => setPaletteOpen(true)}
              className="wc-btn-secondary p-2 md:hidden"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Live UTC Pill */}
            <div
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs sm:flex"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span
                className="font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                UTC
              </span>
              <span
                className="font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {utcTimeStr}
              </span>
            </div>

            {/* Live Home / Local Pill */}
            <div
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs lg:flex"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span
                className="font-bold"
                style={{ color: 'var(--text-secondary)' }}
              >
                {homeAbbr}
              </span>
              <span
                className="font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {homeTimeStr}
              </span>
            </div>

            {/* Compact Theme Toggle Icon */}
            <button
              onClick={cycleTheme}
              title={`Switch Theme (Current: ${settings.theme})`}
              aria-label="Switch Theme"
              className="wc-btn-secondary p-2"
            >
              {settings.theme === 'light' ? (
                <Sun
                  className="h-4 w-4"
                  style={{ color: 'var(--status-warning)' }}
                />
              ) : settings.theme === 'system' ? (
                <Monitor
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-primary)' }}
                />
              ) : (
                <Moon
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-primary)' }}
                />
              )}
            </button>

            {/* Settings Gear Button */}
            <Link
              to="/settings"
              title="Settings & Personalization"
              aria-label="Settings"
              className="wc-btn-secondary p-2"
              style={{
                borderColor:
                  location.pathname === '/settings'
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                color:
                  location.pathname === '/settings'
                    ? 'var(--accent-primary)'
                    : 'var(--text-primary)',
              }}
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col justify-between overflow-y-auto p-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderRight: '1px solid var(--border-subtle)',
            }}
          >
            <div>
              <div
                className="flex items-center justify-between pb-4"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <BrandLogo size="sm" shape="circle" />
                  <span
                    className="text-base font-extrabold"
                    style={{ fontFamily: 'Manrope, sans-serif' }}
                  >
                    World
                    <span style={{ color: 'var(--accent-primary)' }}>Clock</span>
                  </span>
                </div>
                <button
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-1">
                {[...PRIMARY_NAV, ...MORE_NAV].map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors"
                      style={({ isActive }) => ({
                        backgroundColor: isActive
                          ? 'var(--accent-soft)'
                          : 'transparent',
                        color: isActive
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                      })}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1">
        <div className="mx-auto max-w-[1560px] px-4 py-5 sm:px-6">
          {children}
        </div>
      </main>

      {/* Bottom Telemetry Status Bar */}
      <footer
        className="mt-auto"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <div
          className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] sm:px-6"
          style={{ color: 'var(--text-secondary)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: 'var(--status-success)' }}
            />
            <span>Synchronized with System Clock</span>
            <span style={{ color: 'var(--text-muted)' }}>·</span>
            <span>IANA Offset Tracker Active</span>
            <span style={{ color: 'var(--text-muted)' }}>·</span>
            <span className="font-mono">
              {homeZoned.toFormat('MMM d, yyyy')}
            </span>
          </div>

          <div
            className="hidden items-center gap-3 font-mono sm:flex"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>Press Ctrl + K to jump anywhere</span>
            <span>·</span>
            <span>WorldClock v2.0</span>
          </div>
        </div>
      </footer>

      {location.pathname !== '/' && <FloatingMiniClock />}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
};