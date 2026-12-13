import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { EclipseEvent } from '../data/astronomy';

const MOON_TEXTURE_URL =
  'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/moon_1024.jpg';

function createFallbackTexture(hex: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoronaSpriteTexture(
  inner: string,
  mid: string,
  outer: string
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
    grad.addColorStop(0, inner);
    grad.addColorStop(0.25, mid);
    grad.addColorStop(0.62, outer);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex: THREE.Texture = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStarfieldPoints(count = 420): {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
} {
  const positions = new Float32Array(count * 3);
  let seed = 3137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i += 1) {
    const r = 18 + rand() * 28;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: '#dbeafe',
    size: 0.11,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  return { points: new THREE.Points(geometry, material), geometry, material };
}

// ============================================================================
// GLSL SHADERS: BOILING SOLAR PHOTOSPHERE + REALISTIC CRATERED MOON + ECLIPSE
// ============================================================================
const SHARED_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SUN_FRAG = `
  uniform float uTime;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);

    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 5; i++) {
      v += amp * noise3(p);
      p = p * 2.08 + vec3(1.7, -1.3, 0.9);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 p = normalize(vLocalPos) * 4.2;

    float t = uTime * 0.14;
    float q = fbm(p + vec3(t, -t * 0.6, t * 0.4));
    float plasma = fbm(p * 1.45 + vec3(q * 1.9, t * 0.45, -q * 1.4));
    float detail = noise3(p * 5.6 - vec3(t * 1.1));

    // Cooler sunspot clusters
    float spotNoise = fbm(normalize(vLocalPos) * 3.1 + vec3(2.4, 0.0, -1.2));
    float sunspot = smoothstep(0.24, 0.34, spotNoise);

    float heat = clamp(plasma * 0.82 + detail * 0.24, 0.0, 1.0);

    vec3 deepRed = vec3(0.72, 0.16, 0.02);
    vec3 solarOrange = vec3(0.98, 0.46, 0.06);
    vec3 brightGold = vec3(1.0, 0.83, 0.28);
    vec3 whiteHot = vec3(1.0, 0.98, 0.88);

    vec3 col = mix(deepRed, solarOrange, smoothstep(0.18, 0.48, heat));
    col = mix(col, brightGold, smoothstep(0.45, 0.72, heat));
    col = mix(col, whiteHot, smoothstep(0.70, 0.95, heat));

    // Apply dark sunspots
    col = mix(vec3(0.24, 0.05, 0.01), col, 0.25 + 0.75 * sunspot);

    // Physical limb darkening & fiery chromosphere edge
    float ndotv = max(dot(N, V), 0.0);
    float limb = pow(ndotv, 0.42);
    vec3 limbTint = mix(vec3(0.95, 0.28, 0.04), col, limb);
    float chromoRim = pow(1.0 - ndotv, 3.6) * 0.55;
    limbTint += vec3(1.0, 0.44, 0.12) * chromoRim;

    gl_FragColor = vec4(limbTint, 1.0);
  }
`;

const SUN_HALO_FRAG = `
  uniform float uIntensity;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    float ndotv = max(dot(-N, V), 0.0);
    float glow = pow(clamp(ndotv / 0.52, 0.0, 1.0), 2.8);
    vec3 col = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.88, 0.58), glow);
    gl_FragColor = vec4(col * glow * uIntensity, glow * 0.88 * uIntensity);
  }
`;

const MOON_FRAG = `
  uniform sampler2D uMoonMap;
  uniform vec3 uSunDir;
  uniform float uEarthshine;
  uniform float uEclipseMode; // 0 = normal phase, 1 = total lunar, 2 = partial lunar, 3 = penumbral
  uniform float uEclipseProgress; // -1.0 to +1.0

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);

    // Crater micro-relief along the lunar terminator from surface luminance gradient
    float hC = texture2D(uMoonMap, vUv).r;
    float hR = texture2D(uMoonMap, vUv + vec2(0.0018, 0.0)).r;
    float hU = texture2D(uMoonMap, vUv + vec2(0.0, 0.0018)).r;
    vec3 reliefNormal = normalize(N + vec3((hC - hR) * 2.4, (hC - hU) * 2.4, 0.0));

    vec3 albedo = texture2D(uMoonMap, vUv).rgb;
    float diff = max(dot(reliefNormal, L), 0.0);
    // Soft lunar regolith Oren-Nayar-like flatness
    float lit = pow(diff, 0.72);

    vec3 baseColor = albedo * (uEarthshine + 1.08 * lit);

    // Subtle cool Earthshine tint on the night hemisphere
    float darkMask = 1.0 - smoothstep(-0.08, 0.16, dot(N, L));
    baseColor += albedo * vec3(0.06, 0.09, 0.15) * darkMask * (uEarthshine * 8.0);

    // Analytical Earth shadow projection during Lunar Eclipses
    if (uEclipseMode > 0.5) {
      vec2 discPos = vPositionWorld.xy; // Moon radius = 1.45
      float shadowY = uEclipseMode > 1.5 && uEclipseMode < 2.5 ? 1.05 : (uEclipseMode > 2.5 ? 1.55 : 0.12);
      vec2 umbraCenter = vec2(uEclipseProgress * 2.85, shadowY);
      float dist = length(discPos - umbraCenter);

      // Penumbra (soft outer shadow) & Umbra (deep copper-crimson core)
      float penumbra = 1.0 - smoothstep(1.45, 2.55, dist);
      float umbra = 1.0 - smoothstep(1.22, 1.62, dist);

      if (uEclipseMode > 2.5) {
        // Penumbral eclipse: subtle dusky darkening only
        baseColor *= (1.0 - penumbra * 0.42);
      } else {
        // Total & Partial: Rayleigh-scattered copper Blood Moon inside Earth's umbra
        vec3 dusky = baseColor * (1.0 - penumbra * 0.48);
        vec3 bloodMoon = albedo * vec3(0.68, 0.16, 0.05) * (0.55 + 0.45 * lit);
        // Subtle bluish-teal ozone fringe right along the umbra edge
        float rimBand = smoothstep(1.25, 1.48, dist) * (1.0 - smoothstep(1.48, 1.72, dist));
        baseColor = mix(dusky, bloodMoon, umbra * 0.92);
        baseColor += vec3(0.05, 0.12, 0.22) * rimBand * 0.5;
      }
    }

    gl_FragColor = vec4(baseColor, 1.0);
  }
`;

// ============================================================================
// 1. REALISTIC 3D SUN (FOR SEASONS HERO)
// ============================================================================
export const RealisticSun3D: React.FC<{ className?: string }> = ({
  className = 'h-56 w-full',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 224;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 4.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    const stars = createStarfieldPoints(360);
    scene.add(stars.points);

    const sunUniforms = { uTime: { value: 0 } };
    const sunGeo = new THREE.SphereGeometry(1.22, 64, 64);
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: SUN_FRAG,
      uniforms: sunUniforms,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    scene.add(sunMesh);

    const haloGeo = new THREE.SphereGeometry(1.46, 48, 48);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: SUN_HALO_FRAG,
      uniforms: { uIntensity: { value: 1.05 } },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Mesh(haloGeo, haloMat));

    const coronaTex = createCoronaSpriteTexture(
      'rgba(255, 248, 220, 0.9)',
      'rgba(251, 146, 60, 0.42)',
      'rgba(234, 88, 12, 0.12)'
    );
    const coronaSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: coronaTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coronaSprite.scale.set(5.4, 5.4, 1);
    scene.add(coronaSprite);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 224;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    const startMs = performance.now();
    const animate = (nowMs: number) => {
      const elapsed = (nowMs - startMs) / 1000;
      sunUniforms.uTime.value = elapsed;
      sunMesh.rotation.y = elapsed * 0.09;
      stars.points.rotation.y = elapsed * 0.01;
      controls.update();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      sunGeo.dispose();
      sunMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      coronaTex.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`cursor-grab overflow-hidden rounded-2xl bg-[#050914] active:cursor-grabbing ${className}`}
      aria-label="Interactive 3D photorealistic Sun"
    />
  );
};

// ============================================================================
// 2. REALISTIC 3D MOON WITH LIVE PHASE & NASA CRATERS (FOR MOON PHASES HERO)
// ============================================================================
interface RealisticMoon3DProps {
  phase: number; // 0 = New Moon, 0.5 = Full Moon
  isSouthHemisphere?: boolean;
  className?: string;
}

export const RealisticMoon3D: React.FC<RealisticMoon3DProps> = ({
  phase,
  isSouthHemisphere = false,
  className = 'h-64 w-full',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef(phase);
  const southRef = useRef(isSouthHemisphere);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    southRef.current = isSouthHemisphere;
  }, [isSouthHemisphere]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 256;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0, 4.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 6.5;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    const stars = createStarfieldPoints(420);
    scene.add(stars.points);

    const fallbackTex: THREE.Texture = createFallbackTexture('#b8c0cc');
    const moonUniforms: {
      uMoonMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
      uEarthshine: { value: number };
      uEclipseMode: { value: number };
      uEclipseProgress: { value: number };
    } = {
      uMoonMap: { value: fallbackTex },
      uSunDir: { value: new THREE.Vector3(0, 0, 1) },
      uEarthshine: { value: 0.055 },
      uEclipseMode: { value: 0.0 },
      uEclipseProgress: { value: 0.0 },
    };

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    let loadedTex: THREE.Texture | null = null;
    loader.load(MOON_TEXTURE_URL, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      loadedTex = tex;
      moonUniforms.uMoonMap.value = tex;
    });

    const moonGeo = new THREE.SphereGeometry(1.36, 80, 80);
    const moonMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: MOON_FRAG,
      uniforms: moonUniforms,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    // Align NASA near-side lunar maria toward +Z camera
    moonMesh.rotation.y = -Math.PI / 2;
    scene.add(moonMesh);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 256;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    const animate = () => {
      const p = phaseRef.current;
      const ang = p * Math.PI * 2;
      const hemiSign = southRef.current ? -1 : 1;
      moonUniforms.uSunDir.value
        .set(Math.sin(ang) * hemiSign, 0.06, -Math.cos(ang))
        .normalize();

      // Flip lunar orientation naturally for Southern Hemisphere observers
      moonMesh.rotation.z = southRef.current ? Math.PI : 0;

      controls.update();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      fallbackTex.dispose();
      loadedTex?.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`cursor-grab overflow-hidden rounded-2xl bg-[#050914] active:cursor-grabbing ${className}`}
      aria-label="Interactive 3D photorealistic Moon"
    />
  );
};

// ============================================================================
// 3. REALISTIC 3D SOLAR & LUNAR ECLIPSE SIMULATOR (FOR ECLIPSES HERO)
// ============================================================================
interface RealisticEclipse3DProps {
  eclipse: EclipseEvent;
  progress: number; // -1.0 (start) -> 0.0 (peak / totality) -> +1.0 (end)
  className?: string;
}

export const RealisticEclipse3D: React.FC<RealisticEclipse3DProps> = ({
  eclipse,
  progress,
  className = 'h-64 w-full',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const eclipseRef = useRef(eclipse);
  const progressRef = useRef(progress);

  useEffect(() => {
    eclipseRef.current = eclipse;
  }, [eclipse]);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 256;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const stars = createStarfieldPoints(460);
    scene.add(stars.points);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const fallbackTex: THREE.Texture = createFallbackTexture('#b8c0cc');

    // ---- SOLAR ECLIPSE GROUP ----
    const solarGroup = new THREE.Group();
    scene.add(solarGroup);

    const sunUniforms = { uTime: { value: 0 } };
    const sunGeo = new THREE.SphereGeometry(1.26, 64, 64);
    const sunMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: SUN_FRAG,
      uniforms: sunUniforms,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    solarGroup.add(sunMesh);

    // Dramatic pearly solar corona visible during Totality
    const totalityCoronaTex = createCoronaSpriteTexture(
      'rgba(255, 252, 240, 0.95)',
      'rgba(191, 219, 254, 0.45)',
      'rgba(148, 163, 184, 0.12)'
    );
    const totalityCorona = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: totalityCoronaTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.4,
      })
    );
    totalityCorona.scale.set(6.8, 6.8, 1);
    solarGroup.add(totalityCorona);

    // Diamond Ring gleam right before/after totality
    const diamondTex = createCoronaSpriteTexture(
      'rgba(255, 255, 255, 1)',
      'rgba(254, 240, 138, 0.85)',
      'rgba(251, 146, 60, 0)'
    );
    const diamondSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: diamondTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      })
    );
    diamondSprite.scale.set(1.85, 1.85, 1);
    solarGroup.add(diamondSprite);

    // Occulting Dark Moon in front of the Sun
    const occultMoonUniforms: {
      uMoonMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
      uEarthshine: { value: number };
      uEclipseMode: { value: number };
      uEclipseProgress: { value: number };
    } = {
      uMoonMap: { value: fallbackTex },
      uSunDir: { value: new THREE.Vector3(0, 0, -1) },
      uEarthshine: { value: 0.032 },
      uEclipseMode: { value: 0.0 },
      uEclipseProgress: { value: 0.0 },
    };
    const occultMoonGeo = new THREE.SphereGeometry(1.26, 64, 64);
    const occultMoonMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: MOON_FRAG,
      uniforms: occultMoonUniforms,
    });
    const occultMoonMesh = new THREE.Mesh(occultMoonGeo, occultMoonMat);
    occultMoonMesh.rotation.y = -Math.PI / 2;
    solarGroup.add(occultMoonMesh);

    // ---- LUNAR ECLIPSE GROUP ----
    const lunarGroup = new THREE.Group();
    scene.add(lunarGroup);

    const lunarMoonUniforms: {
      uMoonMap: { value: THREE.Texture };
      uSunDir: { value: THREE.Vector3 };
      uEarthshine: { value: number };
      uEclipseMode: { value: number };
      uEclipseProgress: { value: number };
    } = {
      uMoonMap: { value: fallbackTex },
      uSunDir: { value: new THREE.Vector3(0.12, 0.08, 1.0).normalize() },
      uEarthshine: { value: 0.04 },
      uEclipseMode: { value: 1.0 },
      uEclipseProgress: { value: 0.0 },
    };
    const lunarMoonGeo = new THREE.SphereGeometry(1.45, 80, 80);
    const lunarMoonMat = new THREE.ShaderMaterial({
      vertexShader: SHARED_VERT,
      fragmentShader: MOON_FRAG,
      uniforms: lunarMoonUniforms,
    });
    const lunarMoonMesh = new THREE.Mesh(lunarMoonGeo, lunarMoonMat);
    lunarMoonMesh.rotation.y = -Math.PI / 2;
    lunarGroup.add(lunarMoonMesh);

    let loadedMoonTex: THREE.Texture | null = null;
    loader.load(MOON_TEXTURE_URL, (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      loadedMoonTex = tex;
      occultMoonUniforms.uMoonMap.value = tex;
      lunarMoonUniforms.uMoonMap.value = tex;
    });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 256;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let rafId = 0;
    const startMs = performance.now();

    const animate = (nowMs: number) => {
      const elapsed = (nowMs - startMs) / 1000;
      const ec = eclipseRef.current;
      const p = progressRef.current;

      sunUniforms.uTime.value = elapsed;
      stars.points.rotation.y = elapsed * 0.008;

      if (ec.category === 'Solar') {
        solarGroup.visible = true;
        lunarGroup.visible = false;

        const isTotal = ec.kind === 'Total';
        const isAnnular = ec.kind === 'Annular';
        const moonScale = isTotal ? 1.035 : isAnnular ? 0.89 : 0.98;
        occultMoonMesh.scale.setScalar(moonScale);

        const yOffset = ec.kind === 'Partial' ? 0.62 : 0;
        const xOffset = p * 2.45;
        occultMoonMesh.position.set(xOffset, yOffset, 1.5);

        // Corona expands dramatically right at totality
        const distFromCenter = Math.hypot(xOffset, yOffset);
        const totalityFactor = isTotal
          ? Math.max(0, 1 - distFromCenter / 0.55)
          : 0;
        const coronaMat = totalityCorona.material as THREE.SpriteMaterial;
        coronaMat.opacity = 0.25 + totalityFactor * 0.85;
        totalityCorona.scale.setScalar(5.2 + totalityFactor * 2.4);

        // Diamond Ring effect just entering/exiting totality
        const diamondMat = diamondSprite.material as THREE.SpriteMaterial;
        const ringBand = isTotal
          ? Math.exp(-Math.pow((Math.abs(p) - 0.065) / 0.032, 2))
          : 0;
        diamondMat.opacity = ringBand * 0.95;
        diamondSprite.position.set(p >= 0 ? -1.16 : 1.16, 0.28, 2.2);
      } else {
        solarGroup.visible = false;
        lunarGroup.visible = true;

        lunarMoonUniforms.uEclipseMode.value =
          ec.kind === 'Total' ? 1.0 : ec.kind === 'Partial' ? 2.0 : 3.0;
        lunarMoonUniforms.uEclipseProgress.value = p;
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
      sunGeo.dispose();
      sunMat.dispose();
      occultMoonGeo.dispose();
      occultMoonMat.dispose();
      lunarMoonGeo.dispose();
      lunarMoonMat.dispose();
      totalityCoronaTex.dispose();
      diamondTex.dispose();
      fallbackTex.dispose();
      loadedMoonTex?.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-2xl bg-[#04070f] ${className}`}
      aria-label={`Interactive 3D simulation of ${eclipse.title}`}
    />
  );
};

// ============================================================================
// 4. LIGHTWEIGHT PHOTOREALISTIC THUMBNAIL FOR ECLIPSE LIST CARDS (ZERO WEBGL)
// ============================================================================
export const RealisticEclipseThumb: React.FC<{ eclipse: EclipseEvent }> = ({
  eclipse,
}) => {
  if (eclipse.category === 'Solar') {
    const isTotal = eclipse.kind === 'Total';
    const isAnnular = eclipse.kind === 'Annular';
    return (
      <div
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#050914]"
        style={{ border: '1px solid rgba(255,255,255,0.08)' }}
      >
        {/* Solar Corona Glow */}
        <div
          className="absolute h-11 w-11 rounded-full"
          style={{
            background: isTotal
              ? 'radial-gradient(circle, rgba(255,250,235,0.9) 34%, rgba(191,219,254,0.35) 55%, transparent 74%)'
              : 'radial-gradient(circle, rgba(254,240,138,0.95) 38%, rgba(249,115,22,0.45) 60%, transparent 76%)',
          }}
        />
        {/* Sun Disc */}
        <div
          className="h-7 w-7 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 38% 35%, #fffbeb 0%, #fbbf24 52%, #ea580c 100%)',
          }}
        />
        {/* Occulting Moon */}
        <div
          className="absolute rounded-full bg-[#060a14]"
          style={{
            width: isTotal ? 29 : isAnnular ? 22 : 24,
            height: isTotal ? 29 : isAnnular ? 22 : 24,
            transform:
              isTotal || isAnnular ? 'translate(0, 0)' : 'translate(7px, -5px)',
            boxShadow: isTotal
              ? '0 0 8px rgba(255,248,225,0.65)'
              : 'inset 0 0 6px rgba(148,163,184,0.2)',
          }}
        />
      </div>
    );
  }

  // Lunar Eclipse Thumbnail
  const isTotal = eclipse.kind === 'Total';
  const isPartial = eclipse.kind === 'Partial';
  return (
    <div
      className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#050914]"
      style={{ border: '1px solid rgba(255,255,255,0.08)' }}
    >
      <div
        className="relative h-8 w-8 overflow-hidden rounded-full"
        style={{
          background: isTotal
            ? 'radial-gradient(circle at 35% 32%, #d96b43 0%, #8c2614 60%, #3b0d07 100%)'
            : 'radial-gradient(circle at 35% 32%, #f1f5f9 0%, #cbd5e1 55%, #64748b 100%)',
          boxShadow: isTotal
            ? '0 0 10px rgba(217,107,67,0.4)'
            : '0 0 8px rgba(203,213,225,0.25)',
        }}
      >
        {!isTotal && (
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background: isPartial
                ? 'radial-gradient(circle at 80% 35%, rgba(120,28,16,0.92) 0%, rgba(15,23,42,0.88) 46%, transparent 64%)'
                : 'radial-gradient(circle at 75% 40%, rgba(15,23,42,0.45) 0%, transparent 70%)',
            }}
          />
        )}
      </div>
    </div>
  );
};