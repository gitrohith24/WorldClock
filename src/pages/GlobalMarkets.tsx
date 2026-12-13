import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DateTime } from 'luxon';
import {
  TrendingUp,
  Clock,
  ArrowUpRight,
  CircleDot,
  Globe,
} from 'lucide-react';
import { STOCK_EXCHANGES } from '../data/exchanges';
import { CITIES } from '../data/cities';
import type { StockExchange } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { getUtcOffsetString } from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

type MarketStatusType = 'OPEN' | 'PRE-MARKET' | 'CLOSED';

interface EvaluatedExchange {
  exchange: StockExchange;
  status: MarketStatusType;
  countdownLabel: string;
  progressPct: number;
  exchangeLocalTime: string;
  localSessionHours: string;
  homeSessionHours: string;
}

function formatCountdown(target: DateTime, now: DateTime): string {
  const diffSec = Math.max(0, Math.floor(target.diff(now, 'seconds').seconds));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  return `${hours}h ${minutes.toString().padStart(2, '0')}m ${seconds
    .toString()
    .padStart(2, '0')}s`;
}

function evaluateExchange(
  exchange: StockExchange,
  now: DateTime,
  homeIana: string,
  use24Hour: boolean
): EvaluatedExchange {
  const localNow = now.setZone(exchange.iana);
  const fmt = use24Hour ? 'HH:mm' : 'hh:mm a';

  if (!localNow.isValid) {
    return {
      exchange,
      status: 'CLOSED',
      countdownLabel: 'Unavailable',
      progressPct: 0,
      exchangeLocalTime: '--:--',
      localSessionHours: '--:--',
      homeSessionHours: '--:--',
    };
  }

  const todayOpen = localNow.set({
    hour: exchange.openHour,
    minute: exchange.openMinute,
    second: 0,
    millisecond: 0,
  });

  const todayClose = localNow.set({
    hour: exchange.closeHour,
    minute: exchange.closeMinute,
    second: 0,
    millisecond: 0,
  });

  const isTradingDay = exchange.tradingDays.includes(localNow.weekday);

  let status: MarketStatusType = 'CLOSED';
  let countdownLabel = '';
  let progressPct = 0;

  if (isTradingDay && localNow >= todayOpen && localNow < todayClose) {
    status = 'OPEN';
    countdownLabel = `Closes in ${formatCountdown(todayClose, localNow)}`;
    const totalSessionMs = todayClose.diff(todayOpen).milliseconds;
    const elapsedMs = localNow.diff(todayOpen).milliseconds;
    progressPct = Math.min(
      100,
      Math.max(0, Math.round((elapsedMs / totalSessionMs) * 100))
    );
  } else if (isTradingDay && localNow < todayOpen) {
    const minsUntilOpen = todayOpen.diff(localNow, 'minutes').minutes;
    status = minsUntilOpen <= 120 ? 'PRE-MARKET' : 'CLOSED';
    countdownLabel = `Opens in ${formatCountdown(todayOpen, localNow)}`;
  } else {
    let probe = todayOpen.plus({ days: 1 });
    while (probe.isValid && !exchange.tradingDays.includes(probe.weekday)) {
      probe = probe.plus({ days: 1 });
    }
    status = 'CLOSED';
    countdownLabel = `Opens in ${formatCountdown(probe, localNow)}`;
  }

  const homeOpen = todayOpen.setZone(homeIana);
  const homeClose = todayClose.setZone(homeIana);

  return {
    exchange,
    status,
    countdownLabel,
    progressPct,
    exchangeLocalTime: localNow.toFormat(use24Hour ? 'HH:mm:ss' : 'hh:mm:ss a'),
    localSessionHours: `${todayOpen.toFormat(fmt)} – ${todayClose.toFormat(fmt)}`,
    homeSessionHours: `${homeOpen.toFormat(fmt)} – ${homeClose.toFormat(fmt)}`,
  };
}

export const GlobalMarkets: React.FC = () => {
  const now = useLiveTime();
  const { settings, findCityById } = useSettings();
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const evaluatedList = useMemo(
    () =>
      STOCK_EXCHANGES.map((ex: StockExchange) =>
        evaluateExchange(ex, now, homeCity.iana, settings.use24Hour)
      ),
    [now, homeCity.iana, settings.use24Hour]
  );

  const openCount = useMemo(
    () =>
      evaluatedList.filter((item: EvaluatedExchange) => item.status === 'OPEN')
        .length,
    [evaluatedList]
  );

  const filteredExchanges = useMemo(() => {
    if (filter === 'OPEN') {
      return evaluatedList.filter(
        (item: EvaluatedExchange) => item.status === 'OPEN'
      );
    }
    if (filter === 'CLOSED') {
      return evaluatedList.filter(
        (item: EvaluatedExchange) => item.status !== 'OPEN'
      );
    }
    return evaluatedList;
  }, [evaluatedList, filter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            Global Markets
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Live stock exchange trading sessions, opening/closing countdowns,
            and hours converted to {homeCity.name} time.
          </p>
        </div>

        <div className="wc-card flex items-center gap-2 px-4 py-2.5 text-xs">
          <span
            className="inline-flex items-center gap-1.5 font-semibold"
            style={{ color: 'var(--status-success)' }}
          >
            <CircleDot className="h-4 w-4 animate-pulse" />
            {openCount} of {STOCK_EXCHANGES.length} Exchanges Open
          </span>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'ALL', label: `All Exchanges (${STOCK_EXCHANGES.length})` },
            { id: 'OPEN', label: `Open Now (${openCount})` },
            {
              id: 'CLOSED',
              label: `Closed / Pre-Market (${
                STOCK_EXCHANGES.length - openCount
              })`,
            },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors"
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
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Exchanges Grid */}
      {filteredExchanges.length === 0 ? (
        <div
          className="wc-card p-10 text-center text-sm"
          style={{ color: 'var(--text-secondary)' }}
        >
          No exchanges currently match this filter status.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredExchanges.map((item: EvaluatedExchange) => {
            const { exchange, status } = item;
            const city = findCityById(exchange.cityId);

            return (
              <div
                key={exchange.id}
                className="wc-card flex flex-col justify-between p-5"
                style={{
                  borderColor:
                    status === 'OPEN'
                      ? 'var(--status-success)'
                      : 'var(--border-subtle)',
                }}
              >
                <div>
                  {/* Top Row: Short Name, MIC, Status Badge */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {city && (
                          <span aria-hidden="true">
                            {countryCodeToFlag(city.countryCode)}
                          </span>
                        )}
                        <h2
                          className="text-lg font-extrabold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {exchange.shortName}
                        </h2>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {exchange.mic}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          {exchange.currency}
                        </span>
                      </div>
                      <p
                        className="mt-0.5 text-xs"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {exchange.name}
                      </p>
                    </div>

                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider"
                      style={{
                        backgroundColor:
                          status === 'OPEN'
                            ? 'var(--status-success-soft)'
                            : status === 'PRE-MARKET'
                            ? 'var(--status-warning-soft)'
                            : 'var(--bg-elevated)',
                        color:
                          status === 'OPEN'
                            ? 'var(--status-success)'
                            : status === 'PRE-MARKET'
                            ? 'var(--status-warning)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {status === 'OPEN' && (
                        <span
                          className="h-1.5 w-1.5 rounded-full animate-ping"
                          style={{ backgroundColor: 'var(--status-success)' }}
                        />
                      )}
                      {status}
                    </span>
                  </div>

                  {/* Live Exchange Clock & Countdown */}
                  <div className="wc-elevated mt-4 p-3.5">
                    <div
                      className="flex items-center justify-between text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>
                        {city ? city.name : exchange.iana} (
                        {getUtcOffsetString(now, exchange.iana)})
                      </span>
                      <span
                        className="wc-clock font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {item.exchangeLocalTime}
                      </span>
                    </div>

                    <div
                      className="wc-clock mt-2 flex items-center gap-1.5 text-sm font-bold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>{item.countdownLabel}</span>
                    </div>

                    {status === 'OPEN' && (
                      <div className="mt-2.5">
                        <div
                          className="h-1.5 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div
                            className="h-full transition-all duration-500"
                            style={{
                              width: `${item.progressPct}%`,
                              backgroundColor: 'var(--status-success)',
                            }}
                          />
                        </div>
                        <div
                          className="mt-1 flex justify-between font-mono text-[10px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>Open</span>
                          <span>{item.progressPct}% elapsed</span>
                          <span>Close</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Session Hours Comparison */}
                <div
                  className="mt-4 space-y-2 pt-3 text-xs"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Exchange Hours:
                    </span>
                    <span
                      className="wc-clock font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.localSessionHours}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span
                      className="inline-flex items-center gap-1"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Globe
                        className="h-3 w-3"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      Your Time ({homeCity.name}):
                    </span>
                    <span
                      className="wc-clock font-semibold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {item.homeSessionHours}
                    </span>
                  </div>

                  {city && (
                    <div className="pt-1 text-right">
                      <Link
                        to={`/city-info?city=${city.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <TrendingUp
                          className="h-3 w-3"
                          style={{ color: 'var(--status-success)' }}
                        />
                        Inspect {city.name} Details
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};