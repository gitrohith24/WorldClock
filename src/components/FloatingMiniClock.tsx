import React, { useMemo, useState } from 'react';
import {
  Clock,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { formatCityTime, getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

export const FloatingMiniClock: React.FC = () => {
  const now = useLiveTime();
  const { settings, findCityById } = useSettings();

  const [expanded, setExpanded] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const cycleCities: City[] = useMemo(() => {
    const ids = Array.from(
      new Set([settings.homeCityId, ...settings.favoriteCityIds])
    );
    const resolved = ids
      .map((id) => findCityById(id))
      .filter((c): c is City => Boolean(c));
    return resolved.length > 0 ? resolved : [CITIES[0]];
  }, [settings.homeCityId, settings.favoriteCityIds, findCityById]);

  const currentCity = cycleCities[activeIndex % cycleCities.length];

  const handleNextCity = () => {
    setActiveIndex((prev) => (prev + 1) % cycleCities.length);
  };

  const handlePopOutWindow = () => {
    const popup = window.open(
      '/',
      'WorldClockMiniWindow',
      'width=380,height=520,menubar=no,toolbar=no,location=no,status=no'
    );
    if (popup) {
      popup.focus();
    }
  };

  const liveClockStr = formatCityTime(
    now,
    currentCity.iana,
    settings.use24Hour,
    settings.showSeconds
  );

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {!expanded ? (
        <div
          className="flex items-center gap-2 rounded-2xl px-3.5 py-2 shadow-xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <button
            onClick={handleNextCity}
            title="Click to cycle pinned cities"
            className="flex items-center gap-2 text-left"
          >
            <Clock
              className="h-4 w-4 shrink-0"
              style={{ color: 'var(--accent-primary)' }}
            />
            <div>
              <div
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>
                  {countryCodeToFlag(currentCity.countryCode)} {currentCity.name}
                </span>
                <ChevronRight className="h-3 w-3" />
              </div>
              <div
                className="wc-clock text-sm font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {liveClockStr}
              </div>
            </div>
          </button>

          <button
            onClick={() => setExpanded(true)}
            title="Expand quick watch"
            aria-label="Expand quick watch"
            className="ml-1 rounded-lg p-1.5 transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          className="w-72 rounded-2xl p-4 shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--accent-primary)',
          }}
        >
          <div
            className="flex items-center justify-between pb-2.5"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <span
              className="inline-flex items-center gap-1.5 text-xs font-bold"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Clock className="h-3.5 w-3.5" />
              Quick World Watch
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={handlePopOutWindow}
                title="Open compact floating window"
                aria-label="Open compact floating window"
                className="rounded-lg p-1 transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setExpanded(false)}
                title="Minimize widget"
                aria-label="Minimize widget"
                className="rounded-lg p-1 transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
            {cycleCities.slice(0, 6).map((city) => (
              <div
                key={city.id}
                className="wc-elevated flex items-center justify-between px-3 py-2 text-xs"
              >
                <div>
                  <div
                    className="font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {countryCodeToFlag(city.countryCode)} {city.name}
                  </div>
                  <div
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {getUtcOffsetString(now, city.iana)}
                  </div>
                </div>
                <div
                  className="wc-clock text-sm font-bold"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {formatCityTime(
                    now,
                    city.iana,
                    settings.use24Hour,
                    settings.showSeconds
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};