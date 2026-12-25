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
 * VEYRA V3.8 Hard-Rigid Rapier 3D (WASM) Physics Simulation:
 * - High-resolution per-chunk terrain heightfield colliders (48x48 per chunk)
 * - Streamed per-district building, interior, staircase & prop static cuboid colliders
 * - Anti-stuck tangential wall-slide + gentle seam depenetration so players never freeze
 * - Anti-flying vertical spike clamp so players stay firmly grounded on slopes & stairs
 */
export class PhysicsWorld {
  private world!: RAPIER.World;
  private characterController!: RAPIER.KinematicCharacterController;
  private playerBody!: RAPIER.RigidBody;
  private playerCollider!: RAPIER.Collider;
  private readonly chunkColliders = new Map<string, RAPIER.Collider>();
  private readonly districtColliders = new Map<string, RAPIER.Collider[]>();
  private readonly heightmap: VeyraHeightmap;
  private initialized = false;
  private permanentBoxCount = 0;
  private stuckFrames = 0;

  constructor(heightmap: VeyraHeightmap) {
    this.heightmap = heightmap;
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    await RAPIER.init();

    this.world = new RAPIER.World({
      x: 0.0,
      y: WORLD_CONFIG.gravity,
      z: 0.0
    });

    const startH = this.heightmap.getHeight(0, 0) + 2.0;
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

    this.characterController = this.world.createCharacterController(0.06);
    this.characterController.setUp({ x: 0, y: 1, z: 0 });
    this.characterController.setMaxSlopeClimbAngle(
      (WORLD_CONFIG.maxSlopeAngleDeg * Math.PI) / 180
    );
    this.characterController.setMinSlopeSlideAngle(
      ((WORLD_CONFIG.maxSlopeAngleDeg + 10) * Math.PI) / 180
    );
    this.characterController.enableAutostep(WORLD_CONFIG.stepHeight, 0.28, true);
    this.characterController.enableSnapToGround(0.48);
    this.characterController.setApplyImpulsesToDynamicBodies(false);

    this.initialized = true;
  }

  public isReady(): boolean {
    return this.initialized;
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
  }

  public removeDistrictColliders(poiId: string): void {
    if (!this.initialized) return;
    const handles = this.districtColliders.get(poiId);
    if (!handles) return;
    for (const c of handles) {
      this.world.removeCollider(c, false);
    }
    this.districtColliders.delete(poiId);
  }

  public addTerrainChunkCollider(cx: number, cz: number): void {
    if (!this.initialized) return;
    const key = `${cx},${cz}`;
    if (this.chunkColliders.has(key)) return;

    // V3.8: 48x48 high-precision heightfield per chunk for rock-solid footing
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
        heights[iz * (segs + 1) + ix] = this.heightmap.getHeight(wx, wz);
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
    const groundY = this.heightmap.getHeight(x, z);
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const safeY = Math.max(y, groundY + capsuleBottomOffset + 0.18);
    this.stuckFrames = 0;
    this.playerBody.setNextKinematicTranslation({ x, y: safeY, z });
    this.playerBody.setTranslation({ x, y: safeY, z }, true);
    this.world.step();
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

    // Anti-stuck tangential wall-slide fallback when player requests horizontal movement
    const reqHoriz = Math.hypot(dx, dz);
    const gotHoriz = Math.hypot(corrected.x, corrected.z);

    if (reqHoriz > 0.004 && gotHoriz < reqHoriz * 0.08) {
      // Try sliding along X and Z independently so diagonal wall contact never locks the player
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

      // If still totally wedged on a terrain/curb seam for 5+ frames, try a small 0.22m step-up probe
      if (bestDist < reqHoriz * 0.05) {
        this.stuckFrames++;
        if (this.stuckFrames >= 5) {
          this.characterController.computeColliderMovement(this.playerCollider, {
            x: dx * 0.5,
            y: 0.22,
            z: dz * 0.5
          });
          const probe = this.characterController.computedMovement();
          if (Math.hypot(probe.x, probe.z) > reqHoriz * 0.12) {
            corrected = probe;
            this.stuckFrames = 0;
          }
        }
      } else {
        this.stuckFrames = 0;
      }
    } else {
      this.stuckFrames = 0;
    }

    // Anti-flying vertical spike guard: never let penetration resolution catapult the player skyward
    const maxUpwardStep = Math.max(0, dy) + WORLD_CONFIG.stepHeight + 0.08;
    const clampedCorrY = Math.min(corrected.y, maxUpwardStep);

    let nx = cur.x + corrected.x;
    let ny = cur.y + clampedCorrY;
    let nz = cur.z + corrected.z;

    const bound = WORLD_CONFIG.halfSizeMeters - 15;
    nx = Math.max(-bound, Math.min(bound, nx));
    nz = Math.max(-bound, Math.min(bound, nz));

    const terrainY = this.heightmap.getHeight(nx, nz);
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const minCenterY = Math.max(terrainY, WORLD_CONFIG.seaLevel - 1.2) + capsuleBottomOffset;

    if (ny <= minCenterY + 0.06) {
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
    this.world.free();
    this.initialized = false;
  }
}
