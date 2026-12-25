import * as THREE from 'three';
import { getWeaponById } from './catalog';
import type { WeaponCategory, WeaponDefinition } from './types';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { ColliderBox } from '../../world/buildings/ModularKits';

export interface CategoryBallisticProfile {
  muzzleVelocityMps: number;
  pellets: number;
  baseSpreadRad: number;
  airDrag: number;
  gravityScale: number;
  maxLifetimeSec: number;
  tracerLength: number;
  tracerColor: number;
}

/** Real-world-inspired projectile physics parameters per weapon category. */
export const CATEGORY_BALLISTIC_PROFILES: Record<WeaponCategory, CategoryBallisticProfile> = {
  Sniper: {
    muzzleVelocityMps: 820,
    pellets: 1,
    baseSpreadRad: 0.0008,
    airDrag: 0.00018,
    gravityScale: 1.0,
    maxLifetimeSec: 3.5,
    tracerLength: 3.2,
    tracerColor: 0xffe082
  },
  DMR: {
    muzzleVelocityMps: 710,
    pellets: 1,
    baseSpreadRad: 0.0018,
    airDrag: 0.00024,
    gravityScale: 1.0,
    maxLifetimeSec: 3.0,
    tracerLength: 2.6,
    tracerColor: 0xffd54f
  },
  AR: {
    muzzleVelocityMps: 620,
    pellets: 1,
    baseSpreadRad: 0.0045,
    airDrag: 0.00032,
    gravityScale: 1.0,
    maxLifetimeSec: 2.6,
    tracerLength: 2.0,
    tracerColor: 0xffca28
  },
  LMG: {
    muzzleVelocityMps: 590,
    pellets: 1,
    baseSpreadRad: 0.0068,
    airDrag: 0.00036,
    gravityScale: 1.05,
    maxLifetimeSec: 2.5,
    tracerLength: 2.1,
    tracerColor: 0xffb300
  },
  SMG: {
    muzzleVelocityMps: 390,
    pellets: 1,
    baseSpreadRad: 0.0085,
    airDrag: 0.00055,
    gravityScale: 1.15,
    maxLifetimeSec: 1.8,
    tracerLength: 1.3,
    tracerColor: 0xfff176
  },
  Shotgun: {
    muzzleVelocityMps: 360,
    pellets: 8,
    baseSpreadRad: 0.042,
    airDrag: 0.00095,
    gravityScale: 1.25,
    maxLifetimeSec: 0.9,
    tracerLength: 0.95,
    tracerColor: 0xffa726
  },
  Pistol: {
    muzzleVelocityMps: 340,
    pellets: 1,
    baseSpreadRad: 0.0072,
    airDrag: 0.00062,
    gravityScale: 1.2,
    maxLifetimeSec: 1.5,
    tracerLength: 1.1,
    tracerColor: 0xfff59d
  },
  Special: {
    muzzleVelocityMps: 145,
    pellets: 1,
    baseSpreadRad: 0.010,
    airDrag: 0.00045,
    gravityScale: 2.2,
    maxLifetimeSec: 4.0,
    tracerLength: 1.6,
    tracerColor: 0xff7043
  }
};

export interface ActiveProjectile {
  id: number;
  weaponId: string;
  category: WeaponCategory;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  gravityDrop: number;
  airDrag: number;
  distanceTraveled: number;
  ageSec: number;
  maxLifetimeSec: number;
  baseDamage: number;
  effectiveRange: number;
  mesh: THREE.Mesh;
}

export interface ProjectileImpactEvent {
  weaponId: string;
  category: WeaponCategory;
  position: { x: number; y: number; z: number };
  surface: 'ground' | 'structure';
  distanceMeters: number;
  impactDamage: number;
}

export interface WeaponCombatTelemetry {
  weaponId: string | null;
  weaponName: string;
  category: WeaponCategory | null;
  magAmmo: number;
  magCapacity: number;
  reloading: boolean;
  reloadProgress: number;
  activeProjectiles: number;
  lastImpact: ProjectileImpactEvent | null;
}

interface ImpactPuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

function segmentIntersectsAABB(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  box: ColliderBox
): number | null {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;

  let tmin = 0;
  let tmax = 1;

  const axes: Array<[number, number, number, number]> = [
    [p0.x, dx, box.cx - box.hx, box.cx + box.hx],
    [p0.y, dy, box.cy - box.hy, box.cy + box.hy],
    [p0.z, dz, box.cz - box.hz, box.cz + box.hz]
  ];

  for (const [orig, dir, minB, maxB] of axes) {
    if (Math.abs(dir) < 1e-8) {
      if (orig < minB || orig > maxB) return null;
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
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

/**
 * Real-Time Ballistic Projectile Physics Engine:
 * - Simulates flying bullets/pellets/launchers using weapon-specific muzzle velocity,
 *   gravity drop, aerodynamic drag, spread, and distance damage falloff.
 * - Swept continuous collision against hard roads, terrain heightmap, and all active building colliders.
 * - Tracks live magazine ammo, cyclic fire rate (RPM), and reload timers per equipped weapon.
 */
export class BallisticPhysicsEngine {
  public readonly group = new THREE.Group();
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly puffs: ImpactPuff[] = [];
  private readonly magAmmo = new Map<string, number>();

  private activeWeaponId: string | null = null;
  private fireCooldownSec = 0;
  private reloadRemainingSec = 0;
  private reloadTotalSec = 0;
  private muzzleFlashTimer = 0;
  private nextProjId = 1;
  private lastImpact: ProjectileImpactEvent | null = null;

  private readonly tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1.0);
  private readonly puffGeo = new THREE.SphereGeometry(0.18, 6, 6);
  private readonly puffMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.85
  });
  private readonly muzzleFlashMesh: THREE.Mesh;

  constructor() {
    this.group.name = 'veyra_ballistics_group';
    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    this.muzzleFlashMesh.visible = false;
    this.group.add(this.muzzleFlashMesh);
  }

  public setActiveWeapon(weaponId: string | null): void {
    if (this.activeWeaponId === weaponId) return;
    this.activeWeaponId = weaponId;
    this.reloadRemainingSec = 0;
    this.fireCooldownSec = 0.12;
    if (weaponId && !this.magAmmo.has(weaponId)) {
      const def = getWeaponById(weaponId);
      if (def) this.magAmmo.set(weaponId, def.gameStats.magazineCapacity);
    }
  }

  public startReload(): boolean {
    if (!this.activeWeaponId || this.reloadRemainingSec > 0) return false;
    const def = getWeaponById(this.activeWeaponId);
    if (!def) return false;
    const cur = this.magAmmo.get(def.id) ?? def.gameStats.magazineCapacity;
    if (cur >= def.gameStats.magazineCapacity) return false;
    this.reloadTotalSec = Math.max(0.6, def.gameStats.reloadDuration);
    this.reloadRemainingSec = this.reloadTotalSec;
    return true;
  }

  public canFire(): boolean {
    if (!this.activeWeaponId) return false;
    if (this.reloadRemainingSec > 0 || this.fireCooldownSec > 0) return false;
    const cur = this.magAmmo.get(this.activeWeaponId) ?? 0;
    return cur > 0;
  }

  /**
   * Fires the currently equipped weapon from muzzleOrigin along aimDir, spawning real ballistic
   * projectiles according to weapon type & stats. Returns recoil intensity & pellets fired.
   */
  public fire(
    muzzleOrigin: THREE.Vector3,
    aimDir: THREE.Vector3
  ): { fired: boolean; recoilKick: number; pelletsSpawned: number; weapon: WeaponDefinition | null; needsReload: boolean } {
    if (!this.activeWeaponId) {
      return { fired: false, recoilKick: 0, pelletsSpawned: 0, weapon: null, needsReload: false };
    }
    const def = getWeaponById(this.activeWeaponId);
    if (!def) {
      return { fired: false, recoilKick: 0, pelletsSpawned: 0, weapon: null, needsReload: false };
    }
    if (this.reloadRemainingSec > 0 || this.fireCooldownSec > 0) {
      return { fired: false, recoilKick: 0, pelletsSpawned: 0, weapon: def, needsReload: false };
    }

    const curAmmo = this.magAmmo.get(def.id) ?? def.gameStats.magazineCapacity;
    if (curAmmo <= 0) {
      this.startReload();
      return { fired: false, recoilKick: 0, pelletsSpawned: 0, weapon: def, needsReload: true };
    }

    this.magAmmo.set(def.id, curAmmo - 1);
    const rpm = Math.max(30, def.gameStats.fireRateRPM);
    this.fireCooldownSec = 60 / rpm;

    const profile = CATEGORY_BALLISTIC_PROFILES[def.category];
    const dirNorm = aimDir.clone().normalize();
    const right = new THREE.Vector3().crossVectors(dirNorm, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(right, dirNorm).normalize();

    const accuracyFactor = 1.4 - (def.gameStats.accuracy / 100) * 0.85;
    const spreadRad = profile.baseSpreadRad * accuracyFactor;

    for (let p = 0; p < profile.pellets; p++) {
      const rx = (Math.random() - 0.5) * 2 * spreadRad;
      const ry = (Math.random() - 0.5) * 2 * spreadRad;
      const shotDir = dirNorm
        .clone()
        .addScaledVector(right, rx)
        .addScaledVector(up, ry)
        .normalize();

      const vel = shotDir.multiplyScalar(profile.muzzleVelocityMps);
      const tracerMat = new THREE.MeshBasicMaterial({ color: profile.tracerColor });
      const mesh = new THREE.Mesh(this.tracerGeo, tracerMat);
      mesh.scale.set(1, 1, profile.tracerLength);
      mesh.position.copy(muzzleOrigin);
      mesh.lookAt(muzzleOrigin.clone().add(vel));
      this.group.add(mesh);

      this.projectiles.push({
        id: this.nextProjId++,
        weaponId: def.id,
        category: def.category,
        pos: muzzleOrigin.clone(),
        prevPos: muzzleOrigin.clone(),
        vel,
        gravityDrop: def.gameStats.gravityDrop * profile.gravityScale,
        airDrag: profile.airDrag,
        distanceTraveled: 0,
        ageSec: 0,
        maxLifetimeSec: profile.maxLifetimeSec,
        baseDamage: def.gameStats.damage / profile.pellets,
        effectiveRange: def.gameStats.effectiveRange,
        mesh
      });
    }

    // Muzzle flash burst
    this.muzzleFlashMesh.position.copy(muzzleOrigin);
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashTimer = 0.045;

    const recoilKick = Math.min(1.0, Math.max(0.12, def.gameStats.recoil / 100));
    return {
      fired: true,
      recoilKick,
      pelletsSpawned: profile.pellets,
      weapon: def,
      needsReload: curAmmo - 1 <= 0
    };
  }

  private spawnImpactPuff(pos: THREE.Vector3, isExplosive: boolean): void {
    const mesh = new THREE.Mesh(this.puffGeo, this.puffMat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(isExplosive ? 4.2 : 1.0);
    this.group.add(mesh);
    this.puffs.push({ mesh, age: 0, maxAge: isExplosive ? 0.55 : 0.28 });
  }

  public update(dt: number, physics: PhysicsWorld): ProjectileImpactEvent[] {
    if (this.fireCooldownSec > 0) {
      this.fireCooldownSec = Math.max(0, this.fireCooldownSec - dt);
    }

    if (this.reloadRemainingSec > 0) {
      this.reloadRemainingSec = Math.max(0, this.reloadRemainingSec - dt);
      if (this.reloadRemainingSec === 0 && this.activeWeaponId) {
        const def = getWeaponById(this.activeWeaponId);
        if (def) this.magAmmo.set(def.id, def.gameStats.magazineCapacity);
      }
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer === 0) this.muzzleFlashMesh.visible = false;
    }

    const impacts: ProjectileImpactEvent[] = [];
    const colliders = this.projectiles.length > 0 ? physics.getAllStaticColliders() : [];

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.ageSec += dt;
      pr.prevPos.copy(pr.pos);

      // Real ballistic integration: gravity drop + quadratic aerodynamic drag
      const speed = pr.vel.length();
      const dragFactor = Math.max(0.5, 1 - pr.airDrag * speed * dt);
      pr.vel.multiplyScalar(dragFactor);
      pr.vel.y -= 9.81 * pr.gravityDrop * dt;

      pr.pos.addScaledVector(pr.vel, dt);
      const stepDist = pr.pos.distanceTo(pr.prevPos);
      pr.distanceTraveled += stepDist;

      let hit = false;
      let hitSurface: 'ground' | 'structure' = 'ground';
      let hitPoint = pr.pos.clone();

      // 1. Check swept segment against all active building/wall ColliderBoxes
      let bestT = 2.0;
      for (let c = 0; c < colliders.length; c++) {
        const t = segmentIntersectsAABB(pr.prevPos, pr.pos, colliders[c]);
        if (t !== null && t < bestT) {
          bestT = t;
          hit = true;
          hitSurface = 'structure';
        }
      }
      if (hit && bestT <= 1.0) {
        hitPoint.lerpVectors(pr.prevPos, pr.pos, bestT);
      }

      // 2. Check swept segment against hard road/terrain surface
      const floorY = physics.sampleHardFloor(hitPoint.x, hitPoint.z);
      if (hitPoint.y <= floorY) {
        hit = true;
        hitSurface = 'ground';
        hitPoint.y = floorY + 0.04;
      }

      if (hit || pr.ageSec >= pr.maxLifetimeSec) {
        if (hit) {
          const rangeRatio = pr.distanceTraveled / Math.max(1, pr.effectiveRange);
          const falloff = rangeRatio <= 1 ? 1.0 : Math.max(0.35, 1.0 - (rangeRatio - 1) * 0.35);
          const ev: ProjectileImpactEvent = {
            weaponId: pr.weaponId,
            category: pr.category,
            position: { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z },
            surface: hitSurface,
            distanceMeters: Math.round(pr.distanceTraveled * 10) / 10,
            impactDamage: Math.round(pr.baseDamage * falloff * 10) / 10
          };
          impacts.push(ev);
          this.lastImpact = ev;
          this.spawnImpactPuff(hitPoint, pr.category === 'Special');
        }

        this.group.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      } else {
        pr.mesh.position.copy(pr.pos);
        pr.mesh.lookAt(pr.pos.clone().add(pr.vel));
      }
    }

    // Update impact dust/spark puffs
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.age += dt;
      if (pf.age >= pf.maxAge) {
        this.group.remove(pf.mesh);
        this.puffs.splice(i, 1);
      } else {
        const s = 1 + (pf.age / pf.maxAge) * 1.4;
        pf.mesh.scale.setScalar(s);
      }
    }

    return impacts;
  }

  public getTelemetry(): WeaponCombatTelemetry {
    const def = this.activeWeaponId ? getWeaponById(this.activeWeaponId) : null;
    const cap = def?.gameStats.magazineCapacity ?? 0;
    const cur = def ? (this.magAmmo.get(def.id) ?? cap) : 0;
    return {
      weaponId: this.activeWeaponId,
      weaponName: def?.name ?? 'Unarmed',
      category: def?.category ?? null,
      magAmmo: cur,
      magCapacity: cap,
      reloading: this.reloadRemainingSec > 0,
      reloadProgress:
        this.reloadTotalSec > 0 && this.reloadRemainingSec > 0
          ? 1 - this.reloadRemainingSec / this.reloadTotalSec
          : 1,
      activeProjectiles: this.projectiles.length,
      lastImpact: this.lastImpact
    };
  }

  public dispose(): void {
    for (const pr of this.projectiles) {
      this.group.remove(pr.mesh);
      (pr.mesh.material as THREE.Material).dispose();
    }
    this.projectiles.length = 0;
    for (const pf of this.puffs) {
      this.group.remove(pf.mesh);
    }
    this.puffs.length = 0;
    this.tracerGeo.dispose();
    this.puffGeo.dispose();
    this.puffMat.dispose();
  }
}
