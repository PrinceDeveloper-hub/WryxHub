import * as THREE from 'three';
import gsap from 'gsap';
import { sceneStore } from '../core/sceneStore';
import type { MotionSpeedMode, ThemeMode, WorkstationConfigId } from '../core/types';
import { AtmosphericBackdrop } from './AtmosphericBackdrop';
import { CommunicationCoreGroup } from './CommunicationCoreGroup';
import { StarfieldLayer } from './StarfieldLayer';

export interface CosmicEngineOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  initialPreset: MotionSpeedMode;
  initialShowHeroCore: boolean;
  reducedMotion?: boolean;
  onContextLost?: () => void;
}

const PRESET_SPEED_MAP: Record<MotionSpeedMode, number> = {
  calm: 0.42,
  normal: 1.0,
  brisk: 1.65,
};

function buildStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp upper-left studio highlight
    const keyGrad = ctx.createRadialGradient(w * 0.32, h * 0.16, 4, w * 0.32, h * 0.16, 68);
    keyGrad.addColorStop(0, 'rgba(235, 248, 255, 0.92)');
    keyGrad.addColorStop(0.35, 'rgba(100, 200, 235, 0.32)');
    keyGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyGrad;
    ctx.fillRect(0, 0, w, h);

    // Cyan strip
    const cyanGrad = ctx.createRadialGradient(w * 0.16, h * 0.44, 6, w * 0.16, h * 0.44, 96);
    cyanGrad.addColorStop(0, 'rgba(69, 201, 237, 0.72)');
    cyanGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cyanGrad;
    ctx.fillRect(0, 0, w, h);

    // Restrained lime strip upper-right
    const limeGrad = ctx.createRadialGradient(w * 0.8, h * 0.32, 6, w * 0.8, h * 0.32, 84);
    limeGrad.addColorStop(0, 'rgba(181, 244, 92, 0.56)');
    limeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = limeGrad;
    ctx.fillRect(0, 0, w, h);
  }

  const rawTex = new THREE.CanvasTexture(canvas);
  rawTex.mapping = THREE.EquirectangularReflectionMapping;
  rawTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(rawTex);
  rawTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Single persistent full-viewport transparent WebGL engine for GuestLayout:
 * - Renders edge-to-edge with alpha=true and clearColor(0, 0, 0, 0) — ZERO black box ever
 * - Continuous global deep-space starfield, drifting particles, foreground bokeh & subtle wisps
 * - Smoothly tracks `[data-hero-core-anchor]` on `/` to place the dark-glass CommunicationCore
 *   directly in the right hero column (scrolling naturally with the page and fading smoothly on sub-routes)
 * - Strictly zero per-frame geometry or material allocations
 */
export class CosmicEngine {
  private readonly container: HTMLElement;
  private readonly reducedMotion: boolean;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly envMap: THREE.Texture;

  private readonly backdrop: AtmosphericBackdrop;
  private readonly starfield: StarfieldLayer;
  private readonly heroCore: CommunicationCoreGroup;

  private readonly gsapTweens: gsap.core.Tween[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private readonly timer = new THREE.Timer();
  private elapsed = 0;
  private isDisposed = false;
  private showHeroCore: boolean;

  private readonly animState = {
    themeMix: 0,
    speedScale: 1.0,
    heroReveal: 1.0,
    coreRotY: 0,
    waveRotZ: 0,
    counterRotY: 0,
    engraveRotY: 0,
    configZoom: 1.0,
    configYOffset: 0,
  };

  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private dragRotX = 0;
  private dragRotY = 0;
  private lastAnchorX = 0;
  private lastAnchorY = 0;
  private lastAnchorScale = 1;
  private hasSeenAnchor = false;
  private heroAnchor: HTMLElement | null = null;
  private perfFrames = 0;
  private perfLast = performance.now();

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    this.pointerTargetX = nx;
    this.pointerTargetY = ny;
    sceneStore.updatePointer(nx, ny);
  };

  private readonly onHeroDragEvent = (e: Event): void => {
    const ce = e as CustomEvent<{ dx: number; dy: number }>;
    this.dragRotY += ce.detail.dx * 0.008;
    this.dragRotX = Math.max(-0.55, Math.min(0.55, this.dragRotX + ce.detail.dy * 0.006));
  };

  private readonly onContextLost: (e: Event) => void;

  constructor(options: CosmicEngineOptions) {
    this.container = options.container;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.showHeroCore = options.initialShowHeroCore;
    this.animState.themeMix = options.initialTheme === 'light' ? 1 : 0;
    this.animState.speedScale = this.reducedMotion ? 0 : PRESET_SPEED_MAP[options.initialPreset];
    this.animState.heroReveal = options.initialShowHeroCore ? (this.reducedMotion ? 1 : 0) : 0;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0, 0, 12);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
    this.container.appendChild(this.renderer.domElement);

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      options.onContextLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);

    // Procedural studio reflections for physical glass sphere
    this.envMap = buildStudioEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    // Restrained studio lighting for glass clearcoat sphere
    const ambient = new THREE.AmbientLight(0xcfe4f2, 0.75);
    this.scene.add(ambient);
    const cyanPoint = new THREE.PointLight('#45C9ED', 4.4, 28, 1.4);
    cyanPoint.position.set(-4, -2, 6);
    this.scene.add(cyanPoint);
    const limePoint = new THREE.PointLight('#B5F45C', 3.4, 28, 1.4);
    limePoint.position.set(6, 4, 6);
    this.scene.add(limePoint);

    // Global cosmic universe layers (persist across ALL guest pages!)
    this.backdrop = new AtmosphericBackdrop(this.animState.themeMix);
    this.starfield = new StarfieldLayer(this.animState.themeMix);
    this.heroCore = new CommunicationCoreGroup(this.animState.themeMix);
    this.scene.add(this.backdrop.group, this.starfield.group, this.heroCore.root);

    this.setupGsap();
    this.syncHeroCoreTransform();

    window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
    window.addEventListener('wryx:hero-core-drag', this.onHeroDragEvent);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.stepFrame(0);
    this.loop();
  }

  private setupGsap(): void {
    if (this.showHeroCore && !this.reducedMotion) {
      gsap.to(this.animState, { heroReveal: 1.0, duration: 1.1, ease: 'power2.out' });
    }
    if (this.reducedMotion) return;

    this.gsapTweens.push(
      gsap.to(this.animState, { coreRotY: Math.PI * 2, duration: 48, repeat: -1, ease: 'none' }),
      gsap.to(this.animState, { waveRotZ: Math.PI * 2, duration: 66, repeat: -1, ease: 'none' }),
      gsap.to(this.animState, { counterRotY: -Math.PI * 2, duration: 56, repeat: -1, ease: 'none' }),
      gsap.to(this.animState, { engraveRotY: Math.PI * 2, duration: 88, repeat: -1, ease: 'none' })
    );
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.starfield.setPixelRatio(dpr);
  }

  public setShowHeroCore(show: boolean): void {
    if (this.showHeroCore === show) return;
    this.showHeroCore = show;
    gsap.killTweensOf(this.animState, 'heroReveal');
    gsap.to(this.animState, {
      heroReveal: show ? 1.0 : 0.0,
      duration: this.reducedMotion ? 0.01 : 0.55,
      ease: show ? 'power2.out' : 'power2.in',
    });
  }

  public setTheme(theme: ThemeMode): void {
    const isDark = theme === 'dark';
    this.starfield.setTheme(isDark);
    this.heroCore.setTheme(isDark);
    gsap.to(this.animState, {
      themeMix: isDark ? 0 : 1,
      duration: 0.55,
      ease: 'power2.out',
    });
  }

  public setMotionPreset(preset: MotionSpeedMode): void {
    if (this.reducedMotion) return;
    const scale = PRESET_SPEED_MAP[preset];
    gsap.to(this.animState, { speedScale: scale, duration: 0.55, ease: 'power2.out' });
    this.gsapTweens.forEach((tw) => tw.timeScale(scale));
  }

  public focusConfig(configId: WorkstationConfigId): void {
    const cfg: Record<WorkstationConfigId, { zoom: number; y: number }> = {
      studio: { zoom: 1.0, y: 0 },
      display: { zoom: 1.12, y: -0.08 },
      audio: { zoom: 1.06, y: 0.1 },
      workbench: { zoom: 0.94, y: -0.1 },
    };
    const target = cfg[configId];
    gsap.to(this.animState, {
      configZoom: target.zoom,
      configYOffset: target.y,
      duration: 0.75,
      ease: 'power3.out',
    });
  }

  /**
   * Projects `[data-hero-core-anchor]` DOM rect directly into world coords at z = 0
   * so the hero sphere sits cleanly locked inside the right hero column, scrolls with
   * the page, and never clips against any rectangular canvas edge.
   */
  private syncHeroCoreTransform(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dist = this.camera.position.z;
    const vHeight = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist;
    const vWidth = vHeight * (width / height);

    let anchor = this.heroAnchor;
    if (!anchor || !anchor.isConnected) {
      anchor = document.querySelector<HTMLElement>('[data-hero-core-anchor]');
      this.heroAnchor = anchor;
    }
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const worldX = (cx / width - 0.5) * vWidth;
      const worldY = (0.5 - cy / height) * vHeight + this.animState.configYOffset;

      // Target sphere diameter ~44% of anchor min dimension (40–45% of the right-side visualization area)
      const minDimPx = Math.min(rect.width, rect.height);
      const targetWorldDiameter = (minDimPx / height) * vHeight * 0.44;
      const scale = Math.max(0.45, Math.min(1.45, (targetWorldDiameter / (1.48 * 2)) * this.animState.configZoom));

      this.lastAnchorX = worldX;
      this.lastAnchorY = worldY;
      this.lastAnchorScale = scale;
      this.hasSeenAnchor = true;
    } else if (!this.hasSeenAnchor) {
      this.lastAnchorX = width >= 1024 ? vWidth * 0.22 : 0;
      this.lastAnchorY = 0;
      this.lastAnchorScale = 1.0;
    }

    this.heroCore.root.position.set(this.lastAnchorX, this.lastAnchorY, 0);
    this.heroCore.root.scale.setScalar(
      this.lastAnchorScale * (0.9 + 0.1 * this.animState.heroReveal)
    );
    this.heroCore.root.visible = this.animState.heroReveal > 0.01;
  }

  private stepFrame(dt: number): void {
    this.elapsed += dt * this.animState.speedScale;
    const t = this.elapsed;
    const mix = this.animState.themeMix;

    const damp = 1 - Math.exp(-Math.max(0.016, dt) * 4.0);
    this.pointerSmoothX = THREE.MathUtils.lerp(this.pointerSmoothX, this.pointerTargetX, damp);
    this.pointerSmoothY = THREE.MathUtils.lerp(this.pointerSmoothY, this.pointerTargetY, damp);

    const scrollYNorm = (typeof window !== 'undefined' ? window.scrollY : 0) / Math.max(1, window.innerHeight);

    this.backdrop.update(t, mix, this.pointerSmoothX, this.pointerSmoothY);
    this.starfield.update(t, mix, scrollYNorm, this.pointerSmoothX, this.pointerSmoothY);

    this.syncHeroCoreTransform();
    if (this.heroCore.root.visible) {
      this.heroCore.root.rotation.y = this.pointerSmoothX * 0.2 + this.dragRotY;
      this.heroCore.root.rotation.x = -this.pointerSmoothY * 0.12 + this.dragRotX;
      this.heroCore.update(t, mix, this.animState.heroReveal, this.camera.quaternion, this.animState);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private loop = (): void => {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.stepFrame(dt);

    this.perfFrames += 1;
    const now = performance.now();
    if (now - this.perfLast >= 500) {
      const fps = Math.round((this.perfFrames * 1000) / (now - this.perfLast));
      sceneStore.updatePerf(fps, this.renderer.info.render.calls, fps >= 45 ? 'high' : 'low');
      this.perfFrames = 0;
      this.perfLast = now;
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    this.gsapTweens.forEach((tw) => tw.kill());
    this.gsapTweens.length = 0;
    gsap.killTweensOf(this.animState);

    this.resizeObserver?.disconnect();
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('wryx:hero-core-drag', this.onHeroDragEvent);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.backdrop.dispose();
    this.starfield.dispose();
    this.heroCore.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
