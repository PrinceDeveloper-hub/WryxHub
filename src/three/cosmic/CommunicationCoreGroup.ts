import * as THREE from 'three';
import { NetworkNodes } from '../scenes/NetworkNodes';

const CORE_RADIUS = 1.48;
const DARK_CYAN = new THREE.Color('#45C9ED');
const DARK_LIME = new THREE.Color('#B5F45C');
const LIGHT_CYAN = new THREE.Color('#0284C7');
const LIGHT_LIME = new THREE.Color('#4D7C0F');
const ICE_WHITE = new THREE.Color('#DCF7FF');

interface WaveSpec {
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
  colorMode: 'cyan' | 'lime' | 'turquoise' | 'white' | 'mix';
  opacity: number;
  baseY?: number;
  baseZ?: number;
  fullLoop?: boolean;
  counter?: boolean;
  halo?: boolean;
}

/**
 * Builds a smooth CatmullRom signal curve:
 * - Open "voice signal" bands oscillate around a diameter (fuller envelope, coherent sine packets)
 * - Full-loop variants wrap organically around the interior of the sphere
 */
function buildWaveCurve(spec: WaveSpec): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const euler = new THREE.Euler(spec.tiltX, spec.tiltY, spec.tiltZ);
  const steps = spec.fullLoop ? 144 : 112;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    let p: THREE.Vector3;

    if (spec.fullLoop) {
      const theta = u * Math.PI * 2;
      const rMod = spec.radius * (0.88 + 0.12 * Math.sin(theta * spec.freqA + spec.phase));
      p = new THREE.Vector3(
        Math.cos(theta) * rMod,
        Math.sin(theta * spec.freqB + spec.phase) * spec.ampY,
        Math.sin(theta) * rMod + Math.cos(theta * spec.freqA - spec.phase) * spec.ampZ
      );
    } else {
      const x = (u * 2 - 1) * spec.radius;
      // Smooth voice-signal envelope (zero-amplitude ends, clean sine packets in the middle)
      const env = Math.pow(Math.sin(u * Math.PI), 0.85);
      const y =
        (Math.sin(u * Math.PI * spec.freqA + spec.phase) * spec.ampY +
          Math.sin(u * Math.PI * spec.freqB - spec.phase * 0.5) * spec.ampY * 0.3) *
        env + (spec.baseY ?? 0);
      const z =
        (Math.cos(u * Math.PI * spec.freqA * 0.85 + spec.phase * 1.1) * spec.ampZ * env) +
        (spec.baseZ ?? 0);
      p = new THREE.Vector3(x, y, z);
    }

    p.applyEuler(euler);
    const len = p.length();
    if (len > CORE_RADIUS * 0.94) {
      p.multiplyScalar((CORE_RADIUS * 0.94) / len);
    }
    pts.push(p);
  }

  return new THREE.CatmullRomCurve3(pts, Boolean(spec.fullLoop), 'catmullrom', 0.35);
}

/**
 * Luminous multilayered glass communication core:
 * - Softly lit interior with cyan (left/lower) and lime (upper/right) Fresnel illumination
 * - Multiple transparent glass layers, controlled specular glints, no black bubble
 * - 10 coherent flowing 3D voice-signal bands + wavy orbit loops with soft additive halos
 * - Balanced surrounding NetworkNodes with thin orbital paths & soundwave arcs
 */
export class CommunicationCoreGroup {
  public readonly root = new THREE.Group();
  public readonly coreGroup = new THREE.Group();
  public readonly waveGroup = new THREE.Group();
  public readonly counterWaveGroup = new THREE.Group();
  public readonly engravingGroup = new THREE.Group();
  public readonly networkNodes: NetworkNodes;

  private darkInteriorMat!: THREE.ShaderMaterial;
  private outerGlassMat!: THREE.MeshPhysicalMaterial;
  private fresnelMat!: THREE.ShaderMaterial;
  private innerGlassMat!: THREE.ShaderMaterial;
  private backGlowMat!: THREE.ShaderMaterial;
  private backGlowMesh!: THREE.Mesh;
  private waveMats: THREE.ShaderMaterial[] = [];
  private engravingMats: THREE.ShaderMaterial[] = [];
  private sparkMat!: THREE.ShaderMaterial;
  private isDark: boolean;

  constructor(initialThemeMix: number) {
    this.isDark = initialThemeMix < 0.5;
    this.root.add(this.coreGroup);
    this.coreGroup.add(this.waveGroup, this.counterWaveGroup, this.engravingGroup);

    this.buildGlassLayers(initialThemeMix);
    this.buildInternalWaveforms(initialThemeMix);

    this.networkNodes = new NetworkNodes(
      CORE_RADIUS,
      {
        darkLime: DARK_LIME,
        lightLime: LIGHT_LIME,
        darkCyan: DARK_CYAN,
        lightCyan: LIGHT_CYAN,
      },
      initialThemeMix
    );
    this.root.add(this.networkNodes.group);
  }

  private buildGlassLayers(themeMix: number): void {
    const additive = this.isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

    // 1. Soft cyan/lime ambient backlight behind the sphere (illuminated-from-within glow)
    this.backGlowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive,
      uniforms: {
        uReveal: { value: 1 },
        uThemeMix: { value: themeMix },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform float uThemeMix;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv - 0.5;
          float d = length(uv) * 2.0;
          float glow = pow(max(0.0, 1.0 - d), 3.0);
          float corner = smoothstep(-0.15, 0.55, uv.x * 0.75 + uv.y * 0.85);
          vec3 core = mix(vec3(0.24, 0.74, 0.92), vec3(0.62, 0.94, 0.42), corner * 0.5);
          vec3 col = mix(vec3(0.18, 0.62, 0.78), core, glow * 0.55);
          float alpha = glow * mix(0.42, 0.07, uThemeMix) * uReveal;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.backGlowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CORE_RADIUS * 3.5, CORE_RADIUS * 3.5),
      this.backGlowMat
    );
    this.backGlowMesh.position.z = -0.35;
    this.coreGroup.add(this.backGlowMesh);

    // 2. Darker transparent smoked-glass interior shell (normal blending so center stays dark & rich!)
    this.darkInteriorMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uReveal: { value: 1 },
        uThemeMix: { value: themeMix },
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
        uniform float uReveal;
        uniform float uThemeMix;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
          // Darker smoked obsidian-navy center, crisper rim density
          vec3 darkCol = mix(vec3(0.045, 0.13, 0.185), vec3(0.025, 0.065, 0.105), ndotv);
          vec3 lightCol = mix(vec3(0.76, 0.88, 0.93), vec3(0.92, 0.96, 0.98), ndotv);
          vec3 col = mix(darkCol, lightCol, uThemeMix);
          float alpha = mix(0.36 - ndotv * 0.10, 0.24 - ndotv * 0.10, uThemeMix) * uReveal;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.65));
        }
      `,
    });
    const darkInterior = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS * 0.985, 72, 72),
      this.darkInteriorMat
    );
    darkInterior.renderOrder = 1;
    this.coreGroup.add(darkInterior);

    // 2b. Inner transparent glass shell: faint cyan/lime Fresnel rim for layered optical depth
    this.innerGlassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: additive,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 1 },
        uThemeMix: { value: themeMix },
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
          float rim = pow(1.0 - ndotv, 3.4);
          float swirl = 0.5 + 0.5 * sin(vLocal.y * 3.2 + vLocal.x * 2.4 + uTime * 0.22);
          float limeMix = smoothstep(0.55, 0.96, swirl) * 0.55;
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          float causticA = pow(0.5 + 0.5 * sin(vLocal.y * 8.0 + vLocal.x * 6.0 + uTime * 0.35), 4.0);
          float causticB = pow(0.5 + 0.5 * sin(vLocal.y * -5.0 + vLocal.z * 7.0 - uTime * 0.28), 4.0);
          float caustic = (causticA + causticB) * rim;
          vec3 col = mix(cyan, lime, limeMix) * (rim * 0.72 + 0.05)
                   + mix(cyan, lime, limeMix) * caustic * 0.14;
          float alpha = (rim * 0.36 + 0.04 + caustic * 0.08) * mix(1.0, 0.5, uThemeMix) * uReveal;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
    });
    const innerGlass = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS * 0.88, 64, 64),
      this.innerGlassMat
    );
    innerGlass.renderOrder = 1;
    this.coreGroup.add(innerGlass);

    // 3. Outer physical clearcoat shell catching studio softbox PMREM reflections
    this.outerGlassMat = new THREE.MeshPhysicalMaterial({
      color: this.isDark ? new THREE.Color('#071219') : new THREE.Color('#e8f4f8'),
      metalness: 0.05,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95,
      ior: 1.48,
      specularIntensity: 1.0,
      envMapIntensity: this.isDark ? 1.35 : 0.65,
      transparent: true,
      opacity: this.isDark ? 0.2 : 0.24,
      depthWrite: false,
    });
    const outerGlass = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS, 88, 88),
      this.outerGlassMat
    );
    outerGlass.renderOrder = 4;
    this.coreGroup.add(outerGlass);

    // 4. Crisp cyan-dominant Fresnel rim shell with subtle lime accent arc (NO green interior fog!)
    this.fresnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 1 },
        uThemeMix: { value: themeMix },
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

          // Luminous glass edge: cyan at left/lower, lime at upper/right
          float rimTight = pow(1.0 - ndotv, 4.0);
          float rimMid = pow(1.0 - ndotv, 2.4) * 0.3;

          float limeArc = smoothstep(-0.08, 0.72, vLocal.x * 0.72 + vLocal.y * 0.68 + 0.06 * sin(uTime * 0.35 + vLocal.z * 2.5));
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 rimCol = mix(cyan, lime, limeArc * 0.9);

          // Crisp subtle studio glass specular reflections
          vec3 L1 = normalize(vec3(-0.54, 0.72, 0.56));
          vec3 H1 = normalize(L1 + V);
          float specPin = pow(max(0.0, dot(N, H1)), 120.0);
          float specArc = pow(max(0.0, dot(N, H1)), 22.0) * 0.14;

          vec3 L2 = normalize(vec3(0.72, 0.36, 0.42));
          vec3 H2 = normalize(L2 + V);
          float specRight = pow(max(0.0, dot(N, H2)), 64.0);

          vec3 col = rimCol * (rimTight * 1.35 + rimMid)
                   + vec3(0.86, 0.96, 1.0) * (specPin * 0.62 + specArc * mix(0.62, 0.22, uThemeMix))
                   + lime * (specRight * 0.45);

          float alpha = (rimTight * 1.0 + rimMid * 0.7 + specPin * 0.46 + specArc * 0.35 + specRight * 0.34)
                      * mix(1.0, 0.58, uThemeMix) * uReveal;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
    });
    const fresnelMesh = new THREE.Mesh(
      new THREE.SphereGeometry(CORE_RADIUS * 1.01, 88, 88),
      this.fresnelMat
    );
    fresnelMesh.renderOrder = 5;
    this.coreGroup.add(fresnelMesh);

    // 5. Delicate inner concentric optical engraving arcs
    const arcs = [
      { rx: Math.PI / 2 - 0.2, ry: 0.28, r: CORE_RADIUS * 0.94, tube: 0.0036, opacity: 0.2 },
      { rx: 0.34, ry: -0.72, r: CORE_RADIUS * 0.92, tube: 0.0028, opacity: 0.14 },
    ];
    arcs.forEach((cfg, idx) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: additive,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: cfg.opacity },
          uPhase: { value: idx * 2.1 },
          uReveal: { value: 1 },
          uThemeMix: { value: themeMix },
          uDarkCyan: { value: DARK_CYAN.clone() },
          uDarkLime: { value: DARK_LIME.clone() },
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
          varying float vU;
          void main() {
            float fade = pow(0.5 + 0.5 * sin(vU * 6.2831853 + uPhase + uTime * 0.18), 1.8);
            vec3 col = mix(uDarkCyan, uDarkLime, 0.28 * (0.5 + 0.5 * cos(vU * 6.2831853)));
            gl_FragColor = vec4(col, fade * uOpacity * mix(1.0, 0.55, uThemeMix) * uReveal);
          }
        `,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 6, 128), mat);
      mesh.rotation.set(cfg.rx, cfg.ry, 0);
      this.engravingGroup.add(mesh);
      this.engravingMats.push(mat);
    });
  }

  private buildInternalWaveforms(themeMix: number): void {
    const waveBlending = this.isDark ? THREE.AdditiveBlending : THREE.NormalBlending;

    // Coherent flowing voice-signal bands: horizontal, diagonal and steep layers + wavy orbit loops
    const specs: WaveSpec[] = [
      // Family 1: horizontal voice-signal channels (stacked baselines, different frequencies)
      { radius: 1.3, tube: 0.015, freqA: 3.0, freqB: 5.0, ampY: 0.15, ampZ: 0.2, phase: 0.0, tiltX: 0.08, tiltY: 0.04, tiltZ: 0.02, colorMode: 'cyan', opacity: 0.9, baseY: -0.3, halo: true },
      { radius: 1.33, tube: 0.02, freqA: 3.4, freqB: 5.6, ampY: 0.22, ampZ: 0.24, phase: 0.6, tiltX: 0.14, tiltY: 0.1, tiltZ: -0.04, colorMode: 'turquoise', opacity: 1.0, baseY: -0.1, halo: true },
      { radius: 1.3, tube: 0.022, freqA: 3.8, freqB: 6.0, ampY: 0.24, ampZ: 0.22, phase: 1.2, tiltX: 0.12, tiltY: 0.08, tiltZ: 0.06, colorMode: 'cyan', opacity: 1.0, baseY: 0.1, halo: true },
      { radius: 1.26, tube: 0.017, freqA: 4.2, freqB: 6.4, ampY: 0.2, ampZ: 0.2, phase: 1.8, tiltX: 0.1, tiltY: 0.06, tiltZ: -0.02, colorMode: 'lime', opacity: 0.92, baseY: 0.3, halo: true },
      { radius: 1.34, tube: 0.009, freqA: 3.4, freqB: 5.6, ampY: 0.26, ampZ: 0.28, phase: 2.4, tiltX: 0.06, tiltY: 0.03, tiltZ: 0.01, colorMode: 'white', opacity: 0.68, baseY: 0.0 },
      // Family 2: diagonal weave (counter-rotating group)
      { radius: 1.27, tube: 0.014, freqA: 3.2, freqB: 5.2, ampY: 0.2, ampZ: 0.24, phase: 2.6, tiltX: 0.24, tiltY: -0.12, tiltZ: 0.74, colorMode: 'turquoise', opacity: 0.85, baseY: -0.22 },
      { radius: 1.3, tube: 0.018, freqA: 3.6, freqB: 5.8, ampY: 0.24, ampZ: 0.22, phase: 3.2, tiltX: 0.26, tiltY: -0.14, tiltZ: 0.74, colorMode: 'cyan', opacity: 0.95, baseY: 0.02, halo: true },
      { radius: 1.24, tube: 0.012, freqA: 2.8, freqB: 4.6, ampY: 0.2, ampZ: 0.2, phase: 3.8, tiltX: 0.22, tiltY: 0.22, tiltZ: 0.7, colorMode: 'lime', opacity: 0.78, baseY: 0.24 },
      // Family 3: steep crossing layers
      { radius: 1.29, tube: 0.015, freqA: 3.0, freqB: 4.8, ampY: 0.25, ampZ: 0.2, phase: 4.4, tiltX: 0.32, tiltY: 0.28, tiltZ: -0.86, colorMode: 'lime', opacity: 0.9, baseY: -0.2, counter: true, halo: true },
      { radius: 1.3, tube: 0.013, freqA: 3.8, freqB: 6.0, ampY: 0.22, ampZ: 0.26, phase: 5.0, tiltX: -0.3, tiltY: -0.16, tiltZ: -0.8, colorMode: 'turquoise', opacity: 0.8, baseY: 0.04, counter: true },
      { radius: 1.23, tube: 0.01, freqA: 4.4, freqB: 6.4, ampY: 0.16, ampZ: 0.18, phase: 5.6, tiltX: -0.4, tiltY: -0.18, tiltZ: -0.74, colorMode: 'white', opacity: 0.6, baseY: 0.24, counter: true },
      // Family 4: wavy orbit loops wrapping the interior for depth
      { radius: 1.16, tube: 0.01, freqA: 2.0, freqB: 1.0, ampY: 0.22, ampZ: 0.16, phase: 2.4, tiltX: -0.58, tiltY: 0.44, tiltZ: 0.34, colorMode: 'mix', opacity: 0.55, fullLoop: true, counter: true },
      { radius: 1.1, tube: 0.009, freqA: 3.0, freqB: 1.0, ampY: 0.18, ampZ: 0.14, phase: 4.0, tiltX: 0.26, tiltY: -0.68, tiltZ: 0.28, colorMode: 'lime', opacity: 0.5, fullLoop: true, counter: true },
      { radius: 1.2, tube: 0.008, freqA: 2.4, freqB: 1.0, ampY: 0.16, ampZ: 0.14, phase: 3.3, tiltX: 0.72, tiltY: 0.2, tiltZ: -0.3, colorMode: 'turquoise', opacity: 0.45, fullLoop: true, counter: true },
    ];

    const sparkPositions: number[] = [];
    const sparkSeeds: number[] = [];

    specs.forEach((cfg, idx) => {
      const curve = buildWaveCurve(cfg);
      const geo = new THREE.TubeGeometry(curve, cfg.fullLoop ? 160 : 120, cfg.tube, 8, Boolean(cfg.fullLoop));
      const haloGeo = cfg.halo
        ? new THREE.TubeGeometry(curve, cfg.fullLoop ? 160 : 120, cfg.tube * 3.4 + 0.012, 6, Boolean(cfg.fullLoop))
        : null;

      for (let s = 1; s < 6; s++) {
        const pt = curve.getPoint(s / 6);
        sparkPositions.push(pt.x, pt.y, pt.z);
        sparkSeeds.push(idx * 0.87 + s * 1.23);
      }

      const modeNum =
        cfg.colorMode === 'cyan'
          ? 0
          : cfg.colorMode === 'lime'
          ? 1
          : cfg.colorMode === 'white'
          ? 2
          : cfg.colorMode === 'turquoise'
          ? 4
          : 3;

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: waveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: cfg.phase },
          uMode: { value: modeNum },
          uBaseOpacity: { value: cfg.opacity },
          uIsLoop: { value: cfg.fullLoop ? 1.0 : 0.0 },
          uReveal: { value: 1 },
          uThemeMix: { value: themeMix },
          uDarkCyan: { value: DARK_CYAN.clone() },
          uDarkLime: { value: DARK_LIME.clone() },
          uIceWhite: { value: ICE_WHITE.clone() },
          uLightCyan: { value: LIGHT_CYAN.clone() },
          uLightLime: { value: LIGHT_LIME.clone() },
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
            // Gentle low-frequency undulation: smooth flowing signal, never jagged
            p.y += sin(uv.x * 6.28318 + uTime * 0.9 + uPhase) * 0.05 * env;
            p.z += cos(uv.x * 6.28318 - uTime * 0.72 + uPhase * 0.9) * 0.038 * env;
            vPulse = 0.5 + 0.5 * sin(uv.x * 6.28318 - uTime * 1.25 + uPhase * 2.0);
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uMode;
          uniform float uBaseOpacity;
          uniform float uIsLoop;
          uniform float uReveal;
          uniform float uThemeMix;
          uniform vec3 uDarkCyan;
          uniform vec3 uDarkLime;
          uniform vec3 uIceWhite;
          uniform vec3 uLightCyan;
          uniform vec3 uLightLime;
          varying float vU;
          varying float vPulse;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
            vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
            vec3 white = mix(uIceWhite, vec3(0.08, 0.16, 0.24), uThemeMix);
            vec3 turq = mix(vec3(0.20, 0.86, 0.80), vec3(0.05, 0.52, 0.48), uThemeMix);
            vec3 col;
            if (uMode < 0.5) col = mix(cyan, white, 0.2 * vPulse);
            else if (uMode < 1.5) col = mix(lime, cyan, 0.22);
            else if (uMode < 2.5) col = mix(white, cyan, 0.45);
            else if (uMode < 3.5) col = mix(cyan, lime, smoothstep(0.25, 0.82, 0.5 + 0.5 * sin(vU * 6.28318 + uTime * 0.28)));
            else col = mix(turq, white, 0.18 * vPulse);

            float endFade = mix(smoothstep(0.0, 0.1, vU) * smoothstep(1.0, 0.9, vU), 1.0, uIsLoop);
            float coreLift = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);
            float energy = 0.88 + 0.55 * pow(vPulse, 2.0);
            float flowPulse = 0.66 + 0.5 * pow(vPulse, 2.4);
            float alpha = uBaseOpacity * endFade * (0.62 + 0.38 * coreLift) * flowPulse * mix(1.0, 0.86, uThemeMix) * uReveal;
            gl_FragColor = vec4(col * energy, clamp(alpha, 0.0, 1.0));
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2.1;
      const targetGroup = cfg.counter ? this.counterWaveGroup : this.waveGroup;
      targetGroup.add(mesh);
      this.waveMats.push(mat);

      // Soft additive halo tube sharing the same curve & vertex deformation for gentle bloom
      if (haloGeo) {
        const haloMat = mat.clone();
        haloMat.uniforms = THREE.UniformsUtils.clone(mat.uniforms);
        haloMat.uniforms.uBaseOpacity.value = cfg.opacity * 0.22;
        const haloMesh = new THREE.Mesh(haloGeo, haloMat);
        haloMesh.renderOrder = 1.9;
        targetGroup.add(haloMesh);
        this.waveMats.push(haloMat);
      }
    });

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sparkPositions, 3));
    sparkGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(sparkSeeds, 1));
    this.sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: waveBlending,
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 1 },
        uThemeMix: { value: themeMix },
        uDarkCyan: { value: DARK_CYAN.clone() },
        uDarkLime: { value: DARK_LIME.clone() },
        uLightCyan: { value: LIGHT_CYAN.clone() },
        uLightLime: { value: LIGHT_LIME.clone() },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vTwinkle;
        varying float vTone;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 1.05 + aSeed) * 0.035;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vTwinkle = 0.45 + 0.55 * sin(uTime * 1.7 + aSeed * 2.1);
          vTone = fract(aSeed * 0.37);
          gl_PointSize = (10.0 + vTwinkle * 8.0) * (9.0 / max(4.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uReveal;
        uniform float uThemeMix;
        uniform vec3 uDarkCyan;
        uniform vec3 uDarkLime;
        uniform vec3 uLightCyan;
        uniform vec3 uLightLime;
        varying float vTwinkle;
        varying float vTone;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          vec3 cyan = mix(uDarkCyan, uLightCyan, uThemeMix);
          vec3 lime = mix(uDarkLime, uLightLime, uThemeMix);
          vec3 col = mix(cyan, lime, step(0.68, vTone));
          gl_FragColor = vec4(col * 1.15, glow * glow * vTwinkle * 0.85 * uReveal);
        }
      `,
    });
    const sparks = new THREE.Points(sparkGeo, this.sparkMat);
    sparks.renderOrder = 3;
    this.waveGroup.add(sparks);
  }

  public setTheme(isDark: boolean): void {
    this.isDark = isDark;
    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.outerGlassMat.color.set(isDark ? '#071219' : '#e8f4f8');
    this.outerGlassMat.envMapIntensity = isDark ? 1.35 : 0.65;
    this.outerGlassMat.opacity = isDark ? 0.2 : 0.24;
    this.outerGlassMat.needsUpdate = true;

    [
      this.backGlowMat,
      this.fresnelMat,
      this.innerGlassMat,
      this.sparkMat,
      ...this.waveMats,
      ...this.engravingMats,
    ].forEach((m) => {
      m.blending = blending;
      m.needsUpdate = true;
    });
    this.networkNodes.setTheme(isDark);
  }

  public update(
    t: number,
    themeMix: number,
    reveal: number,
    cameraQuat: THREE.Quaternion,
    rotations: { coreRotY: number; waveRotZ: number; counterRotY: number; engraveRotY: number }
  ): void {
    this.waveGroup.rotation.y = rotations.coreRotY;
    this.waveGroup.rotation.z = rotations.waveRotZ * 0.2;
    this.counterWaveGroup.rotation.y = rotations.counterRotY;
    this.counterWaveGroup.rotation.x = Math.sin(t * 0.26) * 0.14;
    this.engravingGroup.rotation.y = rotations.engraveRotY;
    this.engravingGroup.rotation.x = Math.cos(t * 0.18) * 0.1;
    this.coreGroup.position.y = Math.sin(t * 0.58) * 0.05;

    this.backGlowMesh.quaternion.copy(cameraQuat);
    this.backGlowMat.uniforms.uReveal.value = reveal;
    this.backGlowMat.uniforms.uThemeMix.value = themeMix;

    this.darkInteriorMat.uniforms.uReveal.value = reveal;
    this.darkInteriorMat.uniforms.uThemeMix.value = themeMix;

    this.innerGlassMat.uniforms.uTime.value = t;
    this.innerGlassMat.uniforms.uReveal.value = reveal;
    this.innerGlassMat.uniforms.uThemeMix.value = themeMix;

    this.fresnelMat.uniforms.uTime.value = t;
    this.fresnelMat.uniforms.uReveal.value = reveal;
    this.fresnelMat.uniforms.uThemeMix.value = themeMix;

    this.sparkMat.uniforms.uTime.value = t;
    this.sparkMat.uniforms.uReveal.value = reveal;
    this.sparkMat.uniforms.uThemeMix.value = themeMix;

    for (let i = 0; i < this.waveMats.length; i++) {
      this.waveMats[i].uniforms.uTime.value = t;
      this.waveMats[i].uniforms.uReveal.value = reveal;
      this.waveMats[i].uniforms.uThemeMix.value = themeMix;
    }

    for (let i = 0; i < this.engravingMats.length; i++) {
      this.engravingMats[i].uniforms.uTime.value = t;
      this.engravingMats[i].uniforms.uReveal.value = reveal;
      this.engravingMats[i].uniforms.uThemeMix.value = themeMix;
    }

    this.networkNodes.update(t, themeMix, reveal, cameraQuat);
  }

  public dispose(): void {
    this.networkNodes.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.root.traverse((obj) => {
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
  }
}
