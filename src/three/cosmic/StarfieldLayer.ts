import * as THREE from 'three';

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Three-layer persistent global cosmic particle field spanning the entire viewport:
 * - Layer 1: Distant pinpoint stars (3,000) with slow drifting parallax & twinkle
 * - Layer 2: Mid-distance drifting cosmic dust (620) — white, cyan, occasional lime
 * - Layer 3: Softly glowing foreground bokeh motes (60) for cinematic depth & parallax
 * All layers drift horizontally with smooth off-screen wrap, float vertically, and vary in speed by depth.
 *
 * Built once with zero per-frame BufferGeometry allocations; animated strictly in GLSL.
 */
export class StarfieldLayer {
  public readonly group = new THREE.Group();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly layers: THREE.Points[] = [];

  constructor(initialThemeMix: number) {
    // Scale particle density down on small viewports for mobile performance.
    const compact = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
    this.buildLayer({
      name: 'distant-stars',
      count: compact ? 1200 : 3000,
      seed: 104729,
      spanX: 46,
      spanY: 28,
      zMin: -24,
      zMax: -8,
      sizeMin: 1.25,
      sizeMax: 3.0,
      driftSpeed: 0.32,
      floatAmp: 0.22,
      floatSpeed: 0.24,
      alphaMin: 0.16,
      alphaMax: 0.86,
      twinkleSpeed: 0.8,
      limeChance: 0.045,
      cyanChance: 0.18,
      softness: 0.36,
      themeMix: initialThemeMix,
    });

    this.buildLayer({
      name: 'mid-cosmic-dust',
      count: compact ? 260 : 620,
      seed: 224737,
      spanX: 34,
      spanY: 22,
      zMin: -12,
      zMax: -2.2,
      sizeMin: 2.6,
      sizeMax: 5.8,
      driftSpeed: 0.72,
      floatAmp: 0.5,
      floatSpeed: 0.36,
      alphaMin: 0.18,
      alphaMax: 0.62,
      twinkleSpeed: 0.65,
      limeChance: 0.16,
      cyanChance: 0.36,
      softness: 0.46,
      themeMix: initialThemeMix,
    });

    this.buildLayer({
      name: 'foreground-bokeh',
      count: compact ? 26 : 60,
      seed: 350377,
      spanX: 24,
      spanY: 16,
      zMin: -3.0,
      zMax: 3.4,
      sizeMin: 7.5,
      sizeMax: 16.5,
      driftSpeed: 1.15,
      floatAmp: 0.85,
      floatSpeed: 0.42,
      alphaMin: 0.1,
      alphaMax: 0.28,
      twinkleSpeed: 0.42,
      limeChance: 0.2,
      cyanChance: 0.4,
      softness: 0.5,
      themeMix: initialThemeMix,
    });
  }

  private buildLayer(cfg: {
    name: string;
    count: number;
    seed: number;
    spanX: number;
    spanY: number;
    zMin: number;
    zMax: number;
    sizeMin: number;
    sizeMax: number;
    driftSpeed: number;
    floatAmp: number;
    floatSpeed: number;
    alphaMin: number;
    alphaMax: number;
    twinkleSpeed: number;
    limeChance: number;
    cyanChance: number;
    softness: number;
    themeMix: number;
  }): void {
    const rand = createSeededRandom(cfg.seed);
    const positions = new Float32Array(cfg.count * 3);
    const sizes = new Float32Array(cfg.count);
    const alphas = new Float32Array(cfg.count);
    const seeds = new Float32Array(cfg.count);
    const tints = new Float32Array(cfg.count); // 0 = cool white, 1 = cyan, 2 = lime

    for (let i = 0; i < cfg.count; i++) {
      positions[i * 3] = (rand() - 0.5) * cfg.spanX;
      positions[i * 3 + 1] = (rand() - 0.5) * cfg.spanY;
      positions[i * 3 + 2] = cfg.zMin + rand() * (cfg.zMax - cfg.zMin);

      // Bias distribution toward smaller crisp stars with rare larger highlights
      const sizeT = Math.pow(rand(), 1.8);
      sizes[i] = cfg.sizeMin + sizeT * (cfg.sizeMax - cfg.sizeMin);
      alphas[i] = cfg.alphaMin + Math.pow(rand(), 1.3) * (cfg.alphaMax - cfg.alphaMin);
      seeds[i] = rand() * Math.PI * 2;

      const pick = rand();
      if (pick < cfg.limeChance) tints[i] = 2.0;
      else if (pick < cfg.limeChance + cfg.cyanChance) tints[i] = 1.0;
      else tints[i] = 0.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: cfg.themeMix < 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uDriftSpeed: { value: cfg.driftSpeed },
        uFloatAmp: { value: cfg.floatAmp },
        uFloatSpeed: { value: cfg.floatSpeed },
        uSpanX: { value: cfg.spanX },
        uTwinkleSpeed: { value: cfg.twinkleSpeed },
        uSoftness: { value: cfg.softness },
        uScrollOffset: { value: 0 },
        uThemeMix: { value: cfg.themeMix },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        attribute float aSeed;
        attribute float aTint;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uDriftSpeed;
        uniform float uFloatAmp;
        uniform float uFloatSpeed;
        uniform float uSpanX;
        uniform float uTwinkleSpeed;
        uniform float uScrollOffset;
        varying float vAlpha;
        varying float vTint;
        void main() {
          vec3 p = position;
          float seedMix = fract(aSeed * 0.1591549);
          // Slow continuous horizontal drift with seamless wrap far outside the viewport
          float speed = uDriftSpeed * (0.82 + 0.36 * seedMix);
          p.x = mod(p.x + uSpanX * 0.5 + uTime * speed, uSpanX) - uSpanX * 0.5;
          // Gentle vertical floating + subtle random organic wander
          p.y += sin(uTime * uFloatSpeed + aSeed * 1.7) * uFloatAmp
               + cos(uTime * uFloatSpeed * 0.57 + aSeed * 3.1) * uFloatAmp * 0.45
               + sin(uTime * 0.12 + seedMix * 6.28318) * uFloatAmp * 0.35
               + uScrollOffset * (0.14 + (p.z + 24.0) * 0.012);
          p.z += cos(uTime * uFloatSpeed * 0.43 + aSeed * 2.3) * uFloatAmp * 0.25;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float twinkle = 0.66 + 0.3 * sin(uTime * uTwinkleSpeed + aSeed * 4.1)
                        + 0.1 * sin(uTime * 0.33 + aSeed * 2.0);
          vAlpha = aAlpha * twinkle;
          vTint = aTint;
          float distScale = 16.5 / max(4.0, -mv.z);
          gl_PointSize = clamp(aSize * uPixelRatio * distScale, 1.35, 28.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uSoftness;
        uniform float uThemeMix;
        varying float vAlpha;
        varying float vTint;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;

          float core = smoothstep(uSoftness, 0.0, d);
          float shape = mix(core, core * core, 0.55);

          vec3 darkWhite = vec3(0.88, 0.94, 1.0);
          vec3 darkCyan = vec3(0.27, 0.79, 0.93);
          vec3 darkLime = vec3(0.71, 0.96, 0.36);

          vec3 lightInk = vec3(0.20, 0.26, 0.34);
          vec3 lightCyan = vec3(0.01, 0.52, 0.78);
          vec3 lightLime = vec3(0.30, 0.49, 0.06);

          vec3 darkCol = vTint > 1.5 ? darkLime : (vTint > 0.5 ? darkCyan : darkWhite);
          vec3 lightCol = vTint > 1.5 ? lightLime : (vTint > 0.5 ? lightCyan : lightInk);

          vec3 col = mix(darkCol, lightCol, uThemeMix);
          float finalAlpha = shape * vAlpha * mix(1.0, 0.30, uThemeMix);
          gl_FragColor = vec4(col, clamp(finalAlpha, 0.0, 1.0));
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.name = cfg.name;
    points.frustumCulled = false;
    this.group.add(points);

    this.geometries.push(geo);
    this.materials.push(mat);
    this.layers.push(points);
  }

  public setPixelRatio(dpr: number): void {
    this.materials.forEach((m) => {
      m.uniforms.uPixelRatio.value = dpr;
    });
  }

  public setTheme(isDark: boolean): void {
    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.materials.forEach((m) => {
      m.blending = blending;
      m.needsUpdate = true;
    });
  }

  public update(t: number, themeMix: number, scrollYNorm: number, pointerX: number, pointerY: number): void {
    this.group.rotation.y = pointerX * 0.035;
    this.group.rotation.x = -pointerY * 0.024;
    this.group.position.x = -pointerX * 0.28;
    this.group.position.y = -pointerY * 0.2;

    for (let i = 0; i < this.materials.length; i++) {
      const m = this.materials[i];
      m.uniforms.uTime.value = t;
      m.uniforms.uThemeMix.value = themeMix;
      m.uniforms.uScrollOffset.value = scrollYNorm * (i === 0 ? 0.35 : i === 1 ? 0.95 : 1.75);
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
