import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { POIGenerator } from '../world/buildings/POIGenerator';
import { POI_DATA } from '../world/locations/poi.data';
import { V3_WALK_IN_INTERIORS } from '../world/architecture/Interiors';
import { PhysicsWorld } from '../physics/PhysicsWorld';

describe('VEYRA V3.7 Accessible Walk-In Building Interiors & Real Rapier Traversal', () => {
  const heightmap = new VeyraHeightmap(202607);

  it('constructs Meridian City, Lantern Market, and Greenline Gardens walk-in halls with unobstructed doorways', () => {
    const gen = new POIGenerator(heightmap);

    const targets = [
      { poiId: 'meridian-city', spec: V3_WALK_IN_INTERIORS[0] },
      { poiId: 'lantern-market', spec: V3_WALK_IN_INTERIORS[1] },
      { poiId: 'greenline-gardens', spec: V3_WALK_IN_INTERIORS[2] }
    ];

    for (const { poiId, spec } of targets) {
      const poi = POI_DATA.find((p) => p.id === poiId)!;
      expect(poi).toBeDefined();
      const built = gen.buildDistrict(poi, 'detailed');
      const baseY = heightmap.getHeight(poi.x, poi.z);

      const doorWorldX = poi.x + spec.localX;
      const doorWorldZ = poi.z + spec.localZ + spec.depth * 0.5 - 0.32;
      const testY = baseY + 1.2;

      const blockingDoor = built.colliders.filter(
        (c) =>
          Math.abs(doorWorldX - c.cx) < c.hx &&
          Math.abs(testY - c.cy) < c.hy &&
          Math.abs(doorWorldZ - c.cz) < c.hz
      );
      expect(
        blockingDoor.length,
        `${spec.label} doorway at (${doorWorldX}, ${doorWorldZ}) is blocked by a solid collider`
      ).toBe(0);

      const backWorldZ = poi.z + spec.localZ - spec.depth * 0.5 + 0.32;
      const backWallHit = built.colliders.some(
        (c) =>
          Math.abs(doorWorldX - c.cx) < c.hx &&
          Math.abs(testY - c.cy) < c.hy &&
          Math.abs(backWorldZ - c.cz) < c.hz
      );
      expect(backWallHit, `${spec.label} back wall collider missing`).toBe(true);
    }

    gen.dispose();
  });

  it('walks a real Rapier 3D player capsule through each open doorway into the interior and stops at the back wall', async () => {
    const gen = new POIGenerator(heightmap);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();

    const targets = [
      { poiId: 'meridian-city', spec: V3_WALK_IN_INTERIORS[0] },
      { poiId: 'lantern-market', spec: V3_WALK_IN_INTERIORS[1] },
      { poiId: 'greenline-gardens', spec: V3_WALK_IN_INTERIORS[2] }
    ];

    for (const { poiId, spec } of targets) {
      const poi = POI_DATA.find((p) => p.id === poiId)!;
      const built = gen.buildDistrict(poi, 'detailed');
      physics.addDistrictColliders(poiId, built.colliders);

      const baseY = heightmap.getHeight(poi.x, poi.z);
      const doorX = poi.x + spec.localX;
      const doorThresholdZ = poi.z + spec.localZ + spec.depth * 0.5;
      const startOutsideZ = doorThresholdZ + 2.4;
      const backWallZ = poi.z + spec.localZ - spec.depth * 0.5;

      // Spawn player outside the south entrance facing north (-Z)
      physics.teleportPlayer(doorX, baseY + 1.35, startOutsideZ);

      // Step north (-Z) through the open doorway into the interior
      for (let step = 0; step < 36; step++) {
        physics.movePlayer(0, -0.05, -0.22);
      }
      const insidePos = physics.getPlayerPosition();
      expect(
        insidePos.z,
        `${spec.label}: player capsule failed to walk through doorway`
      ).toBeLessThan(doorThresholdZ - 3.0);

      // Keep walking north (-Z) to prove the solid back wall stops the player from exiting through it
      for (let step = 0; step < 120; step++) {
        physics.movePlayer(0, -0.05, -0.22);
      }
      const stoppedPos = physics.getPlayerPosition();
      expect(
        stoppedPos.z,
        `${spec.label}: player capsule clipped through back wall`
      ).toBeGreaterThan(backWallZ + 0.4);

      physics.removeDistrictColliders(poiId);
    }

    gen.dispose();
  });
});
