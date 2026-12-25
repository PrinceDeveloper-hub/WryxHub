import * as THREE from 'three';

export interface NetworkNodePalette {
  darkLime: THREE.Color;
  lightLime: THREE.Color;
  darkCyan: THREE.Color;
  lightCyan: THREE.Color;
}

interface OrbitNodeSpec {
  id: number;
  kind: 'lime' | 'cyan' | 'micro';
  radius: number;
  orbitA: number;
  orbitB: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  speed: number;
  phase: number;
  bobAmp: number;
  bobFreq: number;
  hasSoundWaves?: boolean;
  hasPulseRing?: boolean;
}

interface OrbitNodeState {
  spec: OrbitNodeSpec;
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.SpriteMaterial;
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.MeshBasicMaterial;
  waveArcs?: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }[];
  pos: THREE.Vector3;
}

interface NetworkLink {
  from: number; // -1 means center core rim anchor toward `to`
  to: number;
  colorKind: 'lime' | 'cyan' | 'blend';
}

const NODE_SPECS: readonly OrbitNodeSpec[] = [
  // 3 larger luminous lime-green anchor nodes (asymmetric depth framing)
  {
    id: 0,
    kind: 'lime',
    radius: 0.148,
    orbitA: 2.38,
    orbitB: 1.98,
    tiltX: 0.34,
    tiltY: 0.12,
    tiltZ: -0.22,
    speed: 0.14,
    phase: 0.62,
    bobAmp: 0.12,
    bobFreq: 0.72,
    hasSoundWaves: true,
    hasPulseRing: true,
  },
  {
    id: 1,
    kind: 'lime',
    radius: 0.126,
    orbitA: 2.52,
    orbitB: 2.08,
    tiltX: -0.46,
    tiltY: -0.28,
    tiltZ: 0.31,
    speed: -0.11,
    phase: 2.72,
    bobAmp: 0.15,
    bobFreq: 0.64,
    hasPulseRing: true,
  },
  {
    id: 2,
    kind: 'lime',
    radius: 0.112,
    orbitA: 2.24,
    orbitB: 1.92,
    tiltX: 0.62,
    tiltY: 0.44,
    tiltZ: 0.18,
    speed: 0.125,
    phase: 4.65,
    bobAmp: 0.1,
    bobFreq: 0.81,
    hasSoundWaves: true,
    hasPulseRing: true,
  },
  // 5 electric-cyan mid/small translucent nodes
  {
    id: 3,
    kind: 'cyan',
    radius: 0.095,
    orbitA: 2.05,
    orbitB: 1.82,
    tiltX: -0.28,
    tiltY: 0.58,
    tiltZ: -0.35,
    speed: 0.18,
    phase: 1.48,
    bobAmp: 0.09,
    bobFreq: 0.9,
    hasPulseRing: true,
  },
  {
    id: 4,
    kind: 'cyan',
    radius: 0.088,
    orbitA: 2.68,
    orbitB: 2.18,
    tiltX: 0.48,
    tiltY: -0.38,
    tiltZ: 0.24,
    speed: -0.135,
    phase: 3.62,
    bobAmp: 0.11,
    bobFreq: 0.78,
  },
  {
    id: 5,
    kind: 'cyan',
    radius: 0.082,
    orbitA: 2.32,
    orbitB: 1.9,
    tiltX: -0.68,
    tiltY: 0.22,
    tiltZ: -0.18,
    speed: 0.16,
    phase: 5.52,
    bobAmp: 0.08,
    bobFreq: 0.95,
    hasPulseRing: true,
  },
  {
    id: 6,
    kind: 'cyan',
    radius: 0.072,
    orbitA: 2.84,
    orbitB: 2.26,
    tiltX: 0.24,
    tiltY: 0.68,
    tiltZ: -0.44,
    speed: -0.1,
    phase: 0.15,
    bobAmp: 0.13,
    bobFreq: 0.58,
  },
  // 2 subtle micro peripheral user/relay indicators
  {
    id: 7,
    kind: 'micro',
    radius: 0.052,
    orbitA: 2.95,
    orbitB: 2.35,
    tiltX: -0.36,
    tiltY: -0.52,
    tiltZ: 0.42,
    speed: 0.19,
    phase: 2.08,
    bobAmp: 0.08,
    bobFreq: 1.05,
  },
  {
    id: 8,
    kind: 'micro',
    radius: 0.048,
    orbitA: 2.74,
    orbitB: 2.22,
    tiltX: 0.55,
    tiltY: 0.18,
    tiltZ: 0.51,
    speed: -0.17,
    phase: 4.18,
    bobAmp: 0.09,
    bobFreq: 0.88,
  },
];

const ORBIT_PATHS: readonly {
  a: number;
  b: number;
  rx: number;
  ry: number;
  rz: number;
  opacity: number;
  tone: number; // 0 = cyan, 1 = lime
}[] = [
  { a: 2.36, b: 1.98, rx: 0.42, ry: 0.18, rz: -0.24, opacity: 0.36, tone: 0.2 },
  { a: 2.66, b: 2.14, rx: -0.54, ry: -0.26, rz: 0.36, opacity: 0.28, tone: 0.72 },
  { a: 2.92, b: 2.34, rx: 0.78, ry: 0.46, rz: 0.16, opacity: 0.22, tone: 0.38 },
];

const LINKS: readonly NetworkLink[] = [
  // Subtle tether lines into core sphere rim
  { from: -1, to: 0, colorKind: 'lime' },
  { from: -1, to: 1, colorKind: 'lime' },
  { from: -1, to: 2, colorKind: 'blend' },
  { from: -1, to: 3, colorKind: 'cyan' },
  { from: -1, to: 4, colorKind: 'cyan' },
  { from: -1, to: 5, colorKind: 'cyan' },
  // Peer-to-peer organic constellation links
  { from: 0, to: 3, colorKind: 'blend' },
  { from: 0, to: 6, colorKind: 'lime' },
  { from: 1, to: 4, colorKind: 'blend' },
  { from: 1, to: 7, colorKind: 'cyan' },
  { from: 2, to: 5, colorKind: 'blend' },
  { from: 2, to: 8, colorKind: 'cyan' },
  { from: 3, to: 4, colorKind: 'cyan' },
  { from: 5, to: 6, colorKind: 'cyan' },
];

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.48)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pure Three.js orbital communication network surrounding the central glass core.
 * Strictly zero per-frame geometry/material/vector allocations: all dynamic links
 * and travelling data packets update pre-allocated typed buffers and scratch objects.
 */
export class NetworkNodes {
  public readonly group = new THREE.Group();
  private readonly orbitPathsGroup = new THREE.Group();
  private readonly nodes: OrbitNodeState[] = [];
  private readonly haloTex: THREE.CanvasTexture;
  private readonly glassMats: THREE.ShaderMaterial[] = [];
  private readonly orbitPathMats: THREE.ShaderMaterial[] = [];

  private readonly linkPositions: Float32Array;
  private readonly linkColors: Float32Array;
  private readonly linkGeo: THREE.BufferGeometry;
  private readonly linkMat: THREE.LineBasicMaterial;
  private readonly linkLines: THREE.LineSegments;

  private readonly packetInstanced: THREE.InstancedMesh;
  private readonly packetMat: THREE.MeshBasicMaterial;
  private readonly coreRadius: number;
  private readonly palette: NetworkNodePalette;

  // Reusable scratch math objects (zero GC churn inside update loop)
  private readonly _euler = new THREE.Euler();
  private readonly _dir = new THREE.Vector3();
  private readonly _pA = new THREE.Vector3();
  private readonly _pB = new THREE.Vector3();
  private readonly _mid = new THREE.Vector3();
  private readonly _pos = new THREE.Vector3();
  private readonly _quat = new THREE.Quaternion();
  private readonly _scale = new THREE.Vector3();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _lime = new THREE.Color();
  private readonly _cyan = new THREE.Color();
  private readonly _white = new THREE.Color('#E8F8FF');
  private readonly _tmpColor = new THREE.Color();

  constructor(coreRadius: number, palette: NetworkNodePalette, initialThemeMix: number) {
    this.coreRadius = coreRadius;
    this.palette = palette;
    this.haloTex = createSoftHaloTexture();

    this.group.add(this.orbitPathsGroup);
    this.buildOrbitPaths(initialThemeMix);
    this.buildNodes(initialThemeMix);

    // Pre-allocated dynamic line segments buffer for all mesh connections
    const vertexCount = LINKS.length * 2;
    this.linkPositions = new Float32Array(vertexCount * 3);
    this.linkColors = new Float32Array(vertexCount * 3);
    this.linkGeo = new THREE.BufferGeometry();
    this.linkGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.linkPositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.linkGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.linkColors, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.linkMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: initialThemeMix < 0.5 ? 0.34 : 0.28,
      depthWrite: false,
      blending: initialThemeMix < 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.linkLines = new THREE.LineSegments(this.linkGeo, this.linkMat);
    this.linkLines.frustumCulled = false;
    this.group.add(this.linkLines);

    // Pre-allocated instanced travelling signal packets along mesh links
    const packetGeo = new THREE.SphereGeometry(0.024, 12, 12);
    this.packetMat = new THREE.MeshBasicMaterial({
      color: '#D9FF9C',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: initialThemeMix < 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.packetInstanced = new THREE.InstancedMesh(packetGeo, this.packetMat, LINKS.length);
    this.packetInstanced.frustumCulled = false;
    this.group.add(this.packetInstanced);

    this.update(0, initialThemeMix, 1, new THREE.Quaternion());
  }

  private buildOrbitPaths(initialThemeMix: number): void {
    const segments = 160;
    const isDark = initialThemeMix < 0.5;

    ORBIT_PATHS.forEach((spec, idx) => {
      const positions = new Float32Array((segments + 1) * 3);
      const tAttr = new Float32Array(segments + 1);

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const a = t * Math.PI * 2;
        // Subtle organic radial harmonic so paths feel fluid, not rigid atom rings
        const wobble = 1 + Math.sin(a * 3 + idx * 1.3) * 0.028;
        positions[i * 3] = Math.cos(a) * spec.a * wobble;
        positions[i * 3 + 1] = Math.sin(a * 2 + idx) * 0.14;
        positions[i * 3 + 2] = Math.sin(a) * spec.b * wobble;
        tAttr[i] = t;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aT', new THREE.BufferAttribute(tAttr, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: spec.opacity },
          uTone: { value: spec.tone },
          uPhase: { value: idx * 2.1 },
          uThemeMix: { value: initialThemeMix },
          uDarkLime: { value: this.palette.darkLime.clone() },
          uLightLime: { value: this.palette.lightLime.clone() },
          uDarkCyan: { value: this.palette.darkCyan.clone() },
          uLightCyan: { value: this.palette.lightCyan.clone() },
        },
        vertexShader: /* glsl */ `
          attribute float aT;
          varying float vT;
          void main() {
            vT = aT;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform float uTone;
          uniform float uPhase;
          uniform float uThemeMix;
          uniform vec3 uDarkLime;
          uniform vec3 uLightLime;
          uniform vec3 uDarkCyan;
          uniform vec3 uLightCyan;
          varying float vT;
          void main() {
            float wave = 0.5 + 0.5 * sin((vT * 6.2831853) * 2.0 - uTime * 0.35 + uPhase);
            float pulse = smoothstep(0.55, 1.0, wave) * 0.85 + 0.15;
            vec3 limeCol = mix(uDarkLime, uLightLime, uThemeMix);
            vec3 cyanCol = mix(uDarkCyan, uLightCyan, uThemeMix);
            vec3 col = mix(cyanCol, limeCol, clamp(uTone + 0.25 * sin(vT * 6.2831853 + uPhase), 0.0, 1.0));
            gl_FragColor = vec4(col, uOpacity * pulse);
          }
        `,
      });

      const line = new THREE.Line(geo, mat);
      line.rotation.set(spec.rx, spec.ry, spec.rz);
      this.orbitPathsGroup.add(line);
      this.orbitPathMats.push(mat);
    });
  }

  private buildNodes(initialThemeMix: number): void {
    const isDark = initialThemeMix < 0.5;
    const glassGeo = new THREE.SphereGeometry(1, 32, 32);
    const coreGeo = new THREE.SphereGeometry(0.42, 20, 20);
    const pulseGeo = new THREE.RingGeometry(1.18, 1.25, 48);
    const arcGeo = new THREE.TorusGeometry(1.55, 0.025, 6, 32, Math.PI * 0.55);

    const makeGlassMaterial = (darkCol: THREE.Color, lightCol: THREE.Color, rimPow: number) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: {
          uThemeMix: { value: initialThemeMix },
          uDarkCol: { value: darkCol.clone() },
          uLightCol: { value: lightCol.clone() },
          uRimPow: { value: rimPow },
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
          uniform float uRimPow;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float ndotv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
            float fresnel = pow(1.0 - ndotv, uRimPow);
            float spec = pow(max(0.0, dot(normalize(vNormal), normalize(vec3(-0.45, 0.65, 0.6)))), 18.0);
            vec3 col = mix(uDarkCol, uLightCol, uThemeMix) + vec3(spec * 0.65);
            float alpha = mix(0.24, 0.16, uThemeMix) + fresnel * 0.78 + spec * 0.45;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
          }
        `,
      });

    const limeGlassMat = makeGlassMaterial(this.palette.darkLime, this.palette.lightLime, 2.0);
    const cyanGlassMat = makeGlassMaterial(this.palette.darkCyan, this.palette.lightCyan, 2.1);
    const microGlassMat = makeGlassMaterial(this._white, this.palette.lightCyan, 2.2);
    this.glassMats.push(limeGlassMat, cyanGlassMat, microGlassMat);

    NODE_SPECS.forEach((spec) => {
      const group = new THREE.Group();
      const glassMat =
        spec.kind === 'lime'
          ? limeGlassMat
          : spec.kind === 'cyan'
          ? cyanGlassMat
          : microGlassMat;

      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.scale.setScalar(spec.radius);

      const initColor =
        spec.kind === 'lime'
          ? this.palette.darkLime
          : spec.kind === 'cyan'
          ? this.palette.darkCyan
          : this._white;

      const coreMat = new THREE.MeshBasicMaterial({
        color: initColor.clone(),
        toneMapped: false,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.scale.setScalar(spec.radius);

      // Soft radial halo sprite around each node (refined optical glow, never blown out)
      const haloMat = new THREE.SpriteMaterial({
        map: this.haloTex,
        color: initColor.clone(),
        transparent: true,
        opacity: spec.kind === 'lime' ? 0.44 : spec.kind === 'cyan' ? 0.38 : 0.28,
        depthWrite: false,
        blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.setScalar(spec.radius * (spec.kind === 'lime' ? 3.7 : 3.3));

      group.add(haloSprite, glassMesh, coreMesh);

      let ringMesh: THREE.Mesh | undefined;
      let ringMat: THREE.MeshBasicMaterial | undefined;
      if (spec.hasPulseRing) {
        ringMat = new THREE.MeshBasicMaterial({
          color: this.palette.darkLime.clone(),
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
        });
        ringMesh = new THREE.Mesh(pulseGeo, ringMat);
        ringMesh.scale.setScalar(spec.radius);
        group.add(ringMesh);
      }

      let waveArcs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }[] | undefined;
      if (spec.hasSoundWaves) {
        waveArcs = [];
        for (let a = 0; a < 2; a++) {
          const mat = new THREE.MeshBasicMaterial({
            color: this.palette.darkCyan.clone(),
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
            blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
          });
          const mesh = new THREE.Mesh(arcGeo, mat);
          mesh.rotation.z = -Math.PI * 0.27;
          mesh.scale.setScalar(spec.radius * (1.2 + a * 0.36));
          group.add(mesh);
          waveArcs.push({ mesh, mat, offset: a * 0.48 });
        }
      }

      this.group.add(group);
      this.nodes.push({
        spec,
        group,
        coreMat,
        haloMat,
        ringMesh,
        ringMat,
        waveArcs,
        pos: new THREE.Vector3(),
      });
    });
  }

  public setTheme(isDark: boolean): void {
    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.glassMats.forEach((m) => {
      m.blending = blending;
      m.needsUpdate = true;
    });
    this.orbitPathMats.forEach((m) => {
      m.blending = blending;
      m.needsUpdate = true;
    });
    this.nodes.forEach((n) => {
      n.haloMat.blending = blending;
      n.haloMat.needsUpdate = true;
      if (n.ringMat) {
        n.ringMat.blending = blending;
        n.ringMat.needsUpdate = true;
      }
      if (n.waveArcs) {
        n.waveArcs.forEach((w) => {
          w.mat.blending = blending;
          w.mat.needsUpdate = true;
        });
      }
    });
    this.linkMat.blending = blending;
    this.linkMat.opacity = isDark ? 0.34 : 0.26;
    this.linkMat.needsUpdate = true;
    this.packetMat.blending = blending;
    this.packetMat.needsUpdate = true;
  }

  /** Called once per frame; allocates zero objects. */
  public update(
    t: number,
    themeMix: number,
    reveal: number,
    cameraQuat: THREE.Quaternion
  ): void {
    this._lime.copy(this.palette.darkLime).lerp(this.palette.lightLime, themeMix);
    this._cyan.copy(this.palette.darkCyan).lerp(this.palette.lightCyan, themeMix);

    this.glassMats.forEach((m) => {
      m.uniforms.uThemeMix.value = themeMix;
    });
    this.orbitPathMats.forEach((m) => {
      m.uniforms.uTime.value = t;
      m.uniforms.uThemeMix.value = themeMix;
    });

    // Update orbital node positions and pulse states
    this.nodes.forEach((n, idx) => {
      const s = n.spec;
      const angle = t * s.speed + s.phase;
      this._pos.set(
        Math.cos(angle) * s.orbitA,
        Math.sin(t * s.bobFreq + s.phase) * s.bobAmp,
        Math.sin(angle) * s.orbitB
      );
      this._euler.set(s.tiltX, s.tiltY, s.tiltZ);
      this._pos.applyEuler(this._euler);
      n.group.position.copy(this._pos);
      n.pos.copy(this._pos);

      const breathe = 1 + Math.sin(t * 2.1 + idx * 1.15) * (s.kind === 'lime' ? 0.14 : 0.08);
      if (s.kind === 'lime') {
        n.coreMat.color.copy(this._lime).multiplyScalar(themeMix < 0.5 ? 1.12 : 1.0);
        n.haloMat.color.copy(this._lime);
        n.haloMat.opacity = (0.38 + Math.sin(t * 1.9 + idx) * 0.08) * reveal * (themeMix < 0.5 ? 1 : 0.45);
      } else if (s.kind === 'cyan') {
        n.coreMat.color.copy(this._cyan).multiplyScalar(themeMix < 0.5 ? 1.08 : 1.0);
        n.haloMat.color.copy(this._cyan);
        n.haloMat.opacity = (0.32 + Math.sin(t * 1.6 + idx) * 0.07) * reveal * (themeMix < 0.5 ? 1 : 0.45);
      } else {
        n.coreMat.color.copy(this._white).lerp(this._cyan, 0.35 + themeMix * 0.45);
        n.haloMat.color.copy(this._cyan);
        n.haloMat.opacity = 0.24 * reveal * (themeMix < 0.5 ? 1 : 0.4);
      }

      if (n.ringMesh && n.ringMat) {
        const pulse = (t * 0.52 + idx * 0.37) % 1;
        n.ringMesh.quaternion.copy(cameraQuat);
        n.ringMesh.scale.setScalar(s.radius * (0.95 + pulse * 1.15) * breathe);
        n.ringMat.color.copy(this._lime);
        n.ringMat.opacity = (1 - pulse) * 0.5 * reveal * (themeMix < 0.5 ? 1 : 0.65);
      }

      if (n.waveArcs) {
        n.waveArcs.forEach((w) => {
          const p = (t * 0.55 + w.offset + idx * 0.25) % 1;
          w.mesh.quaternion.copy(cameraQuat);
          w.mesh.rotateZ(-0.42 + idx * 0.2);
          w.mesh.scale.setScalar(s.radius * (1.15 + p * 1.05));
          w.mat.color.copy(this._cyan);
          w.mat.opacity = Math.sin(p * Math.PI) * 0.44 * reveal * (themeMix < 0.5 ? 1 : 0.6);
        });
      }
    });

    // Update dynamic line segments & instanced signal packets in-place
    this.packetMat.color.copy(this._lime).lerp(this._white, 0.35);
    this.packetMat.opacity = 0.9 * reveal;
    this.linkMat.opacity = (themeMix < 0.5 ? 0.3 : 0.22) * reveal;

    for (let i = 0; i < LINKS.length; i++) {
      const link = LINKS[i];
      const targetNode = this.nodes[link.to];
      this._pB.copy(targetNode.pos);

      if (link.from === -1) {
        this._dir.copy(targetNode.pos).normalize();
        this._pA.copy(this._dir).multiplyScalar(this.coreRadius * 0.99);
      } else {
        this._pA.copy(this.nodes[link.from].pos);
      }

      const vi = i * 6;
      this.linkPositions[vi] = this._pA.x;
      this.linkPositions[vi + 1] = this._pA.y;
      this.linkPositions[vi + 2] = this._pA.z;
      this.linkPositions[vi + 3] = this._pB.x;
      this.linkPositions[vi + 4] = this._pB.y;
      this.linkPositions[vi + 5] = this._pB.z;

      if (link.colorKind === 'lime') {
        this._tmpColor.copy(this._lime);
        this.linkColors[vi] = this._cyan.r * 0.6;
        this.linkColors[vi + 1] = this._cyan.g * 0.6;
        this.linkColors[vi + 2] = this._cyan.b * 0.6;
        this.linkColors[vi + 3] = this._tmpColor.r;
        this.linkColors[vi + 4] = this._tmpColor.g;
        this.linkColors[vi + 5] = this._tmpColor.b;
      } else if (link.colorKind === 'blend') {
        this.linkColors[vi] = this._lime.r;
        this.linkColors[vi + 1] = this._lime.g;
        this.linkColors[vi + 2] = this._lime.b;
        this.linkColors[vi + 3] = this._cyan.r;
        this.linkColors[vi + 4] = this._cyan.g;
        this.linkColors[vi + 5] = this._cyan.b;
      } else {
        this.linkColors[vi] = this._cyan.r;
        this.linkColors[vi + 1] = this._cyan.g;
        this.linkColors[vi + 2] = this._cyan.b;
        this.linkColors[vi + 3] = this._cyan.r * 0.72;
        this.linkColors[vi + 4] = this._cyan.g * 0.72;
        this.linkColors[vi + 5] = this._cyan.b * 0.72;
      }

      // Travelling data packet along link (curved subtle arc offset via midpoint)
      const u = (t * (0.28 + (i % 3) * 0.06) + i * 0.17) % 1;
      const inv = 1 - u;
      this._mid.copy(this._pA).add(this._pB).multiplyScalar(0.5);
      this._pos.set(
        inv * this._pA.x + u * this._pB.x,
        inv * this._pA.y + u * this._pB.y,
        inv * this._pA.z + u * this._pB.z
      );
      const sPacket = Math.sin(u * Math.PI) * 1.15 * reveal;
      this._scale.setScalar(Math.max(0.001, sPacket));
      this._quat.identity();
      this._mat4.compose(this._pos, this._quat, this._scale);
      this.packetInstanced.setMatrixAt(i, this._mat4);
    }

    (this.linkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.linkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.packetInstanced.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.haloTex.dispose();
    this.orbitPathMats.forEach((m) => m.dispose());
    this.glassMats.forEach((m) => m.dispose());
    this.linkGeo.dispose();
    this.linkMat.dispose();
    this.packetInstanced.geometry.dispose();
    this.packetMat.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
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
