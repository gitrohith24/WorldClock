import React from 'react';
import { Link } from 'react-router-dom';
import type { DateTime } from 'luxon';
import {
  Star,
  Home,
  AlertTriangle,
  Sun,
  Moon,
  Sunset,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { City } from '../types';
import { AnalogClock } from './AnalogClock';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getRelativeOffsetLabel,
  getDayRelationLabel,
  getDstAlert,
  getSolarPhase,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

interface CityClockCardProps {
  city: City;
  now: DateTime;
  homeCity: City;
  isFavorite: boolean;
  isHome: boolean;
  use24Hour: boolean;
  showSeconds: boolean;
  showAnalog: boolean;
  compact?: boolean;
  showReorderControls?: boolean;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
  onMovePrev?: () => void;
  onMoveNext?: () => void;
  onToggleFavorite: (cityId: string) => void;
  onSetHome: (cityId: string) => void;
}

export const CityClockCard: React.FC<CityClockCardProps> = ({
  city,
  now,
  homeCity,
  isFavorite,
  isHome,
  use24Hour,
  showSeconds,
  showAnalog,
  compact = false,
  showReorderControls = false,
  canMovePrev = false,
  canMoveNext = false,
  onMovePrev,
  onMoveNext,
  onToggleFavorite,
  onSetHome,
}) => {
  const timeStr = formatCityTime(now, city.iana, use24Hour, showSeconds);
  const dateStr = formatCityDate(now, city.iana);
  const utcOffset = getUtcOffsetString(now, city.iana);
  const relativeLabel = getRelativeOffsetLabel(now, city.iana, homeCity.iana);
  const dayRelation = getDayRelationLabel(now, city.iana, homeCity.iana);
  const dstAlert = getDstAlert(now, city.iana);
  const solarPhase = getSolarPhase(now, city.lat, city.lon);

  const isDaytime = solarPhase === 'day';

  return (
    <article
      className={`wc-card flex flex-col justify-between transition-all ${
        compact ? 'p-4' : 'p-5'
      }`}
      style={{
        borderColor: isHome ? 'var(--accent-primary)' : 'var(--border-subtle)',
      }}
    >
      {/* Top Header: Flag, City, Country, Actions */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-base" aria-hidden="true">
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
                {city.airportCode}
              </span>
              {isHome && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  HOME
                </span>
              )}
              {city.isCustom && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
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
              className="mt-0.5 truncate text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              {city.country} • <span className="font-mono">{utcOffset}</span>
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex shrink-0 items-center gap-0.5">
            {showReorderControls && (
              <>
                <button
                  onClick={onMovePrev}
                  disabled={!canMovePrev}
                  title="Move earlier"
                  aria-label={`Move ${city.name} earlier`}
                  className="rounded-lg p-1.5 transition-colors disabled:opacity-30"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={onMoveNext}
                  disabled={!canMoveNext}
                  title="Move later"
                  aria-label={`Move ${city.name} later`}
                  className="rounded-lg p-1.5 transition-colors disabled:opacity-30"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {!isHome && (
              <button
                onClick={() => onSetHome(city.id)}
                title="Set as Home City"
                aria-label={`Set ${city.name} as home city`}
                className="rounded-lg p-1.5 transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              onClick={() => onToggleFavorite(city.id)}
              title={isFavorite ? 'Remove from Pinned' : 'Pin to Dashboard'}
              aria-label={
                isFavorite
                  ? `Unpin ${city.name}`
                  : `Pin ${city.name} to dashboard`
              }
              className="rounded-lg p-1.5 transition-colors"
              style={{
                color: isFavorite
                  ? 'var(--status-warning)'
                  : 'var(--text-muted)',
              }}
            >
              <Star
                className="h-3.5 w-3.5"
                fill={isFavorite ? 'currentColor' : 'none'}
              />
            </button>

            <Link
              to={`/city-info?city=${city.id}`}
              title={`Open ${city.name} Details`}
              aria-label={`Open ${city.name} details`}
              className="rounded-lg p-1.5 transition-colors"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Middle Section: Digital Time + Optional Analog Clock */}
        <div
          className={`flex items-center justify-between gap-3 ${
            compact ? 'mt-3' : 'mt-4'
          }`}
        >
          <div>
            <div
              className={`wc-clock font-extrabold tracking-tight ${
                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
              style={{ color: 'var(--text-primary)' }}
            >
              {timeStr}
            </div>
            <div
              className="mt-1 flex flex-wrap items-center gap-2 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>{dateStr}</span>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor:
                    dayRelation === 'Tomorrow'
                      ? 'var(--status-success-soft)'
                      : dayRelation === 'Yesterday'
                      ? 'var(--status-warning-soft)'
                      : 'var(--bg-elevated)',
                  color:
                    dayRelation === 'Tomorrow'
                      ? 'var(--status-success)'
                      : dayRelation === 'Yesterday'
                      ? 'var(--status-warning)'
                      : 'var(--text-secondary)',
                }}
              >
                {dayRelation}
              </span>
            </div>
          </div>

          {showAnalog && !compact && (
            <AnalogClock
              now={now}
              iana={city.iana}
              isDaytime={isDaytime}
              size={68}
            />
          )}
        </div>
      </div>

      {/* Bottom Footer: Solar Phase, Relative Offset & DST Alert */}
      <div
        className="mt-4 pt-3"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>
            {relativeLabel}
          </span>

          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor:
                solarPhase === 'day'
                  ? 'var(--status-success-soft)'
                  : solarPhase === 'twilight'
                  ? 'var(--status-warning-soft)'
                  : 'var(--accent-soft)',
              color:
                solarPhase === 'day'
                  ? 'var(--status-success)'
                  : solarPhase === 'twilight'
                  ? 'var(--status-warning)'
                  : 'var(--accent-primary)',
            }}
          >
            {solarPhase === 'day' && <Sun className="h-3 w-3" />}
            {solarPhase === 'twilight' && <Sunset className="h-3 w-3" />}
            {solarPhase === 'night' && <Moon className="h-3 w-3" />}
            {solarPhase === 'day'
              ? 'Daytime'
              : solarPhase === 'twilight'
              ? 'Twilight'
              : 'Night'}
          </span>
        </div>

        {dstAlert && dstAlert.hasUpcomingShift && (
          <div
            className="mt-2.5 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px]"
            style={{
              backgroundColor: 'var(--status-warning-soft)',
              color: 'var(--status-warning)',
            }}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              DST: Clocks move {dstAlert.direction} {dstAlert.diffMinutes}m on{' '}
              <strong>{dstAlert.shiftDate}</strong>
            </span>
          </div>
        )}
      </div>
    </article>
  );
};