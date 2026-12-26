import * as THREE from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { ColliderBox } from '../world/buildings/ModularKits';

export const MAX_ACTIVE_PLAYER_GLOO_WALLS = 4;
export const MAX_ACTIVE_BOT_GLOO_WALLS = 2;
export const GLOO_WALL_MAX_HP = 450;

export interface DeployedGlooWall {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  hp: number;
  maxHp: number;
  colliderKey: string;
  mesh: THREE.Group;
  panelMat: THREE.MeshStandardMaterial;
  flashTimer: number;
  crackCount: number;
  createdAtSec: number;
}

interface GlooSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

/**
 * Smart Opaque Gloo Wall Tactical Cover System (V9.3.0):
 * - Unlimited supply for the player, with a strict FIFO cap of 4 active player walls
 *   (deploying a 5th immediately removes the oldest 1st wall).
 * - Registers real Rapier 3D ColliderBoxes AND provides exact oriented 3D `hitTestSegment` so
 *   NO bot or player bullet (Close OR Medium LOD!) leaks through an intact Gloo Wall.
 * - Destructible under sustained gunfire (450 HP): visibly flashes, cracks, darkens as HP drops,
 *   and shatters into icy shards (removing its collider immediately) when HP reaches 0.
 */
export class GlooWallSystem {
  public readonly group = new THREE.Group();
  public onWallBroken?: (wall: DeployedGlooWall) => void;

  private readonly walls: DeployedGlooWall[] = [];
  private readonly sparks: GlooSpark[] = [];
  private nextWallId = 1;
  private elapsedSec = 0;

  private readonly wallGeo = new THREE.BoxGeometry(4.0, 2.75, 0.48);
  private readonly trimGeo = new THREE.BoxGeometry(4.1, 0.24, 0.54);
  private readonly wingGeo = new THREE.BoxGeometry(0.75, 2.65, 0.44);
  private readonly crackGeo = new THREE.BoxGeometry(0.65, 0.06, 0.54);
  private readonly sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

  private readonly baseWallColor = new THREE.Color(0x1e3a5f);
  private readonly damagedWallColor = new THREE.Color(0x0f2544);
  private readonly criticalWallColor = new THREE.Color(0x3b1d3a);
  private readonly flashWallColor = new THREE.Color(0xbae6fd);
  private readonly trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.45,
    transparent: false,
    opacity: 1.0,
    depthWrite: true
  });
  private readonly crackMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  private readonly sparkMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  constructor() {
    this.group.name = 'veyra_gloo_wall_group';
  }

  private removeWallInstance(wall: DeployedGlooWall, physics?: PhysicsWorld): void {
    const idx = this.walls.indexOf(wall);
    if (idx !== -1) {
      this.walls.splice(idx, 1);
    }
    this.group.remove(wall.mesh);
    wall.panelMat.dispose();
    if (physics) {
      physics.removeDistrictColliders(wall.colliderKey);
    }
  }

  public getActiveCountForOwner(ownerId: string): number {
    let count = 0;
    for (let i = 0; i < this.walls.length; i++) {
      if (this.walls[i].ownerId === ownerId) count++;
    }
    return count;
  }

  public deploySmartWall(
    ownerId: string,
    originX: number,
    originZ: number,
    yawRad: number,
    physics: PhysicsWorld,
    distanceAhead = 3.2
  ): DeployedGlooWall {
    // V9.3.0 FIFO Per-Owner Cap: Player max 4 active (5th removes 1st), bots max 2 active
    const ownerCap = ownerId === 'player' ? MAX_ACTIVE_PLAYER_GLOO_WALLS : MAX_ACTIVE_BOT_GLOO_WALLS;
    while (this.getActiveCountForOwner(ownerId) >= ownerCap) {
      const oldestOwned = this.walls.find((w) => w.ownerId === ownerId);
      if (!oldestOwned) break;
      this.removeWallInstance(oldestOwned, physics);
    }

    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    const wx = originX + fwdX * distanceAhead;
    const wz = originZ + fwdZ * distanceAhead;
    const originFloorY = physics.sampleHardFloor(originX, originZ);
    const wallFloorY = physics.sampleHardFloor(wx, wz);
    const lowY = Math.min(originFloorY, wallFloorY);
    const highY = Math.max(originFloorY, wallFloorY);
    const floorY = wallFloorY;

    const panelMat = new THREE.MeshStandardMaterial({
      color: this.baseWallColor.clone(),
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.25,
      transparent: false,
      opacity: 1.0,
      depthWrite: true
    });

    const mesh = new THREE.Group();
    mesh.position.set(wx, floorY, wz);
    mesh.rotation.y = yawRad;

    const mainPanel = new THREE.Mesh(this.wallGeo, panelMat);
    mainPanel.position.set(0, 1.375, 0);
    mainPanel.castShadow = true;
    mainPanel.receiveShadow = true;
    mesh.add(mainPanel);

    const topTrim = new THREE.Mesh(this.trimGeo, this.trimMat);
    topTrim.position.set(0, 2.72, 0);
    mesh.add(topTrim);

    const leftWing = new THREE.Mesh(this.wingGeo, panelMat);
    leftWing.position.set(-2.15, 1.325, 0.24);
    leftWing.rotation.y = 0.42;
    mesh.add(leftWing);

    const rightWing = new THREE.Mesh(this.wingGeo, panelMat);
    rightWing.position.set(2.15, 1.325, 0.24);
    rightWing.rotation.y = -0.42;
    mesh.add(rightWing);

    this.group.add(mesh);

    const id = `gloo_${this.nextWallId++}`;
    const colliderKey = `gloo_col_${id}`;
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);
    const boxes: ColliderBox[] = [];
    for (const offset of [-1.8, -0.9, 0, 0.9, 1.8]) {
      const boxBottom = lowY - 0.5;
      const boxTop = highY + 3.15;
      boxes.push({
        cx: wx + rightX * offset,
        cy: (boxBottom + boxTop) * 0.5,
        cz: wz + rightZ * offset,
        hx: 0.62,
        hy: (boxTop - boxBottom) * 0.5,
        hz: 0.62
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
      hp: GLOO_WALL_MAX_HP,
      maxHp: GLOO_WALL_MAX_HP,
      colliderKey,
      mesh,
      panelMat,
      flashTimer: 0,
      crackCount: 0,
      createdAtSec: this.elapsedSec
    };
    this.walls.push(wall);

    // Global cap: evict oldest non-player wall first so player's 4 walls are always preserved
    if (this.walls.length > 48) {
      const oldestBotWall = this.walls.find((w) => w.ownerId !== 'player') ?? this.walls[0];
      if (oldestBotWall && oldestBotWall !== wall) {
        this.removeWallInstance(oldestBotWall, physics);
      }
    }

    return wall;
  }

  /**
   * Exact oriented 3D shield intersection test against ALL deployed Gloo Walls.
   */
  public hitTestSegment(
    p0: THREE.Vector3,
    p1: THREE.Vector3
  ): { wall: DeployedGlooWall; point: THREE.Vector3; t: number } | null {
    let bestT = Infinity;
    let bestWall: DeployedGlooWall | null = null;

    const halfW = 2.45;
    const minY = -3.5;
    const maxY = 3.85;
    const halfD = 0.58;

    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      const cosY = Math.cos(w.yawRad);
      const sinY = Math.sin(w.yawRad);

      const rel0x = p0.x - w.x;
      const rel0z = p0.z - w.z;
      const l0x = rel0x * cosY - rel0z * sinY;
      const l0z = rel0x * sinY + rel0z * cosY;
      const l0y = p0.y - w.y;

      const rel1x = p1.x - w.x;
      const rel1z = p1.z - w.z;
      const l1x = rel1x * cosY - rel1z * sinY;
      const l1z = rel1x * sinY + rel1z * cosY;
      const l1y = p1.y - w.y;

      const dx = l1x - l0x;
      const dy = l1y - l0y;
      const dz = l1z - l0z;

      let tmin = 0;
      let tmax = 1;
      const axes: Array<[number, number, number, number]> = [
        [l0x, dx, -halfW, halfW],
        [l0y, dy, minY, maxY],
        [l0z, dz, -halfD, halfD]
      ];
      let hit = true;
      for (const [orig, dir, minB, maxB] of axes) {
        if (Math.abs(dir) < 1e-8) {
          if (orig < minB || orig > maxB) {
            hit = false;
            break;
          }
        } else {
          let t1 = (minB - orig) / dir;
          let t2 = (maxB - orig) / dir;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) {
            hit = false;
            break;
          }
        }
      }

      if (hit && tmin >= 0 && tmin <= 1 && tmin < bestT) {
        bestT = tmin;
        bestWall = w;
      }
    }

    if (!bestWall) return null;
    const point = new THREE.Vector3().lerpVectors(p0, p1, bestT);
    return { wall: bestWall, point, t: bestT };
  }

  /**
   * V9.3.0 Destructible Gloo Wall impact:
   * - Deducts real bullet damage from wall HP (450 HP default -> ~12-15 AR/SMG hits or ~4-5 Sniper hits).
   * - Flashes icy-white, adds crack decals, and shatters completely (removing mesh + Rapier collider) at 0 HP!
   */
  public triggerWallImpact(
    wall: DeployedGlooWall,
    worldHitPoint: THREE.Vector3,
    damage = 32,
    physics?: PhysicsWorld
  ): { broken: boolean; remainingHp: number } {
    wall.hp = Math.max(0, wall.hp - Math.max(1, damage));

    // Wall shattered under sustained gunfire!
    if (wall.hp <= 0) {
      const center = new THREE.Vector3(wall.x, wall.y + 1.35, wall.z);
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
        m.scale.setScalar(1.5 + Math.random() * 1.4);
        m.position.set(
          center.x + (Math.random() - 0.5) * 3.4,
          center.y + (Math.random() - 0.5) * 2.2,
          center.z + (Math.random() - 0.5) * 1.2
        );
        this.group.add(m);
        this.sparks.push({
          mesh: m,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 11,
            2.5 + Math.random() * 6.5,
            (Math.random() - 0.5) * 11
          ),
          age: 0,
          maxAge: 0.45 + Math.random() * 0.25
        });
      }
      this.removeWallInstance(wall, physics);
      this.onWallBroken?.(wall);
      return { broken: true, remainingHp: 0 };
    }

    wall.flashTimer = 0.14;
    wall.panelMat.color.copy(this.flashWallColor);
    wall.panelMat.emissive.setHex(0x38bdf8);
    wall.panelMat.emissiveIntensity = 0.85;

    // Add up to 12 glowing crack lines per wall as damage accumulates
    if (wall.crackCount < 12) {
      wall.crackCount++;
      const localPt = wall.mesh.worldToLocal(worldHitPoint.clone());
      const crack = new THREE.Mesh(this.crackGeo, this.crackMat);
      crack.position.set(
        Math.max(-1.7, Math.min(1.7, localPt.x)),
        Math.max(0.3, Math.min(2.4, localPt.y)),
        0
      );
      crack.rotation.z = (Math.random() - 0.5) * 1.4;
      wall.mesh.add(crack);
    }

    // Spawn 4 crisp blue-white sparks at impact point
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.position.copy(worldHitPoint);
      this.group.add(m);
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7.5,
          1.5 + Math.random() * 4.5,
          (Math.random() - 0.5) * 7.5
        ),
        age: 0,
        maxAge: 0.24 + Math.random() * 0.14
      });
    }

    return { broken: false, remainingHp: wall.hp };
  }

  public getWalls(): readonly DeployedGlooWall[] {
    return this.walls;
  }

  public update(dt: number): void {
    this.elapsedSec += dt;
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      const hpRatio = w.hp / w.maxHp;
      const restingColor =
        hpRatio < 0.32 ? this.criticalWallColor : hpRatio < 0.65 ? this.damagedWallColor : this.baseWallColor;
      if (w.flashTimer > 0) {
        w.flashTimer = Math.max(0, w.flashTimer - dt);
        const t = w.flashTimer / 0.14;
        w.panelMat.color.lerpColors(restingColor, this.flashWallColor, t);
        w.panelMat.emissiveIntensity = t * 0.85;
      } else {
        w.panelMat.color.copy(restingColor);
        w.panelMat.emissiveIntensity = hpRatio < 0.32 ? 0.18 : 0;
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.05, 1 - s.age / s.maxAge));
      if (s.age >= s.maxAge) {
        this.group.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  public clearAll(physics: PhysicsWorld): void {
    for (const w of this.walls) {
      this.group.remove(w.mesh);
      w.panelMat.dispose();
      physics.removeDistrictColliders(w.colliderKey);
    }
    this.walls.length = 0;
  }

  public dispose(): void {
    for (const w of this.walls) w.panelMat.dispose();
    for (const s of this.sparks) this.group.remove(s.mesh);
    this.sparks.length = 0;
    this.wallGeo.dispose();
    this.trimGeo.dispose();
    this.wingGeo.dispose();
    this.crackGeo.dispose();
    this.sparkGeo.dispose();
    this.trimMat.dispose();
    this.crackMat.dispose();
    this.sparkMat.dispose();
    this.walls.length = 0;
  }
}
