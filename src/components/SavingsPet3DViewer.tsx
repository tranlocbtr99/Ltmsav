import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SavingsPetSpecies } from '../types';
import { PetMood, PetStageId, getPetStagesForSpecies } from '../services/petEngine';
import { SavingsPetAvatar } from './SavingsPetAvatar';

interface SavingsPet3DViewerProps {
  species: SavingsPetSpecies;
  stage: PetStageId;
  mood: PetMood;
  bouncing?: boolean;
  /** Increment to trigger an upward spirit-energy wave & inward-spiraling orbs on feed. */
  feedPulse?: number;
  onTap?: () => void;
  className?: string;
}

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uDepthMap;
  uniform float uTime;
  uniform float uDepthScale;
  uniform float uBreathFreq;
  uniform float uBreathAmp;
  uniform float uWaveSpeed;
  uniform float uWaveAmp;
  uniform float uIsDragon;
  uniform float uJump;
  uniform float uExcite;
  uniform float uFeedWave;
  uniform float uMoodState; // 0=happy, 1=ecstatic, 2=hungry, 3=starving, 4=sleeping
  uniform float uTiltX;
  uniform float uTiltY;

  varying vec2 vUv;
  varying float vDepth;
  varying float vFeedBand;
  varying float vRadial;

  void main() {
    vUv = uv;

    // 1. Sample AI Depth-Anything-V2 map with smooth silhouette edge taper
    float rawDepth = texture2D(uDepthMap, uv).r;
    float edgeMask = smoothstep(0.01, 0.14, rawDepth);
    vDepth = rawDepth;

    vec3 pos = position;

    // Base Z-relief displacement scaled smoothly along edge
    pos.z += rawDepth * uDepthScale;

    // 2. Rhythmic Chest Breathing (Gaussian centered near upper-mid torso)
    vec2 chestCenter = vec2(0.50, 0.46);
    float chestDist2 = dot(uv - chestCenter, uv - chestCenter);
    float chestMask = exp(-chestDist2 * 14.0) * edgeMask;
    float breath = sin(uTime * uBreathFreq) * uBreathAmp;
    pos.z += chestMask * breath * 0.095;
    pos.xy += (uv - chestCenter) * chestMask * breath * 0.032;

    // 3. Swaying Tails / Undulating Dragon Body & Mane
    vec2 coreAnchor = vec2(0.50, 0.34);
    float distFromCore = length(uv - coreAnchor);
    vRadial = distFromCore;
    float baseAnchor = smoothstep(0.06, 0.36, uv.y);
    float outerWeight = smoothstep(0.14, 0.56, distFromCore) * baseAnchor;
    float harmonicA = sin(uTime * uWaveSpeed - distFromCore * 7.2 + uv.y * (uIsDragon > 0.5 ? 5.6 : 3.2));
    float harmonicB = cos(uTime * (uWaveSpeed * 1.62) + uv.x * 6.4 - uv.y * 4.1) * 0.45;
    float wagBoost = 1.0 + uExcite * 2.1;
    float waveAmt = uWaveAmp * outerWeight * wagBoost;
    pos.x += (harmonicA + harmonicB) * waveAmt;
    pos.z += sin(uTime * (uWaveSpeed * 0.85) + uv.x * 4.5) * waveAmt * 0.82;

    // 4. Alive Head Micro-Nod & Curious Sway (symmetric upper silhouette mask)
    float headXMask = smoothstep(0.08, 0.30, uv.x) * (1.0 - smoothstep(0.70, 0.92, uv.x));
    float headMask = smoothstep(0.50, 0.86, uv.y) * headXMask;
    float nod = sin(uTime * (uBreathFreq * 0.65) + 0.8) * (uMoodState > 3.5 ? 0.012 : 0.022);
    float sway = cos(uTime * (uWaveSpeed * 0.52)) * 0.018;
    pos.y += headMask * nod;
    pos.x += headMask * sway;
    pos.z += headMask * sin(uTime * 1.1) * 0.014;

    // 5. Mood Posture (droop + shiver when hungry/starving, calm float when sleeping, buoyant when ecstatic)
    float droop = 0.0;
    float shiver = 0.0;
    float floatAmp = 0.032;
    if (uMoodState > 2.5 && uMoodState < 3.5) {
      // starving
      droop = -0.055 * smoothstep(0.2, 0.9, uv.y);
      shiver = sin(uTime * 34.0 + uv.y * 12.0) * 0.011;
      floatAmp = 0.012;
    } else if (uMoodState > 1.5 && uMoodState < 2.5) {
      // hungry
      droop = -0.026 * smoothstep(0.25, 0.9, uv.y);
      floatAmp = 0.020;
    } else if (uMoodState > 3.5) {
      // sleeping
      droop = -0.018 * smoothstep(0.3, 0.9, uv.y);
      floatAmp = 0.018;
    } else if (uMoodState > 0.5 && uMoodState < 1.5) {
      // ecstatic
      floatAmp = 0.048;
    }
    pos.y += droop + sin(uTime * (uMoodState > 3.5 ? 0.95 : 1.9)) * floatAmp;
    pos.x += shiver;

    // 6. Tap Hop Squash-and-Stretch + Feed Upward Spirit-Energy Wave
    float stretch = sin(uJump * 3.14159265) * 0.085;
    float squashX = 1.0 - stretch * 0.55;
    float stretchY = 1.0 + stretch;
    pos.x *= squashX;
    pos.y *= stretchY;
    pos.y += sin(uJump * 3.14159265) * 0.22;

    float feedBand = 0.0;
    if (uFeedWave > 0.001 && uFeedWave < 0.999) {
      float dy = abs(uv.y - uFeedWave);
      feedBand = exp(-dy * dy * 48.0) * (1.0 - uFeedWave * 0.35);
      pos.z += feedBand * 0.075 * edgeMask;
      pos.x += sin(uv.y * 22.0 - uFeedWave * 18.0) * feedBand * 0.014;
    }
    vFeedBand = feedBand;

    // Subtle internal parallax lean matching pointer tilt
    pos.x += uTiltY * rawDepth * 0.065;
    pos.y -= uTiltX * rawDepth * 0.05;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAlbedoMap;
  uniform sampler2D uDepthMap;
  uniform vec2 uDepthTexel;
  uniform vec2 uAlbedoTexel;
  uniform vec3 uRimColor;
  uniform vec3 uAccentGold;
  uniform float uTime;
  uniform float uTiltX;
  uniform float uTiltY;
  uniform float uMoodState; // 0=happy, 1=ecstatic, 2=hungry, 3=starving, 4=sleeping
  uniform float uExcite;

  varying vec2 vUv;
  varying float vDepth;
  varying float vFeedBand;
  varying float vRadial;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec4 albedo = texture2D(uAlbedoMap, vUv);
    if (albedo.a < 0.04) discard;

    // Macro 3x3 Sobel normal from AI Depth-Anything-V2 map
    float dTL = texture2D(uDepthMap, vUv + vec2(-uDepthTexel.x,  uDepthTexel.y)).r;
    float dT  = texture2D(uDepthMap, vUv + vec2( 0.0,           uDepthTexel.y)).r;
    float dTR = texture2D(uDepthMap, vUv + vec2( uDepthTexel.x,  uDepthTexel.y)).r;
    float dL  = texture2D(uDepthMap, vUv + vec2(-uDepthTexel.x,  0.0)).r;
    float dR  = texture2D(uDepthMap, vUv + vec2( uDepthTexel.x,  0.0)).r;
    float dBL = texture2D(uDepthMap, vUv + vec2(-uDepthTexel.x, -uDepthTexel.y)).r;
    float dB  = texture2D(uDepthMap, vUv + vec2( 0.0,          -uDepthTexel.y)).r;
    float dBR = texture2D(uDepthMap, vUv + vec2( uDepthTexel.x, -uDepthTexel.y)).r;

    float gX = (dTR + 2.0 * dR + dBR) - (dTL + 2.0 * dL + dBL);
    float gY = (dTL + 2.0 * dT + dTR) - (dBL + 2.0 * dB + dBR);
    vec3 nMacro = normalize(vec3(-gX * 2.15, -gY * 2.15, 0.52));

    // Micro High-Pass Sobel luminance normal from 1024px albedo (fur strands, lashes, scales!)
    float aTL = luma(texture2D(uAlbedoMap, vUv + vec2(-uAlbedoTexel.x,  uAlbedoTexel.y)).rgb);
    float aT  = luma(texture2D(uAlbedoMap, vUv + vec2( 0.0,            uAlbedoTexel.y)).rgb);
    float aTR = luma(texture2D(uAlbedoMap, vUv + vec2( uAlbedoTexel.x,  uAlbedoTexel.y)).rgb);
    float aL  = luma(texture2D(uAlbedoMap, vUv + vec2(-uAlbedoTexel.x,  0.0)).rgb);
    float aR  = luma(texture2D(uAlbedoMap, vUv + vec2( uAlbedoTexel.x,  0.0)).rgb);
    float aBL = luma(texture2D(uAlbedoMap, vUv + vec2(-uAlbedoTexel.x, -uAlbedoTexel.y)).rgb);
    float aB  = luma(texture2D(uAlbedoMap, vUv + vec2( 0.0,           -uAlbedoTexel.y)).rgb);
    float aBR = luma(texture2D(uAlbedoMap, vUv + vec2( uAlbedoTexel.x, -uAlbedoTexel.y)).rgb);

    float mX = (aTR + 2.0 * aR + aBR) - (aTL + 2.0 * aL + aBL);
    float mY = (aTL + 2.0 * aT + aTR) - (aBL + 2.0 * aB + aBR);
    vec3 nMicro = normalize(vec3(-mX * 1.65, -mY * 1.65, 1.0));

    // Blend macro anatomical curvature + micro fur/scale detail (~0.22 weight)
    vec3 N = normalize(mix(nMacro, nMicro, 0.22));
    vec3 V = vec3(0.0, 0.0, 1.0);

    // Key directional light subtly tracking pointer tilt
    vec3 L = normalize(vec3(0.42 + uTiltY * 1.1, 0.62 - uTiltX * 0.9, 0.78));
    vec3 H = normalize(L + V);

    float ndl = max(dot(N, L), 0.0);
    // Gentle painterly shading preserving crisp 1024px artwork colors
    float diffuse = 0.86 + 0.22 * ndl;
    float spec = pow(max(dot(N, H), 0.0001), 22.0) * (0.14 + 0.10 * smoothstep(0.45, 0.95, luma(albedo.rgb)));

    // Moving Guofeng Fresnel rim-light (sakura/gold for Cửu Vĩ, azure/gold for Bạch Long)
    float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 2.4);
    float rimOrbit = 0.55 + 0.45 * sin(uTime * 1.2 + vUv.x * 2.5 - vUv.y * 1.8);
    vec3 rimTint = mix(uRimColor, uAccentGold, clamp(0.28 + 0.35 * rimOrbit, 0.0, 1.0));
    float rimAmt = fresnel * (0.34 + 0.18 * rimOrbit + uExcite * 0.22);

    // Subtle crisp eye-sparkle shimmer on bright specular zones of the upper head
    float eyeZone = smoothstep(0.54, 0.78, vUv.y) * smoothstep(0.28, 0.72, vUv.x);
    float sparkle = eyeZone * smoothstep(0.84, 0.98, luma(albedo.rgb)) * (0.08 + 0.10 * sin(uTime * 4.2 + vUv.x * 16.0));

    vec3 color = albedo.rgb * diffuse + vec3(1.0, 0.97, 0.92) * spec + rimTint * rimAmt + vec3(1.0, 0.98, 0.92) * sparkle;

    // Feed upward golden-species spirit-energy wave
    if (vFeedBand > 0.001) {
      color += mix(uRimColor, uAccentGold, 0.65) * vFeedBand * 0.58;
    }

    // Mood color modulation (keep sRGB vibrant & legible)
    float gray = luma(color);
    if (uMoodState > 2.5 && uMoodState < 3.5) {
      // starving: cooler desaturated
      color = mix(vec3(gray), color, 0.52) * vec3(0.86, 0.89, 0.96);
    } else if (uMoodState > 1.5 && uMoodState < 2.5) {
      // hungry: slightly muted warm
      color = mix(vec3(gray), color, 0.82) * vec3(0.95, 0.93, 0.91);
    } else if (uMoodState > 3.5) {
      // sleeping: moonlit indigo calm
      color = mix(vec3(gray), color, 0.72) * vec3(0.76, 0.81, 0.98);
    } else if (uMoodState > 0.5 && uMoodState < 1.5) {
      // ecstatic: radiant warm golden shimmer
      float aura = 0.04 + 0.04 * sin(uTime * 3.8 + vRadial * 5.0);
      color = color * (1.06 + aura) + uAccentGold * (0.05 + aura * 0.5);
    }

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), albedo.a);
  }
`;

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const record = m as unknown as Record<string, unknown>;
        for (const key of Object.keys(record)) {
          const val = record[key];
          if (val instanceof THREE.Texture) {
            val.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function canCreateWebGLContext(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function createSoftGlowTexture(): THREE.CanvasTexture | null {
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,248,225,0.88)');
    g.addColorStop(1, 'rgba(255,248,225,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  } catch {
    return null;
  }
}

function createSoftShadowTexture(): THREE.CanvasTexture | null {
  try {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(8,10,16,0.56)');
    g.addColorStop(0.55, 'rgba(8,10,16,0.22)');
    g.addColorStop(1, 'rgba(8,10,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  } catch {
    return null;
  }
}

function createFallbackDepthTexture(): THREE.DataTexture {
  const N = 64;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const nx = (x / (N - 1)) * 2 - 1;
      const ny = (y / (N - 1)) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const v = Math.round(Math.max(0, 1 - r2) * 255);
      const i = (y * N + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function moodToCode(mood: PetMood): number {
  if (mood === 'ecstatic') return 1;
  if (mood === 'hungry') return 2;
  if (mood === 'starving') return 3;
  if (mood === 'sleeping') return 4;
  return 0;
}

export const SavingsPet3DViewer: React.FC<SavingsPet3DViewerProps> = ({
  species,
  stage,
  mood,
  bouncing = false,
  feedPulse = 0,
  onTap,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onTapRef = useRef<(() => void) | undefined>(onTap);
  onTapRef.current = onTap;

  const moodRef = useRef<PetMood>(mood);
  moodRef.current = mood;

  const tapBurstRef = useRef<(() => void) | null>(null);
  const feedBurstRef = useRef<(() => void) | null>(null);
  const prevBouncingRef = useRef(false);
  const prevFeedPulseRef = useRef(feedPulse);

  const tiltTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const tiltCurrentRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerActiveRef = useRef(false);

  const [fallback2D, setFallback2D] = useState(false);
  const [loading, setLoading] = useState(true);

  const stages = getPetStagesForSpecies(species);
  const stageDef = stages.find(s => s.id === stage) || stages[0];
  const isFox = species === 'mochi-fox';
  const isHungry = mood === 'hungry' || mood === 'starving';
  const isStarving = mood === 'starving';
  const isEcstatic = mood === 'ecstatic';
  const isSleeping = mood === 'sleeping';

  useEffect(() => {
    if (bouncing && !prevBouncingRef.current) {
      tapBurstRef.current?.();
    }
    prevBouncingRef.current = bouncing;
  }, [bouncing]);

  useEffect(() => {
    if (feedPulse !== prevFeedPulseRef.current) {
      prevFeedPulseRef.current = feedPulse;
      if (feedPulse > 0) {
        feedBurstRef.current?.();
      }
    }
  }, [feedPulse]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    if (!canCreateWebGLContext()) {
      setFallback2D(true);
      setLoading(false);
      return;
    }

    let disposed = false;
    setFallback2D(false);
    setLoading(true);
    tiltTargetRef.current = { x: 0, y: 0 };
    tiltCurrentRef.current = { x: 0, y: 0 };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback2D(true);
      setLoading(false);
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const initW = Math.max(200, container.clientWidth || 300);
    const initH = Math.max(200, container.clientHeight || 260);
    renderer.setSize(initW, initH, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(31, initW / initH, 0.1, 30);
    camera.position.set(0, 0.08, 3.18);

    // 1. Floating Pedestal Ring & Breathing Shadow (lower sanctuary layer)
    const ringGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(0.76, 0.015, 10, 72);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFox ? 0xf6b3c2 : 0x80d4ee,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringGroup.add(ringMesh);

    const outerRingGeo = new THREE.TorusGeometry(0.95, 0.009, 8, 72);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xd4a853,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRingMesh.rotation.x = Math.PI / 2;
    ringGroup.add(outerRingMesh);

    const shadowTex = createSoftShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.52, 1.52);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex || undefined,
      color: 0x090b10,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.02;
    ringGroup.add(shadowMesh);
    ringGroup.position.set(0, -0.78, 0);
    scene.add(ringGroup);

    // Tap expanding shockwave ring
    const shockGeo = new THREE.TorusGeometry(0.32, 0.018, 8, 64);
    const shockMat = new THREE.MeshBasicMaterial({
      color: isFox ? 0xffb3c8 : 0x7ae2ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shockMesh = new THREE.Mesh(shockGeo, shockMat);
    shockMesh.rotation.x = Math.PI / 2;
    shockMesh.position.set(0, -0.68, 0.06);
    scene.add(shockMesh);

    // 2. Volumetric 3-Layer Spirit Motes: 18 BACK (z < -0.15) + 18 FRONT (z > 0.25)
    const glowTex = createSoftGlowTexture();
    const cPrimary = new THREE.Color(isFox ? '#f9a8c0' : '#7ad6f5');
    const cGold = new THREE.Color('#efd07c');
    const cAccent = new THREE.Color(isFox ? '#ffe3ec' : '#52a392');

    function buildMoteLayer(count: number, zMin: number, zMax: number, size: number, opacity: number) {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const baseX = new Float32Array(count);
      const baseY = new Float32Array(count);
      const baseZ = new Float32Array(count);
      const speeds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (i % 3) * 0.37;
        const rx = 0.72 + (i % 5) * 0.16;
        const bx = Math.cos(a) * rx;
        const by = -0.58 + (i % 6) * 0.24;
        const bz = zMin + ((i * 0.6180339) % 1) * (zMax - zMin);
        baseX[i] = bx;
        baseY[i] = by;
        baseZ[i] = bz;
        phases[i] = a;
        speeds[i] = 0.42 + (i % 4) * 0.14;
        positions[i * 3] = bx;
        positions[i * 3 + 1] = by;
        positions[i * 3 + 2] = bz;
        const col = i % 3 === 0 ? cGold : i % 3 === 1 ? cPrimary : cAccent;
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size,
        map: glowTex || undefined,
        vertexColors: true,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      scene.add(points);
      return { points, geo, mat, positions, phases, baseX, baseY, baseZ, speeds, count };
    }

    const backMotes = buildMoteLayer(18, -0.55, -0.16, 0.088, 0.72);
    backMotes.points.renderOrder = 0;
    const frontMotes = buildMoteLayer(18, 0.28, 0.68, 0.105, 0.85);
    frontMotes.points.renderOrder = 2;
    ringGroup.renderOrder = 0;

    // Feed inward-spiraling glowing orbs (12 particles converging to chest on feed)
    const feedCount = 12;
    const feedPos = new Float32Array(feedCount * 3);
    const feedCol = new Float32Array(feedCount * 3);
    const feedAngles = new Float32Array(feedCount);
    for (let i = 0; i < feedCount; i++) {
      feedAngles[i] = (i / feedCount) * Math.PI * 2;
      const col = i % 2 === 0 ? cGold : cPrimary;
      feedCol[i * 3] = col.r;
      feedCol[i * 3 + 1] = col.g;
      feedCol[i * 3 + 2] = col.b;
    }
    const feedGeo = new THREE.BufferGeometry();
    feedGeo.setAttribute('position', new THREE.BufferAttribute(feedPos, 3));
    feedGeo.setAttribute('color', new THREE.BufferAttribute(feedCol, 3));
    const feedMat = new THREE.PointsMaterial({
      size: 0.12,
      map: glowTex || undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const feedPoints = new THREE.Points(feedGeo, feedMat);
    scene.add(feedPoints);

    // 3. Articulated 160x160 GLSL Spirit Pet Mesh (51,200 triangles, 25,921 verts — WebGL1-safe!)
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1);
    const fallbackDepthTex = createFallbackDepthTexture();
    let albedoTex: THREE.Texture | null = null;
    let depthTex: THREE.Texture | null = null;
    let petMesh: THREE.Mesh | null = null;

    const uniforms = {
      uAlbedoMap: { value: null as THREE.Texture | null },
      uDepthMap: { value: fallbackDepthTex as THREE.Texture },
      uDepthTexel: { value: new THREE.Vector2((1 / 512) * 1.6, (1 / 512) * 1.6) },
      uAlbedoTexel: { value: new THREE.Vector2((1 / 1024) * 1.25, (1 / 1024) * 1.25) },
      uTime: { value: 0 },
      uDepthScale: { value: 0.28 },
      uBreathFreq: { value: 2.1 },
      uBreathAmp: { value: 0.42 },
      uWaveSpeed: { value: 2.2 },
      uWaveAmp: { value: 0.036 },
      uIsDragon: { value: isFox ? 0.0 : 1.0 },
      uJump: { value: 0 },
      uExcite: { value: 0 },
      uFeedWave: { value: 0 },
      uMoodState: { value: moodToCode(moodRef.current) },
      uTiltX: { value: 0 },
      uTiltY: { value: 0 },
      uRimColor: { value: new THREE.Color(isFox ? '#f69eb8' : '#6ccff0') },
      uAccentGold: { value: new THREE.Color('#e7c772') },
    };

    const shaderMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

    const planeGeo = new THREE.PlaneGeometry(1.76, 1.76, 160, 160);
    petMesh = new THREE.Mesh(planeGeo, shaderMat);
    petMesh.position.set(0, 0.02, 0.02);
    petMesh.renderOrder = 1;
    scene.add(petMesh);

    const loadImage = (url: string): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${url}`));
        img.src = url;
      });

    void (async () => {
      try {
        let aImg: HTMLImageElement;
        try {
          aImg = await loadImage(stageDef.hdSrc);
        } catch {
          aImg = await loadImage(stageDef.imageSrc);
        }
        if (disposed) return;

        // Leave colorSpace raw (NoColorSpace) so ShaderMaterial reproduces 100% exact sRGB colors
        const aTex = new THREE.Texture(aImg);
        aTex.colorSpace = THREE.NoColorSpace;
        aTex.wrapS = THREE.ClampToEdgeWrapping;
        aTex.wrapT = THREE.ClampToEdgeWrapping;
        aTex.minFilter = THREE.LinearMipmapLinearFilter;
        aTex.magFilter = THREE.LinearFilter;
        aTex.anisotropy = maxAniso;
        aTex.generateMipmaps = true;
        aTex.needsUpdate = true;
        albedoTex = aTex;
        uniforms.uAlbedoMap.value = aTex;
        if (aImg.width > 0 && aImg.height > 0) {
          uniforms.uAlbedoTexel.value.set((1 / aImg.width) * 1.25, (1 / aImg.height) * 1.25);
        }

        try {
          const dImg = await loadImage(stageDef.depthSrc);
          if (disposed) return;
          const dTex = new THREE.Texture(dImg);
          dTex.colorSpace = THREE.NoColorSpace;
          dTex.wrapS = THREE.ClampToEdgeWrapping;
          dTex.wrapT = THREE.ClampToEdgeWrapping;
          dTex.minFilter = THREE.LinearFilter;
          dTex.magFilter = THREE.LinearFilter;
          dTex.generateMipmaps = false;
          dTex.needsUpdate = true;
          depthTex = dTex;
          uniforms.uDepthMap.value = dTex;
          if (dImg.width > 0 && dImg.height > 0) {
            uniforms.uDepthTexel.value.set((1 / dImg.width) * 1.6, (1 / dImg.height) * 1.6);
          }
        } catch {
          // Keep smooth radial fallback depth texture
          uniforms.uDepthMap.value = fallbackDepthTex;
        }

        setLoading(false);
      } catch {
        if (!disposed) {
          setLoading(false);
          setFallback2D(true);
        }
      }
    })();

    // Impulse timers
    let jumpElapsed = -1;
    let shockElapsed = -1;
    let feedElapsed = -1;
    let exciteLevel = 0;

    tapBurstRef.current = () => {
      if (disposed) return;
      jumpElapsed = 0;
      shockElapsed = 0;
      exciteLevel = 1.0;
    };
    feedBurstRef.current = () => {
      if (disposed) return;
      feedElapsed = 0;
      jumpElapsed = 0;
      exciteLevel = 1.0;
    };

    const resizeObserver = new ResizeObserver(entries => {
      if (disposed) return;
      for (const entry of entries) {
        const w = Math.max(160, Math.round(entry.contentRect.width));
        const h = Math.max(160, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) {
        setFallback2D(true);
        setLoading(false);
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    let isHidden = typeof document !== 'undefined' ? document.hidden : false;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let totalTime = 0;

    const animate = (now: number) => {
      if (disposed || isHidden) {
        rafId = null;
        return;
      }
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      totalTime += delta;

      const curMood = moodRef.current;
      const mCode = moodToCode(curMood);
      uniforms.uMoodState.value = mCode;
      uniforms.uTime.value = totalTime;

      let timeScale = 1.0;
      if (curMood === 'sleeping') {
        uniforms.uBreathFreq.value = 1.15;
        uniforms.uBreathAmp.value = 0.62;
        uniforms.uWaveSpeed.value = 1.0;
        uniforms.uWaveAmp.value = 0.018;
        timeScale = 0.55;
      } else if (curMood === 'starving') {
        uniforms.uBreathFreq.value = 2.8;
        uniforms.uBreathAmp.value = 0.35;
        uniforms.uWaveSpeed.value = 1.4;
        uniforms.uWaveAmp.value = 0.015;
        timeScale = 0.72;
      } else if (curMood === 'hungry') {
        uniforms.uBreathFreq.value = 2.2;
        uniforms.uBreathAmp.value = 0.38;
        uniforms.uWaveSpeed.value = 1.8;
        uniforms.uWaveAmp.value = 0.025;
        timeScale = 0.88;
      } else if (curMood === 'ecstatic') {
        uniforms.uBreathFreq.value = 2.6;
        uniforms.uBreathAmp.value = 0.52;
        uniforms.uWaveSpeed.value = 2.85;
        uniforms.uWaveAmp.value = 0.048;
        timeScale = 1.25;
      } else {
        uniforms.uBreathFreq.value = 2.1;
        uniforms.uBreathAmp.value = 0.42;
        uniforms.uWaveSpeed.value = 2.2;
        uniforms.uWaveAmp.value = 0.036;
        timeScale = 1.0;
      }

      // Smooth spring-damped pointer tilt (±18° yaw, ±12° pitch) + gentle alive idle sway
      const idleYaw = pointerActiveRef.current ? 0 : Math.sin(totalTime * 0.75 * timeScale) * 0.11;
      const idlePitch = pointerActiveRef.current ? 0 : Math.cos(totalTime * 0.58 * timeScale) * 0.035;
      const targetX = tiltTargetRef.current.x + idlePitch;
      const targetY = tiltTargetRef.current.y + idleYaw;
      const damp = Math.min(1, delta * 7.2);
      tiltCurrentRef.current.x += (targetX - tiltCurrentRef.current.x) * damp;
      tiltCurrentRef.current.y += (targetY - tiltCurrentRef.current.y) * damp;
      if (!pointerActiveRef.current) {
        tiltTargetRef.current.x *= Math.max(0, 1 - delta * 3.5);
        tiltTargetRef.current.y *= Math.max(0, 1 - delta * 3.5);
      }

      uniforms.uTiltX.value = tiltCurrentRef.current.x;
      uniforms.uTiltY.value = tiltCurrentRef.current.y;
      if (petMesh) {
        petMesh.rotation.x = tiltCurrentRef.current.x;
        petMesh.rotation.y = tiltCurrentRef.current.y;
      }

      // Tap hop impulse
      if (jumpElapsed >= 0) {
        jumpElapsed += delta;
        const u = jumpElapsed / 0.62;
        if (u >= 1) {
          jumpElapsed = -1;
          uniforms.uJump.value = 0;
        } else {
          uniforms.uJump.value = u;
        }
      }

      // Excite decay
      if (exciteLevel > 0) {
        exciteLevel = Math.max(0, exciteLevel - delta * 1.1);
        uniforms.uExcite.value = exciteLevel;
      }

      // Tap shockwave ring
      if (shockElapsed >= 0) {
        shockElapsed += delta;
        const su = shockElapsed / 0.65;
        if (su >= 1) {
          shockElapsed = -1;
          shockMat.opacity = 0;
        } else {
          shockMesh.scale.setScalar(1.0 + su * 2.6);
          shockMat.opacity = (1 - su) * 0.72;
        }
      }

      // Feed upward spirit wave + inward-spiraling orbs
      if (feedElapsed >= 0) {
        feedElapsed += delta;
        const fu = feedElapsed / 0.92;
        if (fu >= 1) {
          feedElapsed = -1;
          uniforms.uFeedWave.value = 0;
          feedMat.opacity = 0;
        } else {
          uniforms.uFeedWave.value = fu;
          const fAttr = feedGeo.getAttribute('position') as THREE.BufferAttribute;
          const rad = (1 - fu) * 1.25;
          for (let i = 0; i < feedCount; i++) {
            const ang = feedAngles[i] + fu * Math.PI * 3.0;
            const py = -0.55 + fu * 0.72 + Math.sin(ang * 2) * 0.12 * (1 - fu);
            fAttr.setXYZ(i, Math.cos(ang) * rad, py, Math.sin(ang) * rad * 0.5 + 0.12);
          }
          fAttr.needsUpdate = true;
          feedMat.opacity = Math.sin(fu * Math.PI) * 0.92;
        }
      }

      // Animate pedestal ring & breathing shadow
      outerRingMesh.rotation.z = totalTime * 0.22 * timeScale;
      ringMesh.rotation.z = -totalTime * 0.14 * timeScale;
      ringMat.opacity = curMood === 'ecstatic' ? 0.7 : curMood === 'starving' ? 0.24 : 0.46;
      const breathShadow = 1.0 + Math.sin(totalTime * 1.9 * timeScale) * 0.04 - uniforms.uJump.value * 0.18;
      shadowMesh.scale.setScalar(Math.max(0.55, breathShadow));

      // Animate 18 back + 18 front spirit motes
      for (const layer of [backMotes, frontMotes]) {
        const attr = layer.geo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < layer.count; i++) {
          const ph = layer.phases[i] + totalTime * layer.speeds[i] * timeScale;
          const x = layer.baseX[i] + Math.sin(ph * 0.9) * 0.12;
          const y = layer.baseY[i] + Math.sin(ph * 1.3 + i) * 0.10;
          const z = layer.baseZ[i] + Math.cos(ph * 0.7) * 0.05;
          attr.setXYZ(i, x, y, z);
        }
        attr.needsUpdate = true;
        layer.mat.opacity = curMood === 'starving' ? 0.35 : curMood === 'ecstatic' ? 0.95 : 0.78;
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    const startLoop = () => {
      if (!disposed && !isHidden && rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const handleVisibility = () => {
      isHidden = document.hidden;
      if (isHidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    startLoop();

    return () => {
      disposed = true;
      tapBurstRef.current = null;
      feedBurstRef.current = null;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      resizeObserver.disconnect();
      planeGeo.dispose();
      shaderMat.dispose();
      albedoTex?.dispose();
      depthTex?.dispose();
      fallbackDepthTex.dispose();
      disposeObject3D(ringGroup);
      shockGeo.dispose();
      shockMat.dispose();
      disposeObject3D(backMotes.points);
      disposeObject3D(frontMotes.points);
      disposeObject3D(feedPoints);
      shadowTex?.dispose();
      glowTex?.dispose();
      renderer.dispose();
    };
  }, [species, stageDef.id, stageDef.hdSrc, stageDef.depthSrc, stageDef.imageSrc, isFox]);

  const pointerDownRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    pointerActiveRef.current = true;
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!containerRef.current) return;
    if (e.buttons === 0 && e.pointerType !== 'mouse') return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const maxYaw = (18 * Math.PI) / 180;
    const maxPitch = (12 * Math.PI) / 180;
    tiltTargetRef.current = {
      x: Math.max(-maxPitch, Math.min(maxPitch, ny * maxPitch)),
      y: Math.max(-maxYaw, Math.min(maxYaw, nx * maxYaw)),
    };
    pointerActiveRef.current = true;
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerActiveRef.current = false;
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const dt = Date.now() - start.t;
    if (dist < 10 && dt < 420) {
      onTapRef.current?.();
    }
  };
  const handlePointerLeave = () => {
    pointerActiveRef.current = false;
  };

  if (fallback2D) {
    return (
      <div className={`sm-pet-3d-wrap flex items-center justify-center ${className}`}>
        <button
          type="button"
          onClick={() => onTapRef.current?.()}
          aria-label={`Vuốt ve ${isFox ? 'Cửu Vĩ' : 'Bạch Long'}`}
          className="focus:outline-none fg-press cursor-pointer"
        >
          <SavingsPetAvatar
            species={species}
            stage={stage}
            mood={mood}
            size={184}
            bouncing={bouncing}
          />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`sm-pet-3d-wrap ${className}`}
      role="img"
      aria-label={`Linh thú 3D ${isFox ? 'Cửu Vĩ' : 'Bạch Long'} ${stageDef.title}`}
    >
      <canvas
        ref={canvasRef}
        className="sm-pet-3d-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerLeave}
        onPointerLeave={handlePointerLeave}
      />

      {loading && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <span className="px-3 py-1 rounded-full bg-black/45 border border-white/25 text-[11px] font-bold text-amber-100 backdrop-blur-md">
            Đang triệu hồi 3D...
          </span>
        </div>
      )}

      {isHungry && !bouncing && (
        <div
          className="absolute top-1 right-2 z-10 pointer-events-none flex items-center justify-center"
          aria-hidden="true"
        >
          <svg width="42" height="42" viewBox="0 0 42 42" className="drop-shadow-md">
            <circle
              cx="22"
              cy="18"
              r="15"
              fill="rgba(255,252,245,0.96)"
              stroke={isStarving ? '#be342b' : '#b8893c'}
              strokeWidth="2.2"
            />
            <circle
              cx="8"
              cy="31"
              r="4"
              fill="rgba(255,252,245,0.92)"
              stroke={isStarving ? '#be342b' : '#b8893c'}
              strokeWidth="1.2"
            />
            <path
              d="M13 21 C13 12 31 12 31 21 C31 24 13 24 13 21 Z"
              fill="#fef3c7"
              stroke="#9a6e25"
              strokeWidth="1.4"
            />
            <path
              d="M19 14 Q22 11 25 14 M17 16 Q20 14 22 17 M27 16 Q24 14 22 17"
              fill="none"
              stroke="#9a6e25"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            {isStarving && (
              <path d="M10 11 Q13 16 10 19 Q7 16 10 11 Z" fill="#52a392" />
            )}
          </svg>
        </div>
      )}

      {isSleeping && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-4 z-10 text-[16px] font-extrabold text-amber-200 drop-shadow fg-pet-zzz pointer-events-none"
          style={{ fontFamily: 'Georgia, serif' }}
        >
          Zzz
        </span>
      )}

      {isEcstatic && (
        <svg
          aria-hidden="true"
          viewBox="0 0 220 200"
          className="absolute inset-0 w-full h-full pointer-events-none fg-pet-sparkle z-10"
        >
          <path d="M24 44 L28 32 L32 44 L44 48 L32 52 L28 64 L24 52 L12 48 Z" fill="#fde68a" />
          <path
            d="M190 34 L193 24 L196 34 L206 37 L196 40 L193 50 L190 40 L180 37 Z"
            fill={isFox ? '#f6a2b6' : '#8ad8f2'}
          />
          <path d="M186 150 L189 142 L192 150 L200 153 L192 156 L189 164 L186 156 L178 153 Z" fill="#f7cf6f" />
        </svg>
      )}
    </div>
  );
};
