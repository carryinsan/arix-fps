import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { POIGenerator } from '../world/buildings/POIGenerator';
import { POI_DATA } from '../world/locations/poi.data';
import {
  ENTERABLE_BUILDINGS,
  getEnterableBuildingsForPOI
} from '../world/architecture/BuildingRegistry';
import { PhysicsWorld } from '../physics/PhysicsWorld';

describe('VEYRA V3.9 Complete Building Exploration (Continuous Rapier Traversal Across All 22 Buildings)', () => {
  const heightmap = new VeyraHeightmap(202607);

  it('registers at least one uniquely identified enterable building in EVERY SINGLE ONE of the 20 POIs (22 total, 6 styles)', () => {
    const ids = new Set<string>();
    const styles = new Set<string>();

    for (const poi of POI_DATA) {
      const list = getEnterableBuildingsForPOI(poi.id);
      expect(list.length, `POI ${poi.id} has no enterable building`).toBeGreaterThanOrEqual(1);
      for (const b of list) {
        expect(ids.has(b.id), `Duplicate enterable building ID: ${b.id}`).toBe(false);
        ids.add(b.id);
        styles.add(b.style);
      }
    }

    expect(ENTERABLE_BUILDINGS.length).toBe(22);
    expect(styles.size).toBe(6);
  });

  it('walks a real Rapier 3D player capsule continuously from OUTSIDE through EVERY ONE of the 22 doorways, and climbs ALL 17 two-story staircases with ZERO teleports', async () => {
    const gen = new POIGenerator(heightmap);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();

    let singleStoryVerified = 0;
    let twoStoryStairsVerified = 0;

    for (const spec of ENTERABLE_BUILDINGS) {
      const poi = POI_DATA.find((p) => p.id === spec.poiId)!;
      const built = gen.buildDistrict(poi, 'detailed');
      physics.addDistrictColliders(poi.id, built.colliders);

      const baseY = heightmap.getHeight(poi.x, poi.z);
      const doorX = poi.x + spec.localX;
      const doorThresholdZ = poi.z + spec.localZ + spec.depth * 0.5;
      const backWallZ = poi.z + spec.localZ - spec.depth * 0.5;

      // 1. Spawn OUTSIDE the south entrance (only spawn once — zero teleports after this!)
      physics.teleportPlayer(doorX, baseY + 1.35, doorThresholdZ + 2.4);
      const groundFloorY = physics.getPlayerPosition().y;

      // 2. Walk continuously north (-Z) through the open doorway into the entrance vestibule
      for (let step = 0; step < 26; step++) {
        physics.movePlayer(0, -0.05, -0.2);
      }
      const vestibulePos = physics.getPlayerPosition();
      expect(
        vestibulePos.z,
        `${spec.label} (${spec.id}): failed to walk continuously through doorway`
      ).toBeLessThan(doorThresholdZ - 1.5);

      if (spec.floors === 2) {
        // 3a. Walk continuously EAST (+X) inside the vestibule to align with the East staircase
        const targetStairX = poi.x + spec.localX + spec.width * 0.5 - 2.3;
        for (let step = 0; step < 50; step++) {
          const curX = physics.getPlayerPosition().x;
          const dx = targetStairX - curX;
          if (Math.abs(dx) < 0.12) break;
          physics.movePlayer(Math.sign(dx) * Math.min(0.2, Math.abs(dx)), -0.05, 0);
        }
        expect(
          Math.abs(physics.getPlayerPosition().x - targetStairX),
          `${spec.label} (${spec.id}): obstructed while walking to staircase approach`
        ).toBeLessThan(0.6);

        // 3b. Walk continuously NORTH (-Z) up all 11 staircase steps onto the 2nd-floor loft deck
        for (let step = 0; step < 75; step++) {
          physics.movePlayer(0, -0.05, -0.18);
        }
        const upperPos = physics.getPlayerPosition();
        expect(
          upperPos.y - groundFloorY,
          `${spec.label} (${spec.id}): failed to climb continuously onto 2nd-floor loft`
        ).toBeGreaterThan(2.2);
        // Verify solid North back wall stops the player on the 2nd floor too
        expect(
          upperPos.z,
          `${spec.label} (${spec.id}): clipped through North back wall on 2nd floor`
        ).toBeGreaterThan(backWallZ + 0.4);
        twoStoryStairsVerified++;
      } else {
        // 3c. Single-story building: continue walking through interior room archway until back wall stops player
        for (let step = 0; step < 110; step++) {
          physics.movePlayer(0, -0.05, -0.2);
        }
        const endPos = physics.getPlayerPosition();
        expect(
          endPos.z,
          `${spec.label} (${spec.id}): failed to traverse single-story interior`
        ).toBeLessThan(doorThresholdZ - 4.0);
        expect(
          endPos.z,
          `${spec.label} (${spec.id}): clipped through North back wall`
        ).toBeGreaterThan(backWallZ + 0.4);
        singleStoryVerified++;
      }

      physics.removeDistrictColliders(poi.id);
    }

    expect(twoStoryStairsVerified).toBe(17);
    expect(singleStoryVerified).toBe(5);
    gen.dispose();
  });
});
