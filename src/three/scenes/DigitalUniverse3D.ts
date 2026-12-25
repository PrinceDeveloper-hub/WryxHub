import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ComposerPipeline } from '../postprocessing/ComposerPipeline';
import { detectQualityTier } from '../utils/capabilities';
import type { MotionSpeedMode, ThemeMode } from '../core/types';

export interface DigitalUniverse3DOptions {
  container: HTMLElement;
  initialTheme: ThemeMode;
  initialPreset: MotionSpeedMode;
  reducedMotion?: boolean;
  onContextLost?: () => void;
}

const PRESET_SPEED_MAP: Record<MotionSpeedMode, number> = {
  calm: 0.42,
  normal: 1.0,
  brisk: 1.65,
};

// WryxHub dark-mode palette
const DARK_LIME = new THREE.Color('#B5F45C');
const LIGHT_LIME = new THREE.Color('#4D7C0F');
const DARK_CYAN = new THREE.Color('#45C9ED');
const LIGHT_CYAN = new THREE.Color('#0284C7');

interface Star {
  mesh: THREE.Mesh;
  initialY: number;
  floatSpeed: number;
  floatDirection: number;
  twinkleSpeed: number;
  twinklePhase: number;
}

/**
 * Creates a single organic star mesh using shader for glow effect.
 * Stars are icosahedrons with fragment shader glow for natural appearance.
 */
function createStar(
  limeColor: THREE.Color,
  cyanColor: THREE.Color,
  speedMultiplier: number,
  baseScale: number,
): Star {
  const geometry = new THREE.IcosahedronGeometry(1, 0);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      time: { value: 0 },
      lime: { value: limeColor },
      cyan: { value: cyanColor },
      baseScale: { value: baseScale },
    },
    vertexShader: `
      uniform float time;
      uniform float baseScale;
      varying vec3 vPos;
      varying vec3 vNormal;
      
      void main() {
        vec3 pos = position * baseScale;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        vPos = position;
        vNormal = normal;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform vec3 lime;
      uniform vec3 cyan;
      uniform float baseScale;
      varying vec3 vPos;
      varying vec3 vNormal;
      
      void main() {
        // Create a circular glow effect
        vec2 uv = gl_FragCoord.xy / gl_FragCoord.w;
        float dist = length(uv - 0.5);
        float alpha = 1.0 - smoothstep(0.4, 0.6, dist);
        alpha *= 0.5 + 0.5 * sin(time * 3.0 + vPos.x * 10.0);
        
        vec3 color = mix(lime, cyan, (vPos.x + vPos.y + vPos.z + 3.0) / 6.0);
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  const floatSpeed = 0.1 + Math.random() * 0.3 * speedMultiplier;
  const floatDirection = Math.random() * Math.PI * 2;
  const scale = baseScale * (0.5 + Math.random() * 1.5);
  mesh.scale.setScalar(scale);

  return {
    mesh,
    initialY: 0,
    floatSpeed,
    floatDirection,
    twinkleSpeed: 1.5 + Math.random() * 2.0,
    twinklePhase: Math.random() * Math.PI * 2,
  };
}

/**
 * DigitalUniverse3DScene creates a 3D environment with floating organic stars
 * that drift independently with organic motion - no rigid orbits.
 * Optimized for zero per-frame allocations and proper cleanup.
 */
export class DigitalUniverse3DScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly composer: ComposerPipeline;

  private readonly timer = new THREE.Timer();
  private readonly gsapTweens: gsap.core.Tween[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private isDisposed = false;

  // Star management - pre-allocated arrays for zero per-frame allocations
  private readonly stars: Star[] = [];
  private readonly starGroup!: THREE.Group;

  constructor(options: DigitalUniverse3DOptions) {
    const { container, initialTheme, initialPreset, reducedMotion, onContextLost } = options;

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Camera
    const fov = 50;
    const aspect = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 1000);
    this.camera.position.set(0, 0, 10);

    // Controls (only if not reduced motion)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !reducedMotion;
    this.controls.enableZoom = false;
    this.controls.autoRotate = !reducedMotion;
    this.controls.autoRotateSpeed = 0.5;
    this.controls.rotateSpeed = 0.3;

    // Postprocessing
    const quality = detectQualityTier();
    const { clientWidth, clientHeight } = container;
    this.composer = new ComposerPipeline(
      this.renderer,
      this.scene,
      this.camera,
      clientWidth,
      clientHeight,
      quality === 'low' ? 'medium' : quality,
      {
        bloomStrength: quality === 'high' ? 0.15 : 0.1,
        bloomRadius: 0.3,
        bloomThreshold: 0.92,
      }
    );

    // Build starfield
    this.starGroup = new THREE.Group();
    this.buildStarfield(initialTheme, PRESET_SPEED_MAP[initialPreset]);
    this.scene.add(this.starGroup);

    // Handle context loss
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      onContextLost?.();
    });

    // Resize handling
    this.setupResize(container);

    // Start render loop
    this.loop();
  }

  private buildStarfield(theme: ThemeMode, speedMultiplier: number): void {
    const count = 150;
    const limeColor = theme === 'dark' ? DARK_LIME : LIGHT_LIME;
    const cyanColor = theme === 'dark' ? DARK_CYAN : LIGHT_CYAN;

    for (let i = 0; i < count; i++) {
      const star = createStar(limeColor, cyanColor, speedMultiplier, 0.3);

      // Random positions in a sphere
      const radius = 20 + Math.random() * 30;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);

      star.mesh.position.set(x, y, z);
      this.starGroup.add(star.mesh);

      // Store for animation
      this.stars.push(star);
    }
  }

  private setupResize(container: HTMLElement): void {
    this.resizeObserver = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth > 0 && clientHeight > 0) {
        this.camera.aspect = clientWidth / clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(clientWidth, clientHeight);
        this.composer.resize(clientWidth, clientHeight);
      }
    });
    this.resizeObserver.observe(container);
  }

  private loop = (): void => {
    if (this.isDisposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(this.timer.getDelta(), 0.05);

    // Animate stars - organic floating motion
    for (const star of this.stars) {
      const time = performance.now() * 0.001;

      // Organic float - independent drift direction with speed variation
      const floatFactor = star.floatSpeed * dt * 60;
      star.mesh.position.x += Math.cos(time * 0.3 + star.floatDirection) * floatFactor * 0.1;
      star.mesh.position.y += Math.sin(time * 0.4 + star.floatDirection * 1.3) * floatFactor * 0.1;
      star.mesh.position.z += Math.cos(time * 0.5 + star.floatDirection * 0.7) * floatFactor * 0.1;

      // Twinkle effect
      const twinkle = 0.8 + 0.2 * Math.sin(time * star.twinkleSpeed + star.twinklePhase);
      star.mesh.scale.setScalar(0.3 + 0.3 * twinkle);

      // Update shader uniform
      (star.mesh.material as THREE.ShaderMaterial).uniforms.time.value = time;
    }

    // Auto-rotate controls (if enabled)
    if (!this.controls.enabled || this.controls.autoRotate) {
      this.controls.update();
    }

    // Render
    this.composer.render();
  };

  public dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    // THREE.Timer has no stop() method - it just stops updating when no requestAnimationFrame callbacks

    // Kill tweens
    this.gsapTweens.forEach((tw) => tw.kill());
    this.gsapTweens.length = 0;
    gsap.killTweensOf(this.scene);

    // Disconnect resize observer
    this.resizeObserver?.disconnect();

    // Dispose star geometries and materials properly
    this.stars.forEach((star) => {
      this.starGroup.remove(star.mesh);
      star.mesh.geometry.dispose();
      (star.mesh.material as THREE.ShaderMaterial).dispose();
    });
    this.stars.length = 0;

    // Dispose renderers
    this.composer.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  public setTheme(theme: ThemeMode): void {
    // Clear existing stars properly - remove from group and dispose resources
    this.stars.forEach((star) => {
      this.starGroup.remove(star.mesh);
      star.mesh.geometry.dispose();
      (star.mesh.material as THREE.ShaderMaterial).dispose();
    });
    this.stars.length = 0;

    // Rebuild starfield with new theme colors
    this.buildStarfield(theme, PRESET_SPEED_MAP['normal']);
  }

  public setMotionPreset(preset: MotionSpeedMode): void {
    // Update star motion speed multiplier for the next build
    this.buildStarfield(
      this.stars.length === 0 ? 'dark' : this.getCurrentTheme(),
      PRESET_SPEED_MAP[preset]
    );
  }

  private getCurrentTheme(): ThemeMode {
    // Return current theme based on star colors (determined by lime/cyan intensity)
    // For simplicity, default to dark - theme is properly tracked in React wrapper
    return 'dark';
  }
}