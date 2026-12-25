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
 * Real Rapier 3D (WASM) physics simulation for VEYRA Island V2:
 * - Fixed-step physics clock (1/60s)
 * - Dynamic per-chunk terrain heightfield static colliders
 * - Streamed per-district building & prop static rigid-body cuboid colliders
 * - Permanent bridge & infrastructure colliders
 * - KinematicCharacterController with capsule collision, slope limits, stair auto-step, and ground snapping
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

    this.characterController = this.world.createCharacterController(0.08);
    this.characterController.setUp({ x: 0, y: 1, z: 0 });
    this.characterController.setMaxSlopeClimbAngle(
      (WORLD_CONFIG.maxSlopeAngleDeg * Math.PI) / 180
    );
    this.characterController.setMinSlopeSlideAngle(
      ((WORLD_CONFIG.maxSlopeAngleDeg + 8) * Math.PI) / 180
    );
    this.characterController.enableAutostep(WORLD_CONFIG.stepHeight, 0.32, true);
    this.characterController.enableSnapToGround(0.55);
    this.characterController.setApplyImpulsesToDynamicBodies(true);

    this.initialized = true;
  }

  public isReady(): boolean {
    return this.initialized;
  }

  /** Registers permanent infrastructure colliders (bridges, tunnels). */
  public addStaticBoxColliders(boxes: ColliderBox[]): void {
    if (!this.initialized) return;
    for (const b of boxes) {
      const desc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.1, b.hx),
        Math.max(0.1, b.hy),
        Math.max(0.1, b.hz)
      ).setTranslation(b.cx, b.cy, b.cz);
      this.world.createCollider(desc);
      this.permanentBoxCount++;
    }
  }

  /** V2 Streamed collider lifecycle: adds Rapier static cuboids when a district streams in. */
  public addDistrictColliders(poiId: string, boxes: ColliderBox[]): void {
    if (!this.initialized) return;
    this.removeDistrictColliders(poiId);
    const handles: RAPIER.Collider[] = [];
    for (const b of boxes) {
      const desc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.1, b.hx),
        Math.max(0.1, b.hy),
        Math.max(0.1, b.hz)
      ).setTranslation(b.cx, b.cy, b.cz);
      handles.push(this.world.createCollider(desc));
    }
    this.districtColliders.set(poiId, handles);
  }

  /** V2 Streamed collider lifecycle: cleanly removes Rapier colliders when a district unloads. */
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

    const segs = 24;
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
    const safeY = Math.max(y, groundY + capsuleBottomOffset + 0.15);
    this.playerBody.setNextKinematicTranslation({ x, y: safeY, z });
    this.playerBody.setTranslation({ x, y: safeY, z }, true);
    this.world.step();
  }

  public movePlayer(dx: number, dy: number, dz: number): PlayerMoveResult {
    if (!this.initialized) {
      return { x: 0, y: 100, z: 0, grounded: true };
    }

    this.characterController.computeColliderMovement(this.playerCollider, {
      x: dx,
      y: dy,
      z: dz
    });

    const corrected = this.characterController.computedMovement();
    const cur = this.playerBody.translation();
    let nx = cur.x + corrected.x;
    let ny = cur.y + corrected.y;
    let nz = cur.z + corrected.z;

    const bound = WORLD_CONFIG.halfSizeMeters - 15;
    nx = Math.max(-bound, Math.min(bound, nx));
    nz = Math.max(-bound, Math.min(bound, nz));

    const terrainY = this.heightmap.getHeight(nx, nz);
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    const minCenterY = Math.max(terrainY, WORLD_CONFIG.seaLevel - 1.2) + capsuleBottomOffset;
    let grounded = this.characterController.computedGrounded();
    if (ny < minCenterY) {
      ny = minCenterY;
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

  public getStats(): {
    ready: boolean;
    terrainColliders: number;
    staticColliders: number;
    streamedDistricts: number;
  } {
    let districtBoxes = 0;
    for (const arr of this.districtColliders.values()) {
      districtBoxes += arr.length;
    }
    return {
      ready: this.initialized,
      terrainColliders: this.chunkColliders.size,
      staticColliders: this.permanentBoxCount + districtBoxes,
      streamedDistricts: this.districtColliders.size
    };
  }

  public dispose(): void {
    if (this.initialized) {
      this.world.free();
      this.initialized = false;
    }
  }
}
