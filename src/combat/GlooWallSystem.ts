import * as THREE from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { ColliderBox } from '../world/buildings/ModularKits';

export interface DeployedGlooWall {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  colliderKey: string;
  mesh: THREE.Group;
  createdAtSec: number;
}

/**
 * Smart Opaque Gloo Wall Tactical Cover System:
 * - Deploys an instant, 100% opaque, solid tactical Gloo Wall exact in front of the user or bot.
 * - Registers real Rapier 3D + ballistic ColliderBoxes so NO player, bot, or bullet can pass through.
 * - Smart placement aligns perpendicular to the deployer's aim (or incoming fire direction) and snaps
 *   flush to the hard ground/road floor.
 */
export class GlooWallSystem {
  public readonly group = new THREE.Group();
  private readonly walls: DeployedGlooWall[] = [];
  private nextWallId = 1;
  private elapsedSec = 0;

  private readonly wallGeo = new THREE.BoxGeometry(3.8, 2.55, 0.44);
  private readonly trimGeo = new THREE.BoxGeometry(3.9, 0.24, 0.50);
  private readonly wingGeo = new THREE.BoxGeometry(0.65, 2.45, 0.42);

  private readonly wallMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.35,
    metalness: 0.25,
    transparent: false,
    opacity: 1.0,
    depthWrite: true
  });
  private readonly trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.45,
    transparent: false,
    opacity: 1.0,
    depthWrite: true
  });

  constructor() {
    this.group.name = 'veyra_gloo_wall_group';
  }

  /**
   * Smartly deploys a solid opaque Gloo Wall directly in front of (originX, originZ) facing yawRad.
   * For ExplorerController, forward vector at yawRad is (-sin(yaw), 0, -cos(yaw)).
   */
  public deploySmartWall(
    ownerId: string,
    originX: number,
    originZ: number,
    yawRad: number,
    physics: PhysicsWorld,
    distanceAhead = 3.2
  ): DeployedGlooWall {
    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    const wx = originX + fwdX * distanceAhead;
    const wz = originZ + fwdZ * distanceAhead;
    const floorY = physics.sampleHardFloor(wx, wz);

    const mesh = new THREE.Group();
    mesh.position.set(wx, floorY, wz);
    mesh.rotation.y = yawRad;

    const mainPanel = new THREE.Mesh(this.wallGeo, this.wallMat);
    mainPanel.position.set(0, 1.275, 0);
    mainPanel.castShadow = true;
    mainPanel.receiveShadow = true;
    mesh.add(mainPanel);

    const topTrim = new THREE.Mesh(this.trimGeo, this.trimMat);
    topTrim.position.set(0, 2.52, 0);
    mesh.add(topTrim);

    // Angled tactical side wings for smart flank cover
    const leftWing = new THREE.Mesh(this.wingGeo, this.wallMat);
    leftWing.position.set(-2.05, 1.225, 0.22);
    leftWing.rotation.y = 0.42;
    mesh.add(leftWing);

    const rightWing = new THREE.Mesh(this.wingGeo, this.wallMat);
    rightWing.position.set(2.05, 1.225, 0.22);
    rightWing.rotation.y = -0.42;
    mesh.add(rightWing);

    this.group.add(mesh);

    // Register solid AABB collider segments along the oriented wall so Rapier & bullets block 100%
    const id = `gloo_${this.nextWallId++}`;
    const colliderKey = `gloo_col_${id}`;
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);
    const boxes: ColliderBox[] = [];
    for (const offset of [-1.6, -0.8, 0, 0.8, 1.6]) {
      boxes.push({
        cx: wx + rightX * offset,
        cy: floorY + 1.3,
        cz: wz + rightZ * offset,
        hx: 0.56,
        hy: 1.48,
        hz: 0.56
      });
    }
    physics.addDistrictColliders(colliderKey, boxes);

    const wall: DeployedGlooWall = {
      id,
      ownerId,
      x: wx,
      y: floorY,
      z: wz,
      yawRad,
      colliderKey,
      mesh,
      createdAtSec: this.elapsedSec
    };
    this.walls.push(wall);

    // Cap total active gloo walls for weak-phone memory/collider budget
    if (this.walls.length > 48) {
      const oldest = this.walls.shift();
      if (oldest) {
        this.group.remove(oldest.mesh);
        physics.removeDistrictColliders(oldest.colliderKey);
      }
    }

    return wall;
  }

  public getWalls(): readonly DeployedGlooWall[] {
    return this.walls;
  }

  public update(dt: number): void {
    this.elapsedSec += dt;
  }

  public clearAll(physics: PhysicsWorld): void {
    for (const w of this.walls) {
      this.group.remove(w.mesh);
      physics.removeDistrictColliders(w.colliderKey);
    }
    this.walls.length = 0;
  }

  public dispose(): void {
    this.wallGeo.dispose();
    this.trimGeo.dispose();
    this.wingGeo.dispose();
    this.wallMat.dispose();
    this.trimMat.dispose();
    this.walls.length = 0;
  }
}
