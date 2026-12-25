import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
    renderer.toneMappingExposure = 0.82;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const initW = Math.max(200, container.clientWidth || 300);
    const initH = Math.max(200, container.clientHeight || 260);
    renderer.setSize(initW, initH, false);

    const scene = new THREE.Scene();

    // AAA PBR image-based lighting (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 40);
    camera.position.set(0.32, 0.36, 3.25);

    const controls = new OrbitControls(camera, canvas);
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

    // Modern Shuimo Studio Lighting paired with RoomEnvironment IBL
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

    // Subtle translucent floating lotus/jade ring beneath the pet
    const ringGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(0.76, 0.014, 10, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFox ? 0xf6b3c2 : 0x86d5e8,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringGroup.add(ringMesh);

    const outerRingGeo = new THREE.TorusGeometry(0.94, 0.008, 8, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xd4a853,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const outerRingMesh = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRingMesh.rotation.x = Math.PI / 2;
    ringGroup.add(outerRingMesh);
    ringGroup.position.set(0, -0.78, 0);
    scene.add(ringGroup);

    // 3D orbiting spirit motes (sakura/gold for Cửu Vĩ, azure-jade/gold for Bạch Long)
    const moteCount = 26;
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
      const r = 0.85 + (i % 5) * 0.14;
      const h = -0.58 + (i % 7) * 0.22;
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
      size: 0.085,
      map: moteTex || undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);

    // Pivot holds the loaded GLTF scene for procedural living motion & tap impulse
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

      // Ensure smooth normals & rich Shuimo PBR material for vertex-colored AI .glb models (e.g. InstantMesh)
      modelRoot.traverse(obj => {
        if (!(obj instanceof THREE.Mesh)) return;
        const geo = obj.geometry;
        if (!geo) return;

        if (!geo.attributes.normal) {
          geo.computeVertexNormals();
        }

        const hasColor = Boolean(geo.attributes.color);
        if (hasColor) {
          const origMats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const hasTexture = origMats.some(m => Boolean((m as THREE.MeshStandardMaterial | undefined)?.map));
          if (!hasTexture) {
            // Deepen raw sRGB-packed vertex colors (e.g. InstantMesh COLOR_0) so pink/gold/azure pop vividly
            const colAttr = geo.attributes.color;
            for (let i = 0; i < colAttr.count; i++) {
              const r = Math.min(1, Math.max(0, colAttr.getX(i)));
              const g = Math.min(1, Math.max(0, colAttr.getY(i)));
              const b = Math.min(1, Math.max(0, colAttr.getZ(i)));
              colAttr.setXYZ(i, Math.pow(r, 1.35), Math.pow(g, 1.35), Math.pow(b, 1.35));
            }
            colAttr.needsUpdate = true;
            for (const oldM of origMats) {
              oldM?.dispose();
            }
            obj.material = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              vertexColors: true,
              roughness: 0.68,
              metalness: 0.02,
              envMapIntensity: 0.36,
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

      // Auto-fit Box3 to fill ~76% of stage height, centered with slight heroic tilt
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
        renderer.toneMappingExposure = 0.68;
        rimLight.color.setHex(0x94a3b8);
        rimLight.intensity = 0.85;
        keyLight.intensity = 1.2;
        controls.autoRotateSpeed = 0.3;
        pivot.position.x = Math.sin(totalTime * 28) * 0.018;
      } else if (curMood === 'hungry') {
        timeScale = 0.88;
        renderer.toneMappingExposure = 0.78;
        rimLight.color.setHex(isFox ? 0xf2a6b7 : 0x7ab8d9);
        rimLight.intensity = 1.0;
        keyLight.intensity = 1.4;
        controls.autoRotateSpeed = 0.5;
        pivot.position.x = 0;
      } else if (curMood === 'sleeping') {
        timeScale = 0.45;
        renderer.toneMappingExposure = 0.64;
        rimLight.color.setHex(0xa5b4fc);
        rimLight.intensity = 1.05;
        keyLight.intensity = 1.0;
        controls.autoRotateSpeed = 0.24;
        pivot.position.x = 0;
      } else if (curMood === 'ecstatic') {
        timeScale = 1.28;
        const pulse = Math.sin(totalTime * 3.8) * 0.1;
        renderer.toneMappingExposure = 0.96 + pulse * 0.35;
        rimLight.color.setHex(0xfde68a);
        rimLight.intensity = 1.45 + pulse;
        keyLight.intensity = 1.75;
        controls.autoRotateSpeed = 1.15;
        pivot.position.x = 0;
      } else {
        timeScale = 1.0;
        renderer.toneMappingExposure = 0.82;
        rimLight.color.setHex(isFox ? 0xffb7c9 : 0x7ad6f5);
        rimLight.intensity = isFox ? 1.15 : 1.25;
        keyLight.intensity = 1.55;
        controls.autoRotateSpeed = 0.68;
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
      ringGroup.rotation.z = totalTime * 0.0;
      outerRingMesh.rotation.z = totalTime * 0.22 * timeScale;
      ringMat.opacity = curMood === 'ecstatic' ? 0.68 : curMood === 'starving' ? 0.22 : 0.44;

      // Living procedural motion for AI .glb models without embedded clips + tap impulse
      if (proceduralHopElapsed >= 0) {
        proceduralHopElapsed += delta;
        const u = proceduralHopElapsed / 0.72;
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
        const floatY = Math.sin(totalTime * 2.1 * timeScale) * 0.045;
        const breath = Math.sin(totalTime * 2.4 * timeScale) * 0.016;
        pivot.position.y = floatY;
        pivot.rotation.y = Math.sin(totalTime * 0.95 * timeScale) * 0.1;
        pivot.scale.set(1 - breath * 0.35, 1 + breath, 1 - breath * 0.35);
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
      disposeObject3D(ringGroup);
      disposeObject3D(motePoints);
      moteTex?.dispose();
      envRT.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [species, stageDef.id, stageDef.modelSrc, isFox, customModelRevision]);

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
