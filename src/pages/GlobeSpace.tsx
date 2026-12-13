import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as SunCalc from 'suncalc';
import {
  Orbit,
  Globe2,
  Sun,
  Moon,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  MapPin,
  ArrowUpRight,
  Cloud,
  Lightbulb,
} from 'lucide-react';
import { CITIES } from '../data/cities';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import {
  formatCityTime,
  formatCityDate,
  getUtcOffsetString,
  getSolarPhase,
} from '../utils/timeUtils';
import { countryCodeToFlag } from '../utils/geoUtils';

type SpaceMode = 'earth' | 'solar-system';

interface CelestialBodyInfo {
  id: string;
  name: string;
  category: 'Star' | 'Planet' | 'Moon';
  color: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  inclination: number;
  initialPhase: number;
  hasRings?: boolean;
  dayLength: string;
  orbitalPeriod: string;
  distanceFromSun: string;
  fact: string;
}

const EARTH_RADIUS = 2.2;

// Verified CORS-enabled NASA & Three.js planet imagery
const TEXTURE_URLS = {
  earthDay:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg',
  earthNight:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
  earthBump:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png',
  earthWater:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png',
  earthClouds:
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_clouds_1024.png',
  moon: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/moon_1024.jpg',
};

const SUN_INFO: CelestialBodyInfo = {
  id: 'sun',
  name: 'The Sun',
  category: 'Star',
  color: '#fbbf24',
  radius: 1.55,
  orbitRadius: 0,
  orbitSpeed: 0,
  inclination: 0,
  initialPhase: 0,
  dayLength: '25.4 Earth days (equator)',
  orbitalPeriod: '~230 million years (Milky Way)',
  distanceFromSun: '0 km (Solar System Center)',
  fact: 'Contains 99.86% of the Solar System’s mass and drives Earth’s day/night terminator, seasons, and weather.',
};

const MOON_INFO: CelestialBodyInfo = {
  id: 'moon',
  name: 'Earth’s Moon',
  category: 'Moon',
  color: '#cbd5e1',
  radius: 0.42,
  orbitRadius: 5.4,
  orbitSpeed: 0.28,
  inclination: 0.09,
  initialPhase: 0.85,
  dayLength: '27.3 Earth days (tidally locked)',
  orbitalPeriod: '29.5 days (synodic phase cycle)',
  distanceFromSun: '384,400 km from Earth',
  fact: 'Stabilizes Earth’s 23.4° axial tilt, keeping global seasons and daylight cycles steady.',
};

const PLANETS: CelestialBodyInfo[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    category: 'Planet',
    color: '#a8a29e',
    radius: 0.22,
    orbitRadius: 3.1,
    orbitSpeed: 0.58,
    inclination: 0.12,
    initialPhase: 0.4,
    dayLength: '58.6 Earth days',
    orbitalPeriod: '88 Earth days',
    distanceFromSun: '57.9M km (0.39 AU)',
    fact: 'Smallest and fastest-orbiting planet; a full solar day lasts 176 Earth days.',
  },
  {
    id: 'venus',
    name: 'Venus',
    category: 'Planet',
    color: '#eab308',
    radius: 0.36,
    orbitRadius: 4.3,
    orbitSpeed: 0.42,
    inclination: 0.06,
    initialPhase: 2.1,
    dayLength: '243 Earth days (retrograde)',
    orbitalPeriod: '225 Earth days',
    distanceFromSun: '108.2M km (0.72 AU)',
    fact: 'Spins backward so the Sun rises in the west, and its sidereal day is longer than its year.',
  },
  {
    id: 'earth',
    name: 'Earth',
    category: 'Planet',
    color: '#3b82f6',
    radius: 0.44,
    orbitRadius: 5.7,
    orbitSpeed: 0.3,
    inclination: 0,
    initialPhase: 3.7,
    dayLength: '23h 56m 4s (sidereal)',
    orbitalPeriod: '365.25 days',
    distanceFromSun: '149.6M km (1.00 AU)',
    fact: 'Divided into 24 primary time-zone meridians spanning 38+ active UTC offsets worldwide.',
  },
  {
    id: 'mars',
    name: 'Mars',
    category: 'Planet',
    color: '#ea580c',
    radius: 0.3,
    orbitRadius: 7.2,
    orbitSpeed: 0.22,
    inclination: 0.04,
    initialPhase: 5.2,
    dayLength: '24h 37m (1 Sol)',
    orbitalPeriod: '687 Earth days',
    distanceFromSun: '227.9M km (1.52 AU)',
    fact: 'A Martian Sol is just 39 minutes longer than an Earth day, making Earth-like clocks familiar.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    category: 'Planet',
    color: '#d99b66',
    radius: 0.92,
    orbitRadius: 9.6,
    orbitSpeed: 0.13,
    inclination: 0.03,
    initialPhase: 1.1,
    dayLength: '9h 55m (fastest planet)',
    orbitalPeriod: '11.86 Earth years',
    distanceFromSun: '778.5M km (5.20 AU)',
    fact: 'Rotates faster than any other planet despite being over 11 times wider than Earth.',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    category: 'Planet',
    color: '#e6c88a',
    radius: 0.78,
    orbitRadius: 12.6,
    orbitSpeed: 0.09,
    inclination: 0.05,
    initialPhase: 4.5,
    hasRings: true,
    dayLength: '10h 33m',
    orbitalPeriod: '29.45 Earth years',
    distanceFromSun: '1.43B km (9.58 AU)',
    fact: 'Its iconic icy ring system spans 282,000 km across yet averages only ~10 meters thick.',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    category: 'Planet',
    color: '#67e8f9',
    radius: 0.52,
    orbitRadius: 15.2,
    orbitSpeed: 0.06,
    inclination: 0.02,
    initialPhase: 2.9,
    dayLength: '17h 14m (retrograde)',
    orbitalPeriod: '84 Earth years',
    distanceFromSun: '2.87B km (19.2 AU)',
    fact: 'Tilted 97.8° on its side, producing 42-year-long polar summers and winters.',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    category: 'Planet',
    color: '#3b82f6',
    radius: 0.5,
    orbitRadius: 17.5,
    orbitSpeed: 0.042,
    inclination: 0.04,
    initialPhase: 0.2,
    dayLength: '16h 06m',
    orbitalPeriod: '164.8 Earth years',
    distanceFromSun: '4.50B km (30.1 AU)',
    fact: 'Outermost major planet; sunlight takes over 4 hours to travel from the Sun to Neptune.',
  },
];

const ALL_BODIES_MAP: Record<string, CelestialBodyInfo> = {
  sun: SUN_INFO,
  moon: MOON_INFO,
  ...Object.fromEntries(PLANETS.map((p) => [p.id, p])),
};

/**
 * Exact spherical projection aligned with Three.js SphereGeometry UV mapping:
 * Prime Meridian (lon=0) sits at +X, 90°E (Asia) at -Z, 90°W (Americas) at +Z.
 */
function latLonToVector3(latDeg: number, lonDeg: number, radius: number) {
  const phi = ((lonDeg + 180) * Math.PI) / 180;
  const theta = ((90 - latDeg) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function describeMoonPhase(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return 'New Moon';
  if (phase < 0.22) return 'Waxing Crescent';
  if (phase < 0.28) return 'First Quarter';
  if (phase < 0.47) return 'Waxing Gibbous';
  if (phase < 0.53) return 'Full Moon';
  if (phase < 0.72) return 'Waning Gibbous';
  if (phase < 0.78) return 'Last Quarter';
  return 'Waning Crescent';
}

function createSolidFallbackTexture(hexColor: string, alpha = 1): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx && alpha > 0) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string
): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.28, midRgba);
    grad.addColorStop(0.65, outerRgba);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralPlanetTexture(planetId: string): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return createSolidFallbackTexture('#64748b');

  // Seeded pseudo-random for deterministic planetary details
  let seed = planetId
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 17);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (planetId === 'sun') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.5, '#fef08a');
    grad.addColorStop(1, '#ea580c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle =
        rand() > 0.45
          ? 'rgba(255, 247, 200, 0.35)'
          : 'rgba(234, 88, 12, 0.32)';
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 4 + rand() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planetId === 'jupiter') {
    const bands = [
      '#c9a27c',
      '#e8d5bd',
      '#b8764c',
      '#e6ccb2',
      '#a85f38',
      '#e3d0ba',
      '#c88c61',
      '#d8bfa4',
      '#9c6a4a',
      '#d7c0a5',
    ];
    bands.forEach((col, i) => {
      const y = (i / bands.length) * h;
      const bh = h / bands.length + 2;
      ctx.fillStyle = col;
      ctx.fillRect(0, y, w, bh);
    });
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle =
        rand() > 0.5
          ? 'rgba(255, 245, 230, 0.16)'
          : 'rgba(130, 62, 32, 0.16)';
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        rand() * h,
        14 + rand() * 32,
        2 + rand() * 4,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    // Great Red Spot
    ctx.fillStyle = '#b94a2c';
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.64, 24, 12, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 215, 185, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (planetId === 'saturn') {
    const bands = [
      '#cbb384',
      '#e5d4a8',
      '#d2be90',
      '#efe2bd',
      '#c7ae7c',
      '#dfd0a6',
      '#b89f6f',
      '#e2d3aa',
    ];
    bands.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, (i / bands.length) * h, w, h / bands.length + 2);
    });
  } else if (planetId === 'mars') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#f1f5f9');
    grad.addColorStop(0.08, '#c25934');
    grad.addColorStop(0.5, '#d96b43');
    grad.addColorStop(0.92, '#b84c29');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      ctx.fillStyle =
        rand() > 0.5
          ? 'rgba(92, 34, 18, 0.28)'
          : 'rgba(245, 165, 118, 0.2)';
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        24 + rand() * (h - 48),
        5 + rand() * 24,
        4 + rand() * 14,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (planetId === 'venus') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#d6a354');
    grad.addColorStop(0.5, '#f2d394');
    grad.addColorStop(1, '#c99346');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = 'rgba(255, 248, 220, 0.18)';
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        rand() * h,
        26 + rand() * 48,
        4 + rand() * 8,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (planetId === 'uranus') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#a5f3fc');
    grad.addColorStop(0.5, '#67e8f9');
    grad.addColorStop(1, '#22d3ee');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (planetId === 'neptune') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1d4ed8');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 45; i += 1) {
      ctx.fillStyle = 'rgba(147, 197, 253, 0.22)';
      ctx.beginPath();
      ctx.ellipse(
        rand() * w,
        rand() * h,
        18 + rand() * 34,
        2 + rand() * 4,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i += 1) {
      ctx.fillStyle =
        rand() > 0.5
          ? 'rgba(75, 85, 99, 0.35)'
          : 'rgba(229, 231, 235, 0.22)';
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 2 + rand() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex: THREE.Texture = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createSaturnRingTexture(): THREE.Texture {
  const w = 512;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0.0, 'rgba(180, 155, 110, 0)');
    grad.addColorStop(0.14, 'rgba(195, 172, 130, 0.25)');
    grad.addColorStop(0.28, 'rgba(236, 214, 170, 0.85)');
    grad.addColorStop(0.54, 'rgba(218, 194, 150, 0.78)');
    grad.addColorStop(0.62, 'rgba(20, 20, 30, 0.08)');
    grad.addColorStop(0.67, 'rgba(215, 195, 158, 0.65)');
    grad.addColorStop(0.88, 'rgba(186, 164, 128, 0.42)');
    grad.addColorStop(1.0, 'rgba(180, 155, 110, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10, 18, 34, 0.72)';
    const metrics = ctx.measureText(text);
    const pillW = Math.min(244, metrics.width + 28);
    ctx.beginPath();
    ctx.roundRect((256 - pillW) / 2, 14, pillW, 36, 10);
    ctx.fill();

    ctx.fillStyle = '#f5f2ea';
    ctx.fillText(text, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}

// ============================================================================
// PHOTOREALISTIC EARTH GLSL SHADERS (DAY + NIGHT LIGHTS + SPECULAR + RELIEF)
// ============================================================================
const EARTH_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform sampler2D uBumpMap;
  uniform vec3 uSunDir;
  uniform float uShowNightLights;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPositionWorld);

    float sunDot = dot(N, L);

    // Topographic relief shading from NASA elevation map
    float hC = texture2D(uBumpMap, vUv).r;
    float hR = texture2D(uBumpMap, vUv + vec2(0.0012, 0.0)).r;
    float hU = texture2D(uBumpMap, vUv + vec2(0.0, 0.0012)).r;
    float relief = clamp(1.0 + (hC - hR) * 2.4 + (hC - hU) * 1.8, 0.72, 1.28);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb * relief;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;
    float waterMask = texture2D(uSpecularMap, vUv).r;

    float dayFactor = smoothstep(-0.14, 0.22, sunDot);
    float diffuse = max(sunDot, 0.0);

    // Specular sunlight reflection across oceans
    vec3 H = normalize(L + V);
    float specAngle = max(dot(N, H), 0.0);
    float specular = pow(specAngle, 44.0) * waterMask * 0.55 * smoothstep(0.0, 0.25, sunDot);

    // Warm golden-coral twilight band along the day/night terminator
    float twilight = exp(-pow(sunDot * 6.8, 2.0)) * 0.26;
    vec3 twilightTint = vec3(0.96, 0.48, 0.24) * twilight;

    vec3 litDay = dayTex * (0.14 + 0.98 * diffuse) + vec3(0.86, 0.93, 1.0) * specular + twilightTint;

    // Dark side with realistic NASA Black Marble glowing city lights
    vec3 darkBase = dayTex * 0.045;
    vec3 cityLights = pow(nightTex, vec3(0.85)) * vec3(1.5, 1.28, 0.94) * uShowNightLights;
    vec3 litNight = darkBase + cityLights;

    vec3 finalColor = mix(litNight, litDay, dayFactor);

    // Rayleigh blue atmospheric scattering along Earth's curved surface rim
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.3);
    float sunRim = smoothstep(-0.28, 0.45, sunDot);
    finalColor += vec3(0.28, 0.58, 1.0) * fresnel * (0.16 + 0.78 * sunRim);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

const CLOUDS_FRAGMENT_SHADER = `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    vec4 tex = texture2D(uCloudMap, vUv);
    float alpha = tex.a;
    if (alpha < 0.02) discard;

    float sunDot = dot(normalize(vNormalWorld), normalize(uSunDir));
    float light = smoothstep(-0.2, 0.35, sunDot);
    float sunset = exp(-pow(sunDot * 6.5, 2.0)) * 0.3;

    vec3 cloudColor = mix(vec3(0.05, 0.08, 0.14), vec3(0.98, 0.99, 1.0), light);
    cloudColor += vec3(0.95, 0.5, 0.26) * sunset;

    gl_FragColor = vec4(cloudColor, alpha * (0.18 + 0.72 * light));
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 L = normalize(uSunDir);

    float ndotv = max(dot(-N, V), 0.0);
    float halo = pow(clamp(ndotv / 0.48, 0.0, 1.0), 3.0);
    float sunFactor = smoothstep(-0.35, 0.55, dot(N, L));

    vec3 glow = vec3(0.25, 0.58, 1.0) * halo * (0.22 + 0.88 * sunFactor);
    gl_FragColor = vec4(glow, halo * 0.9);
  }
`;

export const GlobeSpace: React.FC = () => {
  const now = useLiveTime();
  const { settings, allCities, findCityById } = useSettings();

  const homeCity = findCityById(settings.homeCityId) ?? CITIES[0];

  const [mode, setMode] = useState<SpaceMode>('earth');
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [showClouds, setShowClouds] = useState<boolean>(true);
  const [showNightLights, setShowNightLights] = useState<boolean>(true);
  const [showCities, setShowCities] = useState<boolean>(true);
  const [showOrbits, setShowOrbits] = useState<boolean>(true);
  const [orbitSpeedMult, setOrbitSpeedMult] = useState<number>(1);
  const [texturesLoaded, setTexturesLoaded] = useState<boolean>(false);

  const [selectedCityId, setSelectedCityId] = useState<string | null>(
    homeCity.id
  );
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);

  const modeRef = useRef(mode);
  const autoSpinRef = useRef(autoSpin);
  const showCloudsRef = useRef(showClouds);
  const showNightLightsRef = useRef(showNightLights);
  const showCitiesRef = useRef(showCities);
  const showOrbitsRef = useRef(showOrbits);
  const orbitSpeedRef = useRef(orbitSpeedMult);
  const selectedCityIdRef = useRef(selectedCityId);
  const nowRef = useRef(now);

  const flyToCityRef = useRef<((city: City) => void) | null>(null);
  const zoomCameraRef = useRef<((factor: number) => void) | null>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);
  useEffect(() => {
    showCloudsRef.current = showClouds;
  }, [showClouds]);
  useEffect(() => {
    showNightLightsRef.current = showNightLights;
  }, [showNightLights]);
  useEffect(() => {
    showCitiesRef.current = showCities;
  }, [showCities]);
  useEffect(() => {
    showOrbitsRef.current = showOrbits;
  }, [showOrbits]);
  useEffect(() => {
    orbitSpeedRef.current = orbitSpeedMult;
  }, [orbitSpeedMult]);
  useEffect(() => {
    selectedCityIdRef.current = selectedCityId;
  }, [selectedCityId]);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);

  const moonIllumination = useMemo(
    () => SunCalc.getMoonIllumination(now.toJSDate()),
    [now]
  );

  const subsolar = useMemo(() => {
    const utc = now.toUTC();
    const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (utc.ordinal - 81));
    const hours = utc.hour + utc.minute / 60 + utc.second / 3600;
    let lon = (12 - hours) * 15;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat: decl, lon };
  }, [now]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 400);
    const initialHomePos = latLonToVector3(homeCity.lat, homeCity.lon, 6.2);
    camera.position.copy(initialHomePos);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor('#04070f', 1);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.05;
    controls.maxDistance = 28;
    controls.autoRotate = autoSpinRef.current;
    controls.autoRotateSpeed = -0.55;

    // ---- 1. 3,500-STAR COSMIC SKY ----
    const starCount = 3500;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#dbeafe'),
      new THREE.Color('#fef3c7'),
      new THREE.Color('#bfdbfe'),
      new THREE.Color('#fed7aa'),
    ];
    let sSeed = 9187;
    const sRand = () => {
      sSeed = (sSeed * 16807) % 2147483647;
      return (sSeed - 1) / 2147483646;
    };

    for (let i = 0; i < starCount; i += 1) {
      const r = 85 + sRand() * 90;
      const theta = sRand() * Math.PI * 2;
      const phi = Math.acos(2 * sRand() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[Math.floor(sRand() * palette.length)];
      const brightness = 0.55 + sRand() * 0.45;
      starColors[i * 3] = c.r * brightness;
      starColors[i * 3 + 1] = c.g * brightness;
      starColors[i * 3 + 2] = c.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starSpriteTex = createGlowSpriteTexture(
      'rgba(255,255,255,1)',
      'rgba(255,255,255,0.6)',
      'rgba(255,255,255,0)'
    );
    const starMat = new THREE.PointsMaterial({
      size: 0.75,
      map: starSpriteTex,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starfield = new THREE.Points(starGeo, starMat);
    scene.add(starfield);

    // ---- 2. TEXTURE LOADING WITH IMMEDIATE FALLBACKS ----
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    const fallbackDay: THREE.Texture = createSolidFallbackTexture('#1d4ed8');
    const fallbackNight: THREE.Texture = createSolidFallbackTexture('#000000');
    const fallbackBump: THREE.Texture = createSolidFallbackTexture('#808080');
    const fallbackWater: THREE.Texture = createSolidFallbackTexture('#ffffff');
    const fallbackClouds: THREE.Texture = createSolidFallbackTexture(
      '#ffffff',
      0
    );

    let loadedCounter = 0;
    const markLoaded = () => {
      loadedCounter += 1;
      if (loadedCounter >= 2) setTexturesLoaded(true);
    };

    const earthUniforms: {
      uDayMap: { value: THREE.Texture };
      uNightMap: { value: THREE.Texture };
      uSpecularMap: { value: THREE.Texture };
      uBumpMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
      uShowNightLights: { value: number };
    } = {
      uDayMap: { value: fallbackDay },
      uNightMap: { value: fallbackNight },
      uSpecularMap: { value: fallbackWater },
      uBumpMap: { value: fallbackBump },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
      uShowNightLights: { value: showNightLightsRef.current ? 1.0 : 0.0 },
    };

    const cloudsUniforms: {
      uCloudMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
    } = {
      uCloudMap: { value: fallbackClouds },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    };

    const atmosphereUniforms = {
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    };

    const miniEarthMat = new THREE.MeshStandardMaterial({
      map: fallbackDay,
      roughness: 0.65,
      metalness: 0.08,
    });

    loader.load(TEXTURE_URLS.earthDay, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      earthUniforms.uDayMap.value = tex;
      miniEarthMat.map = tex;
      miniEarthMat.needsUpdate = true;
      markLoaded();
    });
    loader.load(TEXTURE_URLS.earthNight, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      earthUniforms.uNightMap.value = tex;
      markLoaded();
    });
    loader.load(TEXTURE_URLS.earthBump, (tex: THREE.Texture) => {
      earthUniforms.uBumpMap.value = tex;
    });
    loader.load(TEXTURE_URLS.earthWater, (tex: THREE.Texture) => {
      earthUniforms.uSpecularMap.value = tex;
    });
    loader.load(TEXTURE_URLS.earthClouds, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      cloudsUniforms.uCloudMap.value = tex;
    });

    const moonMat = new THREE.MeshStandardMaterial({
      color: '#d8dee9',
      roughness: 0.92,
      metalness: 0.02,
    });
    loader.load(TEXTURE_URLS.moon, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      moonMat.map = tex;
      moonMat.bumpMap = tex;
      moonMat.bumpScale = 0.02;
      moonMat.needsUpdate = true;
    });

    // ---- 3. LIGHTS ----
    const ambientLight = new THREE.AmbientLight('#475569', 0.45);
    scene.add(ambientLight);

    const sunDirLight = new THREE.DirectionalLight('#fff7ed', 2.4);
    scene.add(sunDirLight);

    const solarCenterLight = new THREE.PointLight('#fffbeb', 3.4, 120, 0.45);
    solarCenterLight.visible = false;
    scene.add(solarCenterLight);

    // ========================================================================
    // GROUP A: PHOTOREALISTIC EARTH + SURROUNDING SOLAR SPACE
    // ========================================================================
    const earthSpaceGroup = new THREE.Group();
    scene.add(earthSpaceGroup);

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 96);
    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: earthUniforms,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.userData = { type: 'earth-surface' };
    earthSpaceGroup.add(earthMesh);

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.013, 72, 72);
    const cloudsMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: CLOUDS_FRAGMENT_SHADER,
      uniforms: cloudsUniforms,
      transparent: true,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    earthSpaceGroup.add(cloudsMesh);

    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.14, 72, 72);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      uniforms: atmosphereUniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    earthSpaceGroup.add(atmoMesh);

    const cityPinsGroup = new THREE.Group();
    earthSpaceGroup.add(cityPinsGroup);

    const pinGeo = new THREE.SphereGeometry(0.032, 12, 12);
    const pinRingGeo = new THREE.RingGeometry(0.045, 0.068, 24);
    const cityPinMeshes: THREE.Mesh[] = [];

    const sunGlowTex = createGlowSpriteTexture(
      'rgba(255, 251, 235, 1)',
      'rgba(251, 191, 36, 0.72)',
      'rgba(234, 88, 12, 0.16)'
    );

    allCities.forEach((city) => {
      const isSelected = city.id === selectedCityIdRef.current;
      const isTier1 = (city.tier ?? 1) === 1;
      const pinMat = new THREE.MeshBasicMaterial({
        color: isSelected ? '#5685f7' : isTier1 ? '#fbbf24' : '#cbd5e1',
      });
      const pinMesh = new THREE.Mesh(pinGeo, pinMat);
      const pos = latLonToVector3(city.lat, city.lon, EARTH_RADIUS * 1.019);
      pinMesh.position.copy(pos);
      if (!isTier1 && !isSelected) pinMesh.scale.setScalar(0.68);
      pinMesh.userData = { type: 'city', id: city.id, isTier1 };
      cityPinsGroup.add(pinMesh);
      cityPinMeshes.push(pinMesh);
    });

    const selectedBeaconMat = new THREE.MeshBasicMaterial({
      color: '#5685f7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const selectedBeacon = new THREE.Mesh(pinRingGeo, selectedBeaconMat);
    earthSpaceGroup.add(selectedBeacon);

    const sunTex = createProceduralPlanetTexture('sun');
    const earthSunGroup = new THREE.Group();
    const earthSunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 36, 36),
      new THREE.MeshBasicMaterial({ map: sunTex })
    );
    earthSunMesh.userData = { type: 'body', id: 'sun' };
    earthSunGroup.add(earthSunMesh);

    const earthSunCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    earthSunCorona.scale.set(9.5, 9.5, 1);
    earthSunGroup.add(earthSunCorona);
    earthSpaceGroup.add(earthSunGroup);

    const earthMoonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(MOON_INFO.radius, 48, 48),
      moonMat
    );
    earthMoonMesh.userData = { type: 'body', id: 'moon' };
    earthSpaceGroup.add(earthMoonMesh);

    const moonOrbitPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i += 1) {
      const a = (i / 96) * Math.PI * 2;
      moonOrbitPoints.push(
        new THREE.Vector3(
          Math.cos(a) * MOON_INFO.orbitRadius,
          Math.sin(a) * Math.sin(MOON_INFO.inclination) * MOON_INFO.orbitRadius,
          Math.sin(a) * MOON_INFO.orbitRadius
        )
      );
    }
    const moonOrbitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(moonOrbitPoints),
      new THREE.LineBasicMaterial({
        color: '#8fa9d6',
        transparent: true,
        opacity: 0.22,
      })
    );
    earthSpaceGroup.add(moonOrbitLine);

    const saturnRingTex = createSaturnRingTexture();
    const bgPlanetEntries: {
      planet: CelestialBodyInfo;
      group: THREE.Group;
      dist: number;
    }[] = [];

    PLANETS.filter((p) => p.id !== 'earth').forEach((planet, idx) => {
      const pGroup = new THREE.Group();
      const pTex = createProceduralPlanetTexture(planet.id);
      const pMesh = new THREE.Mesh(
        new THREE.SphereGeometry(planet.radius * 0.9, 32, 32),
        new THREE.MeshStandardMaterial({
          map: pTex,
          roughness: 0.78,
          metalness: 0.05,
        })
      );
      pMesh.userData = { type: 'body', id: planet.id };
      pGroup.add(pMesh);

      if (planet.hasRings) {
        const ringGeo = new THREE.RingGeometry(
          planet.radius * 1.2,
          planet.radius * 2.2,
          64
        );
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i += 1) {
          const v = new THREE.Vector3().fromBufferAttribute(posAttr, i);
          const u =
            (v.length() - planet.radius * 1.2) /
            (planet.radius * 2.2 - planet.radius * 1.2);
          uvAttr.setXY(i, u, 0.5);
        }
        const ringMesh = new THREE.Mesh(
          ringGeo,
          new THREE.MeshStandardMaterial({
            map: saturnRingTex,
            side: THREE.DoubleSide,
            transparent: true,
            roughness: 0.8,
          })
        );
        ringMesh.rotation.x = Math.PI / 2 + 0.42;
        pGroup.add(ringMesh);
      }

      const label = createTextLabelSprite(planet.name);
      label.position.set(0, planet.radius * 1.35 + 0.35, 0);
      label.scale.set(2.8, 0.7, 1);
      label.userData = { isOrbitLabel: true };
      pGroup.add(label);

      earthSpaceGroup.add(pGroup);
      bgPlanetEntries.push({
        planet,
        group: pGroup,
        dist: 12.5 + idx * 3.1,
      });
    });

    // ========================================================================
    // GROUP B: SUN-CENTERED 3D SOLAR SYSTEM ORRERY
    // ========================================================================
    const solarSystemGroup = new THREE.Group();
    solarSystemGroup.visible = false;
    scene.add(solarSystemGroup);

    const centralSunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(SUN_INFO.radius, 48, 48),
      new THREE.MeshBasicMaterial({ map: sunTex })
    );
    centralSunMesh.userData = { type: 'body', id: 'sun' };
    solarSystemGroup.add(centralSunMesh);

    const centralSunCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    centralSunCorona.scale.set(7.2, 7.2, 1);
    solarSystemGroup.add(centralSunCorona);

    const solarOrbitLines: THREE.Line[] = [];
    const solarLabels: THREE.Sprite[] = [];
    const solarPlanetEntries: {
      planet: CelestialBodyInfo;
      pivot: THREE.Group;
      mesh: THREE.Mesh;
      moonPivot?: THREE.Group;
    }[] = [];

    PLANETS.forEach((planet) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i += 1) {
        const a = (i / 120) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(
            Math.cos(a) * planet.orbitRadius,
            Math.sin(a) * Math.sin(planet.inclination) * planet.orbitRadius,
            Math.sin(a) * planet.orbitRadius
          )
        );
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: planet.id === 'earth' ? '#5685f7' : '#8fa9d6',
          transparent: true,
          opacity: planet.id === 'earth' ? 0.55 : 0.2,
        })
      );
      solarSystemGroup.add(line);
      solarOrbitLines.push(line);

      const pivot = new THREE.Group();
      const mat =
        planet.id === 'earth'
          ? miniEarthMat
          : new THREE.MeshStandardMaterial({
              map: createProceduralPlanetTexture(planet.id),
              roughness: 0.78,
              metalness: 0.05,
            });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(planet.radius, 36, 36),
        mat
      );
      mesh.userData = { type: 'body', id: planet.id };
      pivot.add(mesh);

      if (planet.hasRings) {
        const ringGeo = new THREE.RingGeometry(
          planet.radius * 1.32,
          planet.radius * 2.38,
          64
        );
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i += 1) {
          const v = new THREE.Vector3().fromBufferAttribute(posAttr, i);
          const u =
            (v.length() - planet.radius * 1.32) /
            (planet.radius * 2.38 - planet.radius * 1.32);
          uvAttr.setXY(i, u, 0.5);
        }
        const ringMesh = new THREE.Mesh(
          ringGeo,
          new THREE.MeshStandardMaterial({
            map: saturnRingTex,
            side: THREE.DoubleSide,
            transparent: true,
            roughness: 0.8,
          })
        );
        ringMesh.rotation.x = Math.PI / 2 + 0.42;
        pivot.add(ringMesh);
      }

      const label = createTextLabelSprite(planet.name);
      label.position.set(0, planet.radius + 0.55, 0);
      pivot.add(label);
      solarLabels.push(label);

      let moonPivot: THREE.Group | undefined;
      if (planet.id === 'earth') {
        moonPivot = new THREE.Group();
        const miniMoon = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 24, 24),
          moonMat
        );
        miniMoon.position.set(0.85, 0.08, 0);
        miniMoon.userData = { type: 'body', id: 'moon' };
        moonPivot.add(miniMoon);
        pivot.add(moonPivot);
      }

      solarSystemGroup.add(pivot);
      solarPlanetEntries.push({ planet, pivot, mesh, moonPivot });
    });

    // ---- 4. SMOOTH CAMERA FLY-TO & CLICK RAYCASTER ----
    let flyTargetPos: THREE.Vector3 | null = null;

    flyToCityRef.current = (city: City) => {
      const currDist = Math.max(3.6, Math.min(7.5, camera.position.length()));
      flyTargetPos = latLonToVector3(city.lat, city.lon, currDist);
    };

    zoomCameraRef.current = (factor: number) => {
      const nextDist = Math.max(
        controls.minDistance,
        Math.min(controls.maxDistance, camera.position.length() * factor)
      );
      flyTargetPos = camera.position.clone().setLength(nextDist);
    };

    resetCameraRef.current = () => {
      if (modeRef.current === 'solar-system') {
        flyTargetPos = new THREE.Vector3(0, 14, 24);
      } else {
        flyTargetPos = latLonToVector3(homeCity.lat, homeCity.lon, 6.2);
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointerDown = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDown.x = e.clientX;
      pointerDown.y = e.clientY;
      flyTargetPos = null;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 6) {
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);

      const pickables: THREE.Object3D[] =
        modeRef.current === 'earth'
          ? [
              earthMesh,
              earthSunMesh,
              earthMoonMesh,
              ...(showCitiesRef.current ? cityPinMeshes : []),
              ...bgPlanetEntries.map((b) => b.group.children[0]),
            ]
          : [
              centralSunMesh,
              ...solarPlanetEntries.map((p) => p.mesh),
              ...solarPlanetEntries
                .filter((p) => p.moonPivot)
                .map((p) => p.moonPivot!.children[0]),
            ];

      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length === 0) return;

      const hitData = hits[0].object.userData;
      if (hitData.type === 'city' && typeof hitData.id === 'string') {
        setSelectedCityId(hitData.id);
        setSelectedBodyId(null);
      } else if (hitData.type === 'body' && typeof hitData.id === 'string') {
        setSelectedBodyId(hitData.id);
        setSelectedCityId(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // ---- 5. 60FPS ANIMATION LOOP ----
    let rafId = 0;
    let lastMs = performance.now();
    let simSec = 0;
    let prevMode: SpaceMode = modeRef.current;

    const animate = (frameMs: number) => {
      const dt = Math.min(0.05, (frameMs - lastMs) / 1000);
      lastMs = frameMs;
      simSec += dt * orbitSpeedRef.current;

      if (prevMode !== modeRef.current) {
        prevMode = modeRef.current;
        if (modeRef.current === 'solar-system') {
          earthSpaceGroup.visible = false;
          solarSystemGroup.visible = true;
          sunDirLight.visible = false;
          solarCenterLight.visible = true;
          controls.minDistance = 5;
          controls.maxDistance = 48;
          flyTargetPos = new THREE.Vector3(0, 14, 24);
        } else {
          earthSpaceGroup.visible = true;
          solarSystemGroup.visible = false;
          sunDirLight.visible = true;
          solarCenterLight.visible = false;
          controls.minDistance = 3.05;
          controls.maxDistance = 28;
          flyTargetPos = latLonToVector3(homeCity.lat, homeCity.lon, 6.2);
        }
      }

      controls.autoRotate = autoSpinRef.current;
      cloudsMesh.visible = showCloudsRef.current;
      cityPinsGroup.visible = showCitiesRef.current;
      selectedBeacon.visible =
        showCitiesRef.current && Boolean(selectedCityIdRef.current);
      moonOrbitLine.visible = showOrbitsRef.current;
      earthUniforms.uShowNightLights.value = showNightLightsRef.current
        ? 1.0
        : 0.0;

      const utc = nowRef.current.toUTC();
      const declDeg =
        23.44 * Math.sin(((2 * Math.PI) / 365) * (utc.ordinal - 81));
      const utcHours = utc.hour + utc.minute / 60 + utc.second / 3600;
      let subsolarLon = (12 - utcHours) * 15;
      if (subsolarLon > 180) subsolarLon -= 360;
      if (subsolarLon < -180) subsolarLon += 360;

      const sunDir = latLonToVector3(declDeg, subsolarLon, 1).normalize();
      earthUniforms.uSunDir.value.copy(sunDir);
      cloudsUniforms.uSunDir.value.copy(sunDir);
      atmosphereUniforms.uSunDir.value.copy(sunDir);
      sunDirLight.position.copy(sunDir).multiplyScalar(32);

      cloudsMesh.rotation.y += dt * 0.014;

      earthSunGroup.position.copy(sunDir).multiplyScalar(28);
      earthSunMesh.rotation.y += dt * 0.08;

      const moonAng = MOON_INFO.initialPhase + simSec * MOON_INFO.orbitSpeed;
      earthMoonMesh.position.set(
        Math.cos(moonAng) * MOON_INFO.orbitRadius,
        Math.sin(moonAng) * Math.sin(MOON_INFO.inclination) * MOON_INFO.orbitRadius,
        Math.sin(moonAng) * MOON_INFO.orbitRadius
      );
      earthMoonMesh.rotation.y = -moonAng;

      bgPlanetEntries.forEach(({ planet, group, dist }) => {
        const ang = planet.initialPhase + simSec * planet.orbitSpeed * 0.35;
        group.position.set(
          Math.cos(ang) * dist,
          Math.sin(ang) * Math.sin(0.28 + planet.inclination) * dist,
          Math.sin(ang) * dist
        );
        group.children[0].rotation.y += dt * 0.25;
        const labelObj = group.children.find((c) => c.userData.isOrbitLabel);
        if (labelObj) labelObj.visible = showOrbitsRef.current;
      });

      cityPinMeshes.forEach((pin) => {
        const isSel = pin.userData.id === selectedCityIdRef.current;
        const mat = pin.material as THREE.MeshBasicMaterial;
        if (isSel) {
          mat.color.set('#5685f7');
          pin.scale.setScalar(1.45);
          selectedBeacon.position.copy(pin.position);
          selectedBeacon.lookAt(pin.position.clone().multiplyScalar(2));
          const pulse = 1 + 0.28 * Math.sin(frameMs * 0.005);
          selectedBeacon.scale.setScalar(pulse);
        } else {
          mat.color.set(pin.userData.isTier1 ? '#fbbf24' : '#cbd5e1');
          pin.scale.setScalar(pin.userData.isTier1 ? 1.0 : 0.68);
        }
      });

      solarOrbitLines.forEach((line) => {
        line.visible = showOrbitsRef.current;
      });
      solarLabels.forEach((lbl) => {
        lbl.visible = showOrbitsRef.current;
      });

      centralSunMesh.rotation.y += dt * 0.12;
      solarPlanetEntries.forEach(({ planet, pivot, mesh, moonPivot }) => {
        const ang = planet.initialPhase + simSec * planet.orbitSpeed;
        pivot.position.set(
          Math.cos(ang) * planet.orbitRadius,
          Math.sin(ang) * Math.sin(planet.inclination) * planet.orbitRadius,
          Math.sin(ang) * planet.orbitRadius
        );
        mesh.rotation.y += dt * 0.45;
        if (moonPivot) moonPivot.rotation.y += dt * 1.4;
      });

      if (flyTargetPos) {
        camera.position.lerp(flyTargetPos, 0.08);
        if (camera.position.distanceTo(flyTargetPos) < 0.04) {
          flyTargetPos = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      starGeo.dispose();
      starMat.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      cloudsGeo.dispose();
      cloudsMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      pinGeo.dispose();
      pinRingGeo.dispose();
    };
  }, [allCities, homeCity.lat, homeCity.lon]);

  const selectedCity = selectedCityId ? findCityById(selectedCityId) : null;
  const selectedBody = selectedBodyId ? ALL_BODIES_MAP[selectedBodyId] : null;
  const moonPhaseName = describeMoonPhase(moonIllumination.phase);
  const moonPct = Math.round(moonIllumination.fraction * 100);

  return (
    <div className="space-y-5">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-extrabold"
            style={{ color: 'var(--text-primary)' }}
          >
            3D Globe & Solar Space
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            Photorealistic WebGL Earth with NASA satellite imagery, live night
            city lights, clouds, atmosphere, Moon, planets, and stars.
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          className="flex items-center gap-1 rounded-xl p-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button
            onClick={() => setMode('earth')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                mode === 'earth' ? 'var(--accent-primary)' : 'transparent',
              color: mode === 'earth' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Globe2 className="h-3.5 w-3.5" />
            Earth & Space
          </button>
          <button
            onClick={() => setMode('solar-system')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor:
                mode === 'solar-system'
                  ? 'var(--accent-primary)'
                  : 'transparent',
              color:
                mode === 'solar-system' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Orbit className="h-3.5 w-3.5" />
            Solar System
          </button>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="wc-card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAutoSpin((p) => !p)}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            {autoSpin ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause Spin
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Auto Spin
              </>
            )}
          </button>

          {mode === 'earth' && (
            <>
              <button
                onClick={() => setShowClouds((p) => !p)}
                className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{
                  borderColor: showClouds
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: showClouds
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                <Cloud className="h-3.5 w-3.5" />
                Clouds
              </button>

              <button
                onClick={() => setShowNightLights((p) => !p)}
                className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{
                  borderColor: showNightLights
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: showNightLights
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                Night Lights
              </button>

              <button
                onClick={() => setShowCities((p) => !p)}
                className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                style={{
                  borderColor: showCities
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: showCities
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                }}
              >
                <MapPin className="h-3.5 w-3.5" />
                Cities
              </button>
            </>
          )}

          <button
            onClick={() => setShowOrbits((p) => !p)}
            className="wc-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            style={{
              borderColor: showOrbits
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
              color: showOrbits
                ? 'var(--accent-primary)'
                : 'var(--text-secondary)',
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Orbits & Labels
          </button>

          {/* Fly to City Selector */}
          <select
            value={selectedCityId ?? ''}
            onChange={(e) => {
              const found = findCityById(e.target.value);
              if (found) {
                setMode('earth');
                setAutoSpin(false);
                setSelectedCityId(found.id);
                setSelectedBodyId(null);
                flyToCityRef.current?.(found);
              }
            }}
            aria-label="Fly camera to city"
            className="wc-input px-3 py-1.5 text-xs"
          >
            <option value="">Fly to city...</option>
            {allCities.slice(0, 50).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.country}
              </option>
            ))}
          </select>
        </div>

        {/* Zoom & Orbit Speed Controls */}
        <div className="flex items-center gap-1.5">
          {mode === 'solar-system' && (
            <div className="mr-1 flex items-center gap-1">
              {[0.5, 1, 2.5, 5].map((spd) => (
                <button
                  key={spd}
                  onClick={() => setOrbitSpeedMult(spd)}
                  className="rounded-lg px-2 py-1 font-mono text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      orbitSpeedMult === spd
                        ? 'var(--accent-primary)'
                        : 'var(--bg-elevated)',
                    color:
                      orbitSpeedMult === spd
                        ? '#ffffff'
                        : 'var(--text-secondary)',
                  }}
                >
                  {spd}x
                </button>
              ))}
            </div>
          )}

          <button
            onClick={() => zoomCameraRef.current?.(1.22)}
            aria-label="Zoom out"
            className="wc-btn-secondary p-1.5"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => zoomCameraRef.current?.(0.82)}
            aria-label="Zoom in"
            className="wc-btn-secondary p-1.5"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setOrbitSpeedMult(1);
              setAutoSpin(true);
              resetCameraRef.current?.();
            }}
            title="Reset camera"
            aria-label="Reset camera"
            className="wc-btn-secondary p-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 3D Stage + Inspector Sidebar */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive Three.js WebGL Viewport */}
        <div
          className="relative h-[470px] overflow-hidden rounded-2xl bg-[#04070f] sm:h-[580px] lg:col-span-8 xl:col-span-9"
          style={{ border: '1px solid var(--border-strong)' }}
        >
          <div
            ref={mountRef}
            className="h-full w-full cursor-grab active:cursor-grabbing"
          />

          {/* Top-Left Live Astronomical HUD */}
          <div className="pointer-events-none absolute left-3.5 top-3.5 flex flex-wrap gap-2">
            <div className="rounded-xl border border-white/10 bg-[#0b1324]/80 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur-sm">
              <span className="font-semibold text-amber-300">Subsolar:</span>{' '}
              <span className="font-mono">
                {subsolar.lat.toFixed(1)}°{subsolar.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(subsolar.lon).toFixed(1)}°
                {subsolar.lon >= 0 ? 'E' : 'W'}
              </span>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0b1324]/80 px-3 py-1.5 text-[11px] text-slate-200 backdrop-blur-sm">
              <span className="font-semibold text-sky-300">Moon:</span>{' '}
              <span>
                {moonPhaseName} ({moonPct}%)
              </span>
            </div>
            {!texturesLoaded && (
              <div className="rounded-xl border border-sky-400/30 bg-[#0b1324]/85 px-3 py-1.5 text-[11px] text-sky-300 backdrop-blur-sm">
                Loading NASA satellite textures...
              </div>
            )}
          </div>

          {/* Bottom-Left Gesture & Attribution Pill */}
          <div className="pointer-events-none absolute bottom-3 left-3.5 rounded-lg border border-white/10 bg-[#0b1324]/75 px-2.5 py-1 text-[10px] text-slate-300 backdrop-blur-sm">
            Drag to orbit 360° • Scroll to zoom • Click any city, Sun, Moon, or
            planet • Imagery: NASA Blue/Black Marble
          </div>
        </div>

        {/* Right Telemetry Inspector Panel */}
        <aside className="flex flex-col gap-4 lg:col-span-4 xl:col-span-3">
          {selectedCity ? (
            <div
              className="wc-card space-y-3 p-4"
              style={{ borderColor: 'var(--accent-primary)' }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Selected Earth City
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {getUtcOffsetString(now, selectedCity.iana)}
                </span>
              </div>

              <div>
                <h2
                  className="text-lg font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {countryCodeToFlag(selectedCity.countryCode)}{' '}
                  {selectedCity.name}
                </h2>
                <p
                  className="text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {selectedCity.country} • {selectedCity.iana}
                </p>
              </div>

              <div className="wc-elevated p-3">
                <div
                  className="wc-clock text-2xl font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatCityTime(
                    now,
                    selectedCity.iana,
                    settings.use24Hour,
                    settings.showSeconds
                  )}
                </div>
                <div
                  className="mt-0.5 text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {formatCityDate(now, selectedCity.iana)}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Solar Status
                </span>
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize"
                  style={{
                    backgroundColor: 'var(--status-success-soft)',
                    color: 'var(--status-success)',
                  }}
                >
                  {getSolarPhase(now, selectedCity.lat, selectedCity.lon)}
                </span>
              </div>

              <Link
                to={`/city-info?city=${selectedCity.id}`}
                className="wc-btn-primary inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-xs"
              >
                Open Full City Almanac
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : selectedBody ? (
            <div
              className="wc-card space-y-3 p-4"
              style={{ borderColor: 'var(--accent-primary)' }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {selectedBody.category} Telemetry
                </span>
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ backgroundColor: selectedBody.color }}
                />
              </div>

              <h2
                className="text-lg font-extrabold"
                style={{ color: 'var(--text-primary)' }}
              >
                {selectedBody.name}
              </h2>

              <div className="space-y-2 text-xs">
                <div className="wc-elevated p-2.5">
                  <div
                    className="text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Rotation / Day Length
                  </div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedBody.dayLength}
                  </div>
                </div>

                <div className="wc-elevated p-2.5">
                  <div
                    className="text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Orbital Period
                  </div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedBody.orbitalPeriod}
                  </div>
                </div>

                <div className="wc-elevated p-2.5">
                  <div
                    className="text-[10px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Distance
                  </div>
                  <div
                    className="font-mono font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedBody.distanceFromSun}
                  </div>
                </div>
              </div>

              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {selectedBody.fact}
              </p>
            </div>
          ) : null}

          {/* Quick Celestial Directory */}
          <div className="wc-card flex-1 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Sun
                className="h-3.5 w-3.5"
                style={{ color: 'var(--status-warning)' }}
              />
              <span style={{ color: 'var(--text-primary)' }}>
                Solar System Explorer
              </span>
            </div>
            <p
              className="mt-1 text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Inspect celestial time & orbital mechanics:
            </p>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {[SUN_INFO, MOON_INFO, ...PLANETS].map((body) => {
                const active = selectedBodyId === body.id;
                return (
                  <button
                    key={body.id}
                    onClick={() => {
                      setSelectedBodyId(body.id);
                      setSelectedCityId(null);
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--accent-soft)'
                        : 'var(--bg-elevated)',
                      color: active
                        ? 'var(--accent-primary)'
                        : 'var(--text-primary)',
                      border: active
                        ? '1px solid var(--accent-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: body.color }}
                    />
                    <span className="truncate">{body.name}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="mt-3 flex items-center gap-1.5 pt-3 text-[11px]"
              style={{
                borderTop: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <Moon className="h-3.5 w-3.5 shrink-0" />
              <span>
                Live lunar illumination: <strong>{moonPct}%</strong> (
                {moonPhaseName})
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};