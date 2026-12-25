import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { QualityTier } from '../core/types';

export interface ComposerPipelineOptions {
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
}

/**
 * Restrained post-processing pipeline using selective low-strength bloom.
 * Automatically skipped on mobile/low quality tiers so performance stays crisp
 * and OLED display text remains completely sharp and legible.
 */
export class ComposerPipeline {
  private readonly composer: EffectComposer | null;
  private readonly bloomPass: UnrealBloomPass | null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    quality: QualityTier,
    options: ComposerPipelineOptions = {}
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    if (quality === 'low') {
      this.composer = null;
      this.bloomPass = null;
      return;
    }

    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(safeW, safeH);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Filmic bloom tuned by caller; defaults stay ultra-restrained for the workstation scene.
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(safeW, safeH),
      options.bloomStrength ?? (quality === 'high' ? 0.12 : 0.08),
      options.bloomRadius ?? 0.26,
      options.bloomThreshold ?? 0.94
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
  }

  render(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize(width: number, height: number): void {
    if (!this.composer) return;
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(safeW, safeH);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(safeW, safeH);
    }
  }

  dispose(): void {
    if (this.composer) {
      this.composer.dispose();
    }
  }
}
