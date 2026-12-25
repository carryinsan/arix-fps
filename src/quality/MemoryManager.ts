import * as THREE from 'three';

let disposedGeometries = 0;
let disposedMaterials = 0;

/**
 * Recursively disposes Three.js geometries inside an Object3D subtree.
 * Geometries tagged with `userData.sharedAsset === true` (owned by the GLB asset cache)
 * are preserved during normal district unloads unless `disposeSharedFlag` is explicitly true.
 * Shared materials from ArchitecturalPalette / TextureManager are optionally preserved.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  disposeMaterialsFlag = false,
  disposeSharedFlag = false
): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        const isShared = obj.geometry.userData?.sharedAsset === true;
        if (!isShared || disposeSharedFlag) {
          obj.geometry.dispose();
          disposedGeometries++;
        }
      }
      if (disposeMaterialsFlag && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const isSharedMat = m.userData?.sharedAsset === true;
          if (!isSharedMat || disposeSharedFlag) {
            m.dispose();
            disposedMaterials++;
          }
        }
      }
    }
  });
}

export function getMemoryDisposalStats(): {
  disposedGeometries: number;
  disposedMaterials: number;
} {
  return { disposedGeometries, disposedMaterials };
}
