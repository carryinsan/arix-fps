import * as THREE from 'three';
import type { QualitySettings } from '../../config/world.config';
import { POI_DATA } from '../locations/poi.data';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import type { AssetManager } from '../../assets/AssetManager';
import { POIGenerator, type BuiltDistrict } from '../buildings/POIGenerator';
import type { ColliderBox } from '../buildings/ModularKits';
import { LODManager, type ContentLOD } from '../../quality/LODManager';
import { disposeObject3D } from '../../quality/MemoryManager';

export interface DistrictColliderCallbacks {
  onDistrictCollidersAdded?: (poiId: string, boxes: ColliderBox[]) => void;
  onDistrictCollidersRemoved?: (poiId: string) => void;
}

interface ActiveDistrictEntry {
  level: 'detailed' | 'simplified';
  built: BuiltDistrict;
}

/**
 * VEYRA V3.8 WorldContentStreamer:
 * Streams all 20 POI districts dynamically around the camera with 3 LOD tiers
 * ('detailed', 'simplified', 'unloaded'), triggers distance-based on-demand
 * regional GLB streaming via AssetManager, and automatically refreshes active
 * detailed districts once async regional GLB packs finish loading (eliminating
 * teleport/streaming fallback race conditions).
 */
export class WorldContentStreamer {
  public readonly group: THREE.Group;
  private readonly poiGenerator: POIGenerator;
  private readonly lodManager: LODManager;
  private readonly assets?: AssetManager;
  private readonly callbacks: DistrictColliderCallbacks;
  private readonly active = new Map<string, ActiveDistrictEntry>();
  private forceAllVisible = false;
  private disposed = false;

  constructor(
    heightmap: VeyraHeightmap,
    quality: QualitySettings,
    assets?: AssetManager,
    callbacks: DistrictColliderCallbacks = {}
  ) {
    this.group = new THREE.Group();
    this.group.name = 'world_content_streamer_group';
    this.assets = assets;
    this.poiGenerator = new POIGenerator(heightmap, assets);
    this.lodManager = new LODManager(quality);
    this.callbacks = callbacks;
  }

  public setQuality(quality: QualitySettings): void {
    this.lodManager.setQuality(quality);
  }

  public setForceOverviewSilhouettes(force: boolean): void {
    this.forceAllVisible = force;
  }

  /** Rebuilds any active detailed districts in `regionId` once their async GLBs finish loading. */
  public refreshRegionDistricts(regionId: string): number {
    if (this.disposed) return 0;
    let refreshed = 0;
    for (const poi of POI_DATA) {
      if (poi.region !== regionId) continue;
      const existing = this.active.get(poi.id);
      if (!existing || existing.level !== 'detailed') continue;
      this.unloadDistrict(poi.id, existing);
      const built = this.poiGenerator.buildDistrict(poi, 'detailed');
      this.group.add(built.group);
      this.active.set(poi.id, { level: 'detailed', built });
      if (built.colliders.length > 0) {
        this.callbacks.onDistrictCollidersAdded?.(poi.id, built.colliders);
      }
      refreshed++;
    }
    return refreshed;
  }

  /** Evaluates distance to all 20 POIs and streams detailed/simplified/unloaded states + regional assets. */
  public update(camX: number, camZ: number, dt = 0.016, forceImmediate = false): void {
    let rebuildBudget = forceImmediate ? 20 : 2;

    for (const poi of POI_DATA) {
      const dist = Math.hypot(poi.x - camX, poi.z - camZ);
      const existing = this.active.get(poi.id);
      const currentLod: ContentLOD = existing ? existing.level : 'unloaded';

      // True distance-based on-demand regional GLB streaming with post-load district refresh
      if (this.assets && dist < 900 && !this.assets.hasRequestedRegion(poi.region)) {
        const priority = dist < 600 ? 9 : 5;
        const targetRegion = poi.region;
        void this.assets.streamRegionAssets(targetRegion, priority).then((loadedCount) => {
          if (loadedCount > 0 && !this.disposed) {
            this.refreshRegionDistricts(targetRegion);
          }
        });
      }

      let targetLod = this.lodManager.evaluateDistrictLOD(dist, currentLod);
      if (this.forceAllVisible && targetLod === 'unloaded') {
        targetLod = 'simplified';
      }

      if (targetLod === currentLod) continue;

      if (targetLod === 'unloaded') {
        if (existing) {
          this.unloadDistrict(poi.id, existing);
        }
        continue;
      }

      if (rebuildBudget <= 0) continue;
      rebuildBudget--;

      if (existing) {
        this.unloadDistrict(poi.id, existing);
      }

      const built = this.poiGenerator.buildDistrict(poi, targetLod);
      this.group.add(built.group);
      this.active.set(poi.id, { level: targetLod, built });

      if (targetLod === 'detailed' && built.colliders.length > 0) {
        this.callbacks.onDistrictCollidersAdded?.(poi.id, built.colliders);
      }
    }

    for (const entry of this.active.values()) {
      for (const anim of entry.built.animatedObjects) {
        anim.obj.rotation.y += anim.speed * dt;
      }
    }
  }

  private unloadDistrict(poiId: string, entry: ActiveDistrictEntry): void {
    this.group.remove(entry.built.group);
    disposeObject3D(entry.built.group, false);
    this.active.delete(poiId);
    if (entry.level === 'detailed') {
      this.callbacks.onDistrictCollidersRemoved?.(poiId);
    }
  }

  public getStats(): { detailed: number; simplified: number; totalActive: number } {
    let detailed = 0;
    let simplified = 0;
    for (const e of this.active.values()) {
      if (e.level === 'detailed') detailed++;
      else simplified++;
    }
    return { detailed, simplified, totalActive: this.active.size };
  }

  public dispose(): void {
    this.disposed = true;
    for (const [id, entry] of [...this.active.entries()]) {
      this.unloadDistrict(id, entry);
    }
    this.poiGenerator.dispose();
  }
}
