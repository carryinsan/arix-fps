import RAPIER from '@dimforge/rapier3d-compat';
import { WORLD_CONFIG } from '../config/world.config';
import type { VeyraHeightmap } from '../world/terrain/Heightmap';
import type { ColliderBox } from '../world/buildings/ModularKits';

export interface PlayerMoveResult {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
}

/**
 * VEYRA V5.0 Bulletproof Hard-Rigid Rapier 3D (WASM) Physics Simulation:
 * 1. HARD SOLID ROADS: Integrates InfrastructureSystem.sampleRoadSurfaceHeight(x, z) so no player
 *    can EVER sink under any highway, road, bridge, or railway deck anywhere on the 5x5 km island.
 * 2. ANTI-FLYING DOWNHILL LOCK: High-tolerance ground snap (1.15m) + strict vertical upward-spike
 *    clamping prevents downhill sprints or chunk seams from ever launching the player skyward.
 * 3. ANTI-LOCK / AUTO-ESCAPE SOLVER: Tangential wall-slide + 8-direction radial depenetration +
 *    automatic free-space recovery ensures the player can NEVER get locked unable to move or jump.
 * 4. BALLISTIC COLLIDER EXPORT: Exposes all active district ColliderBoxes for real bullet physics.
 */
export class PhysicsWorld {
  private world!: RAPIER.World;
  private characterController!: RAPIER.KinematicCharacterController;
  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private readonly chunkColliders = new Map<string, RAPIER.Collider>();
  private readonly districtColliders = new Map<string, RAPIER.Collider[]>();
  private readonly districtBoxes = new Map<string, ColliderBox[]>();
  private readonly permanentBoxes: ColliderBox[] = [];
  private readonly heightmap: VeyraHeightmap;
  private roadHeightSampler: ((x: number, z: number) => number | null) | null = null;
  private initialized = false;
  private permanentBoxCount = 0;
  private stuckFrames = 0;

  constructor(heightmap: VeyraHeightmap) {
    this.heightmap = heightmap;
  }

  public setRoadHeightSampler(sampler: (x: number, z: number) => number | null): void {
    this.roadHeightSampler = sampler;
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    await RAPIER.init();

    this.world = new RAPIER.World({
      x: 0.0,
      y: WORLD_CONFIG.gravity,
      z: 0.0
    });

    const startH = this.sampleHardFloor(0, 0) + 2.0;
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      0,
      startH,
      0
    );
    this.playerBody = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(
      WORLD_CONFIG.playerHalfHeight,
      WORLD_CONFIG.playerRadius
    );
    this.playerCollider = this.world.createCollider(colDesc, this.playerBody);

    this.characterController = this.world.createCharacterController(0.05);
    this.characterController.setUp({ x: 0, y: 1, z: 0 });
    this.characterController.setMaxSlopeClimbAngle(
      (WORLD_CONFIG.maxSlopeAngleDeg * Math.PI) / 180
    );
    this.characterController.setMinSlopeSlideAngle(
      ((WORLD_CONFIG.maxSlopeAngleDeg + 12) * Math.PI) / 180
    );
    this.characterController.enableAutostep(WORLD_CONFIG.stepHeight, 0.28, true);
    // V5.0: Strong downhill ground snap so sprinting down hills/ramps hugs the surface cleanly
    this.characterController.enableSnapToGround(1.15);
    this.characterController.setApplyImpulsesToDynamicBodies(false);

    this.initialized = true;
  }

  public isReady(): boolean {
    return this.initialized;
  }

  public sampleHardFloor(x: number, z: number): number {
    const terrainY = this.heightmap.getHeight(x, z);
    const roadY = this.roadHeightSampler ? this.roadHeightSampler(x, z) : null;
    const floorY = roadY !== null ? Math.max(terrainY, roadY) : terrainY;
    return Math.max(floorY, WORLD_CONFIG.seaLevel - 1.2);
  }

  public addStaticBoxColliders(boxes: ColliderBox[]): void {
    if (!this.initialized) return;
    for (const b of boxes) {
      const desc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.08, b.hx),
        Math.max(0.08, b.hy),
        Math.max(0.08, b.hz)
      ).setTranslation(b.cx, b.cy, b.cz);
      this.world.createCollider(desc);
      this.permanentBoxes.push(b);
      this.permanentBoxCount++;
    }
  }

  public addDistrictColliders(poiId: string, boxes: ColliderBox[]): void {
    if (!this.initialized) return;
    this.removeDistrictColliders(poiId);
    const handles: RAPIER.Collider[] = [];
    for (const b of boxes) {
      const desc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.08, b.hx),
        Math.max(0.08, b.hy),
        Math.max(0.08, b.hz)
      ).setTranslation(b.cx, b.cy, b.cz);
      handles.push(this.world.createCollider(desc));
    }
    this.districtColliders.set(poiId, handles);
    this.districtBoxes.set(poiId, boxes);
  }

  public removeDistrictColliders(poiId: string): void {
    if (!this.initialized) return;
    const handles = this.districtColliders.get(poiId);
    if (!handles) return;
    for (const c of handles) {
      this.world.removeCollider(c, false);
    }
    this.districtColliders.delete(poiId);
    this.districtBoxes.delete(poiId);
  }

  /** Exposes all active world-space building/structure ColliderBoxes for real ballistic raycasts. */
  public getAllStaticColliders(): ColliderBox[] {
    const out: ColliderBox[] = [...this.permanentBoxes];
    for (const list of this.districtBoxes.values()) {
      for (let i = 0; i < list.length; i++) out.push(list[i]);
    }
    return out;
  }

  public addTerrainChunkCollider(cx: number, cz: number): void {
    if (!this.initialized) return;
    const key = `${cx},${cz}`;
    if (this.chunkColliders.has(key)) return;

    const segs = 48;
    const chunkSize = WORLD_CONFIG.chunkSizeMeters;
    const minX = -WORLD_CONFIG.halfSizeMeters + cx * chunkSize;
    const minZ = -WORLD_CONFIG.halfSizeMeters + cz * chunkSize;
    const step = chunkSize / segs;

    const heights = new Float32Array((segs + 1) * (segs + 1));
    for (let iz = 0; iz <= segs; iz++) {
      const wz = minZ + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const wx = minX + ix * step;
        heights[iz * (segs + 1) + ix] = this.sampleHardFloor(wx, wz);
      }
    }

    const scale = new RAPIER.Vector3(chunkSize, 1.0, chunkSize);
    const colDesc = RAPIER.ColliderDesc.heightfield(segs, segs, heights, scale).setTranslation(
      minX + chunkSize * 0.5,
      0,
      minZ + chunkSize * 0.5
    );
    const collider = this.world.createCollider(colDesc);
    this.chunkColliders.set(key, collider);
  }

  public removeTerrainChunkCollider(cx: number, cz: number): void {
    if (!this.initialized) return;
    const key = `${cx},${cz}`;
    const col = this.chunkColliders.get(key);
    if (col) {
      this.world.removeCollider(col, false);
      this.chunkColliders.delete(key);
    }
  }

  public teleportPlayer(x: number, y: number, z: number): void {
    if (!this.initialized) return;
    const floorY = this.sampleHardFloor(x, z);
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const safeY = Math.max(y, floorY + capsuleBottomOffset + 0.14);
    this.stuckFrames = 0;
    this.playerBody.setNextKinematicTranslation({ x, y: safeY, z });
    this.playerBody.setTranslation({ x, y: safeY, z }, true);
    this.world.step();
  }

  /** Explicit emergency unstuck recovery ([U] key or automatic depenetration fallback). */
  public unstuckPlayer(): { x: number; y: number; z: number } {
    const cur = this.getPlayerPosition();
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const safeY = Math.max(cur.y + 0.45, this.sampleHardFloor(cur.x, cur.z) + capsuleBottomOffset + 0.25);
    this.stuckFrames = 0;
    this.playerBody.setNextKinematicTranslation({ x: cur.x, y: safeY, z: cur.z });
    this.playerBody.setTranslation({ x: cur.x, y: safeY, z: cur.z }, true);
    this.world.step();
    return { x: cur.x, y: safeY, z: cur.z };
  }

  public movePlayer(dx: number, dy: number, dz: number): PlayerMoveResult {
    if (!this.initialized) {
      return { x: 0, y: 100, z: 0, grounded: true };
    }

    const cur = this.playerBody.translation();
    this.characterController.computeColliderMovement(this.playerCollider, {
      x: dx,
      y: dy,
      z: dz
    });

    let corrected = this.characterController.computedMovement();
    let grounded = this.characterController.computedGrounded();

    const reqHoriz = Math.hypot(dx, dz);
    const gotHoriz = Math.hypot(corrected.x, corrected.z);
    const reqJump = dy > 0.01;

    // 1. Tangential wall-slide when diagonal contact stalls horizontal motion
    if (reqHoriz > 0.003 && gotHoriz < reqHoriz * 0.08) {
      let bestX = corrected.x;
      let bestY = corrected.y;
      let bestZ = corrected.z;
      let bestDist = gotHoriz;

      if (Math.abs(dx) > 0.002) {
        this.characterController.computeColliderMovement(this.playerCollider, { x: dx, y: dy, z: 0 });
        const mx = this.characterController.computedMovement();
        const d = Math.hypot(mx.x, mx.z);
        if (d > bestDist) {
          bestX = mx.x;
          bestY = mx.y;
          bestZ = mx.z;
          bestDist = d;
        }
      }
      if (Math.abs(dz) > 0.002) {
        this.characterController.computeColliderMovement(this.playerCollider, { x: 0, y: dy, z: dz });
        const mz = this.characterController.computedMovement();
        const d = Math.hypot(mz.x, mz.z);
        if (d > bestDist) {
          bestX = mz.x;
          bestY = mz.y;
          bestZ = mz.z;
          bestDist = d;
        }
      }

      corrected = { x: bestX, y: bestY, z: bestZ };
    }

    // 2. V5.0 Bulletproof Anti-Lock Radial Depenetration Solver:
    // Detects when capsule is pinched/embedded (can't move forward, back, OR jump) and frees it cleanly.
    const movedHoriz = Math.hypot(corrected.x, corrected.z);
    const jumpBlocked = reqJump && corrected.y < 0.002;
    const horizBlocked = reqHoriz > 0.003 && movedHoriz < reqHoriz * 0.05;

    if (horizBlocked || jumpBlocked) {
      this.stuckFrames++;
      if (this.stuckFrames >= 2) {
        // Pure HORIZONTAL depenetration probes (zero vertical launch -> eliminates mid-way flying!)
        const dirs: Array<[number, number, number]> = [
          [dx * 0.85, 0, dz * 0.85],
          [0.42, 0, 0],
          [-0.42, 0, 0],
          [0, 0, 0.42],
          [0, 0, -0.42],
          [0.36, 0, 0.36],
          [-0.36, 0, -0.36],
          [0.36, 0, -0.36],
          [-0.36, 0, 0.36]
        ];
        let escaped = false;
        for (const [px, py, pz] of dirs) {
          this.characterController.computeColliderMovement(this.playerCollider, { x: px, y: py, z: pz });
          const probe = this.characterController.computedMovement();
          if (Math.hypot(probe.x, probe.z) > 0.04) {
            corrected = { x: probe.x, y: Math.min(probe.y, 0.05), z: probe.z };
            escaped = true;
            this.stuckFrames = 0;
            break;
          }
        }
        // Hard overlap recovery: push horizontally OUT of any overlapping static box (NEVER skyward!)
        if (!escaped && this.stuckFrames >= 4) {
          let pushX = dx * 1.4;
          let pushZ = dz * 1.4;
          const allBoxes = this.getAllStaticColliders();
          const capR = WORLD_CONFIG.playerRadius + 0.15;
          for (let i = 0; i < allBoxes.length; i++) {
            const b = allBoxes[i];
            const ox = (b.hx + capR) - Math.abs(cur.x - b.cx);
            const oz = (b.hz + capR) - Math.abs(cur.z - b.cz);
            const oy = (b.hy + WORLD_CONFIG.playerHalfHeight) - Math.abs(cur.y - b.cy);
            if (ox > 0 && oz > 0 && oy > 0) {
              if (ox < oz) {
                pushX = (cur.x >= b.cx ? 1 : -1) * (ox + 0.18);
              } else {
                pushZ = (cur.z >= b.cz ? 1 : -1) * (oz + 0.18);
              }
              break;
            }
          }
          corrected = { x: pushX, y: 0, z: pushZ };
          this.stuckFrames = 0;
        }
      }
    } else {
      this.stuckFrames = 0;
    }

    // 3. V6.1 Bulletproof Anti-Flying Guard:
    // Unless the player explicitly jumped (dy > 0.01), NEVER allow autostep/seams/radial probes
    // to launch the player upward into the air mid-way!
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const floorBefore = this.sampleHardFloor(cur.x, cur.z);
    const candX = Math.max(-(WORLD_CONFIG.halfSizeMeters - 15), Math.min(WORLD_CONFIG.halfSizeMeters - 15, cur.x + corrected.x));
    const candZ = Math.max(-(WORLD_CONFIG.halfSizeMeters - 15), Math.min(WORLD_CONFIG.halfSizeMeters - 15, cur.z + corrected.z));
    const floorAfter = this.sampleHardFloor(candX, candZ);
    const onElevatedStructure = cur.y > floorBefore + capsuleBottomOffset + 0.55;

    let maxUpwardStep: number;
    if (reqJump) {
      maxUpwardStep = dy + 0.08;
    } else if (onElevatedStructure) {
      // Allow climbing indoor 2-story stair risers smoothly without ever launching skyward
      maxUpwardStep = 0.24;
    } else {
      // Outdoor ground/roads/hills: only allow rising as much as the actual terrain/road slope + small step
      maxUpwardStep = Math.max(0.18, Math.max(0, floorAfter - floorBefore) + 0.14);
    }

    const clampedCorrY = Math.min(corrected.y, maxUpwardStep);
    const nx = candX;
    let ny = cur.y + clampedCorrY;
    const nz = candZ;

    // 4. V6.1 Hard Solid Road & Terrain Floor Clamp + Downhill Glue:
    // Guarantees the player NEVER sinks beneath any road/terrain AND never floats mid-way down a slope.
    const hardFloorY = floorAfter;
    const minCenterY = hardFloorY + capsuleBottomOffset;

    if (!reqJump && !onElevatedStructure && !grounded && ny > minCenterY && ny - minCenterY < 1.25) {
      // Pull gently down onto downhill terrain/road if not standing on a structure
      ny = Math.max(minCenterY, ny - 0.16);
    }

    if (ny <= minCenterY + 0.08) {
      if (ny < minCenterY) ny = minCenterY;
      grounded = true;
    }

    this.playerBody.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    this.world.step();

    return { x: nx, y: ny, z: nz, grounded };
  }

  public getPlayerPosition(): { x: number; y: number; z: number } {
    if (!this.initialized) return { x: 0, y: 100, z: 0 };
    const t = this.playerBody.translation();
    return { x: t.x, y: t.y, z: t.z };
  }

  public getStats(): { terrainColliders: number; staticColliders: number; ready: boolean } {
    let districtCount = 0;
    for (const list of this.districtColliders.values()) {
      districtCount += list.length;
    }
    return {
      terrainColliders: this.chunkColliders.size,
      staticColliders: this.permanentBoxCount + districtCount,
      ready: this.initialized
    };
  }

  public dispose(): void {
    if (!this.initialized) return;
    this.chunkColliders.clear();
    this.districtColliders.clear();
    this.districtBoxes.clear();
    this.permanentBoxes.length = 0;
    this.world.free();
    this.initialized = false;
  }
}
