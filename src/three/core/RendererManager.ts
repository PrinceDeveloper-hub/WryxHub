import * as THREE from 'three';
import { getAdaptivePixelRatio, isWebGLAvailable } from '../utils/capabilities';
import type { QualityTier } from './types';

export interface RendererOptions {
  canvas?: HTMLCanvasElement;
  quality: QualityTier;
  alpha?: boolean;
  preserveDrawingBuffer?: boolean;
  shadows?: boolean;
}

/**
 * Central manager for WebGLRenderer instances.
 *
 * Keeps browser WebGL context usage strictly bounded:
 * - Primary interactive stages can request a dedicated renderer bound straight
 *   to their canvas for zero-copy 60fps rendering + postprocessing.
 * - Secondary inline scene cards share ONE pooled offscreen WebGLRenderer
 *   and blit frames into lightweight 2D canvases only while visible on screen.
 */
export class RendererManager {
  private static sharedInstance: THREE.WebGLRenderer | null = null;
  private static sharedRefCount = 0;

  /** Creates a properly calibrated PBR WebGLRenderer for WryxHub. */
  static createRenderer(options: RendererOptions): THREE.WebGLRenderer | null {
    if (!isWebGLAvailable()) return null;

    const renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: options.quality !== 'low',
      alpha: options.alpha ?? false,
      powerPreference: options.quality === 'low' ? 'low-power' : 'high-performance',
      // Keep rendered pixels intact when demand-rendering or reduced-motion pauses the rAF loop.
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true,
      stencil: false,
    });

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(getAdaptivePixelRatio(options.quality));

    const enableShadows = options.shadows ?? options.quality !== 'low';
    renderer.shadowMap.enabled = enableShadows;
    if (enableShadows) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }

    return renderer;
  }

  /** Acquires the single shared WebGLRenderer for pooled multi-scene rendering. */
  static acquireShared(quality: QualityTier): THREE.WebGLRenderer | null {
    if (!RendererManager.sharedInstance) {
      const created = RendererManager.createRenderer({
        quality,
        alpha: false,
        preserveDrawingBuffer: true,
        shadows: quality !== 'low',
      });
      if (!created) return null;
      RendererManager.sharedInstance = created;
    }
    RendererManager.sharedRefCount += 1;
    return RendererManager.sharedInstance;
  }

  /** Releases a reference to the shared WebGLRenderer; disposes when count reaches 0. */
  static releaseShared(): void {
    RendererManager.sharedRefCount = Math.max(0, RendererManager.sharedRefCount - 1);
    if (RendererManager.sharedRefCount === 0 && RendererManager.sharedInstance) {
      RendererManager.sharedInstance.dispose();
      RendererManager.sharedInstance = null;
    }
  }

  /** Resizes a renderer cleanly with adaptive pixel ratio. */
  static resize(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    quality: QualityTier
  ): void {
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    renderer.setPixelRatio(getAdaptivePixelRatio(quality));
    renderer.setSize(safeW, safeH, false);
  }

  /**
   * Registers WebGL context loss / restoration listeners on a renderer canvas.
   * Returns an unsubscribe cleanup callback.
   */
  static bindContextListeners(
    renderer: THREE.WebGLRenderer,
    onLost: () => void,
    onRestored: () => void
  ): () => void {
    const canvas = renderer.domElement;
    const handleLost = (event: Event) => {
      event.preventDefault();
      onLost();
    };
    const handleRestored = () => onRestored();
    canvas.addEventListener('webglcontextlost', handleLost, false);
    canvas.addEventListener('webglcontextrestored', handleRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost, false);
      canvas.removeEventListener('webglcontextrestored', handleRestored, false);
    };
  }
}
