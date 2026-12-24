import * as THREE from 'three';
import gsap from 'gsap';
import { WRYX_PALETTE, type QualityTier, type ThemeMode, type WorkstationConfigId } from '../core/types';

export interface StudioSoftboxRig {
  group: THREE.Group;
  setTheme: (theme: ThemeMode) => void;
  setConfig: (config: WorkstationConfigId, reducedMotion: boolean) => void;
  updatePulse: (elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

/**
 * Generates a neutral studio PMREM environment map locally (zero remote HDR URLs).
 * TODO: Swap with a local .hdr file in /public/env/studio.hdr via RGBELoader when provided.
 */
function createNeutralStudioEnv(renderer: THREE.WebGLRenderer, dark: boolean): THREE.WebGLRenderTarget {
  const env = new THREE.Scene();
  env.background = new THREE.Color(dark ? 0x161815 : 0xdcd9d0);

  const addCard = (
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
    hex: number,
    mult: number
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(mult),
        side: THREE.DoubleSide,
      })
    );
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    env.add(mesh);
  };

  addCard(14, 4, [-2, 7.5, 2], [Math.PI / 2, 0, 0], 0xfff8ee, dark ? 2.4 : 1.9);
  addCard(5, 7, [8, 2.5, 2], [0, -Math.PI / 2, 0], 0xe8ecee, dark ? 1.0 : 1.1);
  addCard(4, 7, [-8, 2.0, -3], [0, Math.PI / 2, 0], 0xdce6ea, dark ? 1.4 : 1.2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.04);
  env.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return rt;
}

/**
 * Calibrated three-point neutral workshop lighting:
 * - Warm key light from upper-left (intensity 1.6, 2048 soft shadows on desktop)
 * - Right fill light (0.4)
 * - Cool neutral rim light (0.6)
 * Zero purple or cyan neon washes.
 */
export function createStudioSoftboxRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  quality: QualityTier,
  theme: ThemeMode
): StudioSoftboxRig {
  let envRT = createNeutralStudioEnv(renderer, theme === 'dark');
  scene.environment = envRT.texture;
  scene.environmentIntensity = theme === 'dark' ? 0.65 : 0.72;

  const group = new THREE.Group();

  const hemi = new THREE.HemisphereLight(
    theme === 'dark' ? 0xdcd9d0 : 0xffffff,
    theme === 'dark' ? 0x1a1c18 : 0xcdc8bc,
    theme === 'dark' ? 0.55 : 0.78
  );
  group.add(hemi);

  // Key light: neutral-warm from upper left, intensity 1.6, soft 2048 shadow map
  const key = new THREE.DirectionalLight(0xfff5e8, 1.6);
  key.position.set(-4.2, 5.8, 3.8);
  if (quality !== 'low') {
    key.castShadow = true;
    const size = quality === 'high' ? 2048 : 1024;
    key.shadow.mapSize.set(size, size);
    key.shadow.camera.near = 0.8;
    key.shadow.camera.far = 16;
    key.shadow.camera.left = -4.2;
    key.shadow.camera.right = 4.2;
    key.shadow.camera.top = 3.6;
    key.shadow.camera.bottom = -2.4;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.018;
    key.shadow.radius = 3.0;
  }
  group.add(key);

  // Fill from the right at 0.4
  const fill = new THREE.DirectionalLight(0xf2f0ea, 0.4);
  fill.position.set(5.2, 2.4, 3.2);
  group.add(fill);

  // Cool neutral rim at 0.6 separating dark graphite desk & monitor edge from background
  const rim = new THREE.DirectionalLight(0xd8e2ec, 0.6);
  rim.position.set(2.5, 3.6, -4.8);
  group.add(rim);

  scene.add(group);

  let activeTheme = theme;

  const setTheme = (next: ThemeMode) => {
    if (next === activeTheme) return;
    activeTheme = next;
    const dark = next === 'dark';
    const prev = envRT;
    envRT = createNeutralStudioEnv(renderer, dark);
    scene.environment = envRT.texture;
    scene.environmentIntensity = dark ? 0.65 : 0.72;
    prev.dispose();

    hemi.color.setHex(dark ? 0xdcd9d0 : 0xffffff);
    hemi.groundColor.setHex(dark ? 0x1a1c18 : 0xcdc8bc);
    hemi.intensity = dark ? 0.55 : 0.78;
    key.intensity = 1.6;
    fill.intensity = 0.4;
    rim.intensity = 0.6;
    renderer.toneMappingExposure = dark ? 0.9 : 1.0;
  };

  const setConfig = (config: WorkstationConfigId, reducedMotion: boolean) => {
    const dur = reducedMotion ? 0 : 0.6;
    const rimColor =
      config === 'audio' ? WRYX_PALETTE.accent : config === 'workbench' ? 0xdbe6cc : 0xd8e2ec;
    const rimIntensity = config === 'audio' ? 0.85 : 0.6;
    const targetCol = new THREE.Color(rimColor);
    if (dur === 0) {
      rim.color.copy(targetCol);
      rim.intensity = rimIntensity;
      return;
    }
    gsap.to(rim, { intensity: rimIntensity, duration: dur, ease: 'power2.out' });
    gsap.to(rim.color, { r: targetCol.r, g: targetCol.g, b: targetCol.b, duration: dur });
  };

  const updatePulse = (_elapsed: number, _reducedMotion: boolean) => {
    // Deliberately steady workshop lighting — no distracting neon strobe
  };

  return {
    group,
    setTheme,
    setConfig,
    updatePulse,
    dispose: () => {
      scene.remove(group);
      if (scene.environment === envRT.texture) scene.environment = null;
      envRT.dispose();
    },
  };
}
