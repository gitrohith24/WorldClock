import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as SunCalc from 'suncalc';
import {
  Globe,
  RefreshCw,
  Users,
  Terminal,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sun,
  Moon,
  Monitor,
  Sparkles,
  Check,
  RotateCcw,
  Plane,
  Search,
  CloudSun,
  CalendarPlus,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { CITIES } from '../data/cities';
import { STOCK_EXCHANGES } from '../data/exchanges';
import { getMoonPhaseEmoji, getMoonPhaseName } from '../data/astronomy';
import type { City, ThemeMode } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { formatCityTime, getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface IntroSlideshowProps {
  onContinue: () => void;
}

type SlideId = 'welcome' | 'explore' | 'convert' | 'connect' | 'power';

interface SlideItem {
  id: SlideId;
  tag: string;
  headlineStart: string;
  headlineAccent: string;
  headlineEnd: string;
  subtitle: string;
  accentHex: string;
  accentSoft: string;
  icon: React.ReactNode;
  highlights: { title: string; detail: string }[];
}

const SLIDE_DURATION_MS = 6500;

const SLIDES: SlideItem[] = [
  {
    id: 'welcome',
    tag: 'Global Time Intelligence',
    headlineStart: 'One world. Every time zone. ',
    headlineAccent: 'Connected in real time.',
    headlineEnd: '',
    subtitle:
      'Command live global clocks, a photorealistic 3D Earth in solar space, atmospheric weather, and cross-border scheduling—all in one precision workspace.',
    accentHex: '#22d3ee',
    accentSoft: 'rgba(34, 211, 238, 0.14)',
    icon: <Sparkles className="h-4 w-4" />,
    highlights: [
      {
        title: '85+ Global Hubs & Custom Cities',
        detail: 'Deterministic IANA time-zone engine with zero manual offset drift.',
      },
      {
        title: '3D Earth, Weather & Sky',
        detail: 'NASA day/night globe, 7-day forecasts, Moon phases, and eclipses.',
      },
      {
        title: 'Offline-Ready PWA',
        detail: 'Instant guest storage, JSON backup, and Dark / Light / System themes.',
      },
    ],
  },
  {
    id: 'explore',
    tag: '01 · Explore',
    headlineStart: 'Orbit Earth, track ',
    headlineAccent: 'live weather & cosmic skies.',
    headlineEnd: '',
    subtitle:
      'Inspect real-time sunlight terminators on a 3D WebGL Earth, scrub solar & lunar eclipses, and check 24-hour forecasts with Air Quality.',
    accentHex: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.14)',
    icon: <Globe className="h-4 w-4" />,
    highlights: [
      {
        title: 'Interactive 3D Globe & Solar Space',
        detail: 'NASA Blue & Black Marble city lights, clouds, Moon, and 8 planets.',
      },
      {
        title: 'Global Weather & US AQI',
        detail: 'Hourly timelines, 7-day range bars, UV index, wind, and sunrise arcs.',
      },
      {
        title: 'Seasons, Moon & Eclipses',
        detail: 'Live cratered 3D Moon and interactive 2026–2030 eclipse simulator.',
      },
    ],
  },
  {
    id: 'convert',
    tag: '02 · Convert',
    headlineStart: 'Translate zones and ',
    headlineAccent: 'global markets effortlessly.',
    headlineEnd: '',
    subtitle:
      'Compare timelines side-by-side without mental math—backed by automatic DST gap/overlap detection and live stock exchange countdowns.',
    accentHex: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    icon: <RefreshCw className="h-4 w-4" />,
    highlights: [
      {
        title: 'DST-Aware Converter',
        detail: 'Flags spring-forward gaps & fall-back overlaps with shareable links.',
      },
      {
        title: '24-Hour Comparison Timeline',
        detail: 'Drag one shared cursor across work, stretch, and sleep hours.',
      },
      {
        title: 'Live Global Markets',
        detail: 'Real-time NYSE, LSE, NSE, and TSE session status & countdowns.',
      },
    ],
  },
  {
    id: 'connect',
    tag: '03 · Connect',
    headlineStart: 'Schedule remote teams and ',
    headlineAccent: 'global travel with clarity.',
    headlineEnd: '',
    subtitle:
      'Find fair meeting overlaps that respect everyone’s workday, visualize team availability in a 24-hour heatmap, and plan multi-zone flights.',
    accentHex: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.14)',
    icon: <Users className="h-4 w-4" />,
    highlights: [
      {
        title: 'Ranked Meeting Planner',
        detail: 'Scores fair overlap slots with saved plans and 1-click .ics invites.',
      },
      {
        title: 'Team Availability Heatmap',
        detail: '24-hour collaboration density calculated strictly from work schedules.',
      },
      {
        title: 'Travel Intelligence',
        detail: 'Auto-estimated flight times, trip countdowns, and circadian tips.',
      },
    ],
  },
  {
    id: 'power',
    tag: '04 · Built for Speed',
    headlineStart: 'Developer precision & ',
    headlineAccent: 'instant Ctrl + K command.',
    headlineEnd: '',
    subtitle:
      'Convert Unix epochs, inspect IANA DST rules, test 5-field cron schedules, or launch a distraction-free fullscreen studio clock in one click.',
    accentHex: '#a78bfa',
    accentSoft: 'rgba(167, 139, 250, 0.15)',
    icon: <Terminal className="h-4 w-4" />,
    highlights: [
      {
        title: 'Developer Time Suite',
        detail: 'Unix/Epoch, ISO 8601 validator, IANA/DST scanner, and Cron helper.',
      },
      {
        title: 'Natural-Language Ctrl + K',
        detail: 'Jump to any module or type "3 pm Tokyo to London" from anywhere.',
      },
      {
        title: 'Chronograph & Fullscreen Clock',
        detail: 'Precision stopwatch, countdown timer, world alarms, and studio mode.',
      },
    ],
  },
];

// Lightweight 60fps Starfield Backdrop Canvas (Zero Three.js overhead)
const CosmicStarfield: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let seed = 7919;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const stars = Array.from({ length: 140 }, () => ({
      x: rand(),
      y: rand(),
      r: 0.6 + rand() * 1.4,
      speed: 0.000018 + rand() * 0.00004,
      phase: rand() * Math.PI * 2,
      tint:
        rand() > 0.72
          ? '#67e8f9'
          : rand() > 0.45
          ? '#bfdbfe'
          : '#ffffff',
    }));

    let rafId = 0;
    const render = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      if (isDark) {
        for (const s of stars) {
          s.x = (s.x + s.speed) % 1;
          const twinkle = 0.35 + 0.65 * Math.sin(t * 0.0018 + s.phase);
          ctx.globalAlpha = twinkle * 0.8;
          ctx.fillStyle = s.tint;
          ctx.beginPath();
          ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};

export const IntroSlideshow: React.FC<IntroSlideshowProps> = ({
  onContinue,
}) => {
  const now = useLiveTime();
  const { settings, resolvedTheme, updateSettings, findCityById } =
    useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];
  const isDark = resolvedTheme === 'dark';

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [progress, setProgress] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  const isLastSlide = currentIndex === SLIDES.length - 1;
  const activeSlide = SLIDES[currentIndex];

  // Showcase Cities for Live Previews inside the Intro Slides
  const demoCities: City[] = useMemo(() => {
    const ids = ['new-york', 'london', homeCity.id, 'tokyo'];
    const resolved = Array.from(new Set(ids))
      .map((id) => findCityById(id))
      .filter((c): c is City => Boolean(c));
    return resolved.slice(0, 4);
  }, [homeCity.id, findCityById]);

  const moonLive = useMemo(() => {
    const illum = SunCalc.getMoonIllumination(now.toJSDate());
    return {
      pct: Math.round(illum.fraction * 100),
      name: getMoonPhaseName(illum.phase),
      emoji: getMoonPhaseEmoji(illum.phase),
    };
  }, [now]);

  const liveMarketsMini = useMemo(() => {
    return ['nyse', 'lse', 'nse', 'tse']
      .map((id) => STOCK_EXCHANGES.find((e) => e.id === id))
      .filter((ex): ex is NonNullable<typeof ex> => Boolean(ex))
      .map((ex) => {
        const local = now.setZone(ex.iana);
        const open = local.set({ hour: ex.openHour, minute: ex.openMinute });
        const close = local.set({ hour: ex.closeHour, minute: ex.closeMinute });
        const isOpen =
          ex.tradingDays.includes(local.weekday) &&
          local >= open &&
          local < close;
        return {
          short: ex.shortName.replace(' India', ''),
          time: local.toFormat('HH:mm'),
          isOpen,
        };
      });
  }, [now]);

  // Smooth Auto-Advance Progress Timer
  useEffect(() => {
    if (isPaused || isHovered) return;

    const tickMs = 50;
    const step = (tickMs / SLIDE_DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          if (currentIndex < SLIDES.length - 1) {
            setCurrentIndex((idx) => Math.min(SLIDES.length - 1, idx + 1));
            return 0;
          }
          return 100;
        }
        return prev + step;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [currentIndex, isPaused, isHovered]);

  const goToSlide = (idx: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, idx));
    setCurrentIndex(clamped);
    setProgress(0);
  };

  const handleReplay = () => {
    setIsPaused(false);
    setCurrentIndex(0);
    setProgress(0);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentIndex < SLIDES.length - 1) goToSlide(currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentIndex > 0) goToSlide(currentIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, onContinue]);

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const currIdx = order.indexOf(
      settings.theme === 'midnight' ? 'dark' : settings.theme
    );
    updateSettings({ theme: order[(currIdx + 1) % order.length] });
  };

  const themeLabel =
    settings.theme === 'light'
      ? 'Light'
      : settings.theme === 'system'
      ? 'System'
      : 'Dark';

  const liveEpoch = Math.floor(now.toSeconds());
  const liveIso = now.toUTC().toISO({ suppressMilliseconds: true }) ?? '';

  // Unique Live Visual Showcase per Slide
  const renderVisualStage = (slideId: SlideId) => {
    if (slideId === 'welcome') {
      const orbitPositions = [
        'left-2 top-5 sm:left-4',
        'right-2 top-8 sm:right-4',
        'left-2 bottom-8 sm:left-4',
        'right-2 bottom-5 sm:right-4',
      ];
      return (
        <div className="relative flex h-[320px] w-full items-center justify-center overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#060d1c] p-4 sm:h-[360px]">
          {/* Radial Cyan Aura */}
          <div
            className="pointer-events-none absolute h-64 w-64 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(59,130,246,0.12) 50%, transparent 75%)',
            }}
          />

          {/* Concentric Rotating Orbital Rings */}
          <div className="wc-orbit-slow pointer-events-none absolute h-64 w-64 rounded-full border border-dashed border-cyan-400/25">
            <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-cyan-400 shadow-[0_0_12px_#22d3ee]" />
          </div>
          <div className="wc-orbit-reverse pointer-events-none absolute h-80 w-80 rounded-full border border-sky-400/15">
            <span className="absolute bottom-8 right-6 h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_#fbbf24]" />
          </div>

          {/* Center Hero Earth Logo */}
          <div className="wc-float-soft relative z-10 rounded-full p-2.5 shadow-[0_0_50px_rgba(34,211,238,0.3)] ring-1 ring-cyan-400/40">
            <BrandLogo
              size="xl"
              shape="circle"
              className="h-32 w-32 sm:h-40 sm:w-40"
            />
          </div>

          {/* 4 Live Floating World Clock Pills */}
          {demoCities.map((city, idx) => (
            <div
              key={city.id}
              className={`absolute z-20 rounded-xl border border-slate-700/80 bg-[#0c162b]/90 px-3 py-1.5 backdrop-blur-md shadow-lg ${orbitPositions[idx]}`}
            >
              <div className="text-[10px] font-semibold text-slate-400">
                {countryCodeToFlag(city.countryCode)} {city.name}
              </div>
              <div className="wc-clock text-xs font-extrabold text-cyan-300">
                {formatCityTime(now, city.iana, settings.use24Hour, true)}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (slideId === 'explore') {
      return (
        <div className="relative flex h-[320px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-emerald-400/25 bg-[#060d1c] p-5 sm:h-[360px]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <Globe className="h-3 w-3" />
              3D Earth · Live Sky Telemetry
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              60fps WebGL
            </span>
          </div>

          {/* Center Planet + Sky Readout */}
          <div className="my-2 flex items-center justify-center gap-5">
            <div className="relative flex items-center justify-center">
              <div className="absolute h-28 w-28 rounded-full bg-cyan-500/20 blur-xl" />
              <BrandLogo
                size="xl"
                shape="circle"
                className="relative h-24 w-24 sm:h-28 sm:w-28"
              />
            </div>

            <div className="space-y-2.5 text-left">
              <div className="rounded-xl border border-slate-700/70 bg-[#0d192f]/90 px-3.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Live Moon Phase
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-100">
                  {moonLive.emoji} {moonLive.name}
                </div>
                <div className="font-mono text-[11px] text-emerald-300">
                  {moonLive.pct}% Illuminated
                </div>
              </div>

              <div className="rounded-xl border border-slate-700/70 bg-[#0d192f]/90 px-3.5 py-2">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                  <CloudSun className="h-3 w-3 text-amber-300" />
                  Weather &amp; Air Quality
                </div>
                <div className="mt-0.5 font-mono text-xs font-bold text-slate-100">
                  24h Hourly · 7-Day · US AQI
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center font-mono text-[10px]">
            <div className="rounded-lg border border-slate-800 bg-[#0b1528] py-2 text-cyan-300">
              NASA Blue Marble
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0b1528] py-2 text-amber-300">
              2026–30 Eclipses
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0b1528] py-2 text-emerald-300">
              25x World Map
            </div>
          </div>
        </div>
      );
    }

    if (slideId === 'convert') {
      return (
        <div className="relative flex h-[320px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-sky-400/25 bg-[#060d1c] p-5 sm:h-[360px]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              <RefreshCw className="h-3 w-3" />
              Live Multi-Zone Sync
            </span>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              DST Guard Active
            </span>
          </div>

          {/* Live Synchronized City Comparison Rows */}
          <div className="space-y-2">
            {demoCities.slice(0, 3).map((city) => (
              <div
                key={city.id}
                className="flex items-center justify-between rounded-xl border border-slate-700/70 bg-[#0d192f]/90 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base">
                    {countryCodeToFlag(city.countryCode)}
                  </span>
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      {city.name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {getUtcOffsetString(now, city.iana)}
                    </div>
                  </div>
                </div>
                <div className="wc-clock text-sm font-extrabold text-cyan-300">
                  {formatCityTime(now, city.iana, settings.use24Hour, true)}
                </div>
              </div>
            ))}
          </div>

          {/* Mini Global Markets Strip */}
          <div className="grid grid-cols-4 gap-2">
            {liveMarketsMini.map((m) => (
              <div
                key={m.short}
                className="rounded-lg border border-slate-800 bg-[#0b1528] p-2 text-center"
              >
                <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-200">
                  <TrendingUp className="h-2.5 w-2.5 text-cyan-400" />
                  {m.short}
                </div>
                <div
                  className={`mt-0.5 font-mono text-[9px] font-bold ${
                    m.isOpen ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {m.isOpen ? 'OPEN' : 'CLOSED'}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (slideId === 'connect') {
      const heatLevels = [
        0.15, 0.15, 0.25, 0.45, 0.75, 1, 1, 0.9, 0.65, 0.4, 0.2, 0.15,
      ];
      return (
        <div className="relative flex h-[320px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-amber-400/25 bg-[#060d1c] p-5 sm:h-[360px]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Users className="h-3 w-3" />
              Team Overlap &amp; Travel
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
              <CalendarPlus className="h-3 w-3" />
              .ics Export
            </span>
          </div>

          {/* Mini Team 24h Heatmap Card */}
          <div className="rounded-xl border border-slate-700/70 bg-[#0d192f]/90 p-3.5">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-100">
                Peak Team Overlap Window
              </span>
              <span className="font-mono text-emerald-300">
                14:00 – 16:00 UTC
              </span>
            </div>
            <div className="grid grid-cols-12 gap-1">
              {heatLevels.map((lvl, idx) => (
                <div
                  key={idx}
                  className="h-9 rounded-md transition-all"
                  style={{
                    backgroundColor: `rgba(52, 211, 153, ${lvl})`,
                    border:
                      lvl === 1
                        ? '1px solid #6ee7b7'
                        : '1px solid rgba(255,255,255,0.06)',
                  }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[9px] text-slate-400">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </div>

          {/* Flight Intelligence Preview Card */}
          <div className="flex items-center justify-between rounded-xl border border-slate-700/70 bg-[#0d192f]/90 px-4 py-3">
            <div>
              <div className="font-mono text-xs font-extrabold text-slate-100">
                {homeCity.airportCode} → LHR
              </div>
              <div className="text-[10px] text-slate-400">
                {homeCity.name} to London · Auto-estimated
              </div>
            </div>
            <Plane className="h-4 w-4 text-cyan-400" />
            <div className="text-right">
              <div className="font-mono text-xs font-bold text-amber-300">
                Circadian Ready
              </div>
              <div className="text-[10px] text-slate-400">
                Saved Trips &amp; Countdowns
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Slide 5: Developer Tools & Ctrl + K Command Palette
    return (
      <div className="relative flex h-[320px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-violet-400/25 bg-[#060d1c] p-5 sm:h-[360px]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-300">
            <Terminal className="h-3 w-3" />
            Developer Suite &amp; Quick Jump
          </span>
          <kbd className="rounded border border-slate-700 bg-[#0d192f] px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
            Ctrl + K
          </kbd>
        </div>

        {/* Live Epoch & ISO Console */}
        <div className="space-y-2 rounded-xl border border-slate-700/70 bg-[#0b1325] p-3.5 font-mono text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">UNIX_EPOCH</span>
            <span className="wc-clock font-extrabold text-cyan-300">
              {liveEpoch}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">ISO_8601</span>
            <span className="truncate pl-3 text-[11px] font-semibold text-emerald-300">
              {liveIso}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">CRON_NEXT</span>
            <span className="text-[11px] font-semibold text-amber-300">
              0 9 * * 1-5 · Weekdays 09:00
            </span>
          </div>
        </div>

        {/* Natural Language Command Bar Preview */}
        <div className="rounded-xl border border-cyan-400/35 bg-[#0d192f]/95 p-3">
          <div className="flex items-center gap-2 text-xs text-slate-200">
            <Search className="h-3.5 w-3.5 text-cyan-400" />
            <span className="font-mono text-[11px]">
              &ldquo;3 pm Tokyo to London&rdquo;
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-300">
            <span>15:00 TYO → 06:00 LON</span>
            <span className="text-[10px] font-normal text-slate-300">
              Instant ↵
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="relative flex min-h-screen flex-col justify-between overflow-x-hidden px-4 py-5 sm:px-8 sm:py-6"
      style={{
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Animated Cosmic Backdrop */}
      <CosmicStarfield isDark={isDark} />

      {/* Soft Ambient Nebula Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-24 -top-24 z-0 h-96 w-96 rounded-full blur-3xl"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(34,211,238,0.16) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(14,165,233,0.12) 0%, transparent 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 -right-24 z-0 h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(59,130,246,0.16) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.12) 0%, transparent 70%)',
        }}
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" shape="circle" />
          <div>
            <span
              className="block text-lg font-extrabold tracking-tight"
              style={{ fontFamily: 'Manrope, sans-serif' }}
            >
              <span>World</span>
              <span style={{ color: 'var(--accent-primary)' }}>Clock</span>
            </span>
            <span
              className="block text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Global Time Platform
            </span>
          </div>
        </div>

        {/* Live UTC Status + Theme Switch + Skip */}
        <div className="flex items-center gap-2">
          <div
            className="hidden items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs md:flex"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span
              className="h-2 w-2 animate-pulse rounded-full"
              style={{ backgroundColor: 'var(--status-success)' }}
            />
            <span style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>
              UTC
            </span>
            <span className="wc-clock font-semibold">
              {formatCityTime(now, 'UTC', true, true)}
            </span>
          </div>

          <button
            onClick={cycleTheme}
            className="wc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
            title="Switch Dark / Light / System theme"
          >
            {settings.theme === 'light' ? (
              <Sun
                className="h-3.5 w-3.5"
                style={{ color: 'var(--status-warning)' }}
              />
            ) : settings.theme === 'system' ? (
              <Monitor
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-primary)' }}
              />
            ) : (
              <Moon
                className="h-3.5 w-3.5"
                style={{ color: 'var(--accent-primary)' }}
              />
            )}
            <span className="hidden sm:inline">{themeLabel}</span>
          </button>

          <button
            onClick={onContinue}
            className="wc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs"
          >
            <span>Skip Intro</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Presentation Stage */}
      <main className="relative z-10 mx-auto my-6 w-full max-w-6xl">
        {/* Segmented Keynote Progress Bar */}
        <div
          className="mb-4 grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${SLIDES.length}, minmax(0, 1fr))`,
          }}
        >
          {SLIDES.map((slide, idx) => {
            const fillPct =
              idx < currentIndex ? 100 : idx === currentIndex ? progress : 0;

            return (
              <button
                key={slide.id}
                onClick={() => goToSlide(idx)}
                aria-label={`Jump to slide ${idx + 1}: ${slide.tag}`}
                className="group py-1 text-left"
              >
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${fillPct}%`,
                      background:
                        idx <= currentIndex
                          ? 'linear-gradient(90deg, #06b6d4 0%, #3b82f6 100%)'
                          : 'transparent',
                    }}
                  />
                </div>
                <span
                  className="mt-1.5 hidden truncate text-[10px] font-bold uppercase tracking-wider sm:block"
                  style={{
                    color:
                      idx === currentIndex
                        ? 'var(--accent-primary)'
                        : 'var(--text-muted)',
                  }}
                >
                  {slide.tag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Glassmorphic Split-Stage Hero Card */}
        <section
          key={activeSlide.id}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="wc-card wc-slide-enter relative overflow-hidden p-6 backdrop-blur-xl sm:p-9"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: isDark
              ? 'rgba(14, 23, 41, 0.84)'
              : 'rgba(255, 255, 255, 0.92)',
          }}
        >
          <div className="grid items-center gap-8 lg:grid-cols-12">
            {/* LEFT COLUMN: Editorial Headline, Subtitle & Feature List */}
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: activeSlide.accentSoft,
                    color: activeSlide.accentHex,
                    border: `1px solid ${activeSlide.accentHex}44`,
                  }}
                >
                  {activeSlide.icon}
                  {activeSlide.tag}
                </span>
                <span
                  className="font-mono text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Slide {currentIndex + 1} / {SLIDES.length}
                </span>
              </div>

              <h1
                className="text-3xl font-extrabold leading-[1.12] sm:text-4xl lg:text-[42px]"
                style={{ color: 'var(--text-primary)' }}
              >
                {activeSlide.headlineStart}
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${activeSlide.accentHex} 0%, #60a5fa 100%)`,
                  }}
                >
                  {activeSlide.headlineAccent}
                </span>
                {activeSlide.headlineEnd}
              </h1>

              <p
                className="max-w-xl text-sm leading-relaxed sm:text-base"
                style={{ color: 'var(--text-secondary)' }}
              >
                {activeSlide.subtitle}
              </p>

              {/* 3 Compact Feature Highlight Rows */}
              <div className="space-y-2.5 pt-1">
                {activeSlide.highlights.map((item) => (
                  <div
                    key={item.title}
                    className="wc-elevated flex items-start gap-3 px-3.5 py-2.5"
                  >
                    <span
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: activeSlide.accentSoft,
                        color: activeSlide.accentHex,
                      }}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                    <div className="text-xs leading-relaxed">
                      <span
                        className="font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.title}
                      </span>{' '}
                      <span style={{ color: 'var(--text-secondary)' }}>
                        — {item.detail}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT COLUMN: Live Visual Showcase */}
            <div className="lg:col-span-5">
              {renderVisualStage(activeSlide.id)}
            </div>
          </div>

          {/* Bottom Controls & Primary Continue CTA */}
          <div
            className="mt-7 flex flex-wrap items-center justify-between gap-4 pt-5"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            {/* Left Playback & Step Controls */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => goToSlide(currentIndex - 1)}
                disabled={currentIndex === 0}
                aria-label="Previous slide"
                className="wc-btn-secondary p-2 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {isLastSlide && progress >= 100 ? (
                <button
                  onClick={handleReplay}
                  className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
              ) : (
                <button
                  onClick={() => setIsPaused((p) => !p)}
                  aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
                  className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs"
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </>
                  )}
                </button>
              )}

              <button
                onClick={() => goToSlide(currentIndex + 1)}
                disabled={isLastSlide}
                aria-label="Next slide"
                className="wc-btn-secondary p-2 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {/* Quick Slide Indicator Dots */}
              <div className="ml-2 hidden items-center gap-1.5 sm:flex">
                {SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    onClick={() => goToSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className="h-2 rounded-full transition-all"
                    style={{
                      width: idx === currentIndex ? 22 : 8,
                      backgroundColor:
                        idx === currentIndex
                          ? 'var(--accent-primary)'
                          : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Right: Next Slide + Glowing Primary CTA */}
            <div className="flex flex-wrap items-center gap-2.5">
              {!isLastSlide && (
                <button
                  onClick={() => goToSlide(currentIndex + 1)}
                  className="wc-btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                >
                  Next Feature
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                onClick={onContinue}
                className="wc-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm shadow-[0_0_24px_rgba(34,211,238,0.28)]"
              >
                <span>
                  {isLastSlide ? 'Launch WorldClock' : 'Continue to Website'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Bottom Status Footer */}
      <footer
        className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>
          Hover to pause · Use ← → arrow keys to browse · Press Enter to enter
        </span>
        <span className="font-mono">
          {countryCodeToFlag(homeCity.countryCode)} {homeCity.name}{' '}
          {formatCityTime(now, homeCity.iana, settings.use24Hour, false)} · 20
          Integrated Modules
        </span>
      </footer>
    </div>
  );
};