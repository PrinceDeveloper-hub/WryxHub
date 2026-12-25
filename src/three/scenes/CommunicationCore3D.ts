import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ComposerPipeline } from '../postprocessing/ComposerPipeline';
import { sceneStore } from '../core/sceneStore';
import type { MotionSpeedMode, QualityTier, ThemeMode, WorkstationConfigId } from '../core/types';
import { detectQualityTier } from '../utils/capabilities';
import { NetworkNodes } from './NetworkNodes';

export interface CommunicationCore3DOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  initialPreset: MotionSpeedMode;
  reducedMotion?: boolean;
  /** Framed hero column mode (tighter camera) vs. full-viewport sub-page backdrop mode. */
  variant?: 'hero' | 'backdrop';
  onContextLost?: () => void;
}

const PRESET_SPEED_MAP: Record<MotionSpeedMode, number> = {
  calm: 0.42,
  normal: 1.0,
  brisk: 1.65,
};

const CORE_RADIUS = 1.54;
const DARK_LIME = new THREE.Color('#B5F45C');
const LIGHT_LIME = new THREE.Color('#4D7C0F');
const DARK_CYAN = new THREE.Color('#45C9ED');
const LIGHT_CYAN = new THREE.Color('#0284C7');

/**
 * Generates an equirectangular procedural softbox reflection environment so
 * physical glass spheres catch authentic curved cyan, lime, and crisp white reflections
 * with zero external texture downloads.
 */
function buildStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep charcoal studio room base
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#0a1218');
    baseGrad.addColorStop(0.5, '#040608');
    baseGrad.addColorStop(1, '#081014');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Overhead crisp softbox glint
    const keyGrad = ctx.createRadialGradient(w * 0.34, h * 0.16, 4, w * 0.34, h * 0.16, 78);
    keyGrad.addColorStop(0, 'rgba(240, 252, 255, 0.95)');
    keyGrad.addColorStop(0.35, 'rgba(130, 215, 245, 0.45)');
    keyGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = keyGrad;
    ctx.fillRect(0, 0, w, h);

    // Upper-left electric cyan softbox strip
    const cyanGrad = ctx.createRadialGradient(w * 0.18, h * 0.42, 6, w * 0.18, h * 0.42, 110);
    cyanGrad.addColorStop(0, 'rgba(92, 224, 255, 0.85)');
    cyanGrad.addColorStop(0.45, 'rgba(69, 201, 237, 0.32)');
    cyanGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cyanGrad;
    ctx.fillRect(0, 0, w, h);

    // Upper-right luminous lime softbox strip
    const limeGrad = ctx.createRadialGradient(w * 0.78, h * 0.34, 6, w * 0.78, h * 0.34, 115);
    limeGrad.addColorStop(0, 'rgba(206, 255, 130, 0.85)');
    limeGrad.addColorStop(0.45, 'rgba(181, 244, 92, 0.32)');
    limeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = limeGrad;
    ctx.fillRect(0, 0, w, h);

    // Lower subtle rim fill
    const botGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
    botGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botGrad.addColorStop(1, 'rgba(69, 201, 237, 0.24)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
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
 * Generates a continuous smooth 3D intertwined waveform spine inside the core sphere.
 * Endpoints gracefully taper inward so ribbons sit naturally encased in glass.
 */
function buildWaveformCurve(spec: {
  radius: number;
  freqA: number;
  freqB: number;
  ampY: number;
  ampZ: number;
  phase: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  fullLoop?: boolean;
}): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const euler = new THREE.Euler(spec.tiltX, spec.tiltY, spec.tiltZ);
  const steps = spec.fullLoop ? 72 : 56;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    let p: THREE.Vector3;

    if (spec.fullLoop) {
      const theta = u * Math.PI * 2;
      const rMod = spec.radius * (0.86 + 0.14 * Math.sin(theta * spec.freqA + spec.phase));
      p = new THREE.Vector3(
        Math.cos(theta) * rMod,
        Math.sin(theta * spec.freqB + spec.phase) * spec.ampY,
        Math.sin(theta) * rMod + Math.cos(theta * spec.freqA - spec.phase) * spec.ampZ
      );
    } else {
      const x = (u * 2 - 1) * spec.radius;
      const env = Math.sin(u * Math.PI);
      const y =
        (Math.sin(u * Math.PI * 2 * spec.freqA + spec.phase) * spec.ampY +
          Math.cos(u * Math.PI * 2 * spec.freqB - spec.phase * 0.7) * spec.ampY * 0.42) *
        env;
      const z =
        Math.cos(u * Math.PI * 2 * spec.freqA * 0.75 + spec.phase * 1.15) * spec.ampZ * env;
      p = new THREE.Vector3(x, y, z);
    }

    p.applyEuler(euler);
    // Hard-clamp softly inside glass wall with breathing room
    const len = p.length();
    if (len > CORE_RADIUS * 0.87) {
      p.multiplyScalar((CORE_RADIUS * 0.87) / len);
    }
    pts.push(p);
  }

  return new THREE.CatmullRomCurve3(pts, Boolean(spec.fullLoop));
}

/**
 * Genuine Three.js multilayered glass communication core:
 * - Physical glass shell with procedural studio softbox PMREM reflections
 * - Dual-tone Fresnel & thin-film rim shell (electric cyan <-> luminous lime)
 * - Inner frosted volumetric thickness shell + delicate optical engraving arcs
 * - 10 intertwined GPU-animated 3D internal waveform ribbons + core filament nodes
 * - Organic orbital NetworkNodes with pre-allocated link buffers & instanced packets
 * - Real UnrealBloomPass via ComposerPipeline (screen-blended cleanly in dark mode)
 * - Zero per-frame geometry/material allocation; GSAP-coordinated timelines
 */
export class CommunicationCore3DScene {
  private readonly container: HTMLElement;
  private readonly variant: 'hero' | 'backdrop';
  private readonly reducedMotion: boolean;
  private readonly quality: QualityTier;

  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: ComposerPipeline | null;
  private readonly controls: OrbitControls;
  private readonly envMap: THREE.Texture;

  private readonly rootPivot = new THREE.Group();
  private readonly parallaxGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly waveGroup = new THREE.Group();
  private readonly counterWaveGroup = new THREE.Group();
  private readonly engravingGroup = new THREE.Group();
  private readonly networkNodes: NetworkNodes;

  private outerGlassMat!: THREE.MeshPhysicalMaterial;
  private fresnelMat!: THREE.ShaderMaterial;
  private innerHazeMat!: THREE.ShaderMaterial;
  private volumetricGlowMat!: THREE.ShaderMaterial;
  private volumetricGlowMesh!: THREE.Mesh;
  private waveMats: THREE.ShaderMaterial[] = [];
  private engravingMats: THREE.ShaderMaterial[] = [];
  private coreSparkMat!: THREE.ShaderMaterial;
  private particleMat!: THREE.ShaderMaterial;

  private readonly gsapTweens: gsap.core.Tween[] = [];
  private introTl: gsap.core.Timeline | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private readonly timer = new THREE.Timer();
  private elapsed = 0;
  private isDisposed = false;
  private isUserInteracting = false;
  private currentTheme: ThemeMode;
  private baseCamZ: number;

  private readonly animState = {
    themeMix: 0,
    speedScale: 1.0,
    reveal: 1.0,
    camZOffset: 0,
    camYOffset: 0,
    coreRotY: 0,
    waveRotZ: 0,
    counterRotY: 0,
    engraveRotY: 0,
  };

  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private perfFrames = 0;
  private perfLast = performance.now();

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    this.pointerTargetX = nx;
    this.pointerTargetY = ny;
    sceneStore.updatePointer(nx, ny);
  };

  private readonly onContextLost: (e: Event) => void;

  constructor(options: CommunicationCore3DOptions) {
    this.container = options.container;
    this.variant = options.variant ?? 'hero';
    this.reducedMotion = Boolean(options.reducedMotion);
    this.currentTheme = options.initialTheme;
    this.quality = detectQualityTier();
    this.animState.themeMix = options.initialTheme === 'light' ? 1 : 0;
    this.animState.speedScale = this.reducedMotion ? 0 : PRESET_SPEED_MAP[options.initialPreset];
    this.animState.reveal = this.reducedMotion ? 1 : 0;

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.baseCamZ = this.variant === 'hero' ? 7.15 : 9.4;

    this.scene.background = null;
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    this.camera.position.set(0, 0.18, this.baseCamZ);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1.25 : 2));
    this.renderer.setSize(width, height, false);

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.onContextLost = (e: Event) => {
      e.preventDefault();
      options.onContextLost?.();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);

    // Procedural studio reflections for physical glass sphere
    this.envMap = buildStudioEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    // Wire existing ComposerPipeline for selective HDR bloom in dark mode
    this.composer = new ComposerPipeline(
      this.renderer,
      this.scene,
      this.camera,
      width,
      height,
      this.quality === 'low' ? 'medium' : this.quality,
      {
        bloomStrength: this.variant === 'hero' ? 0.34 : 0.24,
        bloomRadius: 0.48,
        bloomThreshold: 0.36,
      }
    );

    // Apply blend mode AFTER composer exists so dark mode deterministically enables screen-blended bloom
    this.applyCanvasBlendMode(options.initialTheme);

    // Interactive gentle orbit drag without stealing wheel scroll from Lenis
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = false;
    this.controls.enablePan = false;
    this.controls.target.set(0, 0, 0);
    this.controls.addEventListener('start', () => {
      this.isUserInteracting = true;
    });
    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
    });

    this.rootPivot.add(this.parallaxGroup);
    this.parallaxGroup.add(this.coreGroup);
    this.coreGroup.add(this.waveGroup, this.counterWaveGroup, this.engravingGroup);
    this.scene.add(this.rootPivot);

    this.setupLighting();
    this.buildGlassCore(options.initialTheme);
    this.buildInternalWaveforms(options.initialTheme);
    this.buildAmbientParticles(options.initialTheme);

    this.networkNodes = new NetworkNodes(
      CORE_RADIUS,
      {
        darkLime: DARK_LIME,
        lightLime: LIGHT_LIME,
        darkCyan: DARK_CYAN,
        lightCyan: LIGHT_CYAN,
      },
      this.animState.themeMix
    );
    this.parallaxGroup.add(this.networkNodes.group);

    this.applyResponsiveScale(width, height);
    this.setupGsapTimelines();

    window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Render one immediate frame so static / reduced-motion snapshots look rich immediately
    this.stepFrame(0);
    this.loop();
  }

  private applyCanvasBlendMode(theme: ThemeMode): void {
    if (theme === 'dark' && this.composer) {
      // Pure black clear + CSS screen blend lets real HDR bloom glow seamlessly over the CSS grid
      this.renderer.setClearColor(0x000000, 1);
      this.renderer.domElement.style.mixBlendMode = 'screen';
    } else {
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.domElement.style.mixBlendMode = 'normal';
    }
  }

  private handleResize(): void {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1.25 : 2));
    this.renderer.setSize(width, height, false);
    this.composer?.resize(width, height);
    this.applyResponsiveScale(width, height);
  }

  private applyResponsiveScale(width: number, height: number): void {
    if (this.variant === 'backdrop') {
      const x = width >= 1024 ? 2.45 : 0;
      const y = width >= 1024 ? -0.1 : -0.6;
      this.rootPivot.position.set(x, y, -0.4);
      this.rootPivot.scale.setScalar(width >= 1024 ? 0.92 : 0.72);
      return;
    }

    const aspect = width / Math.max(1, height);
    // Keep outer orbital rings comfortably inside container bounds with zero clipping
    const fitScale = Math.min(0.98, Math.max(0.68, Math.min(aspect * 0.88, 0.98)));
    this.rootPivot.position.set(0, 0.04, 0);
    this.rootPivot.scale.setScalar(fitScale);
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0xd9e9f2, 0.85);
    this.scene.add(ambient);

    const limePoint = new THREE.PointLight('#B5F45C', 5.2, 20, 1.4);
    limePoint.position.set(3.8, 2.9, 3.6);
    this.scene.add(limePoint);

    const cyanPoint = new THREE.PointLight('#45C9ED', 5.6, 20, 1.4);
    cyanPoint.position.set(-3.6, -2.0, 3.9);
    this.scene.add(cyanPoint);

    const rimDir = new THREE.DirectionalLight(0xeef9ff, 1.35);
    rimDir.position.set(-1.8, 5.2, -3.2);
    this.scene.add(rimDir);
  }

  private buildGlassCore(initialTheme: ThemeMode): void {
    const isDark = initialTheme === 'dark';
    const additive = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

    // 1. Soft volumetric internal heart glow (billboarded plane behind waveforms)
    this.volumetricGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: this.animState.reveal },
        uThemeMix: { value: this.animState.themeMix },
        uDarkLime: { value: DARK_LIME.clone() },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkLime;
        uniform vec3 uDarkCyan;
        uniform vec3 uLightLime;
        uniform vec3 uLightCyan;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv - 0.5;
          float d = length(uv) * 2.0;
          float pulse = 0.94 + 0.06 * sin(uTime * 0.9);
          float glow = pow(max(0.0, 1.0 - d), 2.35) * pulse;
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          float gradMix = smoothstep(-0.35, 0.42, uv.x * 0.9 + uv.y * 0.75);
          vec3 col = mix(cyan, lime, gradMix);
          float alpha = glow * mix(0.32, 0.14, uThemeMix) * uReveal;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.volumetricGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CORE_RADIUS * 2.65, CORE_RADIUS * 2.65),
      this.volumetricGlowMat
    );
    this.coreGroup.add(this.volumetricGlowMesh);

    // 2. Inner frosted thickness shell (creates convincing glass-wall volume)
    this.innerHazeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: additive,
      uniforms: {
        uReveal: { value: this.animState.reveal },
        uThemeMix: { value: this.animState.themeMix },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uDarkLime: { value: DARK_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          vPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkCyan;
        uniform vec3 uDarkLime;
        uniform vec3 uLightCyan;
        uniform vec3 uLightLime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vPos;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
          float tint = smoothstep(-1.1, 1.2, vPos.x * 0.6 + vPos.y * 0.7);
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 col = mix(cyan, lime, tint);
          gl_FragColor = vec4(col, (0.04 + rim * 0.24) * mix(1.0, 0.45, uThemeMix) * uReveal);
        }
      `,
    });
    const innerHazeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS * 0.9, 64, 64),
      this.innerHazeMat
    );
    this.coreGroup.add(innerHazeMesh);

    // 3. Physical crystal glass sphere catching studio softbox PMREM reflections
    this.outerGlassMat = new THREE.MeshPhysicalMaterial({
      color: isDark ? new THREE.Color('#0a151c') : new THREE.Color('#eaf6fa'),
      metalness: isDark ? 0.06 : 0.02,
      roughness: isDark ? 0.07 : 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.96,
      ior: 1.46,
      specularIntensity: 1.0,
      envMapIntensity: isDark ? 1.3 : 0.65,
      transparent: true,
      opacity: isDark ? 0.2 : 0.18,
      depthWrite: false,
    });
    const outerGlassMesh = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS, 96, 96),
      this.outerGlassMat
    );
    outerGlassMesh.renderOrder = 3;
    this.coreGroup.add(outerGlassMesh);

    // 4. Dual-tone Fresnel rim shell + curved glass highlight + subtle thin-film iridescence
    this.fresnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: this.animState.reveal },
        uThemeMix: { value: this.animState.themeMix },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uDarkLime: { value: DARK_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        void main() {
          vLocal = normalize(position);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkCyan;
        uniform vec3 uDarkLime;
        uniform vec3 uLightCyan;
        uniform vec3 uLightLime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocal;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewDir);
          float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
          float fresnelSoft = pow(1.0 - ndotv, 2.35);
          float fresnelSharp = pow(1.0 - ndotv, 5.4);

          float grad = smoothstep(-0.65, 0.72, vLocal.x * 0.65 + vLocal.y * 0.75 + 0.08 * sin(uTime * 0.4 + vLocal.z * 3.0));
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 rimCol = mix(cyan, lime, grad);

          // Studio softbox curved reflections (crisp & restrained so highlights never blow out)
          vec3 L1 = normalize(vec3(-0.52, 0.72, 0.52));
          vec3 H1 = normalize(L1 + V);
          float specKey = pow(max(0.0, dot(N, H1)), 96.0);
          float specBroad = pow(max(0.0, dot(N, H1)), 16.0) * 0.14;

          vec3 L2 = normalize(vec3(0.68, 0.38, 0.45));
          vec3 H2 = normalize(L2 + V);
          float specLime = pow(max(0.0, dot(N, H2)), 42.0);

          vec3 color = rimCol * (fresnelSoft * 0.62 + fresnelSharp * 0.98)
                     + vec3(0.86, 0.96, 1.0) * (specKey * 0.54 + specBroad * mix(0.55, 0.22, uThemeMix))
                     + lime * (specLime * 0.42);

          float alpha = (fresnelSoft * 0.4 + fresnelSharp * 0.66 + specKey * 0.42 + specLime * 0.22)
                      * mix(1.0, 0.55, uThemeMix) * uReveal;
          gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
        }
      `,
    });
    const fresnelShell = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS * 1.012, 96, 96),
      this.fresnelMat
    );
    fresnelShell.renderOrder = 4;
    this.coreGroup.add(fresnelShell);

    // 5. Delicate precision lens engraving arcs (ultra-subtle partial fades)
    const arcSpecs = [
      { rx: Math.PI / 2 - 0.18, ry: 0.25, r: CORE_RADIUS * 0.985, tube: 0.0042, opacity: 0.24 },
      { rx: 0.32, ry: -0.68, r: CORE_RADIUS * 0.972, tube: 0.0032, opacity: 0.16 },
    ];
    arcSpecs.forEach((cfg, idx) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: additive,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: cfg.opacity },
          uPhase: { value: idx * 1.8 },
          uReveal: { value: this.animState.reveal },
          uThemeMix: { value: this.animState.themeMix },
          uDarkCyan: { value: DARK_CYAN.clone() },
          uDarkLime: { value: DARK_LIME.clone() },
          uLightCyan: { value: LIGHT_CYAN.clone() },
          uLightLime: { value: LIGHT_LIME.clone() },
        },
        vertexShader: /* glsl */ `
          varying float vU;
          void main() {
            vU = uv.x;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform float uPhase;
          uniform float uReveal;
          uniform float uThemeMix;
          uniform vec3 uDarkCyan;
          uniform vec3 uDarkLime;
          uniform vec3 uLightCyan;
          uniform vec3 uLightLime;
          varying float vU;
          void main() {
            float fade = pow(0.5 + 0.5 * sin(vU * 6.2831853 + uPhase + uTime * 0.18), 1.6);
            vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
            vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
            vec3 col = mix(cyan, lime, 0.5 + 0.5 * cos(vU * 6.2831853 + uPhase));
            gl_FragColor = vec4(col, fade * uOpacity * uReveal);
          }
        `,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 6, 128), mat);
      mesh.rotation.set(cfg.rx, cfg.ry, 0);
      this.engravingGroup.add(mesh);
      this.engravingMats.push(mat);
    });
  }

  private buildInternalWaveforms(initialTheme: ThemeMode): void {
    const isDark = initialTheme === 'dark';
    const waveBlending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

    // 7 sculptural, cohesive 3D intertwined harmonic ribbons flowing cleanly inside the glass core
    const specs: {
      radius: number;
      tube: number;
      freqA: number;
      freqB: number;
      ampY: number;
      ampZ: number;
      phase: number;
      tiltX: number;
      tiltY: number;
      tiltZ: number;
      toneShift: number;
      opacity: number;
      fullLoop?: boolean;
      counterGroup?: boolean;
    }[] = [
      // Cohesive horizontal/diagonal vocal ribbon family (parallel harmonic flow, cyan <-> lime)
      { radius: 1.32, tube: 0.022, freqA: 1.25, freqB: 2.0, ampY: 0.36, ampZ: 0.24, phase: 0.0, tiltX: 0.14, tiltY: 0.08, tiltZ: 0.18, toneShift: 0.04, opacity: 0.84 },
      { radius: 1.3, tube: 0.017, freqA: 1.25, freqB: 2.0, ampY: 0.44, ampZ: 0.34, phase: 0.9, tiltX: 0.1, tiltY: 0.14, tiltZ: 0.12, toneShift: 0.58, opacity: 0.78 },
      { radius: 1.26, tube: 0.014, freqA: 1.5, freqB: 2.5, ampY: 0.32, ampZ: 0.42, phase: 2.2, tiltX: -0.18, tiltY: 0.24, tiltZ: -0.14, toneShift: 0.26, opacity: 0.74 },
      // Graceful secondary crossing filament ribbons (subtle counter-rotation)
      { radius: 1.22, tube: 0.011, freqA: 1.5, freqB: 2.2, ampY: 0.46, ampZ: 0.32, phase: 3.4, tiltX: -0.32, tiltY: -0.18, tiltZ: 0.38, toneShift: 0.84, opacity: 0.62, counterGroup: true },
      { radius: 1.18, tube: 0.01, freqA: 1.2, freqB: 2.0, ampY: 0.38, ampZ: 0.36, phase: 4.8, tiltX: 0.38, tiltY: 0.32, tiltZ: -0.26, toneShift: 0.14, opacity: 0.58, counterGroup: true },
      // Two wide, airy internal resonance loops framing the core volume
      { radius: 1.14, tube: 0.012, freqA: 2.0, freqB: 1.0, ampY: 0.34, ampZ: 0.18, phase: 0.6, tiltX: 0.68, tiltY: 0.22, tiltZ: -0.16, toneShift: 0.18, opacity: 0.58, fullLoop: true },
      { radius: 1.06, tube: 0.011, freqA: 2.0, freqB: 2.0, ampY: 0.28, ampZ: 0.2, phase: 2.4, tiltX: -0.58, tiltY: 0.42, tiltZ: 0.34, toneShift: 0.74, opacity: 0.56, fullLoop: true, counterGroup: true },
    ];

    const sparkPositions: number[] = [];
    const sparkSeeds: number[] = [];

    specs.forEach((cfg, idx) => {
      const curve = buildWaveformCurve(cfg);
      const geo = new THREE.TubeGeometry(curve, cfg.fullLoop ? 180 : 128, cfg.tube, 8, Boolean(cfg.fullLoop));

      // Seed glowing micro-nodes directly along the wave spines
      const sampleCount = 7;
      for (let s = 1; s < sampleCount; s++) {
        const pt = curve.getPoint(s / sampleCount);
        sparkPositions.push(pt.x, pt.y, pt.z);
        sparkSeeds.push(idx * 0.73 + s * 1.17);
      }

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: waveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: cfg.phase },
          uToneShift: { value: cfg.toneShift },
          uBaseOpacity: { value: cfg.opacity },
          uIsLoop: { value: cfg.fullLoop ? 1.0 : 0.0 },
          uReveal: { value: this.animState.reveal },
          uThemeMix: { value: this.animState.themeMix },
          uDarkLime: { value: DARK_LIME.clone() },
          uDarkCyan: { value: DARK_CYAN.clone() },
          uLightLime: { value: LIGHT_LIME.clone() },
          uLightCyan: { value: LIGHT_CYAN.clone() },
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          uniform float uIsLoop;
          varying float vU;
          varying float vPulse;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vU = uv.x;
            float env = mix(sin(clamp(uv.x, 0.0, 1.0) * 3.14159265), 1.0, uIsLoop);
            vec3 p = position;
            float wave = sin(uv.x * 12.56637 + uTime * 1.15 + uPhase) * 0.055
                       + cos(uv.x * 6.28318 - uTime * 0.8 + uPhase * 1.3) * 0.035;
            p.y += wave * env;
            p.z += sin(uv.x * 9.42477 - uTime * 0.95 + uPhase * 0.9) * 0.045 * env;
            // Clamp cleanly inside glass interior
            float r = length(p);
            if (r > 1.36) p *= 1.36 / r;
            vPulse = 0.5 + 0.5 * sin(uv.x * 6.28318 - uTime * 1.45 + uPhase * 2.0);
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uToneShift;
          uniform float uBaseOpacity;
          uniform float uIsLoop;
          uniform float uReveal;
          uniform float uThemeMix;
          uniform vec3 uDarkLime;
          uniform vec3 uDarkCyan;
          uniform vec3 uLightLime;
          uniform vec3 uLightCyan;
          varying float vU;
          varying float vPulse;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
            vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
            float grad = clamp(0.5 + 0.5 * sin(vU * 6.28318 + uToneShift * 6.28318 + uTime * 0.28), 0.0, 1.0);
            vec3 col = mix(cyan, lime, grad);
            float coreLift = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.7);
            float endFade = mix(smoothstep(0.0, 0.14, vU) * smoothstep(1.0, 0.86, vU), 1.0, uIsLoop);
            float signal = 0.72 + 0.58 * pow(vPulse, 2.2);
            vec3 finalCol = col * signal * mix(0.84 + coreLift * 0.24, 0.88, uThemeMix);
            float alpha = uBaseOpacity * endFade * (0.42 + 0.48 * coreLift) * mix(0.92, 0.85, uThemeMix) * uReveal;
            gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 1.0));
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      if (cfg.counterGroup) {
        this.counterWaveGroup.add(mesh);
      } else {
        this.waveGroup.add(mesh);
      }
      this.waveMats.push(mat);
    });

    // Subtle internal luminous node sparks along waveform spines
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sparkPositions, 3));
    sparkGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(sparkSeeds, 1));
    this.coreSparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: waveBlending,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: this.animState.reveal },
        uThemeMix: { value: this.animState.themeMix },
        uDarkLime: { value: DARK_LIME.clone() },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vTwinkle;
        varying float vTone;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 1.1 + aSeed) * 0.04;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vTwinkle = 0.45 + 0.55 * sin(uTime * 1.85 + aSeed * 2.1);
          vTone = fract(aSeed * 0.37);
          gl_PointSize = (16.0 + vTwinkle * 12.0) * (1.0 / max(1.0, -mv.z * 0.38));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkLime;
        uniform vec3 uDarkCyan;
        uniform vec3 uLightLime;
        uniform vec3 uLightCyan;
        varying float vTwinkle;
        varying float vTone;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 col = mix(cyan, lime, step(0.48, vTone));
          gl_FragColor = vec4(col * 1.25, glow * glow * vTwinkle * 0.85 * uReveal);
        }
      `,
    });
    const sparks = new THREE.Points(sparkGeo, this.coreSparkMat);
    this.waveGroup.add(sparks);
  }

  private buildAmbientParticles(initialTheme: ThemeMode): void {
    const isDark = initialTheme === 'dark';
    const count = 210;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const tones = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Spherical shell halo of restrained ambient dust around the core
      const r = 2.0 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta) * 1.18;
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.82;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * 0.85;
      scales[i] = 0.45 + Math.random() * 1.35;
      tones[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: this.animState.reveal },
        uThemeMix: { value: this.animState.themeMix },
        uDarkLime: { value: DARK_LIME.clone() },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
      },
      vertexShader: /* glsl */ `
        attribute float aScale;
        attribute float aTone;
        uniform float uTime;
        varying float vAlpha;
        varying float vTone;
        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.34 + position.x * 0.65) * 0.14;
          pos.x += cos(uTime * 0.28 + position.y * 0.55) * 0.12;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aScale * (22.0 / max(1.0, -mv.z));
          vAlpha = smoothstep(-14.0, -4.5, mv.z) * (0.28 + 0.18 * sin(uTime * 0.8 + aTone * 10.0));
          vTone = aTone;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkLime;
        uniform vec3 uDarkCyan;
        uniform vec3 uLightLime;
        uniform vec3 uLightCyan;
        varying float vAlpha;
        varying float vTone;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float bokeh = smoothstep(0.5, 0.08, d);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 col = mix(cyan, lime, smoothstep(0.35, 0.72, vTone));
          if (vTone > 0.84) col = mix(col, vec3(0.92, 0.96, 1.0), 0.55);
          gl_FragColor = vec4(col, bokeh * vAlpha * mix(1.0, 0.45, uThemeMix) * uReveal);
        }
      `,
    });

    const points = new THREE.Points(geo, this.particleMat);
    points.frustumCulled = false;
    this.parallaxGroup.add(points);
  }

  private setupGsapTimelines(): void {
    if (this.reducedMotion) return;

    // 1. Coordinated entrance sequence
    this.introTl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    this.introTl.fromTo(
      this.coreGroup.scale,
      { x: 0.84, y: 0.84, z: 0.84 },
      { x: 1, y: 1, z: 1, duration: 1.05 }
    );
    this.introTl.to(
      this.animState,
      { reveal: 1.0, duration: 1.15, ease: 'power2.out' },
      0
    );

    // 2. Continuous GSAP-driven orbital & core rotations
    this.gsapTweens.push(
      gsap.to(this.animState, {
        coreRotY: Math.PI * 2,
        duration: 46,
        repeat: -1,
        ease: 'none',
      }),
      gsap.to(this.animState, {
        waveRotZ: Math.PI * 2,
        duration: 62,
        repeat: -1,
        ease: 'none',
      }),
      gsap.to(this.animState, {
        counterRotY: -Math.PI * 2,
        duration: 54,
        repeat: -1,
        ease: 'none',
      }),
      gsap.to(this.animState, {
        engraveRotY: Math.PI * 2,
        duration: 84,
        repeat: -1,
        ease: 'none',
      })
    );
  }

  public setTheme(theme: ThemeMode): void {
    this.currentTheme = theme;
    const isDark = theme === 'dark';
    const targetMix = isDark ? 0 : 1;
    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

    this.applyCanvasBlendMode(theme);
    this.outerGlassMat.color.set(isDark ? '#0a151c' : '#eaf6fa');
    this.outerGlassMat.metalness = isDark ? 0.06 : 0.02;
    this.outerGlassMat.roughness = isDark ? 0.07 : 0.1;
    this.outerGlassMat.envMapIntensity = isDark ? 1.3 : 0.65;
    this.outerGlassMat.opacity = isDark ? 0.2 : 0.18;
    this.outerGlassMat.needsUpdate = true;

    [
      this.fresnelMat,
      this.innerHazeMat,
      this.volumetricGlowMat,
      this.coreSparkMat,
      this.particleMat,
      ...this.waveMats,
      ...this.engravingMats,
    ].forEach((m) => {
      m.blending = blending;
      m.needsUpdate = true;
    });

    this.networkNodes.setTheme(isDark);

    gsap.to(this.animState, {
      themeMix: targetMix,
      duration: 0.55,
      ease: 'power2.out',
    });
  }

  public setMotionPreset(preset: MotionSpeedMode): void {
    if (this.reducedMotion) return;
    const scale = PRESET_SPEED_MAP[preset];
    gsap.to(this.animState, {
      speedScale: scale,
      duration: 0.55,
      ease: 'power2.out',
    });
    this.gsapTweens.forEach((tw) => tw.timeScale(scale));
  }

  public focusConfig(configId: WorkstationConfigId): void {
    const offsets: Record<WorkstationConfigId, { z: number; y: number }> = {
      studio: { z: 0, y: 0 },
      display: { z: -0.95, y: 0.2 },
      audio: { z: -0.6, y: -0.25 },
      workbench: { z: 0.55, y: 0.28 },
    };
    const next = offsets[configId];
    gsap.to(this.animState, {
      camZOffset: next.z,
      camYOffset: next.y,
      duration: 0.85,
      ease: 'power3.out',
    });
  }

  private stepFrame(dt: number): void {
    this.elapsed += dt * this.animState.speedScale;
    const t = this.elapsed;
    const mix = this.animState.themeMix;
    const reveal = this.animState.reveal;

    // Mouse parallax smoothing (gentle and restrained)
    const damp = 1 - Math.exp(-Math.max(0.016, dt) * 3.8);
    this.pointerSmoothX = THREE.MathUtils.lerp(this.pointerSmoothX, this.pointerTargetX, damp);
    this.pointerSmoothY = THREE.MathUtils.lerp(this.pointerSmoothY, this.pointerTargetY, damp);

    this.parallaxGroup.rotation.y = this.pointerSmoothX * 0.22;
    this.parallaxGroup.rotation.x = -this.pointerSmoothY * 0.14;

    // Core structure gentle GSAP rotations
    this.waveGroup.rotation.y = this.animState.coreRotY;
    this.waveGroup.rotation.z = this.animState.waveRotZ * 0.25;
    this.counterWaveGroup.rotation.y = this.animState.counterRotY;
    this.counterWaveGroup.rotation.x = Math.sin(t * 0.28) * 0.16;
    this.engravingGroup.rotation.y = this.animState.engraveRotY;
    this.engravingGroup.rotation.x = Math.cos(t * 0.19) * 0.12;

    // Gentle organic float on the whole glass core
    this.coreGroup.position.y = Math.sin(t * 0.62) * 0.06;

    // Keep volumetric glow facing the active camera
    this.volumetricGlowMesh.quaternion.copy(this.camera.quaternion);
    this.volumetricGlowMat.uniforms.uTime.value = t;
    this.volumetricGlowMat.uniforms.uReveal.value = reveal;
    this.volumetricGlowMat.uniforms.uThemeMix.value = mix;

    this.fresnelMat.uniforms.uTime.value = t;
    this.fresnelMat.uniforms.uReveal.value = reveal;
    this.fresnelMat.uniforms.uThemeMix.value = mix;

    this.innerHazeMat.uniforms.uReveal.value = reveal;
    this.innerHazeMat.uniforms.uThemeMix.value = mix;

    this.coreSparkMat.uniforms.uTime.value = t;
    this.coreSparkMat.uniforms.uReveal.value = reveal;
    this.coreSparkMat.uniforms.uThemeMix.value = mix;

    this.particleMat.uniforms.uTime.value = t;
    this.particleMat.uniforms.uReveal.value = reveal;
    this.particleMat.uniforms.uThemeMix.value = mix;

    for (let i = 0; i < this.waveMats.length; i++) {
      this.waveMats[i].uniforms.uTime.value = t;
      this.waveMats[i].uniforms.uReveal.value = reveal;
      this.waveMats[i].uniforms.uThemeMix.value = mix;
    }

    for (let i = 0; i < this.engravingMats.length; i++) {
      this.engravingMats[i].uniforms.uTime.value = t;
      this.engravingMats[i].uniforms.uReveal.value = reveal;
      this.engravingMats[i].uniforms.uThemeMix.value = mix;
    }

    // Update orbital network (zero allocations)
    this.networkNodes.update(t, mix, reveal, this.camera.quaternion);

    // Subtle scroll depth response when user is not dragging
    if (!this.isUserInteracting) {
      const snap = sceneStore.getState();
      const targetY = 0.18 + this.animState.camYOffset - snap.scrollProgress * 0.25;
      const targetZ = this.baseCamZ + this.animState.camZOffset + (this.variant === 'backdrop' ? snap.scrollProgress * -0.5 : 0);
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, damp);
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, damp);
    }

    this.controls.update();

    if (this.currentTheme === 'dark' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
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

    this.introTl?.kill();
    this.gsapTweens.forEach((tw) => tw.kill());
    this.gsapTweens.length = 0;
    gsap.killTweensOf(this.animState);
    gsap.killTweensOf(this.coreGroup.scale);

    this.resizeObserver?.disconnect();
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.controls.dispose();
    this.networkNodes.dispose();
    this.composer?.dispose();
    this.envMap.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
        else materials.add(obj.material);
      } else if (obj instanceof THREE.Sprite) {
        materials.add(obj.material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());

    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
