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

/** Default ADS scope zoom per weapon category (Sniper 8x, DMR/Marksman 4x, AR 2x, SMG 1x). */
export const DEFAULT_CATEGORY_SCOPE_ZOOM: Record<WeaponCategory, number> = {
  Sniper: 8,
  DMR: 4,
  AR: 2,
  LMG: 2,
  SMG: 1,
  Shotgun: 1,
  Pistol: 1,
  Special: 1
};

/** Real-world-inspired projectile physics parameters per weapon category. */
export const CATEGORY_BALLISTIC_PROFILES: Record<WeaponCategory, CategoryBallisticProfile> = {
  Sniper: {
    muzzleVelocityMps: 880,
    pellets: 1,
    baseSpreadRad: 0.0006,
    airDrag: 0.00016,
    gravityScale: 1.0,
    maxLifetimeSec: 3.8,
    tracerLength: 3.4,
    tracerColor: 0xffe082
  },
  DMR: {
    muzzleVelocityMps: 740,
    pellets: 1,
    baseSpreadRad: 0.0016,
    airDrag: 0.00022,
    gravityScale: 1.0,
    maxLifetimeSec: 3.2,
    tracerLength: 2.7,
    tracerColor: 0xffd54f
  },
  AR: {
    muzzleVelocityMps: 640,
    pellets: 1,
    baseSpreadRad: 0.0042,
    airDrag: 0.00030,
    gravityScale: 1.0,
    maxLifetimeSec: 2.8,
    tracerLength: 2.1,
    tracerColor: 0xffca28
  },
  LMG: {
    muzzleVelocityMps: 605,
    pellets: 1,
    baseSpreadRad: 0.0064,
    airDrag: 0.00034,
    gravityScale: 1.05,
    maxLifetimeSec: 2.6,
    tracerLength: 2.2,
    tracerColor: 0xffb300
  },
  SMG: {
    muzzleVelocityMps: 405,
    pellets: 1,
    baseSpreadRad: 0.0080,
    airDrag: 0.00052,
    gravityScale: 1.15,
    maxLifetimeSec: 1.9,
    tracerLength: 1.35,
    tracerColor: 0xfff176
  },
  Shotgun: {
    muzzleVelocityMps: 370,
    pellets: 8,
    baseSpreadRad: 0.038,
    airDrag: 0.00090,
    gravityScale: 1.25,
    maxLifetimeSec: 0.95,
    tracerLength: 0.95,
    tracerColor: 0xffa726
  },
  Pistol: {
    muzzleVelocityMps: 350,
    pellets: 1,
    baseSpreadRad: 0.0068,
    airDrag: 0.00060,
    gravityScale: 1.2,
    maxLifetimeSec: 1.6,
    tracerLength: 1.1,
    tracerColor: 0xfff59d
  },
  Special: {
    muzzleVelocityMps: 155,
    pellets: 1,
    baseSpreadRad: 0.0095,
    airDrag: 0.00042,
    gravityScale: 2.1,
    maxLifetimeSec: 4.0,
    tracerLength: 1.6,
    tracerColor: 0xff7043
  }
};

/**
 * Deterministic, never-fake weapon damage calculation for bots/players ONLY:
 * - Headshots ALWAYS deal strictly higher damage than body shots at every distance for all 40 weapons.
 * - Body shots scale realistically with weapon base damage and distance falloff without ever matching/exceeding headshots.
 */
export function computeRealWeaponDamage(
  weapon: WeaponDefinition,
  hitZone: 'head' | 'body',
  distanceMeters: number
): number {
  const effRange = Math.max(15, weapon.gameStats.effectiveRange);
  const falloff =
    distanceMeters <= effRange
      ? 1.0
      : Math.max(0.55, 1.0 - (distanceMeters - effRange) / (effRange * 1.6));

  // For shotguns (8 pellets), per-pellet body damage stays balanced while total blast is lethal up close
  const perProjectileScale = weapon.category === 'Shotgun' ? 0.24 : 1.0;
  const bodyDamage = Math.max(8, Math.round(weapon.gameStats.damage * perProjectileScale * falloff));

  if (hitZone === 'body') {
    return bodyDamage;
  }

  const headMult =
    weapon.category === 'Sniper'
      ? 2.25
      : weapon.category === 'DMR'
      ? 2.0
      : weapon.category === 'Shotgun'
      ? 1.85
      : 1.75;

  // Strict mathematical invariant: headshot ALWAYS strictly exceeds bodyshot
  return Math.max(bodyDamage + 12, Math.round(bodyDamage * headMult));
}

export interface BotHitTarget {
  id: string;
  name: string;
  alive: boolean;
  x: number;
  y: number;
  z: number;
}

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
  surface: 'ground' | 'structure' | 'bot_body' | 'bot_head';
  distanceMeters: number;
  /** Strictly 0 for ground/walls/rocks/trees/Gloo Walls; real damage ONLY on bot_body / bot_head! */
  impactDamage: number;
  targetBotId?: string;
  targetBotName?: string;
  killed?: boolean;
}

export interface WeaponCombatTelemetry {
  weaponId: string | null;
  weaponName: string;
  category: WeaponCategory | null;
  scopeZoom: number;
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
 * Real-Time Ballistic Projectile Physics Engine (V6.0.0):
 * - Simulates flying bullets/pellets/launchers using weapon-specific muzzle velocity,
 *   gravity drop, aerodynamic drag, spread, and real bot-only damage calculation.
 * - Swept continuous collision against opaque walls, rocks, trees, Gloo Walls, hard floor,
 *   AND live bot head/body hitboxes — objects block bullets cleanly with ZERO damage!
 * - Headshots ALWAYS deal strictly greater damage than body shots.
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

  private readonly tracerGeo = new THREE.BoxGeometry(0.056, 0.056, 1.15);
  private readonly puffGeo = new THREE.SphereGeometry(0.24, 6, 6);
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

  public getActiveScopeZoom(): number {
    if (!this.activeWeaponId) return 1;
    const def = getWeaponById(this.activeWeaponId);
    return def ? DEFAULT_CATEGORY_SCOPE_ZOOM[def.category] : 1;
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
   * projectiles according to weapon type & stats. Holding fire continuously calls this at exact RPM.
   */
  public fire(
    muzzleOrigin: THREE.Vector3,
    aimDir: THREE.Vector3,
    isAimingADS = false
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

    const accuracyFactor = 1.35 - (def.gameStats.accuracy / 100) * 0.85;
    const adsTighten = isAimingADS ? 0.35 : 1.0;
    const spreadRad = profile.baseSpreadRad * accuracyFactor * adsTighten;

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
        gravityDrop: 9.81 * profile.gravityScale,
        airDrag: profile.airDrag,
        distanceTraveled: 0,
        ageSec: 0,
        maxLifetimeSec: profile.maxLifetimeSec,
        baseDamage: def.gameStats.damage,
        effectiveRange: def.gameStats.effectiveRange,
        mesh
      });
    }

    this.muzzleFlashMesh.position.copy(muzzleOrigin);
    this.muzzleFlashMesh.visible = true;
    this.muzzleFlashTimer = 0.045;

    const recoilKick = Math.min(1.0, Math.max(0.16, (def.gameStats.recoil / 100) * (isAimingADS ? 0.72 : 1.0)));
    return { fired: true, recoilKick, pelletsSpawned: profile.pellets, weapon: def, needsReload: false };
  }

  public update(
    dt: number,
    physics: PhysicsWorld,
    bots?: readonly BotHitTarget[],
    onBotHit?: (botId: string, weaponId: string, hitZone: 'head' | 'body', distanceMeters: number) => { killed: boolean; damage: number; botName: string }
  ): ProjectileImpactEvent[] {
    const impacts: ProjectileImpactEvent[] = [];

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
      if (this.muzzleFlashTimer === 0) {
        this.muzzleFlashMesh.visible = false;
      }
    }

    const colliders = physics.getAllStaticColliders();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.ageSec += dt;
      if (pr.ageSec >= pr.maxLifetimeSec) {
        this.removeProjectileAt(i);
        continue;
      }

      pr.prevPos.copy(pr.pos);

      // Real ballistic integration: gravity drop + quadratic aerodynamic drag
      const speed = pr.vel.length();
      const dragDecel = pr.airDrag * speed * speed * dt;
      if (speed > 1) {
        const newSpeed = Math.max(1, speed - dragDecel);
        pr.vel.multiplyScalar(newSpeed / speed);
      }
      pr.vel.y -= pr.gravityDrop * dt;
      pr.pos.addScaledVector(pr.vel, dt);

      const stepDist = pr.pos.distanceTo(pr.prevPos);
      pr.distanceTraveled += stepDist;

      // 1. Check opaque static obstacles FIRST (walls, rocks, trees, Gloo Walls) & hard floor
      let bestObstacleT = 2.0;
      let obstacleSurface: 'ground' | 'structure' | null = null;
      const hitPos = new THREE.Vector3();

      for (let c = 0; c < colliders.length; c++) {
        const tHit = segmentIntersectsAABB(pr.prevPos, pr.pos, colliders[c]);
        if (tHit !== null && tHit < bestObstacleT) {
          bestObstacleT = tHit;
          obstacleSurface = 'structure';
        }
      }

      const floorY = physics.sampleHardFloor(pr.pos.x, pr.pos.z);
      if (pr.pos.y <= floorY) {
        const prevFloor = physics.sampleHardFloor(pr.prevPos.x, pr.prevPos.z);
        const denom = (pr.prevPos.y - prevFloor) - (pr.pos.y - floorY);
        const tGround = Math.abs(denom) > 1e-5 ? Math.max(0, Math.min(1, (pr.prevPos.y - prevFloor) / denom)) : 1.0;
        if (tGround < bestObstacleT) {
          bestObstacleT = tGround;
          obstacleSurface = 'ground';
        }
      }

      // 2. Check alive enemy bots (Head hitbox & Body hitbox) ONLY if closer than any opaque obstacle!
      let bestBotT = bestObstacleT;
      let hitBot: BotHitTarget | null = null;
      let hitZone: 'head' | 'body' = 'body';

      if (bots && bots.length > 0) {
        for (let b = 0; b < bots.length; b++) {
          const bot = bots[b];
          if (!bot.alive) continue;
          // Fast broad-phase check
          const dx = bot.x - pr.prevPos.x;
          const dz = bot.z - pr.prevPos.z;
          const maxStepSq = (stepDist + 2.5) * (stepDist + 2.5);
          if (dx * dx + dz * dz > maxStepSq) continue;

          // Head hitbox (bigger head on 1.28x scaled bots: y + 1.78 .. y + 2.38)
          const headBox: ColliderBox = { cx: bot.x, cy: bot.y + 2.08, cz: bot.z, hx: 0.34, hy: 0.30, hz: 0.34 };
          const tHead = segmentIntersectsAABB(pr.prevPos, pr.pos, headBox);
          if (tHead !== null && tHead < bestBotT) {
            bestBotT = tHead;
            hitBot = bot;
            hitZone = 'head';
          }

          // Body hitbox (1.28x scaled torso & legs: y + 0.16 .. y + 1.78)
          const bodyBox: ColliderBox = { cx: bot.x, cy: bot.y + 0.98, cz: bot.z, hx: 0.48, hy: 0.80, hz: 0.44 };
          const tBody = segmentIntersectsAABB(pr.prevPos, pr.pos, bodyBox);
          if (tBody !== null && tBody < bestBotT) {
            bestBotT = tBody;
            hitBot = bot;
            hitZone = 'body';
          }
        }
      }

      if (hitBot) {
        hitPos.lerpVectors(pr.prevPos, pr.pos, bestBotT);
        const wpn = getWeaponById(pr.weaponId);
        let dmg = wpn ? computeRealWeaponDamage(wpn, hitZone, pr.distanceTraveled) : 0;
        let killed = false;
        let botName = hitBot.name;
        if (onBotHit) {
          const res = onBotHit(hitBot.id, pr.weaponId, hitZone, pr.distanceTraveled);
          dmg = res.damage;
          killed = res.killed;
          botName = res.botName;
        }
        const ev: ProjectileImpactEvent = {
          weaponId: pr.weaponId,
          category: pr.category,
          position: { x: hitPos.x, y: hitPos.y, z: hitPos.z },
          surface: hitZone === 'head' ? 'bot_head' : 'bot_body',
          distanceMeters: Math.round(pr.distanceTraveled),
          impactDamage: dmg,
          targetBotId: hitBot.id,
          targetBotName: botName,
          killed
        };
        this.lastImpact = ev;
        impacts.push(ev);
        this.spawnImpactPuff(hitPos);
        this.removeProjectileAt(i);
        continue;
      }

      if (obstacleSurface !== null) {
        // Hit opaque wall, rock, tree, Gloo Wall, or ground -> ZERO damage to objects!
        hitPos.lerpVectors(pr.prevPos, pr.pos, Math.min(1, bestObstacleT));
        const ev: ProjectileImpactEvent = {
          weaponId: pr.weaponId,
          category: pr.category,
          position: { x: hitPos.x, y: hitPos.y, z: hitPos.z },
          surface: obstacleSurface,
          distanceMeters: Math.round(pr.distanceTraveled),
          impactDamage: 0
        };
        this.lastImpact = ev;
        impacts.push(ev);
        this.spawnImpactPuff(hitPos);
        this.removeProjectileAt(i);
        continue;
      }

      pr.mesh.position.copy(pr.pos);
      pr.mesh.lookAt(pr.pos.clone().add(pr.vel));
    }

    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.age += dt;
      if (pf.age >= pf.maxAge) {
        this.group.remove(pf.mesh);
        this.puffs.splice(i, 1);
      } else {
        const s = 1 + (pf.age / pf.maxAge) * 2.1;
        pf.mesh.scale.setScalar(s);
      }
    }

    return impacts;
  }

  private spawnImpactPuff(pos: THREE.Vector3): void {
    const m = new THREE.Mesh(this.puffGeo, this.puffMat);
    m.position.copy(pos);
    this.group.add(m);
    this.puffs.push({ mesh: m, age: 0, maxAge: 0.24 });
  }

  private removeProjectileAt(idx: number): void {
    const pr = this.projectiles[idx];
    this.group.remove(pr.mesh);
    (pr.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(idx, 1);
  }

  public getTelemetry(): WeaponCombatTelemetry {
    const def = this.activeWeaponId ? getWeaponById(this.activeWeaponId) : undefined;
    const cap = def?.gameStats.magazineCapacity ?? 0;
    const cur = def ? (this.magAmmo.get(def.id) ?? cap) : 0;
    return {
      weaponId: def?.id ?? null,
      weaponName: def?.name ?? 'Unarmed',
      category: def?.category ?? null,
      scopeZoom: def ? DEFAULT_CATEGORY_SCOPE_ZOOM[def.category] : 1,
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
    while (this.projectiles.length > 0) {
      this.removeProjectileAt(this.projectiles.length - 1);
    }
    for (const pf of this.puffs) {
      this.group.remove(pf.mesh);
    }
    this.puffs.length = 0;
    this.tracerGeo.dispose();
    this.puffGeo.dispose();
    this.puffMat.dispose();
    this.muzzleFlashMesh.geometry.dispose();
    (this.muzzleFlashMesh.material as THREE.Material).dispose();
  }
}
