import type * as THREE from 'three';
import { MODEL_MANIFEST, TEXTURE_MANIFEST } from './AssetManifest';
import { VeyraGLBLoader } from './GLBLoader';
import { TextureManager } from './TextureManager';
import { AssetStreamingQueue } from '../world/streaming/AssetStreamingQueue';

export interface AssetStats {
  manifestModels: number;
  manifestTextures: number;
  cachedModels: number;
  cachedTextures: number;
  cachedMaterials: number;
  failedLoads: number;
}

/**
 * Central V3 AssetManager coordinating GLB model loading, 1024px/512px PNG PBR TextureManager,
 * priority-queued preloading of core district assets, telemetry, and deterministic GPU disposal.
 */
export class AssetManager {
  public readonly glb: VeyraGLBLoader;
  public readonly textures: TextureManager;
  private readonly streamQueue: AssetStreamingQueue;

  constructor(renderer?: THREE.WebGLRenderer) {
    this.glb = new VeyraGLBLoader();
    this.textures = new TextureManager(renderer);
    this.streamQueue = new AssetStreamingQueue(4);
  }

  /** Preloads the bundled core GLB models with Meridian landmarks prioritized first. */
  public async preloadCoreAssets(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    const entries = Object.values(MODEL_MANIFEST);
    let done = 0;

    for (const entry of entries) {
      const priority = entry.regionTags.includes('meridian') ? 10 : entry.category === 'landmarks' ? 8 : 5;
      this.streamQueue.enqueue(entry.id, priority, async () => {
        await this.glb.loadModel(entry.id);
        done++;
        onProgress?.(done, entries.length);
      });
    }

    await this.streamQueue.drain();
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
    this.streamQueue.clear();
    this.glb.dispose();
    this.textures.dispose();
  }
}
