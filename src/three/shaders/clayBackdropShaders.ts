import * as THREE from 'three';
import type { ThemeMode } from '../core/types';

/**
 * Layer 1: Graphite #111210 dark base with soft radial lift at scene center
 * (bone #EDEAE2 light base). Lime tint capped <= 10% (`uContrast * uLimeTint`).
 * Includes subtle 8-point decaying pointer ripple.
 */
export function createFbmFieldMaterial(theme: ThemeMode): THREE.ShaderMaterial {
  const dark = theme === 'dark';
  const trail = Array.from({ length: 8 }, () => new THREE.Vector2(0.5, 0.5));
  const weights = new Float32Array(8);

  return new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uTime: { value: 0 },
      uEdgeColor: { value: new THREE.Color(dark ? 0x111210 : 0xe9e5dc) },
      uCenterColor: { value: new THREE.Color(dark ? 0x1d1f1b : 0xf7f4ee) },
      uAccentColor: { value: new THREE.Color(dark ? 0xb7f34a : 0x8fc92b) },
      uContrast: { value: dark ? 0.08 : 0.06 },
      uLimeTint: { value: 1.0 },
      uTrail: { value: trail },
      uTrailWeight: { value: weights },
      uAspect: { value: 1.6 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uEdgeColor;
      uniform vec3 uCenterColor;
      uniform vec3 uAccentColor;
      uniform float uContrast;
      uniform float uLimeTint;
      uniform vec2 uTrail[8];
      uniform float uTrailWeight[8];
      uniform float uAspect;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 centered = (vUv - vec2(0.58, 0.48)) * vec2(uAspect, 1.0);
        float radial = smoothstep(1.25, 0.0, length(centered));

        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 1.4;
        vec2 warp = vec2(0.0);
        float rippleEnergy = 0.0;

        for (int i = 0; i < 8; i++) {
          vec2 tp = (uTrail[i] - 0.5) * vec2(uAspect, 1.0) * 1.4;
          vec2 d = p - tp;
          float dist = length(d) + 0.001;
          float falloff = exp(-dist * 4.5) * uTrailWeight[i];
          warp += (d / dist) * falloff * 0.12;
          rippleEnergy += falloff;
        }

        float t = uTime * 0.055;
        vec2 q = vec2(
          fbm(p + warp + vec2(t, t * 0.5)),
          fbm(p + warp + vec2(-t * 0.45, 3.7))
        );
        float f = fbm(p + 1.4 * q + vec2(1.2, 2.1 + t * 0.35));

        vec3 col = mix(uEdgeColor, uCenterColor, clamp(radial * 0.85 + f * 0.25, 0.0, 1.0));
        // Strictly <= 10% lime tint — no full-screen green wash
        float limeMask = smoothstep(0.62, 0.96, f) * radial * uContrast * uLimeTint;
        col = mix(col, uAccentColor, clamp(limeMask + rippleEnergy * 0.025 * uLimeTint, 0.0, 0.10));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function updateFbmTheme(mat: THREE.ShaderMaterial, theme: ThemeMode): void {
  const dark = theme === 'dark';
  mat.uniforms.uEdgeColor.value.setHex(dark ? 0x111210 : 0xe9e5dc);
  mat.uniforms.uCenterColor.value.setHex(dark ? 0x1d1f1b : 0xf7f4ee);
  mat.uniforms.uAccentColor.value.setHex(dark ? 0xb7f34a : 0x8fc92b);
  mat.uniforms.uContrast.value = dark ? 0.08 : 0.06;
}

/**
 * Layer 2: Perspective anti-aliased signal grid receding to a horizon.
 * Dark mode: lime lines at 6% opacity. Light mode: ink lines at 6% opacity.
 */
export function createSignalGridMaterial(theme: ThemeMode): THREE.ShaderMaterial {
  const dark = theme === 'dark';
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uOffset: { value: 0 },
      uColor: { value: new THREE.Color(dark ? 0xb7f34a : 0x111210) },
      uOpacity: { value: 0.06 },
      uScale: { value: 30.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOffset;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uScale;
      varying vec2 vUv;

      void main() {
        vec2 coord = vec2(vUv.x, vUv.y + uOffset) * uScale;
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.0001));
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);

        float dist = length(vUv - 0.5) * 2.0;
        float fade = smoothstep(1.0, 0.18, dist);
        float alpha = line * fade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function updateSignalGridTheme(mat: THREE.ShaderMaterial, theme: ThemeMode): void {
  mat.uniforms.uColor.value.setHex(theme === 'dark' ? 0xb7f34a : 0x111210);
  mat.uniforms.uOpacity.value = 0.06;
}

/**
 * Graphite clay orb material with a razor-thin 1px-style lime Fresnel rim light.
 * Adapts cleanly to bone clay with subtle dark-lime rim in light mode.
 */
export function createGraphiteRimOrbMaterial(theme: ThemeMode): THREE.ShaderMaterial {
  const dark = theme === 'dark';
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(dark ? 0x1e201c : 0xe9e4da) },
      uShade: { value: new THREE.Color(dark ? 0x111210 : 0xcfc8ba) },
      uRim: { value: new THREE.Color(dark ? 0xb7f34a : 0x5c8b14) },
      uRimStrength: { value: dark ? 0.85 : 0.45 },
      uLightDir: { value: new THREE.Vector3(-0.55, 0.72, 0.42).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uShade;
      uniform vec3 uRim;
      uniform float uRimStrength;
      uniform vec3 uLightDir;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndl = max(dot(N, uLightDir), 0.0);
        vec3 body = mix(uShade, uBase, 0.28 + 0.72 * ndl);
        // Thin crisp 1px-like Fresnel rim light
        float fresnel = smoothstep(0.68, 0.96, 1.0 - max(dot(N, V), 0.0));
        vec3 col = mix(body, uRim, fresnel * uRimStrength);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function updateGraphiteRimOrbTheme(mat: THREE.ShaderMaterial, theme: ThemeMode): void {
  const dark = theme === 'dark';
  mat.uniforms.uBase.value.setHex(dark ? 0x1e201c : 0xe9e4da);
  mat.uniforms.uShade.value.setHex(dark ? 0x111210 : 0xcfc8ba);
  mat.uniforms.uRim.value.setHex(dark ? 0xb7f34a : 0x5c8b14);
  mat.uniforms.uRimStrength.value = dark ? 0.85 : 0.45;
}
