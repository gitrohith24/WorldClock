import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Globe,
  Plus,
  Minus,
  RotateCw,
  Sun,
  Clock,
  Orbit,
  Pause,
  Play,
} from 'lucide-react';
import type { City } from '../types';
import { useLiveTime } from '../hooks/useLiveTime';
import { useSettings } from '../context/SettingsContext';
import { formatCityTime } from '../utils/timeUtils';

interface DashboardGlobeProps {
  featuredCities: City[];
  selectedCityId: string | null;
  onSelectCity: (cityId: string) => void;
}

const EARTH_RADIUS = 2.05;

const TEXTURES = {
  day: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg',
  night: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
  bump: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png',
  water: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-water.png',
  clouds:
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_clouds_1024.png',
};

function latLonToVec3(latDeg: number, lonDeg: number, r: number): THREE.Vector3 {
  const phi = ((lonDeg + 180) * Math.PI) / 180;
  const theta = ((90 - latDeg) * Math.PI) / 180;
  return new THREE.Vector3(
    -r * Math.cos(phi) * Math.sin(theta),
    r * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function createSolidTex(hex: string, alpha = 1): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx && alpha > 0) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const EARTH_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPositionWorld = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAG = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform sampler2D uBumpMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    float sunDot = dot(N, L);

    float hC = texture2D(uBumpMap, vUv).r;
    float hR = texture2D(uBumpMap, vUv + vec2(0.0012, 0.0)).r;
    float hU = texture2D(uBumpMap, vUv + vec2(0.0, 0.0012)).r;
    float relief = clamp(1.0 + (hC - hR) * 2.2 + (hC - hU) * 1.6, 0.75, 1.25);

    vec3 dayTex = texture2D(uDayMap, vUv).rgb * relief;
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;
    float water = texture2D(uSpecularMap, vUv).r;

    float dayFactor = smoothstep(-0.15, 0.22, sunDot);
    float diffuse = max(sunDot, 0.0);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * water * 0.5 * smoothstep(0.0, 0.25, sunDot);

    float twilight = exp(-pow(sunDot * 6.5, 2.0)) * 0.24;
    vec3 twilightTint = vec3(0.96, 0.52, 0.25) * twilight;

    vec3 litDay = dayTex * (0.16 + 0.96 * diffuse) + vec3(0.8, 0.94, 1.0) * spec + twilightTint;
    vec3 litNight = dayTex * 0.05 + pow(nightTex, vec3(0.84)) * vec3(1.55, 1.32, 0.92);

    vec3 col = mix(litNight, litDay, dayFactor);

    // Cyan-blue atmospheric fresnel glow
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    float sunRim = smoothstep(-0.3, 0.45, sunDot);
    col += vec3(0.18, 0.72, 1.0) * fresnel * (0.22 + 0.76 * sunRim);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUDS_FRAG = `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    vec4 tex = texture2D(uCloudMap, vUv);
    if (tex.a < 0.02) discard;
    float sunDot = dot(normalize(vNormalWorld), normalize(uSunDir));
    float light = smoothstep(-0.2, 0.35, sunDot);
    vec3 c = mix(vec3(0.05, 0.09, 0.16), vec3(0.98, 0.99, 1.0), light);
    gl_FragColor = vec4(c, tex.a * (0.16 + 0.65 * light));
  }
`;

const ATMO_FRAG = `
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 L = normalize(uSunDir);
    float ndotv = max(dot(-N, V), 0.0);
    float halo = pow(clamp(ndotv / 0.48, 0.0, 1.0), 2.9);
    float sunF = smoothstep(-0.35, 0.55, dot(N, L));
    vec3 glow = vec3(0.16, 0.68, 1.0) * halo * (0.26 + 0.85 * sunF);
    gl_FragColor = vec4(glow, halo * 0.92);
  }
`;

export const DashboardGlobe: React.FC<DashboardGlobeProps> = ({
  featuredCities,
  selectedCityId,
  onSelectCity,
}) => {
  const now = useLiveTime();
  const { settings } = useSettings();

  const [autoRotate, setAutoRotate] = useState(true);
  const [timePlayback, setTimePlayback] = useState(false);
  const [playbackHoursOffset, setPlaybackHoursOffset] = useState(0);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const autoRotateRef = useRef(autoRotate);
  const timePlaybackRef = useRef(timePlayback);
  const playbackHoursRef = useRef(playbackHoursOffset);
  const nowRef = useRef(now);
  const citiesRef = useRef(featuredCities);

  const zoomFnRef = useRef<((factor: number) => void) | null>(null);
  const flyToFnRef = useRef<((lat: number, lon: number) => void) | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    timePlaybackRef.current = timePlayback;
  }, [timePlayback]);
  useEffect(() => {
    playbackHoursRef.current = playbackHoursOffset;
  }, [playbackHoursOffset]);
  useEffect(() => {
    nowRef.current = now;
  }, [now]);
  useEffect(() => {
    citiesRef.current = featuredCities;
  }, [featuredCities]);

  // Display time adjusted if Time Playback is active
  const activeTime = useMemo(
    () =>
      playbackHoursOffset === 0
        ? now
        : now.plus({ minutes: Math.round(playbackHoursOffset * 60) }),
    [now, playbackHoursOffset]
  );

  // Focus camera gently when user clicks a city card on the right
  useEffect(() => {
    if (!selectedCityId) return;
    const city = featuredCities.find((c) => c.id === selectedCityId);
    if (city) {
      flyToFnRef.current?.(city.lat, city.lon);
    }
  }, [selectedCityId, featuredCities]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 250);
    // Start facing Europe / Atlantic / Middle East / India hub corridor
    camera.position.copy(latLonToVec3(24, 20, 5.75));

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor('#060c18', 1);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.1;
    controls.maxDistance = 10.5;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = -0.45;

    // 1. Subtle Deep Space Starfield
    const starCount = 1400;
    const starPos = new Float32Array(starCount * 3);
    let seed = 4129;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i += 1) {
      const r = 45 + rand() * 55;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.cos(ph);
      starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#cbd5e1',
      size: 0.16,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    scene.add(new THREE.Points(starGeo, starMat));

    // 2. NASA Earth Textures
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    const fallbackDay: THREE.Texture = createSolidTex('#1e3a8a');
    const fallbackNight: THREE.Texture = createSolidTex('#000000');
    const fallbackBump: THREE.Texture = createSolidTex('#808080');
    const fallbackWater: THREE.Texture = createSolidTex('#ffffff');
    const fallbackClouds: THREE.Texture = createSolidTex('#ffffff', 0);

    const earthUniforms: {
      uDayMap: { value: THREE.Texture };
      uNightMap: { value: THREE.Texture };
      uSpecularMap: { value: THREE.Texture };
      uBumpMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
    } = {
      uDayMap: { value: fallbackDay },
      uNightMap: { value: fallbackNight },
      uSpecularMap: { value: fallbackWater },
      uBumpMap: { value: fallbackBump },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    };

    const cloudsUniforms: {
      uCloudMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
    } = {
      uCloudMap: { value: fallbackClouds },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    };

    const atmoUniforms = {
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
    };

    loader.load(TEXTURES.day, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      earthUniforms.uDayMap.value = tex;
    });
    loader.load(TEXTURES.night, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      earthUniforms.uNightMap.value = tex;
    });
    loader.load(TEXTURES.bump, (tex: THREE.Texture) => {
      earthUniforms.uBumpMap.value = tex;
    });
    loader.load(TEXTURES.water, (tex: THREE.Texture) => {
      earthUniforms.uSpecularMap.value = tex;
    });
    loader.load(TEXTURES.clouds, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      cloudsUniforms.uCloudMap.value = tex;
    });

    // Earth, Clouds & Atmosphere Halo
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 88, 88);
    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT,
      fragmentShader: EARTH_FRAG,
      uniforms: earthUniforms,
    });
    scene.add(new THREE.Mesh(earthGeo, earthMat));

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.012, 64, 64);
    const cloudsMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT,
      fragmentShader: CLOUDS_FRAG,
      uniforms: cloudsUniforms,
      transparent: true,
      depthWrite: false,
    });
    const cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    scene.add(cloudsMesh);

    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.14, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT,
      fragmentShader: ATMO_FRAG,
      uniforms: atmoUniforms,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // 3. Subtle Cyan Lat/Lon Graticule Grid & Outer Orbital Rings (matches mockup)
    const gridMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.13,
    });
    const gridR = EARTH_RADIUS * 1.006;

    for (let lat = -60; lat <= 60; lat += 30) {
      const pts: THREE.Vector3[] = [];
      for (let lon = -180; lon <= 180; lon += 6) {
        pts.push(latLonToVec3(lat, lon, gridR));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const pts: THREE.Vector3[] = [];
      for (let lat = -85; lat <= 85; lat += 6) {
        pts.push(latLonToVec3(lat, lon, gridR));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
    }

    // Two sleek outer orbital rings framing the globe
    const orbitMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.22,
    });
    const makeOrbitRing = (radius: number, tiltX: number, tiltZ: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i += 1) {
        const a = (i / 128) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const ring = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        orbitMat
      );
      ring.rotation.x = tiltX;
      ring.rotation.z = tiltZ;
      scene.add(ring);
    };
    makeOrbitRing(EARTH_RADIUS * 1.38, 0.34, 0.22);
    makeOrbitRing(EARTH_RADIUS * 1.52, -0.58, -0.35);

    // 4. Featured City Cyan Beacons & Curved Connecting Arcs
    const cityAnchors: { city: City; vec: THREE.Vector3 }[] = [];
    const pinGeo = new THREE.SphereGeometry(0.038, 16, 16);
    const pinMat = new THREE.MeshBasicMaterial({ color: '#67e8f9' });
    const haloGeo = new THREE.RingGeometry(0.055, 0.088, 24);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });

    citiesRef.current.forEach((city) => {
      const vec = latLonToVec3(city.lat, city.lon, EARTH_RADIUS * 1.018);
      cityAnchors.push({ city, vec });

      const dot = new THREE.Mesh(pinGeo, pinMat);
      dot.position.copy(vec);
      scene.add(dot);

      const ring = new THREE.Mesh(haloGeo, haloMat);
      ring.position.copy(vec.clone().multiplyScalar(1.003));
      ring.lookAt(vec.clone().multiplyScalar(2));
      scene.add(ring);
    });

    // Draw luminous cyan great-circle arcs connecting consecutive featured cities
    const arcMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < cityAnchors.length; i += 1) {
      const a = cityAnchors[i].vec;
      const b = cityAnchors[(i + 1) % cityAnchors.length].vec;
      if (a.distanceTo(b) < 0.05) continue;

      const mid = a.clone().add(b).multiplyScalar(0.5);
      const lift = EARTH_RADIUS + 0.45 + a.distanceTo(b) * 0.24;
      mid.setLength(lift);

      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(48);
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), arcMat));
    }

    // 5. Camera Control Helpers
    let flyTarget: THREE.Vector3 | null = null;

    zoomFnRef.current = (factor: number) => {
      const nextDist = Math.max(
        controls.minDistance,
        Math.min(controls.maxDistance, camera.position.length() * factor)
      );
      flyTarget = camera.position.clone().setLength(nextDist);
    };

    flyToFnRef.current = (lat: number, lon: number) => {
      const dist = Math.max(4.4, Math.min(6.4, camera.position.length()));
      flyTarget = latLonToVec3(lat, lon, dist);
    };

    const onPointerDown = () => {
      flyTarget = null;
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // 6. 60fps Render Loop + Projected Floating Labels
    let rafId = 0;
    let lastMs = performance.now();
    const camDir = new THREE.Vector3();
    const projected = new THREE.Vector3();

    const animate = (frameMs: number) => {
      const dt = Math.min(0.05, (frameMs - lastMs) / 1000);
      lastMs = frameMs;

      controls.autoRotate = autoRotateRef.current;

      if (timePlaybackRef.current) {
        playbackHoursRef.current = (playbackHoursRef.current + dt * 2.4) % 24;
        setPlaybackHoursOffset(Number(playbackHoursRef.current.toFixed(1)));
      }

      const simDt = nowRef.current
        .plus({ minutes: Math.round(playbackHoursRef.current * 60) })
        .toUTC();
      const declDeg =
        23.44 * Math.sin(((2 * Math.PI) / 365) * (simDt.ordinal - 81));
      const utcHours =
        simDt.hour + simDt.minute / 60 + simDt.second / 3600;
      let subsolarLon = (12 - utcHours) * 15;
      if (subsolarLon > 180) subsolarLon -= 360;
      if (subsolarLon < -180) subsolarLon += 360;

      const sunDir = latLonToVec3(declDeg, subsolarLon, 1).normalize();
      earthUniforms.uSunDir.value.copy(sunDir);
      cloudsUniforms.uSunDir.value.copy(sunDir);
      atmoUniforms.uSunDir.value.copy(sunDir);

      cloudsMesh.rotation.y += dt * 0.012;

      if (flyTarget) {
        camera.position.lerp(flyTarget, 0.08);
        if (camera.position.distanceTo(flyTarget) < 0.03) flyTarget = null;
      }

      controls.update();
      renderer.render(scene, camera);

      // Update floating HTML city callout positions without triggering React re-renders
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      camDir.copy(camera.position).normalize();

      for (const { city, vec } of cityAnchors) {
        const el = labelElsRef.current[city.id];
        if (!el) continue;

        const facingDot = vec.clone().normalize().dot(camDir);
        if (facingDot < 0.08) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        projected.copy(vec).project(camera);
        const x = (projected.x * 0.5 + 0.5) * cw;
        const y = (-projected.y * 0.5 + 0.5) * ch;

        el.style.transform = `translate3d(${x}px, ${y + 12}px, 0) translateX(-50%)`;
        el.style.opacity = String(Math.min(1, (facingDot - 0.08) * 3.5));
        el.style.pointerEvents = 'auto';
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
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
      pinMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
    };
  }, [featuredCities]);

  const handleFaceSolarPosition = () => {
    const utc = activeTime.toUTC();
    const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (utc.ordinal - 81));
    const hours = utc.hour + utc.minute / 60;
    let lon = (12 - hours) * 15;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    setAutoRotate(false);
    flyToFnRef.current?.(decl, lon);
  };

  return (
    <div
      className="relative flex h-[540px] flex-col overflow-hidden rounded-2xl bg-[#060c18] sm:h-[620px] xl:h-full xl:min-h-[640px]"
      style={{ border: '1px solid var(--border-subtle)' }}
    >
      {/* Top-Left Pill Badge */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-700/70 bg-[#0d1729]/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md">
          <Globe className="h-3.5 w-3.5 text-cyan-400" />
          <span>Interactive 3D Globe · Day/Night Terminator</span>
        </div>

        {playbackHoursOffset > 0 && (
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-[#0d1729]/90 px-2.5 py-1 font-mono text-[11px] text-cyan-300 backdrop-blur-md">
            <span>+{playbackHoursOffset.toFixed(1)}h Preview</span>
            <button
              onClick={() => {
                setTimePlayback(false);
                setPlaybackHoursOffset(0);
              }}
              className="underline hover:text-white"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Three.js WebGL Mount */}
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Projected Floating City Labels over the 3D Earth */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {featuredCities.map((city) => {
          const isSelected = selectedCityId === city.id;
          return (
            <button
              key={city.id}
              ref={(el) => {
                labelElsRef.current[city.id] = el;
              }}
              onClick={() => {
                setAutoRotate(false);
                onSelectCity(city.id);
              }}
              style={{ opacity: 0 }}
              className={`absolute left-0 top-0 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold whitespace-nowrap shadow-lg backdrop-blur-md transition-colors ${
                isSelected
                  ? 'border-cyan-400 bg-[#0d223a]/95 text-cyan-200'
                  : 'border-slate-600/70 bg-[#0b1526]/88 text-slate-100 hover:border-cyan-400/80'
              }`}
            >
              {city.name} ·{' '}
              {formatCityTime(activeTime, city.iana, settings.use24Hour, false)}
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Floating Command Toolbar */}
      <div className="absolute bottom-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-700/70 bg-[#0d1729]/90 p-1.5 text-xs text-slate-200 backdrop-blur-md">
          <div className="flex items-center gap-1 pr-1.5 border-r border-slate-700/70">
            <button
              onClick={() => zoomFnRef.current?.(0.84)}
              aria-label="Zoom in"
              className="rounded-md bg-slate-800/90 p-1 hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => zoomFnRef.current?.(1.18)}
              aria-label="Zoom out"
              className="rounded-md bg-slate-800/90 p-1 hover:bg-slate-700"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 text-[11px] font-medium text-slate-300">
              Zoom
            </span>
          </div>

          <Link
            to="/globe"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-cyan-300"
            title="Open Full 3D Globe & Solar System Workspace"
          >
            <Orbit className="h-3.5 w-3.5 text-cyan-400" />
            <span>3D View</span>
          </Link>

          <button
            onClick={() => setAutoRotate((r) => !r)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              autoRotate
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Rotate</span>
          </button>

          <button
            onClick={handleFaceSolarPosition}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-amber-300"
          >
            <Sun className="h-3.5 w-3.5 text-amber-400" />
            <span>Solar Position</span>
          </button>

          <button
            onClick={() => setTimePlayback((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              timePlayback
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {timePlayback ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            <span>Time Playback</span>
          </button>
        </div>

        <button
          onClick={() => setTimePlayback((p) => !p)}
          aria-label="Toggle playback"
          className="hidden items-center gap-1 rounded-lg border border-slate-700/70 bg-[#0d1729]/85 px-2.5 py-1.5 text-[11px] text-slate-300 backdrop-blur-md hover:border-cyan-400/60 hover:text-white 2xl:inline-flex"
        >
          {timePlayback ? (
            <Pause className="h-3 w-3 text-cyan-400" />
          ) : (
            <Play className="h-3 w-3 text-cyan-400" />
          )}
          <span>{timePlayback ? 'Simulating' : 'Live'}</span>
        </button>
      </div>
    </div>
  );
};