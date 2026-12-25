import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MODEL_MANIFEST, type ModelAssetEntry } from './AssetManifest';
import { disposeObject3D } from '../quality/MemoryManager';

/**
 * Loads binary glTF 2.0 (.glb) 3D models with Meshopt compression support,
 * in-memory template caching (preventing duplicate network fetches),
 * shared-geometry ownership tagging (preventing district unloads from disposing
 * cached GPU buffers), shadow setup, and automatic fallback geometry.
 */
export class VeyraGLBLoader {
  private readonly loader: GLTFLoader;
  private readonly cache = new Map<string, THREE.Group>();
  private readonly pending = new Map<string, Promise<THREE.Group>>();
  private failedCount = 0;

  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  /** Tags all geometries and materials inside a cached template as cache-owned shared assets. */
  private markSharedTemplate(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.geometry) {
          obj.geometry.userData.sharedAsset = true;
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            m.userData.sharedAsset = true;
          }
        }
      }
    });
  }

  public async loadModel(id: string): Promise<THREE.Group> {
    const cached = this.cache.get(id);
    if (cached) {
      return cached.clone(true);
    }

    const inflight = this.pending.get(id);
    if (inflight) {
      const template = await inflight;
      return template.clone(true);
    }

    const entry = MODEL_MANIFEST[id];
    if (!entry) {
      return this.buildFallback(id, [4, 4, 4], 0x888888, false);
    }

    const promise = new Promise<THREE.Group>((resolve) => {
      this.loader.load(
        entry.url,
        (gltf) => {
          const root = gltf.scene;
          root.name = `glb_${id}`;
          this.markSharedTemplate(root);
          this.cache.set(id, root);
          this.pending.delete(id);
          resolve(root);
        },
        undefined,
        () => {
          this.failedCount++;
          const fb = this.buildFallbackFromEntry(entry);
          this.markSharedTemplate(fb);
          this.cache.set(id, fb);
          this.pending.delete(id);
          resolve(fb);
        }
      );
    });

    this.pending.set(id, promise);
    const template = await promise;
    return template.clone(true);
  }

  /** Synchronously clones an already-cached GLB model (returns null if not yet cached). */
  public getCachedClone(id: string): THREE.Group | null {
    const cached = this.cache.get(id);
    return cached ? cached.clone(true) : null;
  }

  /** Registers an externally constructed or preloaded template in the shared cache. */
  public registerTemplate(id: string, template: THREE.Group): void {
    this.markSharedTemplate(template);
    this.cache.set(id, template);
  }

  private buildFallbackFromEntry(entry: ModelAssetEntry): THREE.Group {
    return this.buildFallback(entry.id, entry.fallbackSize, entry.fallbackColor, true);
  }

  private buildFallback(
    id: string,
    size: [number, number, number],
    color: number,
    shared: boolean
  ): THREE.Group {
    const group = new THREE.Group();
    group.name = `fallback_${id}`;
    const geom = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    if (shared) {
      geom.userData.sharedAsset = true;
      mat.userData.sharedAsset = true;
    }
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = size[1] * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  public getStats(): { cachedModels: number; failedLoads: number } {
    return {
      cachedModels: this.cache.size,
      failedLoads: this.failedCount
    };
  }

  public dispose(): void {
    for (const grp of this.cache.values()) {
      disposeObject3D(grp, true, true);
    }
    this.cache.clear();
    this.pending.clear();
  }
}
