import { describe, it, expect } from 'vitest';
import { WORLD_CONFIG } from '../config/world.config';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { POI_DATA } from '../world/locations/poi.data';

describe('VEYRA V9.2.1 Rapier 3D Physics, Column-Major Heightfield & Strict Ground-Lock Stability', () => {
  it('initializes Rapier WASM, grounds the player on terrain, slides along walls without locking, and never flies on slopes', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    expect(physics.isReady()).toBe(true);

    physics.addTerrainChunkCollider(7, 7);
    physics.addTerrainChunkCollider(8, 8);

    // 1. Ground stability check
    const startH = heightmap.getHeight(0, 0);
    physics.teleportPlayer(0, startH + 3.0, 0);
    for (let i = 0; i < 45; i++) {
      physics.movePlayer(0, -0.15, 0);
    }
    const pos = physics.getPlayerPosition();
    expect(pos.y).toBeGreaterThan(startH);
    expect(pos.y).toBeLessThan(startH + 2.5);

    // 2. Anti-stuck wall-slide check: walk diagonally into a solid wall and verify smooth sliding along X
    physics.addDistrictColliders('test-wall', [
      { cx: 0, cy: heightmap.getHeight(0, -4.0) + 4.0, cz: -4.0, hx: 12.0, hy: 6.0, hz: 0.6 }
    ]);
    physics.teleportPlayer(0, startH + 1.3, -2.5);
    const xStart = physics.getPlayerPosition().x;
    for (let i = 0; i < 25; i++) {
      physics.movePlayer(0.18, -0.05, -0.18);
    }
    const afterSlide = physics.getPlayerPosition();
    expect(afterSlide.x - xStart).toBeGreaterThan(2.0);
    expect(afterSlide.z).toBeGreaterThan(-3.6);

    // 3. Anti-flying check: walking rapidly across terrain never catapults player skyward
    physics.removeDistrictColliders('test-wall');
    let maxAirGap = 0;
    for (let i = 0; i < 40; i++) {
      const res = physics.movePlayer(0.25, -0.08, 0.25);
      const ground = heightmap.getHeight(res.x, res.z);
      maxAirGap = Math.max(maxAirGap, res.y - ground);
    }
    expect(maxAirGap).toBeLessThan(3.0);

    physics.dispose();
  });

  it('V9.2.1: keeps feet strictly within 0.15m of real ground while walking 100m across a non-diagonal hill (x !== z) and across a main POI without jumping', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();

    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;

    const loadChunksAround = (wx: number, wz: number) => {
      const cx = Math.floor((wx + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.chunkSizeMeters);
      const cz = Math.floor((wz + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.chunkSizeMeters);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          physics.addTerrainChunkCollider(cx + dx, cz + dz);
        }
      }
    };

    // 1. Walk 100m across a steep non-diagonal hill (x !== z, e.g., Frostpeak foothills at x=620, z=-1180)
    const hillX = 620;
    const hillZ = -1180;
    loadChunksAround(hillX, hillZ);
    const hillStartY = physics.sampleHardFloor(hillX, hillZ);
    physics.teleportPlayer(hillX, hillStartY + capsuleBottomOffset, hillZ);

    // Walk 100 meters strictly along +X (so x !== z across the entire 100m span, exposing any ix/iz transpose!)
    let distWalked = 0;
    for (let step = 0; step < 500 && distWalked < 100; step++) {
      const prev = physics.getPlayerPosition();
      const res = physics.movePlayer(0.22, -0.06, 0.0);
      distWalked += Math.hypot(res.x - prev.x, res.z - prev.z);
      const feetY = res.y - capsuleBottomOffset;
      const expectedFloorY = physics.sampleHardFloor(res.x, res.z);
      expect(Math.abs(feetY - expectedFloorY)).toBeLessThan(0.15);
      expect(res.grounded).toBe(true);
    }
    expect(distWalked).toBeGreaterThanOrEqual(99);

    // 2. Walk 100m across a main POI (Meridian City) without pressing Jump
    const poi = POI_DATA.find((p) => p.id === 'meridian-city') ?? POI_DATA[0];
    loadChunksAround(poi.x, poi.z);
    const poiStartY = physics.sampleHardFloor(poi.x + 15, poi.z - 40);
    physics.teleportPlayer(poi.x + 15, poiStartY + capsuleBottomOffset, poi.z - 40);

    let poiDist = 0;
    for (let step = 0; step < 500 && poiDist < 100; step++) {
      const prev = physics.getPlayerPosition();
      const res = physics.movePlayer(0.05, -0.06, 0.22);
      poiDist += Math.hypot(res.x - prev.x, res.z - prev.z);
      const feetY = res.y - capsuleBottomOffset;
      const expectedFloorY = physics.sampleHardFloor(res.x, res.z);
      expect(Math.abs(feetY - expectedFloorY)).toBeLessThan(0.15);
      expect(res.grounded).toBe(true);
    }
    expect(poiDist).toBeGreaterThanOrEqual(99);

    physics.dispose();
  });
});
