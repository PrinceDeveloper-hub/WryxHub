import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createFbmFieldMaterial,
  createSignalGridMaterial,
  updateFbmTheme,
  updateSignalGridTheme,
} from '@/three/shaders/clayBackdropShaders';
import { prefersReducedMotion, readDocumentTheme } from '@/three/utils/capabilities';

/**
 * Lightweight auth backdrop: reuses ONLY the FBM shader field and 6% signal grid
 * from the landing page (no orbs, no dust, no node network, no pointer tilt, no cursor).
 * Renders a single still frame under `prefers-reduced-motion`.
 */
export function AuthBackdrop() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true,
      });
    } catch {
      canvas.remove();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 100);
    camera.position.set(0, 1.4, 7.2);
    camera.lookAt(0, 0.1, 0);

    const theme = readDocumentTheme();
    const fbmMat = createFbmFieldMaterial(theme);
    const fbmQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fbmMat);
    fbmQuad.frustumCulled = false;
    fbmQuad.renderOrder = -100;
    scene.add(fbmQuad);

    const gridMat = createSignalGridMaterial(theme);
    const gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), gridMat);
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = -0.82;
    scene.add(gridPlane);

    const resize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      fbmMat.uniforms.uAspect.value = w / h;
    };
    resize();

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let disposed = false;
    let offset = 0;
    let last = performance.now();

    const draw = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!reduced) {
        fbmMat.uniforms.uTime.value += dt;
        offset += dt * 0.025;
        gridMat.uniforms.uOffset.value = offset;
      }
      renderer.render(scene, camera);
      if (!reduced && !document.hidden) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const obs = new MutationObserver(() => {
      const next = readDocumentTheme();
      updateFbmTheme(fbmMat, next);
      updateSignalGridTheme(gridMat, next);
      renderer.render(scene, camera);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    const onResize = () => {
      resize();
      renderer.render(scene, camera);
    };
    const onVis = () => {
      if (!document.hidden && !reduced && !disposed) {
        last = performance.now();
        rafId = requestAnimationFrame(draw);
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    draw(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      obs.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      fbmQuad.geometry.dispose();
      fbmMat.dispose();
      gridPlane.geometry.dispose();
      gridMat.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{ backgroundColor: 'var(--bg)' }}
    />
  );
}
