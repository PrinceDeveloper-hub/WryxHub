import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { sceneStore } from '../core/sceneStore';
import type { MotionSpeedMode, ThemeMode, WorkstationConfigId } from '../core/types';

export interface VoiceCoreSceneOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  initialPreset: MotionSpeedMode;
  reducedMotion?: boolean;
  onContextLost?: () => void;
}

interface SquadNodeItem {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  pulseRing: THREE.Mesh;
  pulseRingMat: THREE.MeshBasicMaterial;
  orbitRadius: number;
  orbitTiltX: number;
  orbitTiltZ: number;
  speed: number;
  phase: number;
}

interface ArcItem {
  curve: THREE.CatmullRomCurve3;
  tube: THREE.Mesh;
  fromIdx: number;
  toIdx: number;
}

class RingCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly radius: number) {
    super();
  }
  getPoint(t: number): THREE.Vector3 {
    const a = t * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * this.radius, Math.sin(a) * this.radius, 0);
  }
}

const PRESET_SPEED_MAP: Record<MotionSpeedMode, number> = {
  calm: 0.35,
  normal: 1.0,
  brisk: 1.8,
};

const DARK_LIME = new THREE.Color('#A3E635');
const LIGHT_LIME = new THREE.Color('#4D7C0F');
const DARK_CYAN = new THREE.Color('#38BDF8');
const LIGHT_BLUE = new THREE.Color('#0284C7');

const CAMERA_Z = 10.5;
const CAMERA_FOV = 45;
const MAX_ORBIT_EXTENT = 4.05; // scaled outer node-ring radius in world units

/**
 * Edge-to-edge, transparent, studio-lit Three.js Voice & Soundwave Core:
 * - Renderer matches window.innerWidth x window.innerHeight, clear alpha 0, no background plane
 * - Dual-layer glass orb: latitude/longitude cage (opacity 0.12) inside a Fresnel rim shell (1.55)
 * - Soft radial-shader core glow + 3 smooth harmonic waveform rings (5 thin strands each, 256 segs)
 * - 6 glassmorphic squad nodes (glass bubble + core dot + pulse ring) + fading shader arcs
 * - Full-frustum ambient filaments and bokeh particles (x -12..12, y -7..7, z -6..2)
 */
export class VoiceCoreScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private voiceCoreGroup: THREE.Group;
  private coreGroup: THREE.Group;
  private fresnelMat!: THREE.ShaderMaterial;
  private glassMats: THREE.ShaderMaterial[] = [];
  private cageGroup!: THREE.Group;
  private cageMat!: THREE.MeshBasicMaterial;
  private glowMesh!: THREE.Mesh;
  private glowMat!: THREE.ShaderMaterial;
  private waveRings: THREE.Group[] = [];
  private waveMaterials: THREE.ShaderMaterial[] = [];

  private squadNodes: SquadNodeItem[] = [];
  private arcs: ArcItem[] = [];
  private arcMat!: THREE.ShaderMaterial;
  private packetInstanced!: THREE.InstancedMesh;
  private packetMat!: THREE.MeshBasicMaterial;
  private particleMat!: THREE.ShaderMaterial;
  private filamentMats: THREE.LineBasicMaterial[] = [];

  private rafId: number | null = null;
  private timer = new THREE.Timer();
  private elapsed = 0;
  private isDisposed = false;
  private isUserInteracting = false;
  private readonly reducedMotion: boolean;

  private animState = {
    themeMix: 0, // 0 = dark, 1 = light
    speedScale: 1.0,
    camZOffset: 0,
    camYOffset: 0,
  };

  private limeCol = new THREE.Color();
  private cyanCol = new THREE.Color();

  private perfFrames = 0;
  private perfLast = performance.now();

  private onWindowResize = (): void => {
    if (this.isDisposed) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.applyResponsiveTransform(width, height);
  };

  constructor(options: VoiceCoreSceneOptions) {
    this.container = options.container;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.animState.themeMix = options.initialTheme === 'light' ? 1 : 0;
    this.animState.speedScale = this.reducedMotion ? 0 : PRESET_SPEED_MAP[options.initialPreset];

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = null;

    this.camera = new THREE.PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 140);
    this.camera.position.set(0, 0, CAMERA_Z);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.cssText =
      'position:fixed;top:0;left:0;width:100vw;height:100vh;max-width:none;display:block;';
    this.container.style.overflow = 'visible';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      options.onContextLost?.();
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 16;
    this.controls.target.set(0, 0, 0);
    this.controls.addEventListener('start', () => {
      this.isUserInteracting = true;
    });
    this.controls.addEventListener('end', () => {
      this.isUserInteracting = false;
    });

    this.voiceCoreGroup = new THREE.Group();
    this.coreGroup = new THREE.Group();
    this.voiceCoreGroup.add(this.coreGroup);
    this.applyResponsiveTransform(width, height);
    this.scene.add(this.voiceCoreGroup);

    this.setupLighting();
    this.buildVoiceCore(options.initialTheme);
    this.buildSquadNodesAndArcs();
    this.buildAmbientFilaments();
    this.buildParticles();

    if (!this.reducedMotion) {
      gsap.fromTo(
        this.voiceCoreGroup.scale,
        { x: 0.45, y: 0.45, z: 0.45 },
        { x: 1.35, y: 1.35, z: 1.35, duration: 1.15, ease: 'power3.out' }
      );
    }

    window.addEventListener('resize', this.onWindowResize, { passive: true });
    this.animate();
  }

  private applyResponsiveTransform(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    if (width >= 1024) {
      const halfWidth =
        CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * aspect;
      // Keep the full orbital mesh inside the right side on any desktop aspect ratio.
      const x = Math.max(0, Math.min(2.3, halfWidth - MAX_ORBIT_EXTENT - 0.3));
      this.voiceCoreGroup.position.set(x, -0.1, 0);
      this.voiceCoreGroup.scale.setScalar(1.35);
    } else {
      this.voiceCoreGroup.position.set(0, -1.2, -1);
      this.voiceCoreGroup.scale.setScalar(1.35);
    }
  }

  private setupLighting(): void {
    const ambient = new THREE.AmbientLight(0xffffff, 1.4);
    this.scene.add(ambient);

    const limePoint = new THREE.PointLight('#A3E635', 3.0, 25);
    limePoint.position.set(4, 3, 5);
    this.scene.add(limePoint);

    const cyanPoint = new THREE.PointLight('#38BDF8', 3.0, 25);
    cyanPoint.position.set(-2, -3, 4);
    this.scene.add(cyanPoint);
  }

  private waveBlendingFor(initialTheme: ThemeMode): THREE.Blending {
    // Additive glow in dark mode; normal blending keeps the darker ink colors visible on light mode.
    return initialTheme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
  }

  private buildVoiceCore(initialTheme: ThemeMode): void {
    const dark = initialTheme === 'dark';
    const glassBlending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;

    // 1. Outer glass shell with crisp Fresnel rim-light.
    this.fresnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: glassBlending,
      uniforms: {
        uThemeMix: { value: this.animState.themeMix },
        uDarkRim: { value: DARK_CYAN.clone() },
        uLightRim: { value: LIGHT_BLUE.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uThemeMix;
        uniform vec3 uDarkRim;
        uniform vec3 uLightRim;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 3.0);
          vec3 col = mix(uDarkRim, uLightRim, uThemeMix);
          float alpha = fresnel * mix(0.72, 0.6, uThemeMix);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const shellMesh = new THREE.Mesh(new THREE.SphereGeometry(1.55, 64, 64), this.fresnelMat);
    this.coreGroup.add(shellMesh);
    this.glassMats.push(this.fresnelMat);

    // 2. Inner geodesic latitude/longitude cage (ultra-thin lines, opacity 0.12).
    this.cageGroup = new THREE.Group();
    this.cageMat = new THREE.MeshBasicMaterial({
      color: DARK_CYAN.clone(),
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const cageRadius = 0.5;
    const cageTube = 0.0032;
    for (let i = 0; i < 6; i++) {
      const meridian = new THREE.Mesh(
        new THREE.TorusGeometry(cageRadius, cageTube, 6, 96),
        this.cageMat
      );
      meridian.rotation.y = (i / 6) * Math.PI;
      this.cageGroup.add(meridian);
    }
    const latYs = [-0.34, -0.17, 0, 0.17, 0.34];
    latYs.forEach((y) => {
      const ringRadius = Math.sqrt(Math.max(0.01, cageRadius * cageRadius - y * y));
      const parallel = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadius, cageTube, 6, 96),
        this.cageMat
      );
      parallel.rotation.x = Math.PI / 2;
      parallel.position.y = y;
      this.cageGroup.add(parallel);
    });
    this.coreGroup.add(this.cageGroup);

    // 3. Soft radial-shader core glow (billboarded plane).
    this.glowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: glassBlending,
      uniforms: {
        uThemeMix: { value: this.animState.themeMix },
        uOpacity: { value: dark ? 0.9 : 0.36 },
        uDarkA: { value: DARK_LIME.clone() },
        uDarkB: { value: DARK_CYAN.clone() },
        uLightA: { value: LIGHT_LIME.clone() },
        uLightB: { value: LIGHT_BLUE.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uThemeMix;
        uniform float uOpacity;
        uniform vec3 uDarkA;
        uniform vec3 uDarkB;
        uniform vec3 uLightA;
        uniform vec3 uLightB;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float glow = pow(max(0.0, 1.0 - d), 2.4);
          vec3 ca = mix(uDarkA, uLightA, uThemeMix);
          vec3 cb = mix(uDarkB, uLightB, uThemeMix);
          vec3 col = mix(ca, cb, smoothstep(0.0, 0.85, d));
          gl_FragColor = vec4(col, glow * uOpacity);
        }
      `,
    });
    this.glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), this.glowMat);
    this.coreGroup.add(this.glowMesh);

    // 4. Three smooth harmonic waveform rings (5 layered thin strands, 256 segments each).
    const ringSpecs = [
      { radius: 0.95, amp: 0.08, rot: [0.45, 0.2, 0] as const, phase: 0.0 },
      { radius: 1.1, amp: 0.11, rot: [-0.65, 0.8, 0.35] as const, phase: 2.1 },
      { radius: 1.25, amp: 0.14, rot: [1.15, -0.45, 0.7] as const, phase: 4.2 },
    ];
    const strandOffsets = [-0.05, -0.025, 0, 0.025, 0.05];
    const waveBlending = this.waveBlendingFor(initialTheme);

    ringSpecs.forEach((cfg) => {
      const ringGroup = new THREE.Group();
      ringGroup.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);

      strandOffsets.forEach((offset, strandIdx) => {
        const tubeRadius = 0.008 + (strandIdx % 3) * 0.003; // 0.008 -> 0.014
        const geo = new THREE.TubeGeometry(
          new RingCurve(cfg.radius + offset),
          256,
          tubeRadius,
          6,
          true
        );
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: waveBlending,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: cfg.phase + strandIdx * 0.55 },
            uAmp: { value: cfg.amp * (1 - Math.abs(strandIdx - 2) * 0.08) },
            uThemeMix: { value: this.animState.themeMix },
            uDarkA: { value: DARK_LIME.clone() },
            uDarkB: { value: DARK_CYAN.clone() },
            uLightA: { value: LIGHT_LIME.clone() },
            uLightB: { value: LIGHT_BLUE.clone() },
          },
          vertexShader: /* glsl */ `
            uniform float uTime;
            uniform float uPhase;
            uniform float uAmp;
            varying float vWave;
            varying float vAngle;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float angle = atan(position.y, position.x);
              vec2 radialDir = normalize(position.xy + vec2(1e-5));
              float wave = sin(angle * 3.0 + uTime * 1.15 + uPhase) * uAmp
                         + sin(angle * 4.0 - uTime * 0.8 + uPhase * 1.4) * (uAmp * 0.45);
              vWave = wave;
              vAngle = angle;
              vec3 displaced = position + vec3(radialDir * wave, 0.0);
              displaced.z += sin(angle * 3.0 + uTime * 0.9 + uPhase) * (uAmp * 0.5);
              vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mvPos.xyz);
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uPhase;
            uniform float uThemeMix;
            uniform vec3 uDarkA;
            uniform vec3 uDarkB;
            uniform vec3 uLightA;
            uniform vec3 uLightB;
            varying float vWave;
            varying float vAngle;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.6);
              vec3 colA = mix(uDarkA, uLightA, uThemeMix);
              vec3 colB = mix(uDarkB, uLightB, uThemeMix);
              float grad = 0.5 + 0.5 * sin(vAngle * 2.0 + uPhase + uTime * 0.35);
              vec3 col = mix(colA, colB, grad);
              float alpha = (0.32 + fresnel * 0.68) * (0.88 + abs(vWave) * 1.4);
              gl_FragColor = vec4(col * (1.0 + fresnel * 0.6), clamp(alpha, 0.0, 1.0));
            }
          `,
        });
        const strand = new THREE.Mesh(geo, mat);
        ringGroup.add(strand);
        this.waveMaterials.push(mat);
      });

      this.waveRings.push(ringGroup);
      this.coreGroup.add(ringGroup);
    });
  }

  private buildSquadNodesAndArcs(): void {
    const nodeCount = 6;
    const glassGeo = new THREE.SphereGeometry(0.24, 32, 32);
    const coreGeo = new THREE.SphereGeometry(0.075, 24, 24);
    const pulseGeo = new THREE.RingGeometry(0.28, 0.295, 64);
    const darkBlending =
      this.animState.themeMix < 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;

    const makeGlassMat = (darkCol: THREE.Color, lightCol: THREE.Color): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: darkBlending,
        uniforms: {
          uThemeMix: { value: this.animState.themeMix },
          uDarkCol: { value: darkCol.clone() },
          uLightCol: { value: lightCol.clone() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uThemeMix;
          uniform vec3 uDarkCol;
          uniform vec3 uLightCol;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
            vec3 col = mix(uDarkCol, uLightCol, uThemeMix);
            float alpha = fresnel * mix(0.9, 0.78, uThemeMix) + 0.04;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

    const nodeGlassLime = makeGlassMat(DARK_LIME, LIGHT_LIME);
    const nodeGlassCyan = makeGlassMat(DARK_CYAN, LIGHT_BLUE);
    this.glassMats.push(nodeGlassLime, nodeGlassCyan);

    for (let i = 0; i < nodeCount; i++) {
      const group = new THREE.Group();
      const isLime = i % 2 === 0;

      // 1. Translucent outer glass bubble.
      const glass = new THREE.Mesh(glassGeo, isLime ? nodeGlassLime : nodeGlassCyan);

      // 2. Bright inner core dot.
      const coreMat = new THREE.MeshBasicMaterial({
        color: (isLime ? DARK_LIME : DARK_CYAN).clone(),
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);

      // 3. Concentric thin pulse ring (live voice-activity indicator).
      const pulseRingMat = new THREE.MeshBasicMaterial({
        color: (isLime ? DARK_LIME : DARK_CYAN).clone(),
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pulseRing = new THREE.Mesh(pulseGeo, pulseRingMat);

      group.add(glass, coreMesh, pulseRing);
      this.voiceCoreGroup.add(group);

      this.squadNodes.push({
        group,
        coreMesh,
        coreMat,
        pulseRing,
        pulseRingMat,
        orbitRadius: 2.1 + (i / (nodeCount - 1)) * 0.5, // 2.1 -> 2.6
        orbitTiltX: ((i % 3) - 1) * 0.42,
        orbitTiltZ: (((i + 1) % 3) - 1) * 0.35,
        speed: 0.28 + (i % 3) * 0.08,
        phase: (i / nodeCount) * Math.PI * 2,
      });
    }

    // Fading shader arcs (vertex uv.x fades at both ends, opacity 0.35).
    this.arcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.35 },
        uThemeMix: { value: this.animState.themeMix },
        uDarkA: { value: DARK_LIME.clone() },
        uDarkB: { value: DARK_CYAN.clone() },
        uLightA: { value: LIGHT_LIME.clone() },
        uLightB: { value: LIGHT_BLUE.clone() },
      },
      vertexShader: /* glsl */ `
        varying float vU;
        void main() {
          vU = uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uThemeMix;
        uniform vec3 uDarkA;
        uniform vec3 uDarkB;
        uniform vec3 uLightA;
        uniform vec3 uLightB;
        varying float vU;
        void main() {
          float fade = smoothstep(0.0, 0.22, vU) * smoothstep(1.0, 0.78, vU);
          vec3 colA = mix(uDarkA, uLightA, uThemeMix);
          vec3 colB = mix(uDarkB, uLightB, uThemeMix);
          vec3 col = mix(colA, colB, vU);
          gl_FragColor = vec4(col, fade * uOpacity);
        }
      `,
    });

    const pairs: [number, number][] = [
      [0, -1],
      [1, -1],
      [2, -1],
      [3, -1],
      [4, -1],
      [5, -1],
      [0, 1],
      [2, 3],
      [4, 5],
    ];

    pairs.forEach(([fromIdx, toIdx]) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.5, 0.4, 0.2),
        new THREE.Vector3(1, 0, 0),
      ]);
      const geo = new THREE.TubeGeometry(curve, 28, 0.006, 6, false);
      const tube = new THREE.Mesh(geo, this.arcMat);
      tube.frustumCulled = false;
      this.voiceCoreGroup.add(tube);
      this.arcs.push({ curve, tube, fromIdx, toIdx });
    });

    const pktGeo = new THREE.SphereGeometry(0.032, 16, 16);
    this.packetMat = new THREE.MeshBasicMaterial({
      color: DARK_LIME.clone(),
      transparent: true,
      opacity: 0.95,
      blending: darkBlending,
      depthWrite: false,
    });
    this.packetInstanced = new THREE.InstancedMesh(pktGeo, this.packetMat, this.arcs.length * 2);
    this.packetInstanced.frustumCulled = false;
    this.voiceCoreGroup.add(this.packetInstanced);
  }

  private buildAmbientFilaments(): void {
    // Long-range WebRTC-style background filaments spread across the whole frustum.
    const limeMat = new THREE.LineBasicMaterial({
      color: DARK_LIME.clone(),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const cyanMat = new THREE.LineBasicMaterial({
      color: DARK_CYAN.clone(),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.filamentMats = [limeMat, cyanMat];

    for (let i = 0; i < 16; i++) {
      const x0 = -12 + Math.random() * 24;
      const x1 = -12 + Math.random() * 24;
      const points = [
        new THREE.Vector3(x0, -7 + Math.random() * 14, -6 + Math.random() * 8),
        new THREE.Vector3(
          (x0 + x1) / 2 + (Math.random() - 0.5) * 6,
          -7 + Math.random() * 14,
          -6 + Math.random() * 8
        ),
        new THREE.Vector3(x1, -7 + Math.random() * 14, -6 + Math.random() * 8),
      ];
      const curve = new THREE.CatmullRomCurve3(points);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40));
      const line = new THREE.Line(geo, i % 2 === 0 ? cyanMat : limeMat);
      line.frustumCulled = false;
      this.scene.add(line);
    }
  }

  private buildParticles(): void {
    const count = 480;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Full-screen frustum: x -12..12, y -7..7, z -6..2
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = -6 + Math.random() * 8;
      scales[i] = 0.6 + Math.random() * 1.6;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uThemeMix: { value: this.animState.themeMix },
        uColorDark: { value: DARK_LIME.clone() },
        uColorLight: { value: LIGHT_BLUE.clone() },
      },
      vertexShader: /* glsl */ `
        attribute float aScale;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.45 + position.x * 0.5) * 0.22;
          pos.x += cos(uTime * 0.3 + position.y * 0.4) * 0.18;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = aScale * (34.0 / -mv.z);
          vAlpha = smoothstep(-20.0, -5.0, mv.z) * 0.5;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uThemeMix;
        uniform vec3 uColorDark;
        uniform vec3 uColorLight;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float bokeh = smoothstep(0.5, 0.08, d);
          vec3 col = mix(uColorDark, uColorLight, uThemeMix);
          gl_FragColor = vec4(col, bokeh * vAlpha);
        }
      `,
    });

    const points = new THREE.Points(geo, this.particleMat);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  public setTheme(theme: ThemeMode): void {
    const target = theme === 'light' ? 1 : 0;
    const glassBlending = theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
    const waveBlending = this.waveBlendingFor(theme);

    this.glassMats.forEach((mat) => {
      mat.blending = glassBlending;
      mat.needsUpdate = true;
    });
    this.waveMaterials.forEach((mat) => {
      mat.blending = waveBlending;
      mat.needsUpdate = true;
    });
    this.glowMat.blending = glassBlending;
    this.glowMat.needsUpdate = true;
    this.packetMat.blending = glassBlending;
    this.packetMat.needsUpdate = true;

    gsap.to(this.animState, {
      themeMix: target,
      duration: 0.65,
      ease: 'power2.out',
    });
  }

  public setMotionPreset(preset: MotionSpeedMode): void {
    if (this.reducedMotion) return;
    gsap.to(this.animState, {
      speedScale: PRESET_SPEED_MAP[preset],
      duration: 0.6,
      ease: 'power2.out',
    });
  }

  public focusConfig(configId: WorkstationConfigId): void {
    const offsets: Record<WorkstationConfigId, { z: number; y: number }> = {
      studio: { z: 0, y: 0 },
      display: { z: -1.4, y: 0.35 },
      audio: { z: -0.9, y: -0.4 },
      workbench: { z: 0.9, y: 0.45 },
    };
    const next = offsets[configId];
    gsap.to(this.animState, {
      camZOffset: next.z,
      camYOffset: next.y,
      duration: 0.85,
      ease: 'power3.out',
    });
  }

  private animate = (): void => {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.elapsed += dt * this.animState.speedScale;
    const t = this.elapsed;
    const mix = this.animState.themeMix;
    const snap = sceneStore.getState();

    this.limeCol.copy(DARK_LIME).lerp(LIGHT_LIME, mix);
    this.cyanCol.copy(DARK_CYAN).lerp(LIGHT_BLUE, mix);

    // Theme uniforms
    this.glassMats.forEach((mat) => {
      mat.uniforms.uThemeMix.value = mix;
    });

    // Gentle organic breathing on the Voice Core assembly.
    this.coreGroup.scale.setScalar(1 + Math.sin(t * 0.8) * 0.025);

    // Geodesic cage + volumetric core glow (billboarded to camera).
    this.cageMat.color.copy(this.cyanCol);
    this.cageGroup.rotation.y = t * 0.12;
    this.cageGroup.rotation.x = Math.sin(t * 0.2) * 0.12;
    this.glowMesh.quaternion.copy(this.camera.quaternion);
    this.glowMat.uniforms.uThemeMix.value = mix;
    this.glowMat.uniforms.uOpacity.value =
      THREE.MathUtils.lerp(0.9, 0.36, mix) * (0.9 + Math.sin(t * 1.6) * 0.1);

    // Harmonic waveform rings
    this.waveMaterials.forEach((mat) => {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uThemeMix.value = mix;
    });
    this.waveRings.forEach((group, idx) => {
      group.rotation.z += dt * (0.12 + idx * 0.045) * this.animState.speedScale;
    });

    // Fading connection arcs + packets
    this.arcMat.uniforms.uThemeMix.value = mix;
    this.packetMat.color.copy(this.limeCol);

    // Ambient fields
    this.particleMat.uniforms.uTime.value = t;
    this.particleMat.uniforms.uThemeMix.value = mix;
    if (this.filamentMats.length === 2) {
      this.filamentMats[0].color.copy(this.limeCol);
      this.filamentMats[0].opacity = THREE.MathUtils.lerp(0.16, 0.12, mix);
      this.filamentMats[1].color.copy(this.cyanCol);
      this.filamentMats[1].opacity = THREE.MathUtils.lerp(0.16, 0.12, mix);
    }

    // Orbiting 6 glassmorphic squad nodes
    this.squadNodes.forEach((node, idx) => {
      const angle = t * node.speed + node.phase;
      const x = Math.cos(angle) * node.orbitRadius;
      const z = Math.sin(angle) * node.orbitRadius;
      const y = Math.sin(angle + node.orbitTiltX) * 0.72 + Math.cos(angle) * node.orbitTiltZ;
      node.group.position.set(x, y, z);

      node.coreMesh.scale.setScalar(1 + Math.sin(t * 3.0 + idx) * 0.14);

      // Live voice-activity pulse ring expands and fades outward.
      const pulse = (t * 0.75 + idx * 0.55) % 1;
      node.pulseRing.quaternion.copy(this.camera.quaternion);
      node.pulseRing.scale.setScalar(0.92 + pulse * 0.85);
      node.pulseRingMat.opacity = (1 - pulse) * THREE.MathUtils.lerp(0.55, 0.42, mix);

      const nodeCol = idx % 2 === 0 ? this.limeCol : this.cyanCol;
      node.coreMat.color.copy(nodeCol);
      node.pulseRingMat.color.copy(nodeCol);
    });

    // Curved TubeGeometry arcs + glowing InstancedMesh packet spheres
    const dummy = new THREE.Object3D();
    this.arcs.forEach((arc, arcIdx) => {
      const p0 = this.squadNodes[arc.fromIdx].group.position;
      const p2 =
        arc.toIdx === -1 ? new THREE.Vector3(0, 0, 0) : this.squadNodes[arc.toIdx].group.position;
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      mid.y += 0.42;

      arc.curve.points[0].copy(p0);
      arc.curve.points[1].copy(mid);
      arc.curve.points[2].copy(p2);

      const newGeo = new THREE.TubeGeometry(arc.curve, 28, 0.006, 6, false);
      arc.tube.geometry.dispose();
      arc.tube.geometry = newGeo;

      for (let k = 0; k < 2; k++) {
        const u = (t * 0.4 + arcIdx * 0.19 + k * 0.5) % 1;
        const pt = arc.curve.getPoint(u);
        dummy.position.copy(pt);
        dummy.scale.setScalar(0.9 + Math.sin(u * Math.PI) * 0.5);
        dummy.updateMatrix();
        this.packetInstanced.setMatrixAt(arcIdx * 2 + k, dummy.matrix);
      }
    });
    this.packetInstanced.instanceMatrix.needsUpdate = true;

    // Idle damped pointer parallax + Lenis scroll depth when user is not dragging.
    if (!this.isUserInteracting) {
      const damp = 1 - Math.exp(-dt * 3.0);
      const targetX = snap.pointerX * 0.45;
      const targetY =
        snap.pointerY * 0.3 - snap.scrollProgress * 0.5 + this.animState.camYOffset;
      const targetZ = CAMERA_Z - snap.scrollProgress * 1.0 + this.animState.camZOffset;
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, damp);
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, damp);
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, damp);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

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
    window.removeEventListener('resize', this.onWindowResize);
    this.controls.dispose();

    this.scene.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Points ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.Sprite
      ) {
        if ('geometry' in obj) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const material = (obj as THREE.Mesh).material;
        if (Array.isArray(material)) {
          material.forEach((m) => m.dispose());
        } else if (material) {
          material.dispose();
        }
      }
    });

    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
