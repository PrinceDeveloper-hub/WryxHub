import * as THREE from 'three';

/**
 * Safely disposes a material and any textures attached to its common PBR slots.
 * Pass `skipTextures` when textures are owned by a shared cache (e.g. AssetManager).
 */
export function disposeMaterial(material: THREE.Material, skipTextures = false): void {
  if (!skipTextures) {
    const rec = material as unknown as Record<string, unknown>;
    const textureKeys = [
      'map',
      'alphaMap',
      'aoMap',
      'bumpMap',
      'displacementMap',
      'emissiveMap',
      'envMap',
      'lightMap',
      'metalnessMap',
      'normalMap',
      'roughnessMap',
      'clearcoatMap',
      'clearcoatNormalMap',
      'clearcoatRoughnessMap',
      'sheenColorMap',
      'sheenRoughnessMap',
      'transmissionMap',
      'thicknessMap',
    ];
    for (const key of textureKeys) {
      const value = rec[key];
      if (value instanceof THREE.Texture) {
        value.dispose();
      }
    }
    if (material instanceof THREE.ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) {
        if (uniform.value instanceof THREE.Texture) {
          uniform.value.dispose();
        }
      }
    }
  }
  material.dispose();
}

/**
 * Recursively disposes geometries (and optionally materials/textures) inside an Object3D tree.
 */
export function disposeObjectTree(
  root: THREE.Object3D,
  options: { disposeMaterials?: boolean; skipTextures?: boolean } = {}
): void {
  const { disposeMaterials = false, skipTextures = true } = options;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh | THREE.Line | THREE.Points;
    if (mesh.geometry && mesh.geometry instanceof THREE.BufferGeometry) {
      geometries.add(mesh.geometry);
    }
    if (disposeMaterials && 'material' in mesh && mesh.material) {
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) materials.add(m);
      } else if (mat instanceof THREE.Material) {
        materials.add(mat);
      }
    }
  });

  for (const geo of geometries) geo.dispose();
  for (const mat of materials) disposeMaterial(mat, skipTextures);
}

/** Clears all children from a group/scene and optionally disposes geometries. */
export function clearObject(root: THREE.Object3D, disposeMaterials = false): void {
  disposeObjectTree(root, { disposeMaterials });
  root.clear();
}
