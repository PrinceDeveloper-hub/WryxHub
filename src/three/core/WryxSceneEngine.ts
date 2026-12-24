import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ComposerPipeline } from '../postprocessing/ComposerPipeline';
import { WryxScene } from '../scenes/WryxScene';
import {
  detectQualityTier,
  isCompactViewport,
  prefersReducedMotion,
  readDocumentTheme,
  subscribeReducedMotion,
} from '../utils/capabilities';
import { RendererManager } from './RendererManager';
import { sceneStore, type PerfTier } from './sceneStore';
import { buildScrollSceneTimeline, createInitialScrollRig } from './scrollTimeline';
import {
  getWorkstationConfig,
  MOTION_SPEED_SCALE,
  type InteractableMeta,
  type MotionSpeedMode,
  type QualityTier,
  type ThemeMode,
  type WorkstationConfigId,
} from './types';

gsap.registerPlugin(ScrollTrigger);

export interface WryxSceneEngineOptions {
  canvas: HTMLCanvasElement;
  initialConfig?: WorkstationConfigId;
  initialTheme?: ThemeMode;
  initialSpeed?: MotionSpeedMode;
  onReady?: () => void;
  onConfigRequest?: (config: WorkstationConfigId) => void;
  onHover?: (meta: InteractableMeta | null) => void;
  onContextLost?: () => void;
}

/**
 * Persistent full-viewport Three.js engine driven by one labeled GSAP ScrollTrigger
 * timeline (`hero`, `live-spaces`, `voice`, `wryxos`, `pricing`).
 */
export class WryxSceneEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 100);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private readonly trail: THREE.Vector2[] = Array.from({ length: 8 }, () => new THREE.Vector2(0.5, 0.5));
  private readonly trailWeights = new Float32Array(8);
  private trailCursor = 0;

  private readonly basePos = new THREE.Vector3();
  private readonly baseTarget = new THREE.Vector3();
  private readonly scrollRig = createInitialScrollRig();
  private readonly scrollTl: gsap.core.Timeline;
  private readonly quality: QualityTier;
  private readonly wryxScene = new WryxScene();

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: ComposerPipeline | null = null;
  private introTl: gsap.core.Timeline | null = null;

  private activeConfig: WorkstationConfigId;
  private theme: ThemeMode;
  private speedMode: MotionSpeedMode;
  private reducedMotion: boolean;
  private smoothPX = 0;
  private smoothPY = 0;
  private smoothScroll = 0;
  private elapsed = 0;
  private lastPerfMs = 0;
  private rafId: number | null = null;
  private isHidden = false;
  private disposed = false;
  private aspect = 1.6;
  private tier: PerfTier;
  private lastDrawCalls = 0;

  private sampleTimeAcc = 0;
  private sampleFrames = 0;
  private slowWindowMs = 0;

  private hoveredId: string | null = null;
  private readonly onHover?: (meta: InteractableMeta | null) => void;
  private readonly onConfigRequest?: (config: WorkstationConfigId) => void;
  private readonly unsubMotion: () => void;
  private unsubLost: () => void = () => {};

  constructor(options: WryxSceneEngineOptions) {
    this.canvas = options.canvas;
    this.activeConfig = options.initialConfig ?? 'studio';
    this.theme = options.initialTheme ?? readDocumentTheme();
    this.speedMode = options.initialSpeed ?? 'normal';
    this.quality = detectQualityTier();
    this.tier = this.quality === 'low' ? 'low' : 'high';
    this.reducedMotion = prefersReducedMotion();
    this.onHover = options.onHover;
    this.onConfigRequest = options.onConfigRequest;
    this.scrollTl = buildScrollSceneTimeline(this.scrollRig);

    this.renderer = RendererManager.createRenderer({
      canvas: this.canvas,
      quality: this.quality,
      alpha: false,
      preserveDrawingBuffer: true,
      shadows: this.quality !== 'low',
    });

    if (!this.renderer) {
      this.unsubMotion = () => {};
      options.onContextLost?.();
      return;
    }

    this.renderer.setPixelRatio(isCompactViewport() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMappingExposure = this.theme === 'dark' ? 0.92 : 1.0;

    this.unsubLost = RendererManager.bindContextListeners(
      this.renderer,
      () => {
        this.stopLoop();
        options.onContextLost?.();
      },
      () => this.startLoop()
    );

    this.unsubMotion = subscribeReducedMotion((reduced) => {
      this.reducedMotion = reduced;
      if (reduced) this.stopLoop();
      this.renderFrame(0.016);
      if (!reduced) this.startLoop();
    });

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('scroll', this.onNativeScroll, { passive: true });

    this.wryxScene.init(this.renderer, this.quality, this.theme, this.renderer.getPixelRatio());

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.resize(w, h);

    this.composer = new ComposerPipeline(
      this.renderer,
      this.wryxScene.scene,
      this.camera,
      w,
      h,
      this.quality
    );

    const spec = getWorkstationConfig(this.activeConfig);
    const pose = isCompactViewport() ? spec.mobilePose : spec.desktopPose;
    this.camera.fov = pose.fov;
    this.camera.updateProjectionMatrix();

    if (this.reducedMotion || isCompactViewport()) {
      this.basePos.set(...pose.position);
      this.baseTarget.set(...pose.target);
    } else {
      this.basePos.set(pose.position[0] - 1.8, 0.45, pose.position[2] + 1.2);
      this.baseTarget.set(pose.target[0] + 0.4, 0.4, pose.target[2]);
      const tl = gsap.timeline();
      tl.to(this.basePos, { x: pose.position[0], z: pose.position[2], duration: 2.2, ease: 'expo.out' }, 0);
      tl.to(this.basePos, { y: pose.position[1], duration: 2.2, ease: 'sine.inOut' }, 0);
      tl.to(this.baseTarget, { x: pose.target[0], y: pose.target[1], z: pose.target[2], duration: 2.0, ease: 'expo.out' }, 0);
      this.introTl = tl;
    }

    gsap.globalTimeline.timeScale(MOTION_SPEED_SCALE[this.speedMode]);
    this.wryxScene.setConfig(this.activeConfig, true);
    this.lastPerfMs = performance.now();
    this.renderFrame(0.016);
    options.onReady?.();
    if (!this.reducedMotion) this.startLoop();
  }

  private readonly onNativeScroll = () => {
    if (this.reducedMotion) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.max(0, Math.min(1, window.scrollY / max));
    const prev = sceneStore.getState().scrollProgress;
    sceneStore.updateScroll(p, (p - prev) * 180);
  };

  private readonly onVisibilityChange = () => {
    this.isHidden = document.hidden;
    if (this.isHidden) this.stopLoop();
    else {
      this.lastPerfMs = performance.now();
      if (!this.reducedMotion) this.startLoop();
    }
  };

  isReady(): boolean {
    return Boolean(this.renderer) && !this.disposed;
  }

  setMotionSpeed(mode: MotionSpeedMode): void {
    this.speedMode = mode;
    sceneStore.setMotionSpeed(mode);
    gsap.globalTimeline.timeScale(MOTION_SPEED_SCALE[mode]);
  }

  setConfig(configId: WorkstationConfigId): void {
    if (this.disposed || this.activeConfig === configId) return;
    this.activeConfig = configId;
    sceneStore.setConfig(configId);
    this.introTl?.kill();
    this.introTl = null;

    const spec = getWorkstationConfig(configId);
    const pose = isCompactViewport() ? spec.mobilePose : spec.desktopPose;
    this.wryxScene.setConfig(configId, this.reducedMotion);

    const dur = this.reducedMotion ? 0 : 0.6;
    gsap.killTweensOf(this.basePos);
    gsap.killTweensOf(this.baseTarget);
    if (dur === 0) {
      this.basePos.set(...pose.position);
      this.baseTarget.set(...pose.target);
      this.renderFrame(0.016);
      return;
    }
    gsap.to(this.basePos, { x: pose.position[0], y: pose.position[1], z: pose.position[2], duration: dur, ease: 'power2.inOut' });
    gsap.to(this.baseTarget, { x: pose.target[0], y: pose.target[1], z: pose.target[2], duration: dur, ease: 'power2.inOut' });
  }

  setTheme(theme: ThemeMode): void {
    if (this.theme === theme || this.disposed) return;
    this.theme = theme;
    this.wryxScene.setTheme(theme);
    if (this.renderer) this.renderer.toneMappingExposure = theme === 'dark' ? 0.92 : 1.0;
    this.renderFrame(0.016);
  }

  handlePointerMove(clientX: number, clientY: number): void {
    if (this.reducedMotion) return;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const nx = (clientX / w) * 2 - 1;
    const ny = -(clientY / h) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    sceneStore.updatePointer(nx, ny);

    this.trail[this.trailCursor].set(clientX / w, 1 - clientY / h);
    this.trailWeights[this.trailCursor] = 1.0;
    this.trailCursor = (this.trailCursor + 1) % 8;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = this.pickInteractable();
    const nextId = hit?.meta.id ?? null;
    if (nextId !== this.hoveredId) {
      this.hoveredId = nextId;
      this.onHover?.(hit?.meta ?? null);
    }
  }

  handleBackgroundClick(clientX: number, clientY: number): void {
    if (this.reducedMotion) return;
    this.handlePointerMove(clientX, clientY);
    const hit = this.pickInteractable();
    if (hit) {
      this.onConfigRequest?.(hit.meta.configId);
      this.setConfig(hit.meta.configId);
    }
  }

  private pickInteractable() {
    const entries = this.wryxScene.getInteractables();
    const hits = this.raycaster.intersectObjects(entries.map((e) => e.object), true);
    if (hits.length === 0) return null;
    const hitObj = hits[0].object;
    for (const entry of entries) {
      let cur: THREE.Object3D | null = hitObj;
      while (cur) {
        if (cur === entry.object) return entry;
        cur = cur.parent;
      }
    }
    return null;
  }

  resize(width: number, height: number): void {
    if (this.disposed || !this.renderer) return;
    const sw = Math.max(1, Math.floor(width));
    const sh = Math.max(1, Math.floor(height));
    this.aspect = sw / sh;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    const dpr = this.tier === 'low' || isCompactViewport() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(sw, sh, false);
    this.composer?.resize(sw, sh);
  }

  private startLoop(): void {
    if (this.disposed || this.rafId !== null || this.isHidden || !this.renderer || this.reducedMotion) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly tick = () => {
    this.rafId = null;
    if (this.disposed || this.isHidden || !this.renderer || this.reducedMotion) return;
    const now = performance.now();
    const rawDeltaMs = Math.min(Math.max(1, now - this.lastPerfMs), 100);
    const rawDelta = rawDeltaMs / 1000;
    this.lastPerfMs = now;

    this.sampleTimeAcc += rawDeltaMs;
    this.sampleFrames++;
    if (this.sampleTimeAcc >= 450) {
      const avgMs = this.sampleTimeAcc / this.sampleFrames;
      const fps = Math.round(1000 / Math.max(1, avgMs));
      if (this.tier === 'high' && avgMs > 24 && !isCompactViewport()) {
        this.slowWindowMs += this.sampleTimeAcc;
        if (this.slowWindowMs >= 2000) {
          this.tier = 'low';
          this.wryxScene.applyLowTier();
          this.renderer.setPixelRatio(1);
        }
      } else {
        this.slowWindowMs = 0;
      }
      sceneStore.updatePerf(fps, this.lastDrawCalls, this.tier);
      this.sampleTimeAcc = 0;
      this.sampleFrames = 0;
    }

    this.elapsed += rawDelta * MOTION_SPEED_SCALE[this.speedMode];
    this.renderFrame(rawDelta);
    if (!this.reducedMotion) this.rafId = requestAnimationFrame(this.tick);
  };

  private renderFrame(delta: number): void {
    if (!this.renderer) return;

    for (let i = 0; i < 8; i++) {
      this.trailWeights[i] = Math.max(0, this.trailWeights[i] - delta * 1.45);
    }

    const snap = sceneStore.getState();
    const lerp = this.reducedMotion ? 1 : 0.1;
    this.smoothPX += (this.pointerNdc.x - this.smoothPX) * lerp;
    this.smoothPY += (this.pointerNdc.y - this.smoothPY) * lerp;
    this.smoothScroll += (snap.scrollProgress - this.smoothScroll) * (this.reducedMotion ? 1 : 0.18);

    // Scrub the single labeled GSAP ScrollTrigger scene timeline
    this.scrollTl.progress(this.reducedMotion ? 0 : Math.max(0, Math.min(1, this.smoothScroll)));
    const rig = this.scrollRig;

    const relX = this.basePos.x - this.baseTarget.x;
    const relZ = this.basePos.z - this.baseTarget.z + rig.camZoom;
    const cosY = Math.cos(rig.camYaw);
    const sinY = Math.sin(rig.camYaw);

    // Pointer tilt up to ~4 degrees
    const tiltX = this.reducedMotion ? 0 : this.smoothPX * 0.36;
    const tiltY = this.reducedMotion ? 0 : this.smoothPY * 0.2;
    const floatY = this.reducedMotion ? 0 : Math.sin((this.elapsed * Math.PI * 2) / 14) * 0.04;

    this.camera.position.set(
      this.baseTarget.x + (relX * cosY - relZ * sinY) + tiltX,
      this.basePos.y + floatY + rig.camLift + tiltY,
      this.baseTarget.z + (relX * sinY + relZ * cosY)
    );
    this.camera.lookAt(
      this.baseTarget.x + rig.camTargetX + tiltX * 0.18,
      this.baseTarget.y + rig.camTargetY + tiltY * 0.14,
      this.baseTarget.z
    );

    this.wryxScene.update({
      elapsed: this.elapsed,
      delta,
      pointerX: this.smoothPX,
      pointerY: this.smoothPY,
      scrollVelocity: snap.scrollVelocity,
      rig,
      trail: this.trail,
      trailWeights: this.trailWeights,
      aspect: this.aspect,
      reducedMotion: this.reducedMotion,
    });

    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.wryxScene.scene, this.camera);
    }
    this.lastDrawCalls = this.renderer.info.render.calls;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.introTl?.kill();
    this.scrollTl.kill();
    gsap.killTweensOf(this.basePos);
    gsap.killTweensOf(this.baseTarget);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('scroll', this.onNativeScroll);
    this.unsubMotion();
    this.unsubLost();
    this.composer?.dispose();
    this.wryxScene.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
