import * as THREE from 'three';

/**
 * Restrained atmospheric deep-space nebula wisps rendered via smooth procedural GLSL planes.
 * Adds subtle navy, cyan, and lime depth behind the starfield — zero purple, zero cartoon clouds.
 */
export class AtmosphericBackdrop {
  public readonly group = new THREE.Group();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(initialThemeMix: number) {
    const wisps: {
      x: number;
      y: number;
      z: number;
      w: number;
      h: number;
      color: string;
      opacity: number;
      phase: number;
    }[] = [
      // Deep navy-cyan ambient pool across lower-center / right space
      { x: 5.5, y: 1.2, z: -22, w: 32, h: 24, color: '#0f4c64', opacity: 0.24, phase: 0.0 },
      // Subtle cyan atmospheric depth upper-left edge
      { x: -11.0, y: 5.2, z: -23, w: 28, h: 20, color: '#0d314a', opacity: 0.22, phase: 2.1 },
      // Ultra-restrained lime-teal ambient breath upper-right behind hero core
      { x: 10.5, y: 5.8, z: -21, w: 24, h: 18, color: '#2b4a1e', opacity: 0.16, phase: 4.0 },
      // Soft charcoal-navy lower depth band
      { x: -3.5, y: -7.5, z: -24, w: 36, h: 20, color: '#0b2538', opacity: 0.19, phase: 1.3 },
    ];

    wisps.forEach((wisp) => {
      const geo = new THREE.PlaneGeometry(wisp.w, wisp.h);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(wisp.color) },
          uOpacity: { value: wisp.opacity },
          uPhase: { value: wisp.phase },
          uThemeMix: { value: initialThemeMix },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uPhase;
          uniform float uThemeMix;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            // Subtle slow organic drift in atmospheric density
            p.x += sin(p.y * 2.1 + uTime * 0.08 + uPhase) * 0.11;
            p.y += cos(p.x * 1.9 - uTime * 0.07 + uPhase) * 0.09;
            float d = length(p);
            float falloff = pow(max(0.0, 1.0 - d), 2.55);
            float alpha = falloff * uOpacity * (1.0 - uThemeMix);
            gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
          }
        `,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(wisp.x, wisp.y, wisp.z);
      this.group.add(mesh);
      this.geometries.push(geo);
      this.materials.push(mat);
    });
  }

  public update(t: number, themeMix: number, pointerX: number, pointerY: number): void {
    this.group.position.x = -pointerX * 0.45;
    this.group.position.y = -pointerY * 0.3;
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].uniforms.uTime.value = t;
      this.materials[i].uniforms.uThemeMix.value = themeMix;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
