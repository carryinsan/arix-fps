import type * as THREE from 'three';
import { MODEL_MANIFEST, TEXTURE_MANIFEST } from './AssetManifest';
import { VeyraGLBLoader } from './GLBLoader';
import { TextureManager } from './TextureManager';

export interface AssetStats {
  manifestModels: number;
  manifestTextures: number;
  cachedModels: number;
  cachedTextures: number;
  cachedMaterials: number;
  failedLoads: number;
}

/**
 * Central V2.6 AssetManager coordinating GLB model loading, 512×512 PNG PBR TextureManager,
 * preloading of core district assets, telemetry, and deterministic GPU disposal.
 */
export class AssetManager {
  public readonly glb: VeyraGLBLoader;
  public readonly textures: TextureManager;

  constructor(renderer?: THREE.WebGLRenderer) {
    this.glb = new VeyraGLBLoader();
    this.textures = new TextureManager(renderer);
  }

  /** Preloads the bundled core GLB models into memory cache without blocking startup on errors. */
  public async preloadCoreAssets(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const ids = Object.keys(MODEL_MANIFEST);
    let done = 0;
    await Promise.all(
      ids.map(async (id) => {
        await this.glb.loadModel(id);
        done++;
        onProgress?.(done, ids.length);
      })
    );
  }

  public getStats(): AssetStats {
    const g = this.glb.getStats();
    const t = this.textures.getStats();
    return {
      manifestModels: Object.keys(MODEL_MANIFEST).length,
      manifestTextures: Object.keys(TEXTURE_MANIFEST).length,
      cachedModels: g.cachedModels,
      cachedTextures: t.cachedTextures,
      cachedMaterials: t.cachedMaterials,
      failedLoads: g.failedLoads
    };
  }

  public dispose(): void {
    this.glb.dispose();
    this.textures.dispose();
  }
}
