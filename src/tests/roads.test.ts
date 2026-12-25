import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { InfrastructureSystem } from '../world/roads/InfrastructureSystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { HIGHWAY_LOOPS, WORLD_CONFIG } from '../config/world.config';

describe('VEYRA V3.7 Road Visibility (Upward Normals) & Rapier Walkability', () => {
  const heightmap = new VeyraHeightmap(202607);

  it('generates strictly upward-facing (+Y) front triangles on all highway and rail surfaces', () => {
    const infra = new InfrastructureSystem(heightmap);
    let surfaceMeshesChecked = 0;
    let totalTrianglesChecked = 0;

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();

    infra.group.traverse((obj) => {
      if (
        (obj as THREE.Mesh).isMesh &&
        (obj.name === 'road_surface' || obj.name === 'rail_surface')
      ) {
        surfaceMeshesChecked++;
        const geom = (obj as THREE.Mesh).geometry;
        const pos = geom.getAttribute('position');
        const idx = geom.getIndex();
        expect(pos).toBeDefined();
        expect(idx).toBeDefined();

        for (let i = 0; i < idx!.count; i += 3) {
          a.fromBufferAttribute(pos, idx!.getX(i));
          b.fromBufferAttribute(pos, idx!.getX(i + 1));
          c.fromBufferAttribute(pos, idx!.getX(i + 2));
          ab.subVectors(b, a);
          ac.subVectors(c, a);
          cross.crossVectors(ab, ac);
          expect(cross.y).toBeGreaterThan(0);
          totalTrianglesChecked++;
        }
      }
    });

    expect(surfaceMeshesChecked).toBe(HIGHWAY_LOOPS.length + 1);
    expect(totalTrianglesChecked).toBeGreaterThan(1000);
    infra.dispose();
  });

  it('allows the Rapier first-person player to walk smoothly onto and along a highway', async () => {
    const infra = new InfrastructureSystem(heightmap);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    physics.addStaticBoxColliders(infra.colliders);

    // Pick a highway point on the Meridian arterial loop and load surrounding terrain chunks
    const startPt = HIGHWAY_LOOPS[1][1];
    const nextPt = HIGHWAY_LOOPS[1][2];
    const cx = Math.floor((startPt.x + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.chunkSizeMeters);
    const cz = Math.floor((startPt.z + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.chunkSizeMeters);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        physics.addTerrainChunkCollider(cx + dx, cz + dz);
      }
    }

    const groundY = heightmap.getHeight(startPt.x, startPt.z);
    physics.teleportPlayer(startPt.x, groundY + 1.2, startPt.z);

    const dirX = nextPt.x - startPt.x;
    const dirZ = nextPt.z - startPt.z;
    const len = Math.hypot(dirX, dirZ) || 1;
    const stepX = (dirX / len) * 0.25;
    const stepZ = (dirZ / len) * 0.25;

    let groundedSteps = 0;
    for (let i = 0; i < 30; i++) {
      const res = physics.movePlayer(stepX, -0.08, stepZ);
      if (res.grounded) groundedSteps++;
    }

    const endPos = physics.getPlayerPosition();
    const traveled = Math.hypot(endPos.x - startPt.x, endPos.z - startPt.z);
    expect(traveled).toBeGreaterThan(5.0);
    expect(groundedSteps).toBeGreaterThan(20);

    infra.dispose();
  });
});
