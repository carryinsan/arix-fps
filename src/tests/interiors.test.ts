import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { POIGenerator } from '../world/buildings/POIGenerator';
import { POI_DATA } from '../world/locations/poi.data';
import { V3_WALK_IN_INTERIORS } from '../world/architecture/Interiors';

describe('VEYRA V3.6 Accessible Walk-In Building Interiors & Doorway Clearance', () => {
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

      // Doorway threshold center in world space (South +Z wall center, player eye/chest height = baseY + 1.2m)
      const doorWorldX = poi.x + spec.localX;
      const doorWorldZ = poi.z + spec.localZ + spec.depth * 0.5 - 0.32;
      const testY = baseY + 1.2;

      // Ensure NO solid collider blocks the open doorway portal at player walking height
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

      // Ensure the back wall IS solid at player height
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
});
