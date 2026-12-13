import React from 'react';
import type { DateTime } from 'luxon';

interface AnalogClockProps {
  now: DateTime;
  iana: string;
  isDaytime?: boolean;
  size?: number;
  accentColor?: string;
}

export const AnalogClock: React.FC<AnalogClockProps> = ({
  now,
  iana,
  isDaytime = true,
  size = 76,
  accentColor,
}) => {
  const zoned = now.setZone(iana);
  const seconds = zoned.second;
  const minutes = zoned.minute + seconds / 60;
  const hours = (zoned.hour % 12) + minutes / 60;

  const secondAngle = seconds * 6;
  const minuteAngle = minutes * 6;
  const hourAngle = hours * 30;
  const center = 50;

  const ringColor =
    accentColor ??
    (isDaytime ? 'var(--accent-primary)' : 'var(--text-secondary)');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0 select-none"
      aria-label={`Analog clock for ${iana}`}
    >
      {/* Dial background */}
      <circle
        cx={center}
        cy={center}
        r={45}
        fill="var(--bg-app)"
        stroke={ringColor}
        strokeOpacity="0.8"
        strokeWidth="3.2"
      />

      {/* Subtle inner tint */}
      <circle
        cx={center}
        cy={center}
        r={42}
        fill={ringColor}
        fillOpacity="0.1"
      />

      {/* 12 Hour Markers */}
      {Array.from({ length: 12 }).map((_, idx) => {
        const angle = idx * 30;
        const isCardinal = idx % 3 === 0;
        return (
          <line
            key={idx}
            x1={center}
            y1={isCardinal ? 11 : 13}
            x2={center}
            y2={isCardinal ? 18 : 16}
            stroke={isCardinal ? ringColor : 'var(--text-muted)'}
            strokeWidth={isCardinal ? '2.4' : '1.4'}
            strokeLinecap="round"
            transform={`rotate(${angle} ${center} ${center})`}
          />
        );
      })}

      {/* Hour Hand */}
      <line
        x1={center}
        y1={center}
        x2={center}
        y2={27}
        stroke="var(--text-primary)"
        strokeWidth="3.4"
        strokeLinecap="round"
        transform={`rotate(${hourAngle} ${center} ${center})`}
      />

      {/* Minute Hand */}
      <line
        x1={center}
        y1={center}
        x2={center}
        y2={18}
        stroke="var(--text-secondary)"
        strokeWidth="2.4"
        strokeLinecap="round"
        transform={`rotate(${minuteAngle} ${center} ${center})`}
      />

      {/* Second Hand */}
      <line
        x1={center}
        y1={58}
        x2={center}
        y2={14}
        stroke={ringColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        transform={`rotate(${secondAngle} ${center} ${center})`}
      />

      {/* Center Cap */}
      <circle cx={center} cy={center} r="3.4" fill={ringColor} />
      <circle cx={center} cy={center} r="1.4" fill="var(--bg-app)" />
    </svg>
  );
};