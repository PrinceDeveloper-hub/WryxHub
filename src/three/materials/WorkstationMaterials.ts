import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { WRYX_PALETTE, type ThemeMode } from '../core/types';

function readCssColor(varName: string, fallback: number): THREE.Color {
  if (typeof window === 'undefined') return new THREE.Color(fallback);
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (!raw) return new THREE.Color(fallback);
  try {
    return new THREE.Color(raw);
  } catch {
    return new THREE.Color(fallback);
  }
}

/**
 * Heavy tactile clay PBR materials using MeshPhysicalMaterial:
 * roughness 0.62, sheen 0.6, sheenRoughness 0.5, clearcoat 0.15, clearcoatRoughness 0.6.
 * Reads live CSS variables so light (bone) and dark (graphite) themes match exactly.
 */
export class WorkstationMaterials {
  readonly wallPlaster: THREE.MeshPhysicalMaterial;
  readonly floorConcrete: THREE.MeshPhysicalMaterial;
  readonly deskWalnut: THREE.MeshPhysicalMaterial;
  readonly deskSteel: THREE.MeshPhysicalMaterial;
  readonly leatherMat: THREE.MeshPhysicalMaterial;
  readonly anodizedGray: THREE.MeshPhysicalMaterial;
  readonly brushedTitanium: THREE.MeshPhysicalMaterial;
  readonly smokedGlass: THREE.MeshPhysicalMaterial;
  readonly panelGlass: THREE.MeshPhysicalMaterial;
  readonly cushionLeather: THREE.MeshPhysicalMaterial;
  readonly canopyMesh: THREE.MeshPhysicalMaterial;
  readonly keycapMat: THREE.MeshPhysicalMaterial;
  readonly mouseShell: THREE.MeshPhysicalMaterial;
  readonly cyanAccent: THREE.MeshPhysicalMaterial;
  readonly purpleAccent: THREE.MeshPhysicalMaterial;
  readonly tealAccent: THREE.MeshPhysicalMaterial;
  readonly statusDot: THREE.MeshPhysicalMaterial;
  readonly orbClayDark: THREE.MeshPhysicalMaterial;
  readonly orbClayLime: THREE.MeshPhysicalMaterial;

  private readonly list: THREE.Material[] = [];

  constructor(assets: AssetManager, theme: ThemeMode) {
    const noise = assets.createMicroNoiseBump(256);

    const makeClay = (color: number, overrides: THREE.MeshPhysicalMaterialParameters = {}) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.62,
        metalness: 0.04,
        sheen: 0.6,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color(0xf6f3ec),
        clearcoat: 0.15,
        clearcoatRoughness: 0.6,
        bumpMap: noise,
        bumpScale: 0.004,
        ...overrides,
      });

    this.wallPlaster = makeClay(WRYX_PALETTE.bone, { roughness: 0.85, sheen: 0.4 });
    this.floorConcrete = makeClay(WRYX_PALETTE.bone, { roughness: 0.78, side: THREE.DoubleSide });
    this.deskWalnut = makeClay(WRYX_PALETTE.deskGraphite, {
      sheenColor: new THREE.Color(0x888b82),
    });
    this.deskSteel = makeClay(0x1b1d19, { metalness: 0.25 });
    this.leatherMat = makeClay(0x1e201c, { roughness: 0.72 });
    this.anodizedGray = makeClay(WRYX_PALETTE.graphite, {
      sheenColor: new THREE.Color(0x6c7065),
    });
    this.brushedTitanium = makeClay(0x8d9088, { metalness: 0.35, roughness: 0.48 });
    this.smokedGlass = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    this.panelGlass = makeClay(WRYX_PALETTE.surfaceLight, { sheen: 0.5 });
    this.cushionLeather = makeClay(0x20221d);
    this.canopyMesh = makeClay(0x2f312c, { roughness: 0.75 });
    this.keycapMat = makeClay(0xffffff);
    this.mouseShell = makeClay(0x252822);

    this.cyanAccent = makeClay(WRYX_PALETTE.accent, {
      emissive: WRYX_PALETTE.accent,
      emissiveIntensity: 0.55,
      sheenColor: new THREE.Color(0xe6ffae),
    });
    this.purpleAccent = makeClay(0x3a3d36, { sheen: 0.4 });
    this.tealAccent = makeClay(WRYX_PALETTE.accent, {
      emissive: WRYX_PALETTE.accent,
      emissiveIntensity: 0.45,
    });
    this.statusDot = makeClay(WRYX_PALETTE.accent, {
      emissive: WRYX_PALETTE.accent,
      emissiveIntensity: 0.95,
    });

    this.orbClayDark = makeClay(0x262923, { sheenColor: new THREE.Color(0xb7f34a) });
    this.orbClayLime = makeClay(WRYX_PALETTE.accent, {
      emissive: WRYX_PALETTE.accent,
      emissiveIntensity: 0.18,
      sheenColor: new THREE.Color(0xf6ffe0),
    });

    this.list.push(
      this.wallPlaster,
      this.floorConcrete,
      this.deskWalnut,
      this.deskSteel,
      this.leatherMat,
      this.anodizedGray,
      this.brushedTitanium,
      this.smokedGlass,
      this.panelGlass,
      this.cushionLeather,
      this.canopyMesh,
      this.keycapMat,
      this.mouseShell,
      this.cyanAccent,
      this.purpleAccent,
      this.tealAccent,
      this.statusDot,
      this.orbClayDark,
      this.orbClayLime
    );

    this.setTheme(theme);
  }

  setTheme(theme: ThemeMode): void {
    const dark = theme === 'dark';
    const bgCol = readCssColor('--bg', dark ? WRYX_PALETTE.graphite : WRYX_PALETTE.bone);
    const surfCol = readCssColor('--surface', dark ? WRYX_PALETTE.surfaceDark : WRYX_PALETTE.surfaceLight);

    this.wallPlaster.color.copy(bgCol);
    this.floorConcrete.color.copy(bgCol);
    this.deskWalnut.color.setHex(WRYX_PALETTE.deskGraphite);
    this.anodizedGray.color.setHex(dark ? 0x10110f : WRYX_PALETTE.graphite);
    this.panelGlass.color.copy(surfCol);
    this.orbClayDark.color.setHex(dark ? 0x262923 : 0xf6f3ec);
    this.orbClayDark.sheenColor.setHex(dark ? 0xb7f34a : 0xffffff);
    this.orbClayLime.emissiveIntensity = dark ? 0.22 : 0.08;
    this.cyanAccent.emissiveIntensity = dark ? 0.72 : 0.35;
  }

  dispose(): void {
    for (const m of this.list) m.dispose();
  }
}
