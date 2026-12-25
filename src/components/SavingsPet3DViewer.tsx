import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SavingsPetSpecies } from '../types';
import { PetMood, PetStageId, getPetStagesForSpecies } from '../services/petEngine';
import { getCustomPetModel } from '../services/petCustomModelStore';
import { SavingsPetAvatar } from './SavingsPetAvatar';

interface SavingsPet3DViewerProps {
  species: SavingsPetSpecies;
  stage: PetStageId;
  mood: PetMood;
  bouncing?: boolean;
  onTap?: () => void;
  /** Increment to force reloading when a custom .glb is imported or reset. */
  customModelRevision?: number;
  className?: string;
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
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

export const SavingsPet3DViewer: React.FC<SavingsPet3DViewerProps> = ({
  species,
  stage,
  mood,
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

  // Trigger joyful Happy animation whenever bouncing flips true
  useEffect(() => {
    if (bouncing && !prevBouncingRef.current) {
      triggerHappyRef.current?.();
    }
    prevBouncingRef.current = bouncing;
  }, [bouncing]);

  // Main Three.js stage lifecycle (re-runs on species/stage/customModelRevision change)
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
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const initW = Math.max(200, container.clientWidth || 300);
    const initH = Math.max(200, container.clientHeight || 260);
    renderer.setSize(initW, initH, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 40);
    camera.position.set(0.55, 0.42, 3.35);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 2.0;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.34;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.target.set(0, 0, 0);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.72;
    controls.update();

    let userInteracting = false;
    let resumeTimer: number | null = null;
    const handleControlStart = () => {
      userInteracting = true;
      controls.autoRotate = false;
      if (resumeTimer !== null) {
        window.clearTimeout(resumeTimer);
        resumeTimer = null;
      }
    };
    const handleControlEnd = () => {
      userInteracting = false;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        if (!disposed && !userInteracting) {
          controls.autoRotate = true;
        }
      }, 2800);
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('end', handleControlEnd);

    // Modern Shuimo Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xfdfaf3, 0x3b4859, 1.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.25);
    keyLight.position.set(3.2, 4.6, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(isFox ? 0xffb7c9 : 0x7ad6f5, isFox ? 1.55 : 1.68);
    rimLight.position.set(-3.2, 2.4, -3.5);
    scene.add(rimLight);

    const backGoldFill = new THREE.DirectionalLight(0xfde68a, 0.72);
    backGoldFill.position.set(2.5, 0.9, -2.6);
    scene.add(backGoldFill);

    const catchLight = new THREE.PointLight(0xfffdf8, 1.15, 10);
    catchLight.position.set(0.6, 1.3, 3.0);
    scene.add(catchLight);

    // Pivot holds the loaded GLTF scene for procedural mood modulation & fallback hop
    const pivot = new THREE.Group();
    scene.add(pivot);

    let loadedScene: THREE.Object3D | null = null;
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
        if (idleAction) {
          idleAction.fadeOut(0.12);
        }
      } else {
        proceduralHopElapsed = 0;
      }
    };
    triggerHappyRef.current = handleTriggerHappy;

    const attachGltf = (gltf: GLTF, isCustom: boolean) => {
      if (disposed) {
        disposeObject3D(gltf.scene);
        return;
      }

      if (loadedScene) {
        pivot.remove(loadedScene);
        disposeObject3D(loadedScene);
        loadedScene = null;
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

      // Auto-center & auto-scale ANY .glb cleanly into the camera frustum
      const box = new THREE.Box3().setFromObject(modelRoot);
      if (!box.isEmpty()) {
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 1.92 / maxDim;
        modelRoot.scale.setScalar(scale);
        modelRoot.position.set(
          -center.x * scale,
          -center.y * scale - 0.03,
          -center.z * scale
        );
      }

      pivot.add(modelRoot);
      loadedScene = modelRoot;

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

    // Load custom IndexedDB .glb override if present, otherwise built-in stageDef.modelSrc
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
      if (!disposed) {
        loadBuiltIn();
      }
    })();

    // ResizeObserver for crisp responsive DPR canvas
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

    // Handle WebGL context loss smoothly
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) {
        setFallback2D(true);
        setLoading(false);
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    // Pause animation loop when document is hidden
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
        renderer.toneMappingExposure = 0.84;
        rimLight.color.setHex(0x94a3b8);
        rimLight.intensity = 1.0;
        keyLight.intensity = 1.65;
        controls.autoRotateSpeed = 0.35;
        pivot.position.x = Math.sin(totalTime * 28) * 0.018;
      } else if (curMood === 'hungry') {
        timeScale = 0.88;
        renderer.toneMappingExposure = 0.96;
        rimLight.color.setHex(isFox ? 0xf2a6b7 : 0x7ab8d9);
        rimLight.intensity = 1.25;
        keyLight.intensity = 1.95;
        controls.autoRotateSpeed = 0.52;
        pivot.position.x = 0;
      } else if (curMood === 'sleeping') {
        timeScale = 0.45;
        renderer.toneMappingExposure = 0.78;
        rimLight.color.setHex(0xa5b4fc);
        rimLight.intensity = 1.3;
        keyLight.intensity = 1.35;
        controls.autoRotateSpeed = 0.25;
        pivot.position.x = 0;
      } else if (curMood === 'ecstatic') {
        timeScale = 1.26;
        const pulse = Math.sin(totalTime * 3.8) * 0.14;
        renderer.toneMappingExposure = 1.18 + pulse * 0.45;
        rimLight.color.setHex(0xfde68a);
        rimLight.intensity = 1.95 + pulse;
        keyLight.intensity = 2.45;
        controls.autoRotateSpeed = 1.25;
        pivot.position.x = 0;
      } else {
        timeScale = 1.0;
        renderer.toneMappingExposure = 1.08;
        rimLight.color.setHex(isFox ? 0xffb7c9 : 0x7ad6f5);
        rimLight.intensity = isFox ? 1.55 : 1.68;
        keyLight.intensity = 2.25;
        controls.autoRotateSpeed = 0.72;
        pivot.position.x = 0;
      }

      // Procedural fallback hop when a custom user .glb has no embedded "Happy" clip
      if (proceduralHopElapsed >= 0) {
        proceduralHopElapsed += delta;
        const u = proceduralHopElapsed / 0.7;
        if (u >= 1) {
          proceduralHopElapsed = -1;
          pivot.position.y = 0;
          pivot.rotation.y = 0;
          pivot.scale.set(1, 1, 1);
        } else {
          const hop = Math.sin(u * Math.PI);
          const s = Math.sin(u * Math.PI * 2) * 0.08;
          pivot.position.y = hop * 0.28;
          pivot.rotation.y = u * Math.PI * 2;
          pivot.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
        }
      } else if (!mixer && loadedScene) {
        // Gentle idle float for static custom user .glb files without animation clips
        pivot.position.y = Math.sin(totalTime * 2.0 * timeScale) * 0.045;
      }

      mixer?.update(delta * timeScale);
      controls.update();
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
      if (resumeTimer !== null) {
        window.clearTimeout(resumeTimer);
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('end', handleControlEnd);
      resizeObserver.disconnect();
      if (mixer) {
        if (mixerFinishedHandler) {
          mixer.removeEventListener('finished', mixerFinishedHandler);
        }
        mixer.stopAllAction();
      }
      if (loadedScene) {
        disposeObject3D(loadedScene);
      }
      controls.dispose();
      renderer.dispose();
    };
  }, [species, stageDef.id, stageDef.modelSrc, isFox, customModelRevision]);

  // Tap vs drag tracking so orbiting 360° doesn't fire a pet tap
  const pointerDownRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = pointerDownRef.current;
    pointerDownRef.current = null;
    if (!start) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const dt = Date.now() - start.t;
    if (dist < 8 && dt < 420) {
      onTapRef.current?.();
    }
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
      aria-label={`Mô hình 3D ${isFox ? 'Cửu Vĩ' : 'Bạch Long'} ${stageDef.title}`}
    >
      <canvas
        ref={canvasRef}
        className="sm-pet-3d-canvas"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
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

      {usingCustom && !loading && (
        <span
          className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold pointer-events-none"
          style={{
            background: 'rgba(184, 137, 60, 0.88)',
            color: '#fffdf7',
            border: '1px solid rgba(255,255,255,0.35)',
          }}
        >
          3D tùy chỉnh
        </span>
      )}

      {/* Mood Overlay: Hungry / Starving Thought Cloud with Golden Baozi */}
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

      {/* Mood Overlay: Sleeping Calligraphy Zzz */}
      {isSleeping && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-4 z-10 text-[16px] font-extrabold text-amber-200 drop-shadow fg-pet-zzz pointer-events-none"
          style={{ fontFamily: 'Georgia, serif' }}
        >
          Zzz
        </span>
      )}

      {/* Mood Overlay: Ecstatic Radiant Sparkles */}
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
