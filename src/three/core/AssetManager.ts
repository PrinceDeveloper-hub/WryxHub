import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Centralized asset manager for GLB/GLTF models, external textures, and
 * procedural high-DPI PBR surface maps. Caches loaded resources and tracks
 * ownership so everything disposes cleanly on teardown.
 */
export class AssetManager {
  private readonly gltfLoader = new GLTFLoader();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly gltfCache = new Map<string, Promise<GLTF>>();
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly ownedTextures = new Set<THREE.Texture>();

  /** Loads and caches a GLB/GLTF asset by URL (ready for future studio GLB props). */
  loadGLTF(url: string): Promise<GLTF> {
    const existing = this.gltfCache.get(url);
    if (existing) return existing;

    const promise = new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          this.gltfCache.delete(url);
          reject(err);
        }
      );
    });
    this.gltfCache.set(url, promise);
    return promise;
  }

  /** Loads and caches a standard color or data texture. */
  loadTexture(url: string, srgb = true): THREE.Texture {
    const key = `${url}|${srgb ? 'srgb' : 'linear'}`;
    const existing = this.textureCache.get(key);
    if (existing) return existing;

    const tex = this.textureLoader.load(url);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    this.textureCache.set(key, tex);
    this.ownedTextures.add(tex);
    return tex;
  }

  /** Tracks a procedurally generated texture for automatic cleanup. */
  trackTexture<T extends THREE.Texture>(tex: T): T {
    this.ownedTextures.add(tex);
    return tex;
  }

  /** Creates a tileable subtle brushed-aluminum roughness/bump texture. */
  createBrushedMetalTexture(size = 256): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y++) {
        const lum = 112 + Math.floor(Math.sin(y * 0.73) * 10 + (Math.random() - 0.5) * 24);
        ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
        ctx.fillRect(0, y, size, 1);
      }
      // Faint cross-grain micro-scratches
      ctx.strokeStyle = 'rgba(220,220,220,0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 60; i++) {
        const y = Math.random() * size;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (Math.random() - 0.5) * 2);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.NoColorSpace;
    return this.trackTexture(tex);
  }

  /** Creates a realistic architectural walnut/ash wood grain albedo + bump pair. */
  createWoodGrainTextures(
    variant: 'walnut' | 'oak' = 'walnut',
    size = 512
  ): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cctx = colorCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const baseRgb = variant === 'walnut' ? [68, 52, 42] : [182, 158, 132];
    const grainRgb = variant === 'walnut' ? [42, 30, 24] : [142, 118, 94];

    if (cctx && bctx) {
      cctx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
      cctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y++) {
        const wave =
          Math.sin(y * 0.08) * 0.4 +
          Math.sin(y * 0.27 + 1.4) * 0.35 +
          Math.sin(y * 0.85) * 0.25;
        const streak = (wave * 0.5 + 0.5) * 0.65 + (Math.random() - 0.5) * 0.14;
        const t = Math.max(0, Math.min(1, streak));
        const r = Math.round(baseRgb[0] * (1 - t) + grainRgb[0] * t);
        const g = Math.round(baseRgb[1] * (1 - t) + grainRgb[1] * t);
        const b = Math.round(baseRgb[2] * (1 - t) + grainRgb[2] * t);
        cctx.fillStyle = `rgb(${r},${g},${b})`;
        cctx.fillRect(0, y, size, 1);

        const bumpVal = Math.round(108 + (1 - t) * 44);
        bctx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        bctx.fillRect(0, y, size, 1);
      }

      // Subtle elongated pores
      for (let i = 0; i < 420; i++) {
        const px = Math.random() * size;
        const py = Math.random() * size;
        const len = 10 + Math.random() * 44;
        cctx.fillStyle = 'rgba(20, 14, 10, 0.14)';
        cctx.fillRect(px, py, len, 1);
        bctx.fillStyle = 'rgba(60, 60, 60, 0.3)';
        bctx.fillRect(px, py, len, 1);
      }
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 1.5);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 1.5);
    bumpMap.colorSpace = THREE.NoColorSpace;

    return {
      map: this.trackTexture(map),
      bumpMap: this.trackTexture(bumpMap),
    };
  }

  /** Creates a fine ceramic / soft-touch matte micro-noise bump texture. */
  createMicroNoiseBump(size = 256): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 114 + Math.floor(Math.random() * 28);
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.colorSpace = THREE.NoColorSpace;
    return this.trackTexture(tex);
  }

  /** Creates a fine woven acoustic fabric texture for lounge panels & earcups. */
  createFabricBump(size = 128): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 4) {
        for (let x = 0; x < size; x += 4) {
          const checker = ((x + y) / 4) % 2 === 0;
          ctx.fillStyle = checker ? '#a0a0a0' : '#5a5a5a';
          ctx.fillRect(x, y, 3, 2);
          ctx.fillStyle = checker ? '#606060' : '#969696';
          ctx.fillRect(x + 1, y + 2, 2, 2);
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.colorSpace = THREE.NoColorSpace;
    return this.trackTexture(tex);
  }

  /** Disposes all tracked textures and clears caches. */
  dispose(): void {
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.clear();
    this.textureCache.clear();
    this.gltfCache.clear();
  }
}
