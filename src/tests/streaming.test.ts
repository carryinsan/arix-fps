import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import { QUALITY_PRESETS } from '../config/world.config';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { WorldContentStreamer } from '../world/streaming/WorldContentStreamer';
import { AssetManager } from '../assets/AssetManager';
import { ArchitecturalPalette } from '../world/buildings/ModularKits';
import { disposeObject3D, getMemoryDisposalStats } from '../quality/MemoryManager';

describe('VEYRA V2.7 World Content Streaming, 3-State LOD & Complete GPU Resource Disposal', () => {
  it('transitions districts across detailed, simplified, and unloaded states and disposes non-shared geometries', () => {
    const heightmap = new VeyraHeightmap(202607);
    const addedColliders = new Set<string>();

    const streamer = new WorldContentStreamer(
      heightmap,
      QUALITY_PRESETS.medium,
      undefined,
      {
        onDistrictCollidersAdded: (id) => addedColliders.add(id),
        onDistrictCollidersRemoved: (id) => addedColliders.delete(id)
      }
    );

    streamer.update(-350, -200, 0.016, true);
    const statsNearMeridian = streamer.getStats();
    expect(statsNearMeridian.detailed).toBeGreaterThanOrEqual(2);
    expect(statsNearMeridian.simplified).toBeGreaterThanOrEqual(1);
    expect(statsNearMeridian.totalActive).toBeLessThan(20);
    expect(addedColliders.has('meridian-city')).toBe(true);
    expect(addedColliders.has('southpoint-airfield')).toBe(false);

    const beforeDisposed = getMemoryDisposalStats().disposedGeometries;

    streamer.update(2150, 2150, 0.016, true);
    expect(addedColliders.has('southpoint-airfield')).toBe(true);
    expect(addedColliders.has('meridian-city')).toBe(false);

    const afterDisposed = getMemoryDisposalStats().disposedGeometries;
    expect(afterDisposed).toBeGreaterThan(beforeDisposed);

    streamer.dispose();
    expect(streamer.getStats().totalActive).toBe(0);
    expect(addedColliders.size).toBe(0);
  });

  it('preserves shared GLB template geometry when district clones are unloaded, and disposes only on GLBLoader.dispose()', () => {
    const assets = new AssetManager();
    const sharedGeom = new THREE.BoxGeometry(2, 5, 2);
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
    const geomDisposeSpy = vi.spyOn(sharedGeom, 'dispose');
    const matDisposeSpy = vi.spyOn(sharedMat, 'dispose');

    const template = new THREE.Group();
    template.add(new THREE.Mesh(sharedGeom, sharedMat));
    assets.glb.registerTemplate('test_tower', template);

    const cloneA = assets.glb.getCachedClone('test_tower')!;
    const cloneB = assets.glb.getCachedClone('test_tower')!;
    expect(cloneA).not.toBeNull();
    expect(cloneB).not.toBeNull();

    disposeObject3D(cloneA, true, false);
    expect(geomDisposeSpy).not.toHaveBeenCalled();
    expect(matDisposeSpy).not.toHaveBeenCalled();

    disposeObject3D(cloneB, false, false);
    expect(geomDisposeSpy).not.toHaveBeenCalled();

    assets.dispose();
    expect(geomDisposeSpy).toHaveBeenCalledTimes(1);
    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('explicitly disposes ArchitecturalPalette owned materials without double-disposing TextureManager cache', () => {
    const assets = new AssetManager();
    const palette = new ArchitecturalPalette(assets);

    const countsBefore = palette.getOwnedResourceCounts();
    expect(countsBefore.materials).toBeGreaterThanOrEqual(18);

    const ownedSpy = vi.spyOn(palette.glassDome, 'dispose');
    const overrideSpy = vi.spyOn(palette.darkConcrete, 'dispose');
    const cachedTexMgrSpy = vi.spyOn(palette.concrete, 'dispose');

    palette.dispose();

    expect(ownedSpy).toHaveBeenCalledTimes(1);
    expect(overrideSpy).toHaveBeenCalledTimes(1);
    expect(cachedTexMgrSpy).not.toHaveBeenCalled();
    expect(palette.getOwnedResourceCounts().materials).toBe(0);

    // TextureManager still owns and disposes cached PBR materials on shutdown
    assets.dispose();
    expect(cachedTexMgrSpy).toHaveBeenCalledTimes(1);
  });

  it('streams regional GLB packs on-demand by camera distance rather than preloading distant regions', () => {
    const heightmap = new VeyraHeightmap(202607);
    const assets = new AssetManager();
    const loadSpy = vi.spyOn(assets.glb, 'loadModel').mockResolvedValue(new THREE.Group());

    const streamer = new WorldContentStreamer(heightmap, QUALITY_PRESETS.medium, assets);

    // Near Meridian City (-350, -200): should request meridian, NOT distant frostpeak or suncoast
    streamer.update(-350, -200, 0.016, true);
    expect(assets.hasRequestedRegion('meridian')).toBe(true);
    expect(assets.hasRequestedRegion('frostpeak')).toBe(false);
    expect(assets.hasRequestedRegion('suncoast')).toBe(false);

    // Move camera to Frostpeak Highlands (-1800, -1850): should dynamically trigger frostpeak
    streamer.update(-1800, -1850, 0.016, true);
    expect(assets.hasRequestedRegion('frostpeak')).toBe(true);
    expect(assets.hasRequestedRegion('suncoast')).toBe(false);

    loadSpy.mockRestore();
    streamer.dispose();
    assets.dispose();
  });

  it('automatically refreshes an already-active detailed district once asynchronously loaded regional GLBs arrive', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const assets = new AssetManager();

    let resolveAsyncLoad!: () => void;
    const gate = new Promise<void>((res) => {
      resolveAsyncLoad = res;
    });

    const loadSpy = vi.spyOn(assets.glb, 'loadModel').mockImplementation(async (id: string) => {
      await gate;
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.MeshStandardMaterial({ color: 0x22aa44 })
      );
      mesh.name = `async_loaded_${id}`;
      g.add(mesh);
      assets.glb.registerTemplate(id, g);
      return g;
    });

    const streamer = new WorldContentStreamer(heightmap, QUALITY_PRESETS.medium, assets);

    // Arrive directly at Pineglass Village (-1200, -1500) BEFORE async Frostpeak GLBs finish loading
    streamer.update(-1200, -1500, 0.016, true);
    const hasLoadedMesh = () => {
      let found = false;
      streamer.group.traverse((obj) => {
        if (obj.name === 'async_loaded_chalet_module') found = true;
      });
      return found;
    };
    expect(hasLoadedMesh()).toBe(false);

    // Resolve async GLB loads and flush promise queue
    resolveAsyncLoad();
    await new Promise((r) => setTimeout(r, 25));

    // WorldContentStreamer must have automatically rebuilt Pineglass Village with the real GLB mesh!
    expect(hasLoadedMesh()).toBe(true);

    loadSpy.mockRestore();
    streamer.dispose();
    assets.dispose();
  });
});
