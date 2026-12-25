import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SavingsPetSpecies } from '../types';
import { PetMood, PetStageId, getPetStagesForSpecies } from '../services/petEngine';
import { getCustomPetModel } from '../services/petCustomModelStore';
import { SavingsPetAvatar } from './SavingsPetAvatar';

export type Pet3DViewMode = 'relief' | 'glb';

interface SavingsPet3DViewerProps {
  species: SavingsPetSpecies;
  stage: PetStageId;
  mood: PetMood;
  viewMode?: Pet3DViewMode;
  bouncing?: boolean;
  onTap?: () => void;
  /** Increment to force reloading when a custom .glb is imported or reset. */
  customModelRevision?: number;
  className?: string;
}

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
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function createSoftGlowSpriteTexture(): THREE.CanvasTexture | null {
  try {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,248,225,0.85)');
    grad.addColorStop(1, 'rgba(255,248,225,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(8,10,16,0.52)');
    grad.addColorStop(0.55, 'rgba(8,10,16,0.22)');
    grad.addColorStop(1, 'rgba(8,10,16,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Computes a smooth rounded signed-distance + luminance heightfield (0..1)
 * from an RGBA cutout image so the 3D relief puffs organically in Z space.
 */
function buildReliefDepthMap(img: HTMLImageElement, gridSize = 96): { heights: Float32Array; isCutout: boolean } {
  const N = gridSize;
  const heights = new Float32Array(N * N);
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return { heights, isCutout: false };
  }

  ctx.clearRect(0, 0, N, N);
  ctx.drawImage(img, 0, 0, N, N);
  let pixels: Uint8ClampedArray;
  try {
    pixels = ctx.getImageData(0, 0, N, N).data;
  } catch {
    return { heights, isCutout: false };
  }

  const dist = new Float32Array(N * N);
  const lum = new Float32Array(N * N);
  let transparentCount = 0;
  const INF = 1e6;

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const p = i * 4;
      const a = pixels[p + 3];
      const r = pixels[p] / 255;
      const g = pixels[p + 1] / 255;
      const b = pixels[p + 2] / 255;
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const isEdge = a < 28 || x === 0 || y === 0 || x === N - 1 || y === N - 1;
      if (a < 28) transparentCount++;
      dist[i] = isEdge ? 0 : INF;
    }
  }

  const isCutout = transparentCount > N * N * 0.04;

  if (!isCutout) {
    // Soft spherical dome fallback for opaque square image
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const nx = (x / (N - 1)) * 2 - 1;
        const ny = (y / (N - 1)) * 2 - 1;
        const r2 = nx * nx + ny * ny;
        heights[y * N + x] = Math.max(0, 1 - r2) * 0.65;
      }
    }
    return { heights, isCutout: false };
  }

  // Two-pass Chamfer distance transform
  const dDiag = 1.4142;
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      let v = dist[i];
      if (v === 0) continue;
      v = Math.min(v, dist[i - 1] + 1, dist[i - N] + 1, dist[i - N - 1] + dDiag, dist[i - N + 1] + dDiag);
      dist[i] = v;
    }
  }
  for (let y = N - 2; y >= 1; y--) {
    for (let x = N - 2; x >= 1; x--) {
      const i = y * N + x;
      let v = dist[i];
      if (v === 0) continue;
      v = Math.min(v, dist[i + 1] + 1, dist[i + N] + 1, dist[i + N + 1] + dDiag, dist[i + N - 1] + dDiag);
      dist[i] = v;
    }
  }

  let maxD = 1;
  for (let i = 0; i < N * N; i++) {
    if (dist[i] < INF && dist[i] > maxD) maxD = dist[i];
  }
  const normScale = Math.min(maxD, N * 0.22);

  for (let i = 0; i < N * N; i++) {
    if (dist[i] <= 0 || dist[i] >= INF) {
      heights[i] = 0;
    } else {
      const d = Math.min(1, dist[i] / normScale);
      const dome = Math.pow(d, 0.56);
      const micro = (lum[i] - 0.45) * 0.16 * d;
      heights[i] = Math.max(0, Math.min(1, dome + micro));
    }
  }

  // Two gentle 3x3 box-blur smoothing passes
  const tmp = new Float32Array(N * N);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        tmp[i] =
          (heights[i] * 4 +
            heights[i - 1] +
            heights[i + 1] +
            heights[i - N] +
            heights[i + N] +
            heights[i - N - 1] +
            heights[i - N + 1] +
            heights[i + N - 1] +
            heights[i + N + 1]) /
          12;
      }
    }
    heights.set(tmp);
  }

  return { heights, isCutout: true };
}

function displacePlaneGeometry(
  geo: THREE.PlaneGeometry,
  heights: Float32Array,
  gridSize: number,
  depthScale: number
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = Math.min(1, Math.max(0, uv.getX(i)));
    const v = Math.min(1, Math.max(0, uv.getY(i)));
    const gx = Math.min(gridSize - 1, Math.round(u * (gridSize - 1)));
    const gy = Math.min(gridSize - 1, Math.round((1 - v) * (gridSize - 1)));
    const h = heights[gy * gridSize + gx];
    pos.setZ(i, h * depthScale);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

export const SavingsPet3DViewer: React.FC<SavingsPet3DViewerProps> = ({
  species,
  stage,
  mood,
  viewMode = 'relief',
  bouncing = false,
  onTap,
  customModelRevision = 0,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onTapRef = useRef<(() => void) | undefined>(onTap);
  onTapRef.current = onTap;

  const moodRef = useRef<PetMood>(mood);
  moodRef.current = mood;

  const triggerHappyRef = useRef<(() => void) | null>(null);
  const prevBouncingRef = useRef(false);

  // Interactive pointer tilt state for 'relief' mode
  const tiltTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const tiltCurrentRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerActiveRef = useRef(false);

  const [fallback2D, setFallback2D] = useState(false);
  const [loading, setLoading] = useState(true);
  const [usingCustom, setUsingCustom] = useState(false);

  const stages = getPetStagesForSpecies(species);
  const stageDef = stages.find(s => s.id === stage) || stages[0];
  const isFox = species === 'mochi-fox';
  const isHungry = mood === 'hungry' || mood === 'starving';
  const isStarving = mood === 'starving';
  const isEcstatic = mood === 'ecstatic';
  const isSleeping = mood === 'sleeping';

  useEffect(() => {
    if (bouncing && !prevBouncingRef.current) {
      triggerHappyRef.current?.();
    }
    prevBouncingRef.current = bouncing;
  }, [bouncing]);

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
    setUsingCustom(false);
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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = viewMode === 'relief' ? 1.0 : 0.96;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const initW = Math.max(200, container.clientWidth || 300);
    const initH = Math.max(200, container.clientHeight || 260);
    renderer.setSize(initW, initH, false);

    const scene = new THREE.Scene();

    // Only build RoomEnvironment IBL for 360° PBR .glb mode
    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let controls: OrbitControls | null = null;
    let userInteracting = false;
    let resumeTimer: number | null = null;

    const camera = new THREE.PerspectiveCamera(
      viewMode === 'relief' ? 30 : 32,
      initW / initH,
      0.1,
      40
    );
    if (viewMode === 'relief') {
      camera.position.set(0, 0.08, 3.25);
    } else {
      camera.position.set(0.32, 0.36, 3.25);
    }

    const handleControlStart = () => {
      userInteracting = true;
      if (controls) controls.autoRotate = false;
      if (resumeTimer !== null) {
        window.clearTimeout(resumeTimer);
        resumeTimer = null;
      }
    };
    const handleControlEnd = () => {
      userInteracting = false;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        if (!disposed && !userInteracting && controls) {
          controls.autoRotate = true;
        }
      }, 2800);
    };

    if (viewMode === 'glb') {
      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();

      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 1.9;
      controls.maxDistance = 5.4;
      controls.minPolarAngle = 0.3;
      controls.maxPolarAngle = Math.PI * 0.62;
      controls.target.set(0, 0.02, 0);
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.68;
      controls.update();
      controls.addEventListener('start', handleControlStart);
      controls.addEventListener('end', handleControlEnd);
    }

    // Modern Shuimo Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xfdfaf3, 0x3b4859, 0.88);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
    keyLight.position.set(3.2, 4.6, 4.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(isFox ? 0xffb7c9 : 0x7ad6f5, isFox ? 1.15 : 1.25);
    rimLight.position.set(-3.2, 2.4, -3.5);
    scene.add(rimLight);
    const backGoldFill = new THREE.DirectionalLight(0xfde68a, 0.48);
    backGoldFill.position.set(2.5, 0.9, -2.6);
    scene.add(backGoldFill);

    // Floating translucent lotus/jade pedestal ring & soft drop shadow
    const ringGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(0.76, 0.015, 10, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFox ? 0xf6b3c2 : 0x86d5e8,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringGroup.add(ringMesh);

    const outerRingGeo = new THREE.TorusGeometry(0.95, 0.009, 8, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xd4a853,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRingMesh.rotation.x = Math.PI / 2;
    ringGroup.add(outerRingMesh);

    const shadowTex = createSoftShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex || undefined,
      color: 0x090b10,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.02;
    ringGroup.add(shadowMesh);

    ringGroup.position.set(0, -0.78, 0);
    scene.add(ringGroup);

    // 28 orbiting 3D glowing spirit motes (sakura/gold for Cửu Vĩ, azure-jade/gold for Bạch Long)
    const moteCount = 28;
    const motePositions = new Float32Array(moteCount * 3);
    const moteColors = new Float32Array(moteCount * 3);
    const moteAngles = new Float32Array(moteCount);
    const moteRadii = new Float32Array(moteCount);
    const moteHeights = new Float32Array(moteCount);
    const moteSpeeds = new Float32Array(moteCount);
    const cA = new THREE.Color(isFox ? '#f7b2c4' : '#7ad6f5');
    const cB = new THREE.Color('#e6c26b');
    const cC = new THREE.Color(isFox ? '#ffe3ec' : '#52a392');

    for (let i = 0; i < moteCount; i++) {
      const a = (i / moteCount) * Math.PI * 2 + (i % 3) * 0.23;
      const r = 0.82 + (i % 5) * 0.14;
      const h = -0.58 + (i % 7) * 0.21;
      moteAngles[i] = a;
      moteRadii[i] = r;
      moteHeights[i] = h;
      moteSpeeds[i] = 0.28 + (i % 4) * 0.1;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = h;
      motePositions[i * 3 + 2] = Math.sin(a) * r;
      const mc = i % 3 === 0 ? cB : i % 3 === 1 ? cA : cC;
      moteColors[i * 3] = mc.r;
      moteColors[i * 3 + 1] = mc.g;
      moteColors[i * 3 + 2] = mc.b;
    }

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
    const moteTex = createSoftGlowSpriteTexture();
    const moteMat = new THREE.PointsMaterial({
      size: 0.088,
      map: moteTex || undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    // Pivot holds either the sculpted 3D relief OR the loaded 360° GLTF scene
    const pivot = new THREE.Group();
    scene.add(pivot);

    let loadedObject: THREE.Object3D | null = null;
    let reliefFrontMat: THREE.MeshBasicMaterial | null = null;
    let reliefBackMat: THREE.MeshBasicMaterial | null = null;
    let reliefTex: THREE.Texture | null = null;
    let sheenMesh: THREE.Mesh | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let idleAction: THREE.AnimationAction | null = null;
    let happyAction: THREE.AnimationAction | null = null;
    let proceduralHopElapsed = -1;
    let mixerFinishedHandler: ((e: { action: THREE.AnimationAction }) => void) | null = null;

    const handleTriggerHappy = () => {
      if (disposed) return;
      if (happyAction && mixer) {
        happyAction.reset();
        happyAction.setLoop(THREE.LoopOnce, 1);
        happyAction.clampWhenFinished = false;
        happyAction.fadeIn(0.12).play();
        if (idleAction) idleAction.fadeOut(0.12);
      } else {
        proceduralHopElapsed = 0;
      }
    };
    triggerHappyRef.current = handleTriggerHappy;

    if (viewMode === 'relief') {
      // Load crisp transparent RGBA cutout (falling back to 2D portrait if missing)
      const loadRelief = (url: string, allowFallback: boolean) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (disposed) return;
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
          reliefTex = tex;

          const gridSize = 96;
          const { heights, isCutout } = buildReliefDepthMap(img, gridSize);
          const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
          const h = 1.48;
          const w = h * aspect;

          const reliefGroup = new THREE.Group();

          // Front sculpted relief mesh — true-to-2D vivid SRGB color
          const frontGeo = new THREE.PlaneGeometry(w, h, 48, 48);
          displacePlaneGeometry(frontGeo, heights, gridSize, isCutout ? 0.28 : 0.16);
          const frontMat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: isCutout,
            alphaTest: isCutout ? 0.08 : 0,
            side: THREE.FrontSide,
          });
          reliefFrontMat = frontMat;
          const frontMesh = new THREE.Mesh(frontGeo, frontMat);
          frontMesh.position.z = 0.02;
          reliefGroup.add(frontMesh);

          // Mirrored back-shell so tilting ±26° reads solid & sculpted
          const backGeo = new THREE.PlaneGeometry(w, h, 36, 36);
          displacePlaneGeometry(backGeo, heights, gridSize, isCutout ? 0.18 : 0.1);
          const backMat = new THREE.MeshBasicMaterial({
            map: tex,
            color: new THREE.Color('#c8cdd6'),
            transparent: isCutout,
            alphaTest: isCutout ? 0.08 : 0,
            side: THREE.BackSide,
          });
          reliefBackMat = backMat;
          const backMesh = new THREE.Mesh(backGeo, backMat);
          backMesh.position.z = 0.0;
          backMesh.scale.z = -1;
          reliefGroup.add(backMesh);

          // Subtle diagonal silk sheen sweeping smoothly across the relief
          const sheenCanvas = document.createElement('canvas');
          sheenCanvas.width = 64;
          sheenCanvas.height = 64;
          const sctx = sheenCanvas.getContext('2d');
          if (sctx) {
            const sg = sctx.createLinearGradient(0, 0, 64, 0);
            sg.addColorStop(0, 'rgba(255,250,235,0)');
            sg.addColorStop(0.5, 'rgba(255,248,225,0.22)');
            sg.addColorStop(1, 'rgba(255,250,235,0)');
            sctx.fillStyle = sg;
            sctx.fillRect(0, 0, 64, 64);
            const stex = new THREE.CanvasTexture(sheenCanvas);
            const sgeo = new THREE.PlaneGeometry(0.46, h * 0.92);
            const smat = new THREE.MeshBasicMaterial({
              map: stex,
              transparent: true,
              opacity: 0.45,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            });
            sheenMesh = new THREE.Mesh(sgeo, smat);
            sheenMesh.position.set(-0.9, 0, 0.34);
            sheenMesh.rotation.z = -0.32;
            reliefGroup.add(sheenMesh);
          }

          reliefGroup.position.set(0, 0.04, 0);
          pivot.add(reliefGroup);
          loadedObject = reliefGroup;
          setLoading(false);
        };
        img.onerror = () => {
          if (disposed) return;
          if (allowFallback) {
            loadRelief(stageDef.imageSrc, false);
          } else {
            setLoading(false);
            setFallback2D(true);
          }
        };
        img.src = url;
      };
      loadRelief(stageDef.cutoutSrc, true);
    } else {
      // Full 360° AI / Custom .glb mode
      const attachGltf = (gltf: GLTF, isCustom: boolean) => {
        if (disposed) {
          disposeObject3D(gltf.scene);
          return;
        }
        if (loadedObject) {
          pivot.remove(loadedObject);
          disposeObject3D(loadedObject);
          loadedObject = null;
        }
        if (mixer) {
          if (mixerFinishedHandler) {
            mixer.removeEventListener('finished', mixerFinishedHandler);
            mixerFinishedHandler = null;
          }
          mixer.stopAllAction();
          mixer = null;
        }

        const modelRoot = gltf.scene;
        modelRoot.traverse(obj => {
          if (!(obj instanceof THREE.Mesh)) return;
          const geo = obj.geometry;
          if (!geo) return;
          if (!geo.attributes.normal) {
            geo.computeVertexNormals();
          }
          if (geo.attributes.color) {
            const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const hasTexture = origMats.some(m => Boolean((m as THREE.MeshStandardMaterial | undefined)?.map));
            if (!hasTexture) {
              const colAttr = geo.attributes.color;
              for (let i = 0; i < colAttr.count; i++) {
                const r = Math.min(1, Math.max(0, colAttr.getX(i)));
                const g = Math.min(1, Math.max(0, colAttr.getY(i)));
                const b = Math.min(1, Math.max(0, colAttr.getZ(i)));
                colAttr.setXYZ(i, Math.pow(r, 1.15), Math.pow(g, 1.15), Math.pow(b, 1.15));
              }
              colAttr.needsUpdate = true;
              for (const oldM of origMats) oldM?.dispose();
              obj.material = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.62,
                metalness: 0.02,
                envMapIntensity: 0.52,
                side: THREE.DoubleSide,
              });
            } else {
              for (const m of origMats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.vertexColors = true;
                  m.envMapIntensity = 0.95;
                  m.needsUpdate = true;
                }
              }
            }
          }
        });

        const box = new THREE.Box3().setFromObject(modelRoot);
        if (!box.isEmpty()) {
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const fitScale = 1.62 / maxDim;
          modelRoot.scale.setScalar(fitScale);
          modelRoot.position.set(
            -center.x * fitScale,
            -center.y * fitScale + 0.02,
            -center.z * fitScale
          );
          modelRoot.rotation.y = -0.14;
        }

        pivot.add(modelRoot);
        loadedObject = modelRoot;

        if (gltf.animations && gltf.animations.length > 0) {
          const nextMixer = new THREE.AnimationMixer(modelRoot);
          mixer = nextMixer;
          const idleClip =
            THREE.AnimationClip.findByName(gltf.animations, 'Idle') || gltf.animations[0];
          const happyClip = THREE.AnimationClip.findByName(gltf.animations, 'Happy');
          if (idleClip) {
            idleAction = nextMixer.clipAction(idleClip);
            idleAction.setLoop(THREE.LoopRepeat, Infinity);
            idleAction.play();
          }
          if (happyClip) {
            happyAction = nextMixer.clipAction(happyClip);
            happyAction.setLoop(THREE.LoopOnce, 1);
            happyAction.clampWhenFinished = false;
          }
          mixerFinishedHandler = e => {
            if (e.action === happyAction && idleAction) {
              happyAction.fadeOut(0.18);
              idleAction.reset().fadeIn(0.18).play();
            }
          };
          nextMixer.addEventListener('finished', mixerFinishedHandler);
        } else {
          idleAction = null;
          happyAction = null;
        }

        setUsingCustom(isCustom);
        setLoading(false);
      };

      const loader = new GLTFLoader();
      const loadBuiltIn = () => {
        loader.load(
          stageDef.modelSrc,
          gltf => attachGltf(gltf, false),
          undefined,
          () => {
            if (!disposed) {
              setLoading(false);
              setFallback2D(true);
            }
          }
        );
      };

      void (async () => {
        try {
          const custom = await getCustomPetModel(species, stageDef.id);
          if (disposed) return;
          if (custom && custom.data) {
            loader.parse(
              custom.data.slice(0),
              '',
              gltf => attachGltf(gltf, true),
              () => {
                if (!disposed) loadBuiltIn();
              }
            );
            return;
          }
        } catch {
          // Fall through to built-in model
        }
        if (!disposed) loadBuiltIn();
      })();
    }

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
      let timeScale = 1.0;

      if (curMood === 'starving') {
        timeScale = 0.72;
        if (viewMode === 'glb') renderer.toneMappingExposure = 0.76;
        if (reliefFrontMat) reliefFrontMat.color.setHex(0xb8bec9);
        if (reliefBackMat) reliefBackMat.color.setHex(0x888f9b);
        rimLight.color.setHex(0x94a3b8);
        rimLight.intensity = 0.85;
        keyLight.intensity = 1.2;
        if (controls) controls.autoRotateSpeed = 0.3;
        pivot.position.x = Math.sin(totalTime * 28) * 0.018;
      } else if (curMood === 'hungry') {
        timeScale = 0.88;
        if (viewMode === 'glb') renderer.toneMappingExposure = 0.88;
        if (reliefFrontMat) reliefFrontMat.color.setHex(0xf0ece6);
        if (reliefBackMat) reliefBackMat.color.setHex(0xb8bcc6);
        rimLight.color.setHex(isFox ? 0xf2a6b7 : 0x7ab8d9);
        rimLight.intensity = 1.0;
        keyLight.intensity = 1.4;
        if (controls) controls.autoRotateSpeed = 0.5;
        pivot.position.x = 0;
      } else if (curMood === 'sleeping') {
        timeScale = 0.45;
        if (viewMode === 'glb') renderer.toneMappingExposure = 0.72;
        if (reliefFrontMat) reliefFrontMat.color.setHex(0xa8b0c9);
        if (reliefBackMat) reliefBackMat.color.setHex(0x7c849d);
        rimLight.color.setHex(0xa5b4fc);
        rimLight.intensity = 1.05;
        keyLight.intensity = 1.0;
        if (controls) controls.autoRotateSpeed = 0.24;
        pivot.position.x = 0;
      } else if (curMood === 'ecstatic') {
        timeScale = 1.28;
        const pulse = Math.sin(totalTime * 3.8) * 0.08;
        if (viewMode === 'glb') renderer.toneMappingExposure = 1.06 + pulse * 0.35;
        if (reliefFrontMat) reliefFrontMat.color.setHex(0xfffaf0);
        if (reliefBackMat) reliefBackMat.color.setHex(0xd6d2c8);
        rimLight.color.setHex(0xfde68a);
        rimLight.intensity = 1.45 + pulse;
        keyLight.intensity = 1.75;
        if (controls) controls.autoRotateSpeed = 1.15;
        pivot.position.x = 0;
      } else {
        timeScale = 1.0;
        if (viewMode === 'glb') renderer.toneMappingExposure = 0.96;
        if (reliefFrontMat) reliefFrontMat.color.setHex(0xffffff);
        if (reliefBackMat) reliefBackMat.color.setHex(0xc8cdd6);
        rimLight.color.setHex(isFox ? 0xffb7c9 : 0x7ad6f5);
        rimLight.intensity = isFox ? 1.15 : 1.25;
        keyLight.intensity = 1.55;
        if (controls) controls.autoRotateSpeed = 0.68;
        pivot.position.x = 0;
      }

      // Orbit spirit motes & gently pulse lotus ring
      const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const ang = moteAngles[i] + totalTime * moteSpeeds[i] * timeScale;
        const rad = moteRadii[i] + Math.sin(totalTime * 1.4 + i) * 0.05;
        posAttr.setXYZ(
          i,
          Math.cos(ang) * rad,
          moteHeights[i] + Math.sin(totalTime * 1.8 + i * 0.9) * 0.09,
          Math.sin(ang) * rad
        );
      }
      posAttr.needsUpdate = true;
      outerRingMesh.rotation.z = totalTime * 0.22 * timeScale;
      ringMat.opacity = curMood === 'ecstatic' ? 0.68 : curMood === 'starving' ? 0.22 : 0.44;
      shadowMesh.scale.setScalar(1 - pivot.position.y * 0.65);

      // Smooth silk sheen sweep across relief mode
      if (sheenMesh) {
        const sweepCycle = (totalTime * 0.28 * timeScale) % 2.4;
        const x = sweepCycle < 1.2 ? -1.1 + sweepCycle * 1.85 : 2.5;
        sheenMesh.position.x = x;
        const smat = sheenMesh.material as THREE.MeshBasicMaterial;
        smat.opacity = curMood === 'ecstatic' ? 0.58 : curMood === 'sleeping' ? 0.14 : 0.34;
      }

      // Interactive spring-damped tilt for 'relief' mode
      if (viewMode === 'relief') {
        const autoYaw = pointerActiveRef.current ? 0 : Math.sin(totalTime * 0.85 * timeScale) * 0.14;
        const autoPitch = pointerActiveRef.current ? 0 : Math.cos(totalTime * 0.65 * timeScale) * 0.04;
        const tx = tiltTargetRef.current.x + autoPitch;
        const ty = tiltTargetRef.current.y + autoYaw;
        const damp = Math.min(1, delta * 7.5);
        tiltCurrentRef.current.x += (tx - tiltCurrentRef.current.x) * damp;
        tiltCurrentRef.current.y += (ty - tiltCurrentRef.current.y) * damp;
        if (!pointerActiveRef.current) {
          tiltTargetRef.current.x *= Math.max(0, 1 - delta * 3.8);
          tiltTargetRef.current.y *= Math.max(0, 1 - delta * 3.8);
        }
      }

      // Living motion & tap/feed hop impulse
      if (proceduralHopElapsed >= 0) {
        proceduralHopElapsed += delta;
        const u = proceduralHopElapsed / 0.68;
        if (u >= 1) {
          proceduralHopElapsed = -1;
          pivot.position.y = 0;
          pivot.rotation.set(0, 0, 0);
          pivot.scale.set(1, 1, 1);
        } else {
          const hop = Math.sin(u * Math.PI);
          const s = Math.sin(u * Math.PI * 2) * 0.085;
          pivot.position.y = hop * 0.26;
          if (viewMode === 'relief') {
            pivot.rotation.x = tiltCurrentRef.current.x - hop * 0.08;
            pivot.rotation.y = tiltCurrentRef.current.y + Math.sin(u * Math.PI * 2) * 0.42;
          } else {
            pivot.rotation.y = u * Math.PI * 2;
          }
          pivot.scale.set(1 - s * 0.45, 1 + s, 1 - s * 0.45);
        }
      } else if (!mixer && loadedObject) {
        const floatY = Math.sin(totalTime * 2.1 * timeScale) * 0.042;
        const breath = Math.sin(totalTime * 2.4 * timeScale) * 0.016;
        pivot.position.y = floatY;
        if (viewMode === 'relief') {
          pivot.rotation.x = tiltCurrentRef.current.x;
          pivot.rotation.y = tiltCurrentRef.current.y;
        } else {
          pivot.rotation.y = Math.sin(totalTime * 0.95 * timeScale) * 0.1;
        }
        pivot.scale.set(1 - breath * 0.35, 1 + breath, 1 - breath * 0.35);
      }

      mixer?.update(delta * timeScale);
      controls?.update();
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
      triggerHappyRef.current = null;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      if (controls) {
        controls.removeEventListener('start', handleControlStart);
        controls.removeEventListener('end', handleControlEnd);
        controls.dispose();
      }
      resizeObserver.disconnect();
      if (mixer) {
        if (mixerFinishedHandler) mixer.removeEventListener('finished', mixerFinishedHandler);
        mixer.stopAllAction();
      }
      if (loadedObject) disposeObject3D(loadedObject);
      reliefTex?.dispose();
      disposeObject3D(ringGroup);
      disposeObject3D(motePoints);
      shadowTex?.dispose();
      moteTex?.dispose();
      envRT?.dispose();
      pmrem?.dispose();
      renderer.dispose();
    };
  }, [species, stageDef.id, stageDef.cutoutSrc, stageDef.imageSrc, stageDef.modelSrc, isFox, viewMode, customModelRevision]);

  const pointerDownRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    if (viewMode === 'relief') {
      pointerActiveRef.current = true;
    }
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'relief' || !containerRef.current) return;
    if (e.buttons === 0 && e.pointerType !== 'mouse') return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const maxYaw = (26 * Math.PI) / 180;
    const maxPitch = (16 * Math.PI) / 180;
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
      aria-label={`Mô hình ${viewMode === 'glb' ? '360°' : '3D'} ${isFox ? 'Cửu Vĩ' : 'Bạch Long'} ${stageDef.title}`}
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

      {usingCustom && viewMode === 'glb' && !loading && (
        <span
          className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold pointer-events-none"
          style={{
            background: 'rgba(184, 137, 60, 0.88)',
            color: '#fffdf7',
            border: '1px solid rgba(255,255,255,0.35)',
          }}
        >
          360° tùy chỉnh
        </span>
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
