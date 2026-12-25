import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';

describe('VEYRA V3.8 Rapier 3D Physics, Anti-Stuck Wall-Slide & Anti-Flying Stability', () => {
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
    // Should slide cleanly along +X without locking in place, and stay south of the wall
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
  });
});
