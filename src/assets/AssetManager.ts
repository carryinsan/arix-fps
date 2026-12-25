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
  streamedRegions: number;
}

/**
 * VEYRA V3.7 AssetManager:
 * Coordinates GLB model loading, 2K/1K PNG PBR TextureManager, and true
 * distance-based on-demand regional asset streaming via AssetStreamingQueue.
 * Startup preloads only the starting Meridian Basin + universal props; distant
 * regional models stream in asynchronously as the camera approaches each region.
 */
export class AssetManager {
  public readonly glb: VeyraGLBLoader;
  public readonly textures: TextureManager;
  private readonly streamQueue: AssetStreamingQueue;
  private readonly requestedRegions = new Set<string>();

  constructor(renderer?: THREE.WebGLRenderer) {
    this.glb = new VeyraGLBLoader();
    this.textures = new TextureManager(renderer);
    this.streamQueue = new AssetStreamingQueue(4);
  }

  /**
   * Preloads only the starting Meridian Basin core assets (6 models) so initial
   * startup stays fast and distant regions stream on-demand by distance.
   */
  public async preloadCoreAssets(
    onProgress?: (loaded: number, total: number) => void
  ): Promise<void> {
    await this.streamRegionAssets('meridian', 10, onProgress);
  }

  /**
   * True distance-based streaming entry point: called by WorldContentStreamer
   * whenever the camera enters proximity of a POI in `regionId`.
   */
  public async streamRegionAssets(
    regionId: string,
    priority = 6,
    onProgress?: (loaded: number, total: number) => void
  ): Promise<number> {
    if (this.requestedRegions.has(regionId)) return 0;
    this.requestedRegions.add(regionId);

    const entries = Object.values(MODEL_MANIFEST).filter((e) =>
      e.regionTags.includes(regionId)
    );
    let done = 0;

    for (const entry of entries) {
      this.streamQueue.enqueue(entry.id, priority, async () => {
        await this.glb.loadModel(entry.id);
        done++;
        onProgress?.(done, entries.length);
      });
    }

    await this.streamQueue.drain();
    return entries.length;
  }

  public hasRequestedRegion(regionId: string): boolean {
    return this.requestedRegions.has(regionId);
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
      failedLoads: g.failedLoads,
      streamedRegions: this.requestedRegions.size
    };
  }

  public dispose(): void {
    this.streamQueue.clear();
    this.requestedRegions.clear();
    this.glb.dispose();
    this.textures.dispose();
  }
}
