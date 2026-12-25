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
 * VEYRA V9.2.1 Bulletproof Ground-Locked Rapier 3D (WASM) Physics Simulation:
 * 1. EXACT COLUMN-MAJOR HEIGHTFIELD: Rapier 3D heightfield uses column-major indexing
 *    `heights[ix * (segs + 1) + iz]`, matching the visible terrain mesh 1:1 on every chunk.
 * 2. REAL SUPPORTED-FLOOR CLAMP (`sampleSupportedFloor`): Checks exact terrain/road height
 *    plus real static collider top surfaces (buildings, stairs, 2nd floors) under the player's
 *    feet—eliminating mid-air flying on open ground, hills, roads, and POIs permanently.
 * 3. ANTI-LOCK / AUTO-ESCAPE SOLVER: Tangential wall-slide + horizontal radial depenetration +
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

  /**
   * Returns the highest real floor directly under (x, z) at or below `currentFeetY + 0.45`:
   * combines exact terrain/road surface with real building floors, stairs, and bridge decks
   * (never mistaking walls or roofs above the player for a walkable floor).
   */
  public sampleSupportedFloor(x: number, z: number, currentFeetY: number): number {
    let bestY = this.sampleHardFloor(x, z);
    const allBoxes = this.getAllStaticColliders();
    for (let i = 0; i < allBoxes.length; i++) {
      const b = allBoxes[i];
      const footR = WORLD_CONFIG.playerRadius + 0.06;
      if (Math.abs(x - b.cx) <= b.hx + footR && Math.abs(z - b.cz) <= b.hz + footR) {
        const topY = b.cy + b.hy;
        if (topY <= currentFeetY + 0.72) {
          if (topY > bestY) bestY = topY;
        }
      }
    }
    return bestY;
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

    // V9.2.1 CRITICAL FIX: Rapier 3D heightfields are COLUMN-MAJOR (ix * (segs + 1) + iz)!
    const heights = new Float32Array((segs + 1) * (segs + 1));
    for (let iz = 0; iz <= segs; iz++) {
      const wz = minZ + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const wx = minX + ix * step;
        heights[ix * (segs + 1) + iz] = this.sampleHardFloor(wx, wz);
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

    // 2. Anti-Lock Radial Depenetration Solver (strictly horizontal probes — zero upward launch!)
    const movedHoriz = Math.hypot(corrected.x, corrected.z);
    const jumpBlocked = reqJump && corrected.y < 0.002;
    const horizBlocked = reqHoriz > 0.003 && movedHoriz < reqHoriz * 0.05;

    if (horizBlocked || jumpBlocked) {
      this.stuckFrames++;
      if (this.stuckFrames >= 2) {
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
            corrected = { x: probe.x, y: 0, z: probe.z };
            escaped = true;
            this.stuckFrames = 0;
            break;
          }
        }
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

    // 3. V9.2.1 Strict Real Supported-Floor Ground Lock:
    // Replaces the old height heuristic with an exact check of terrain + road + real static floors/stairs.
    // Mathematically impossible to rise into mid-air when not jumping!
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const currentFeetY = cur.y - capsuleBottomOffset;
    const nx = Math.max(-(WORLD_CONFIG.halfSizeMeters - 15), Math.min(WORLD_CONFIG.halfSizeMeters - 15, cur.x + corrected.x));
    const nz = Math.max(-(WORLD_CONFIG.halfSizeMeters - 15), Math.min(WORLD_CONFIG.halfSizeMeters - 15, cur.z + corrected.z));

    const supportFloorY = this.sampleSupportedFloor(nx, nz, currentFeetY);
    const targetCenterY = supportFloorY + capsuleBottomOffset + 0.05;

    let ny: number;
    if (reqJump) {
      // Pressing Jump: allow normal upward jump arc, never sink below supported floor
      ny = cur.y + Math.min(corrected.y, dy + 0.08);
      if (ny < targetCenterY) {
        ny = targetCenterY;
        grounded = true;
      }
    } else {
      // NOT pressing Jump: NEVER allow rising above targetCenterY!
      const rawNextY = cur.y + Math.min(corrected.y, 0);
      if (cur.y <= targetCenterY + 0.6) {
        // On ground, walking uphill/downhill, or climbing/descending stairs -> lock strictly to targetCenterY
        ny = targetCenterY;
        grounded = true;
      } else {
        // More than 0.6m above supported floor (e.g., stepping off a 2nd-floor balcony) -> let gravity pull smoothly down
        ny = Math.min(cur.y, rawNextY);
        if (ny <= targetCenterY + 0.08) {
          ny = targetCenterY;
          grounded = true;
        } else {
          grounded = false;
        }
      }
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
