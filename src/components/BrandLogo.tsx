import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
  xl: 'h-24 w-24 sm:h-28 sm:w-28',
};

const NASA_EARTH_FALLBACK =
  'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg';

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  shape = 'circle',
  className = '',
}) => {
  const [useNasaFallback, setUseNasaFallback] = useState(false);

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#040814] ${SIZE_CLASSES[size]} ${shapeClass} ${className}`}
      style={{
        border: '1px solid rgba(56, 189, 248, 0.45)',
        boxShadow:
          '0 0 14px rgba(34, 211, 238, 0.35), inset 0 0 8px rgba(56, 189, 248, 0.25)',
      }}
    >
      {!useNasaFallback ? (
        <img
          src="/logo.png?v=3"
          alt="WorldClock Earth Logo"
          onError={() => setUseNasaFallback(true)}
          className="h-full w-full scale-[1.28] object-cover select-none"
          draggable={false}
        />
      ) : (
        <div className="relative h-full w-full">
          <img
            src={NASA_EARTH_FALLBACK}
            alt="WorldClock Earth Logo"
            className="h-full w-full scale-[1.35] object-cover object-center select-none"
            draggable={false}
          />
          {/* Day/night spherical shading & atmospheric rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 68% 34%, rgba(255,255,255,0.12) 0%, rgba(15,23,42,0.18) 48%, rgba(2,6,23,0.82) 86%)',
              boxShadow: 'inset 0 0 6px rgba(56, 189, 248, 0.65)',
            }}
          />
        </div>
      )}
    </div>
  );
};