import { describe, it, expect } from 'vitest';
import { WORLD_CONFIG } from '../config/world.config';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';

describe('VEYRA V2 Rapier 3D Physics & Streamed Collider Lifecycle', () => {
  it('enforces gravity, terrain ground contact, building blocking, and streamed district collider removal', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const physics = new PhysicsWorld(heightmap);

    await physics.init();
    expect(physics.isReady()).toBe(true);

    physics.addTerrainChunkCollider(8, 8);
    physics.addTerrainChunkCollider(7, 7);

    const groundY = heightmap.getHeight(10, 10);
    physics.teleportPlayer(10, groundY + 10, 10);

    let lastRes = { x: 10, y: groundY + 10, z: 10, grounded: false };
    let vy = 0;
    const dt = WORLD_CONFIG.physicsStep;
    for (let i = 0; i < 120; i++) {
      vy = lastRes.grounded ? -0.5 : vy + WORLD_CONFIG.gravity * dt;
      lastRes = physics.movePlayer(0, vy * dt, 0);
    }

    const capsuleBottom = lastRes.y - (WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius);
    expect(lastRes.grounded).toBe(true);
    expect(capsuleBottom).toBeGreaterThanOrEqual(groundY - 0.5);

    // Add a streamed district wall collider directly in front (+X)
    physics.addDistrictColliders('test-district', [
      {
        cx: 13.0,
        cy: groundY + 5.0,
        cz: 10.0,
        hx: 1.0,
        hy: 5.0,
        hz: 5.0
      }
    ]);
    expect(physics.getStats().streamedDistricts).toBe(1);

    for (let i = 0; i < 60; i++) {
      lastRes = physics.movePlayer(0.25, -0.05, 0);
    }
    expect(lastRes.x).toBeLessThan(11.95);

    // Unload district collider and confirm player can now walk past x = 13.0 cleanly
    physics.removeDistrictColliders('test-district');
    expect(physics.getStats().streamedDistricts).toBe(0);

    for (let i = 0; i < 40; i++) {
      lastRes = physics.movePlayer(0.25, -0.05, 0);
    }
    expect(lastRes.x).toBeGreaterThan(13.5);

    physics.dispose();
  });
});
