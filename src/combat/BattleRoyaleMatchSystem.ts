import * as THREE from 'three';
import { POI_DATA } from '../world/locations/poi.data';
import { ENTERABLE_BUILDINGS } from '../world/architecture/BuildingRegistry';
import { WEAPON_CATALOG, getWeaponById } from '../arsenal/weapons/catalog';
import { computeRealWeaponDamage } from '../arsenal/weapons/BallisticPhysicsEngine';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { GlooWallSystem } from './GlooWallSystem';

export type BotSkillTier = 'advanced' | 'normal_advanced' | 'noob';

export type MatchPhase = 'free_roam' | 'plane_drop' | 'skydiving' | 'active' | 'victory' | 'eliminated';

export interface BotCombatant {
  id: string;
  name: string;
  tier: BotSkillTier;
  alive: boolean;
  hp: number;
  maxHp: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  weaponId: string;
  glooWallsLeft: number;
  glooCooldownSec: number;
  fireCooldownSec: number;
  targetPos: { x: number; z: number };
  strafeDir: number;
  strafeTimer: number;
  dyingTimer: number;
  deathDir: number;
  mesh: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  isPlayer: boolean;
  tierLabel: string;
  alive: boolean;
  kills: number;
  headshots: number;
  damageDealt: number;
  hp: number;
}

export interface KillFeedEvent {
  text: string;
  headshot: boolean;
  timestamp: number;
}

export interface PlayerDamagedEvent {
  attackerName: string;
  attackerX: number;
  attackerZ: number;
  weaponName: string;
  damage: number;
  zone: 'head' | 'body' | 'storm';
  distanceMeters: number;
  isStorm: boolean;
}

export interface PlayerEliminationSummary {
  rank: number;
  totalPlayers: number;
  killerName: string;
  killerWeapon: string;
  distanceMeters: number;
  isStorm: boolean;
  kills: number;
  headshots: number;
  damageDealt: number;
}

export interface MatchHUDState {
  phase: MatchPhase;
  aliveCount: number;
  totalPlayers: number;
  playerKills: number;
  playerHeadshots: number;
  playerDamage: number;
  playerHp: number;
  playerMaxHp: number;
  playerGlooWalls: number;
  playerGlooMax: number;
  glooRegenRemainingSec: number;
  planeProgress: number;
  altitudeMeters: number;
  parachuteOpen: boolean;
  safeZoneCenterX: number;
  safeZoneCenterZ: number;
  safeZoneRadius: number;
  safeZonePhase: number;
  playerOutsideZone: boolean;
  zoneDamagePerSec: number;
  inhalersLeft: number;
  medkitsLeft: number;
  playerKillStreak: number;
  eliminationSummary: PlayerEliminationSummary | null;
  killFeed: KillFeedEvent[];
}

export const MATCH_MAX_HP = 200;
export const MAX_GLOO_WALLS = 5;
export const GLOO_REGEN_INTERVAL_SEC = 60;
export const BOT_TIER_COUNTS = {
  advanced: 60,
  normal_advanced: 129,
  noob: 10
} as const;

const BOT_CALLSIGNS = [
  'Valkyrie', 'Kestrel', 'Ronin', 'Specter', 'Cinder', 'Apex', 'Falcon', 'Nova', 'Wraith', 'Striker',
  'Mantis', 'Onyx', 'Viper', 'Sable', 'Talon', 'Banshee', 'Reaper', 'Mirage', 'Cobalt', 'Zephyr',
  'Tempest', 'Raptor', 'Nomad', 'Cipher', 'Vanguard', 'Aegis', 'Kodiak', 'Lynx', 'Dagger', 'Orion',
  'Sirocco', 'Hound', 'Javelin', 'Krypton', 'Vortex', 'Echo', 'Phoenix', 'Scorpion', 'Atlas', 'Blitz',
  'Raven', 'Havoc', 'Drifter', 'Sentinel', 'Goliath', 'Pulse', 'Shrike', 'Titan', 'SniperX', 'Fang'
];

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * VEYRA V6.0.0 — 100-Player Offline Battle Royale Match & AI System:
 * - Exact 99 offline bots (30 Advanced, 65 Normal-to-Advanced, 5 Noob) + 1 Player = 100 combatants.
 * - Max HP = 200 for player and all bots.
 * - Real 3D Transport Drop Plane flying across the island; jump anywhere, skydive, auto-parachute.
 * - Bots fight EACH OTHER and fight the PLAYER using real weapon damage (strict Head > Body),
 *   respecting opaque walls/rocks/trees/Gloo Walls, and deploy Smart Gloo Walls tactically!
 * - Lightweight pooled visuals & spatial AI budgeting so 99 bots run smoothly even on weak phones.
 */
export class BattleRoyaleMatchSystem {
  public readonly group = new THREE.Group();
  public readonly planeGroup = new THREE.Group();
  public onPlayerDamaged?: (ev: PlayerDamagedEvent) => void;
  private playerKillStreak = 0;
  private lastPlayerKillSec = -99;
  private eliminationSummary: PlayerEliminationSummary | null = null;
  private readonly deathCrates: Array<{ mesh: THREE.Mesh; x: number; y: number; z: number; age: number }> = [];
  private readonly deathPuffs: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private readonly crateGeo = new THREE.BoxGeometry(0.72, 0.46, 0.56);
  private readonly crateMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.45 });
  private readonly deathPuffGeo = new THREE.SphereGeometry(0.45, 7, 7);
  private readonly deathPuffMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.85 });

  private readonly bots: BotCombatant[] = [];
  private phase: MatchPhase = 'free_roam';
  private playerHp = MATCH_MAX_HP;
  private playerKills = 0;
  private playerHeadshots = 0;
  private playerDamage = 0;
  private playerGlooWalls = MAX_GLOO_WALLS;
  private glooRegenTimerSec = 0;
  private elapsedMatchSec = 0;

  // Drop Plane & Skydiving state
  private planeStart = new THREE.Vector3(-2100, 255, -1800);
  private planeEnd = new THREE.Vector3(2100, 255, 1800);
  private planeProgress = 0;
  private skydivePos = new THREE.Vector3(0, 255, 0);
  private skydiveVelY = -28;
  private parachuteOpen = false;
  private safeZoneCenter = new THREE.Vector2(0, 0);
  private safeZoneRadius = 2250;
  private safeZonePhase = 1;
  private playerZoneDmgAcc = 0;
  private inhalersLeft = 5;
  private medkitsLeft = 3;
  private readonly safeZoneWallMesh: THREE.Mesh;

  private readonly killFeed: KillFeedEvent[] = [];
  private botTickCursor = 0;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;

  // Shared geometries & opaque materials for ultra-low draw calls on weak phones
  private readonly headGeo = new THREE.SphereGeometry(0.28, 10, 10);
  private readonly torsoGeo = new THREE.BoxGeometry(0.74, 1.12, 0.44);
  private readonly legsGeo = new THREE.BoxGeometry(0.58, 0.88, 0.36);
  private readonly gunGeo = new THREE.BoxGeometry(0.10, 0.12, 0.68);
  private readonly headMat = new THREE.MeshStandardMaterial({ color: 0xe0b494, roughness: 0.65, transparent: false, opacity: 1.0 });
  private readonly advMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55, transparent: false, opacity: 1.0 });
  private readonly normMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6, transparent: false, opacity: 1.0 });
  private readonly noobMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7, transparent: false, opacity: 1.0 });
  private readonly gunMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7, transparent: false, opacity: 1.0 });

  constructor() {
    this.group.name = 'veyra_br_match_group';
    this.buildDropPlane();
    this.planeGroup.visible = false;
    this.group.add(this.planeGroup);
    const zoneGeo = new THREE.CylinderGeometry(1, 1, 460, 56, 1, true);
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.safeZoneWallMesh = new THREE.Mesh(zoneGeo, zoneMat);
    this.safeZoneWallMesh.visible = false;
    this.group.add(this.safeZoneWallMesh);
  }

  private buildDropPlane(): void {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.6, transparent: false, opacity: 1.0 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.4, transparent: false, opacity: 1.0 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55, transparent: false, opacity: 1.0 });

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.4, 28, 10), hullMat);
    fuselage.rotation.x = Math.PI * 0.5;
    this.planeGroup.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6.5, 10), accentMat);
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, 0, 17.2);
    this.planeGroup.add(nose);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.7, 5.8), wingMat);
    wings.position.set(0, 0.6, 1.5);
    this.planeGroup.add(wings);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.5, 4.5), accentMat);
    tailFin.position.set(0, 4.0, -12.5);
    this.planeGroup.add(tailFin);

    const tailWings = new THREE.Mesh(new THREE.BoxGeometry(11, 0.45, 2.8), wingMat);
    tailWings.position.set(0, 1.6, -12.5);
    this.planeGroup.add(tailWings);
  }

  public getPhase(): MatchPhase {
    return this.phase;
  }

  public getBots(): readonly BotCombatant[] {
    return this.bots;
  }

  public getAliveBots(): BotCombatant[] {
    return this.bots.filter((b) => b.alive);
  }

  public getPlayerHp(): number {
    return this.playerHp;
  }

  public healPlayer(amount: number): void {
    if (this.phase === 'eliminated') return;
    this.playerHp = Math.min(MATCH_MAX_HP, this.playerHp + Math.max(0, amount));
  }

  /** Smart [Q] Heal: uses Inhaler (+35 HP) while running/walking, or Medkit (+90 HP) when stopped! */
  public useSmartHeal(isMoving: boolean): { ok: boolean; item: 'inhaler' | 'medkit'; healed: number; message: string } {
    if (this.phase === 'eliminated') {
      return { ok: false, item: isMoving ? 'inhaler' : 'medkit', healed: 0, message: 'Eliminated.' };
    }
    if (this.playerHp >= MATCH_MAX_HP) {
      return { ok: false, item: isMoving ? 'inhaler' : 'medkit', healed: 0, message: 'HP is already full (200/200).' };
    }
    if (isMoving) {
      if (this.inhalersLeft <= 0) {
        return { ok: false, item: 'inhaler', healed: 0, message: 'No Inhalers left — stop moving & tap [Q] for Medkit!' };
      }
      this.inhalersLeft--;
      const before = this.playerHp;
      this.playerHp = Math.min(MATCH_MAX_HP, this.playerHp + 35);
      const healed = this.playerHp - before;
      return { ok: true, item: 'inhaler', healed, message: `Used Inhaler while moving (+${healed} HP • ${this.inhalersLeft} left)` };
    } else {
      if (this.medkitsLeft <= 0) {
        if (this.inhalersLeft > 0) {
          this.inhalersLeft--;
          const before = this.playerHp;
          this.playerHp = Math.min(MATCH_MAX_HP, this.playerHp + 35);
          const healed = this.playerHp - before;
          return { ok: true, item: 'inhaler', healed, message: `No Medkits left — used Inhaler (+${healed} HP)` };
        }
        return { ok: false, item: 'medkit', healed: 0, message: 'No Medkits or Inhalers remaining!' };
      }
      this.medkitsLeft--;
      const before = this.playerHp;
      this.playerHp = Math.min(MATCH_MAX_HP, this.playerHp + 90);
      const healed = this.playerHp - before;
      return { ok: true, item: 'medkit', healed, message: `Used Medkit (+${healed} HP • ${this.medkitsLeft} left)` };
    }
  }

  public addPlayerGlooWalls(count: number): void {
    this.playerGlooWalls = Math.min(MAX_GLOO_WALLS, this.playerGlooWalls + count);
  }

  public consumePlayerGlooWall(): boolean {
    if (this.playerGlooWalls <= 0) return false;
    this.playerGlooWalls--;
    return true;
  }

  /**
   * Starts a brand new 100-player offline Battle Royale match:
   * - Spawns 99 bots (30 Advanced, 65 Normal-to-Advanced, 5 Noob) across the 20 POIs & open grounds
   * - Launches the 3D Drop Plane across the island for the player to jump anywhere
   */
  public startMatch(physics: PhysicsWorld, glooWalls: GlooWallSystem, seed = Date.now()): void {
    this.clearBots();
    this.clearDeathFX();
    glooWalls.clearAll(physics);

    this.phase = 'plane_drop';
    this.playerHp = MATCH_MAX_HP;
    this.playerKills = 0;
    this.playerHeadshots = 0;
    this.playerDamage = 0;
    this.playerGlooWalls = MAX_GLOO_WALLS;
    this.glooRegenTimerSec = 0;
    this.elapsedMatchSec = 0;
    this.killFeed.length = 0;
    this.parachuteOpen = false;
    this.safeZoneCenter.set((Math.random() - 0.5) * 900, (Math.random() - 0.5) * 900);
    this.safeZoneRadius = 2250;
    this.safeZonePhase = 1;
    this.playerZoneDmgAcc = 0;
    this.inhalersLeft = 5;
    this.medkitsLeft = 3;
    this.playerKillStreak = 0;
    this.lastPlayerKillSec = -99;
    this.eliminationSummary = null;
    this.clearDeathFX();
    this.safeZoneWallMesh.visible = true;
    this.safeZoneWallMesh.position.set(this.safeZoneCenter.x, 180, this.safeZoneCenter.y);
    this.safeZoneWallMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);

    const rng = makeSeededRng(seed);
    // Randomized flight path across the 5x5 km island
    const angle = rng() * Math.PI * 2;
    const dist = 2150;
    this.planeStart.set(Math.cos(angle) * dist, 255, Math.sin(angle) * dist);
    this.planeEnd.set(-Math.cos(angle) * dist, 255, -Math.sin(angle) * dist);
    this.planeProgress = 0.04;
    this.planeGroup.visible = true;
    this.syncPlaneTransform();

    // Build exact 99-bot roster: 30 Advanced, 65 Normal-to-Advanced, 5 Noob
    const tiers: BotSkillTier[] = [
      ...Array<BotSkillTier>(BOT_TIER_COUNTS.advanced).fill('advanced'),
      ...Array<BotSkillTier>(BOT_TIER_COUNTS.normal_advanced).fill('normal_advanced'),
      ...Array<BotSkillTier>(BOT_TIER_COUNTS.noob).fill('noob')
    ];

    const combatWeapons = WEAPON_CATALOG.filter((w) => w.category !== 'Special');

    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i];
      // Most of the 100 players (80/99 bots) drop directly around the 22 main areas!
      let anchorX: number;
      let anchorZ: number;
      let spreadR: number;
      if (i < 160 && ENTERABLE_BUILDINGS.length > 0) {
        const bld = ENTERABLE_BUILDINGS[i % ENTERABLE_BUILDINGS.length];
        const poi = POI_DATA.find((p) => p.id === bld.poiId) ?? POI_DATA[i % POI_DATA.length];
        anchorX = poi.x + bld.localX;
        anchorZ = poi.z + bld.localZ;
        spreadR = 16 + rng() * 68;
      } else {
        const poi = POI_DATA[i % POI_DATA.length];
        anchorX = poi.x;
        anchorZ = poi.z;
        spreadR = 90 + rng() * 260;
      }
      const spreadA = rng() * Math.PI * 2;
      const bx = Math.max(-2200, Math.min(2200, anchorX + Math.cos(spreadA) * spreadR));
      const bz = Math.max(-2200, Math.min(2200, anchorZ + Math.sin(spreadA) * spreadR));
      const by = physics.sampleHardFloor(bx, bz);

      const weapon = combatWeapons[Math.floor(rng() * combatWeapons.length)] ?? combatWeapons[0];
      const baseName = BOT_CALLSIGNS[i % BOT_CALLSIGNS.length];
      const name = `${baseName}-${String(i + 1).padStart(2, '0')}`;

      const mesh = new THREE.Group();
      const bodyMat = tier === 'advanced' ? this.advMat : tier === 'normal_advanced' ? this.normMat : this.noobMat;
      const legs = new THREE.Mesh(this.legsGeo, bodyMat);
      legs.position.set(0, 0.44, 0);
      mesh.add(legs);

      const bodyMesh = new THREE.Mesh(this.torsoGeo, bodyMat);
      bodyMesh.position.set(0, 1.32, 0);
      mesh.add(bodyMesh);

      const headMesh = new THREE.Mesh(this.headGeo, this.headMat);
      headMesh.position.set(0, 2.08, 0);
      mesh.add(headMesh);

      const gun = new THREE.Mesh(this.gunGeo, this.gunMat);
      gun.position.set(0.32, 1.30, 0.40);
      mesh.add(gun);

      mesh.position.set(bx, by, bz);
      this.group.add(mesh);

      const nextPoi = POI_DATA[Math.floor(rng() * POI_DATA.length)];
      this.bots.push({
        id: `bot_${i + 1}`,
        name,
        tier,
        alive: true,
        hp: MATCH_MAX_HP,
        maxHp: MATCH_MAX_HP,
        kills: 0,
        headshots: 0,
        damageDealt: 0,
        x: bx,
        y: by,
        z: bz,
        yaw: rng() * Math.PI * 2,
        speed: tier === 'advanced' ? 6.2 : tier === 'normal_advanced' ? 5.2 : 3.9,
        weaponId: weapon.id,
        glooWallsLeft: tier === 'advanced' ? 4 : tier === 'normal_advanced' ? 2 : 0,
        glooCooldownSec: 0,
        fireCooldownSec: 0.4 + rng() * 1.2,
        targetPos: { x: nextPoi.x + (rng() - 0.5) * 120, z: nextPoi.z + (rng() - 0.5) * 120 },
        strafeDir: rng() > 0.5 ? 1 : -1,
        strafeTimer: 1.5 + rng() * 2.5,
        dyingTimer: 0,
        deathDir: rng() > 0.5 ? 1 : -1,
        mesh,
        bodyMesh,
        headMesh
      });
    }
  }

  private syncPlaneTransform(): void {
    this.planeGroup.position.lerpVectors(this.planeStart, this.planeEnd, this.planeProgress);
    this.planeGroup.lookAt(this.planeEnd);
  }

  public getPlanePosition(): THREE.Vector3 {
    return this.planeGroup.position.clone();
  }

  public jumpFromPlane(): boolean {
    if (this.phase !== 'plane_drop') return false;
    this.phase = 'skydiving';
    this.skydivePos.copy(this.planeGroup.position);
    this.skydivePos.y -= 5;
    this.skydiveVelY = -30;
    this.parachuteOpen = false;
    return true;
  }

  public getSkydivePosition(): THREE.Vector3 {
    return this.skydivePos.clone();
  }

  /**
   * Applies REAL weapon damage to a specific bot (never fake, strict head > body).
   * Returns { hit, killed, damage, remainingHp }.
   */
  public applyPlayerDamageToBot(
    botId: string,
    weaponId: string,
    hitZone: 'head' | 'body',
    distanceMeters: number,
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem
  ): { applied: boolean; killed: boolean; damage: number; remainingHp: number; botName: string; streak: number } {
    const bot = this.bots.find((b) => b.id === botId);
    const weapon = getWeaponById(weaponId);
    if (!bot || !bot.alive || !weapon) {
      return { applied: false, killed: false, damage: 0, remainingHp: 0, botName: '', streak: 0 };
    }

    const dmg = computeRealWeaponDamage(weapon, hitZone, distanceMeters);
    bot.hp = Math.max(0, bot.hp - dmg);
    this.playerDamage += dmg;

    let killed = false;
    if (bot.hp <= 0) {
      this.triggerBotEliminationFX(bot);
      this.playerKills++;
      if (hitZone === 'head') this.playerHeadshots++;
      if (this.elapsedMatchSec - this.lastPlayerKillSec <= 12) {
        this.playerKillStreak++;
      } else {
        this.playerKillStreak = 1;
      }
      this.lastPlayerKillSec = this.elapsedMatchSec;
      killed = true;
      this.pushKillFeed(`YOU eliminated ${bot.name} (${weapon.name}${hitZone === 'head' ? ' HEADSHOT' : ''})`, hitZone === 'head');
      this.checkVictory();
    } else if (bot.glooWallsLeft > 0 && bot.glooCooldownSec <= 0 && bot.tier !== 'noob') {
      // Tactical reaction: Advanced & Normal-Advanced bots deploy a real Gloo Wall when hit!
      const deployChance = bot.tier === 'advanced' ? 0.85 : 0.45;
      if (Math.random() < deployChance) {
        bot.glooWallsLeft--;
        bot.glooCooldownSec = 6.0;
        glooWalls.deploySmartWall(bot.id, bot.x, bot.z, bot.yaw, physics, 2.8);
      }
    }

    return { applied: true, killed, damage: dmg, remainingHp: bot.hp, botName: bot.name, streak: killed ? this.playerKillStreak : 0 };
  }

  /**
   * Finds the nearest visible alive bot within cone for Settings -> Auto-Lock (BODY ONLY, never head!).
   */
  public findAutoLockBodyTarget(
    eyePos: THREE.Vector3,
    aimDir: THREE.Vector3,
    physics: PhysicsWorld,
    maxDist = 145,
    maxAngleRad = 0.42
  ): { bot: BotCombatant; bodyWorldPos: THREE.Vector3 } | null {
    let best: { bot: BotCombatant; bodyWorldPos: THREE.Vector3; score: number } | null = null;
    const toTarget = new THREE.Vector3();

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      // Strictly target torso/chest center (y + 1.25m), NEVER head (y + 2.08m)
      const bodyPos = new THREE.Vector3(b.x, b.y + 1.25, b.z);
      toTarget.subVectors(bodyPos, eyePos);
      const dist = toTarget.length();
      if (dist < 1.5 || dist > maxDist) continue;
      toTarget.divideScalar(dist);
      const dot = aimDir.dot(toTarget);
      if (dot < Math.cos(maxAngleRad)) continue;

      // Verify line of sight is not blocked by opaque walls, rocks, trees, or Gloo Walls
      if (this.isSegmentOccluded(eyePos, bodyPos, physics)) continue;

      const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
      const score = angle + dist * 0.0012;
      if (!best || score < best.score) {
        best = { bot: b, bodyWorldPos: bodyPos, score };
      }
    }

    return best ? { bot: best.bot, bodyWorldPos: best.bodyWorldPos } : null;
  }

  private isSegmentOccluded(p0: THREE.Vector3, p1: THREE.Vector3, physics: PhysicsWorld): boolean {
    const colliders = physics.getAllStaticColliders();
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      let tmin = 0;
      let tmax = 1;
      const axes: Array<[number, number, number, number]> = [
        [p0.x, dx, b.cx - b.hx, b.cx + b.hx],
        [p0.y, dy, b.cy - b.hy, b.cy + b.hy],
        [p0.z, dz, b.cz - b.hz, b.cz + b.hz]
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
      if (hit && tmin >= 0 && tmin <= 0.98) return true;
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    steerInput: { forward: number; right: number; yaw: number },
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem
  ): { landedPos?: THREE.Vector3 } {
    // Smart Gloo Wall auto-regeneration: +1 every 60s when below max (5)
    if (this.playerGlooWalls < MAX_GLOO_WALLS) {
      this.glooRegenTimerSec += dt;
      if (this.glooRegenTimerSec >= GLOO_REGEN_INTERVAL_SEC) {
        this.glooRegenTimerSec -= GLOO_REGEN_INTERVAL_SEC;
        this.playerGlooWalls = Math.min(MAX_GLOO_WALLS, this.playerGlooWalls + 1);
      }
    } else {
      this.glooRegenTimerSec = 0;
    }

    this.lastPlayerX = playerPos.x;
    this.lastPlayerZ = playerPos.z;
    if (this.phase === 'free_roam') return {};
    this.elapsedMatchSec += dt;
    // Advancing 5-phase Safe Zone (shrinks steadily from 2250m down to 25m!)
    const shrinkRate = this.safeZoneRadius > 1200 ? 11.5 : this.safeZoneRadius > 550 ? 8.5 : this.safeZoneRadius > 180 ? 5.2 : 2.6;
    this.safeZoneRadius = Math.max(25, this.safeZoneRadius - shrinkRate * dt);
    this.safeZonePhase =
      this.safeZoneRadius > 1400 ? 1 :
      this.safeZoneRadius > 750 ? 2 :
      this.safeZoneRadius > 320 ? 3 :
      this.safeZoneRadius > 110 ? 4 : 5;
    this.safeZoneWallMesh.position.set(this.safeZoneCenter.x, 180, this.safeZoneCenter.y);
    this.safeZoneWallMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);

    // Constant Safe Zone damage to Player if outside the advancing zone during active match
    const zoneDps = this.safeZonePhase === 1 ? 2 : this.safeZonePhase === 2 ? 4 : this.safeZonePhase === 3 ? 7 : this.safeZonePhase === 4 ? 12 : 18;
    if (this.phase === 'active' && this.playerHp > 0) {
      const distFromZone = Math.hypot(playerPos.x - this.safeZoneCenter.x, playerPos.z - this.safeZoneCenter.y);
      if (distFromZone > this.safeZoneRadius) {
        this.playerZoneDmgAcc += zoneDps * dt;
        if (this.playerZoneDmgAcc >= 1) {
          const tickDmg = Math.floor(this.playerZoneDmgAcc);
          this.playerZoneDmgAcc -= tickDmg;
          this.playerHp = Math.max(0, this.playerHp - tickDmg);
          this.onPlayerDamaged?.({
            attackerName: 'Safe Zone Storm',
            attackerX: this.safeZoneCenter.x,
            attackerZ: this.safeZoneCenter.y,
            weaponName: 'Storm',
            damage: tickDmg,
            zone: 'storm',
            distanceMeters: Math.round(distFromZone - this.safeZoneRadius),
            isStorm: true
          });
          if (this.playerHp <= 0) {
            this.recordPlayerElimination('Safe Zone Storm', 'Storm', Math.round(distFromZone - this.safeZoneRadius), true);
            this.pushKillFeed('YOU were eliminated by the Safe Zone Storm', false);
          }
        }
      } else {
        this.playerZoneDmgAcc = 0;
      }
    }

    // 1. Drop Plane flight
    if (this.phase === 'plane_drop') {
      this.planeProgress += dt / 46;
      if (this.planeProgress >= 0.96) {
        this.jumpFromPlane();
      } else {
        this.syncPlaneTransform();
      }
    }

    // 2. Skydiving & auto-parachute landing
    let landedPos: THREE.Vector3 | undefined;
    if (this.phase === 'skydiving') {
      const groundY = physics.sampleHardFloor(this.skydivePos.x, this.skydivePos.z);
      const altitude = this.skydivePos.y - groundY;
      if (altitude <= 38) {
        this.parachuteOpen = true;
      }
      this.skydiveVelY = this.parachuteOpen ? -9.5 : -30.0;
      const horizSpeed = this.parachuteOpen ? 18 : 34;

      const fwdX = -Math.sin(steerInput.yaw);
      const fwdZ = -Math.cos(steerInput.yaw);
      const rightX = Math.cos(steerInput.yaw);
      const rightZ = -Math.sin(steerInput.yaw);

      this.skydivePos.x += (fwdX * steerInput.forward + rightX * steerInput.right) * horizSpeed * dt;
      this.skydivePos.z += (fwdZ * steerInput.forward + rightZ * steerInput.right) * horizSpeed * dt;
      this.skydivePos.y += this.skydiveVelY * dt;

      const newFloor = physics.sampleHardFloor(this.skydivePos.x, this.skydivePos.z);
      if (this.skydivePos.y <= newFloor + 0.2) {
        this.skydivePos.y = newFloor + 0.1;
        this.phase = 'active';
        this.planeGroup.visible = false;
        landedPos = this.skydivePos.clone();
      }
    }

    // 3. Offline 99-Bot AI simulation (batched for weak-phone performance, bots fight each other & player!)
    if (this.phase === 'active' || this.phase === 'plane_drop' || this.phase === 'skydiving') {
      const batchSize = this.phase === 'active' ? 32 : 6;
      const effDt = dt * (this.bots.length / batchSize);
      for (let step = 0; step < batchSize; step++) {
        const idx = this.botTickCursor % this.bots.length;
        this.botTickCursor++;
        const bot = this.bots[idx];
        if (!bot || !bot.alive) continue;
        this.tickSingleBot(bot, effDt, playerPos, physics, glooWalls);
      }
    }

    this.updateDeathFX(dt, playerPos);
    return { landedPos };
  }

  private tickSingleBot(
    bot: BotCombatant,
    dt: number,
    playerPos: { x: number; y: number; z: number },
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem
  ): void {
    bot.fireCooldownSec = Math.max(0, bot.fireCooldownSec - dt);
    bot.glooCooldownSec = Math.max(0, bot.glooCooldownSec - dt);
    bot.strafeTimer -= dt;
    if (bot.strafeTimer <= 0) {
      bot.strafeDir = -bot.strafeDir;
      bot.strafeTimer = 1.4 + Math.random() * 2.2;
    }

    // Find nearest combat target (either player if match active, or another alive bot)
    let nearestTarget: { kind: 'player' | 'bot'; x: number; y: number; z: number; dist: number; botRef?: BotCombatant } | null = null;
    const engageRange = bot.tier === 'advanced' ? 105 : bot.tier === 'normal_advanced' ? 80 : 50;

    if (this.phase === 'active' && this.playerHp > 0) {
      const dp = Math.hypot(playerPos.x - bot.x, playerPos.z - bot.z);
      if (dp < engageRange) {
        nearestTarget = { kind: 'player', x: playerPos.x, y: playerPos.y, z: playerPos.z, dist: dp };
      }
    }

    // Check subset of nearby bots for realistic bot-vs-bot firefights across the island
    for (let i = 0; i < this.bots.length; i++) {
      const other = this.bots[i];
      if (!other.alive || other.id === bot.id) continue;
      const d = Math.hypot(other.x - bot.x, other.z - bot.z);
      if (d < engageRange && (!nearestTarget || d < nearestTarget.dist)) {
        nearestTarget = { kind: 'bot', x: other.x, y: other.y, z: other.z, dist: d, botRef: other };
      }
    }

    if (nearestTarget) {
      // Face target & strafe
      const dx = nearestTarget.x - bot.x;
      const dz = nearestTarget.z - bot.z;
      bot.yaw = Math.atan2(-dx, -dz);
      const strafeSpeed = bot.tier === 'advanced' ? 4.2 : bot.tier === 'normal_advanced' ? 2.6 : 1.0;
      const rx = Math.cos(bot.yaw) * bot.strafeDir;
      const rz = -Math.sin(bot.yaw) * bot.strafeDir;
      bot.x += rx * strafeSpeed * dt;
      bot.z += rz * strafeSpeed * dt;

      // Fire real ballistic shot respecting opaque walls/rocks/trees/Gloo Walls
      if (bot.fireCooldownSec <= 0) {
        const wpn = getWeaponById(bot.weaponId);
        if (wpn) {
          const from = new THREE.Vector3(bot.x, bot.y + 1.45, bot.z);
          const to = new THREE.Vector3(nearestTarget.x, nearestTarget.y + 1.15, nearestTarget.z);
          const blocked = this.isSegmentOccluded(from, to, physics);

          const cadence = bot.tier === 'advanced' ? 0.58 : bot.tier === 'normal_advanced' ? 0.85 : 1.40;
          bot.fireCooldownSec = cadence + Math.random() * 0.28;

          if (!blocked) {
            const hitChance =
              (bot.tier === 'advanced' ? 0.32 : bot.tier === 'normal_advanced' ? 0.21 : 0.09) *
              Math.max(0.25, 1 - nearestTarget.dist / 130);

            if (Math.random() < hitChance) {
              const hsChance = bot.tier === 'advanced' ? 0.14 : bot.tier === 'normal_advanced' ? 0.07 : 0.02;
              const zone: 'head' | 'body' = Math.random() < hsChance ? 'head' : 'body';
              const dmg = computeRealWeaponDamage(wpn, zone, nearestTarget.dist);

              if (nearestTarget.kind === 'player') {
                const fairDmg = Math.max(6, Math.round(dmg * 0.65));
                this.playerHp = Math.max(0, this.playerHp - fairDmg);
                bot.damageDealt += fairDmg;
                this.onPlayerDamaged?.({
                  attackerName: bot.name,
                  attackerX: bot.x,
                  attackerZ: bot.z,
                  weaponName: wpn.name,
                  damage: fairDmg,
                  zone,
                  distanceMeters: Math.round(nearestTarget.dist),
                  isStorm: false
                });
                if (this.playerHp <= 0) {
                  bot.kills++;
                  if (zone === 'head') bot.headshots++;
                  this.recordPlayerElimination(bot.name, wpn.name, Math.round(nearestTarget.dist), false);
                  this.pushKillFeed(`${bot.name} eliminated YOU (${wpn.name})`, zone === 'head');
                }
              } else if (nearestTarget.botRef && nearestTarget.botRef.alive) {
                const victim = nearestTarget.botRef;
                victim.hp = Math.max(0, victim.hp - dmg);
                bot.damageDealt += dmg;

                // Victim bot deploys Gloo Wall tactically if still alive
                if (victim.hp > 0 && victim.glooWallsLeft > 0 && victim.glooCooldownSec <= 0 && victim.tier !== 'noob') {
                  if (Math.random() < (victim.tier === 'advanced' ? 0.65 : 0.25)) {
                    victim.glooWallsLeft--;
                    victim.glooCooldownSec = 8.0;
                    glooWalls.deploySmartWall(victim.id, victim.x, victim.z, Math.atan2(-(bot.x - victim.x), -(bot.z - victim.z)), physics, 2.8);
                  }
                }

                if (victim.hp <= 0) {
                  this.triggerBotEliminationFX(victim);
                  bot.kills++;
                  if (zone === 'head') bot.headshots++;
                  this.pushKillFeed(`${bot.name} eliminated ${victim.name}`, zone === 'head');
                  this.checkVictory();
                }
              }
            }
          }
        }
      }
    } else {
      // Bots have full radar awareness: if outside Safe Zone sprint inward, else hunt nearest combatant (player or bot)!
      const distToZoneCenter = Math.hypot(bot.x - this.safeZoneCenter.x, bot.z - this.safeZoneCenter.y);
      if (distToZoneCenter > this.safeZoneRadius * 0.90) {
        bot.targetPos.x = this.safeZoneCenter.x;
        bot.targetPos.z = this.safeZoneCenter.y;
      } else if (Math.hypot(bot.targetPos.x - bot.x, bot.targetPos.z - bot.z) < 18) {
        // Pick nearest radar contact (player or another alive bot) to hunt!
        let huntX = this.safeZoneCenter.x;
        let huntZ = this.safeZoneCenter.y;
        let bestD = Infinity;
        if (this.phase === 'active' && this.playerHp > 0) {
          const dp = Math.hypot(playerPos.x - bot.x, playerPos.z - bot.z);
          if (dp < bestD) {
            bestD = dp;
            huntX = playerPos.x;
            huntZ = playerPos.z;
          }
        }
        // Sample 16 other alive bots for fast O(1) radar hunting across 199 bots
        for (let k = 0; k < 16; k++) {
          const other = this.bots[(k * 13 + Math.floor(this.elapsedMatchSec * 7)) % this.bots.length];
          if (!other || !other.alive || other.id === bot.id) continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (d < bestD) {
            bestD = d;
            huntX = other.x;
            huntZ = other.z;
          }
        }
        bot.targetPos.x = huntX;
        bot.targetPos.z = huntZ;
      }

      const dx = bot.targetPos.x - bot.x;
      const dz = bot.targetPos.z - bot.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.5) {
        bot.yaw = Math.atan2(-dx, -dz);
        bot.x += (dx / dist) * bot.speed * dt;
        bot.z += (dz / dist) * bot.speed * dt;
      }
    }

    // Constant Safe Zone storm damage to bots outside the advancing zone!
    const botZoneDist = Math.hypot(bot.x - this.safeZoneCenter.x, bot.z - this.safeZoneCenter.y);
    if (botZoneDist > this.safeZoneRadius) {
      const zoneDps = this.safeZonePhase === 1 ? 2 : this.safeZonePhase === 2 ? 4 : this.safeZonePhase === 3 ? 7 : this.safeZonePhase === 4 ? 12 : 18;
      bot.hp = Math.max(0, bot.hp - zoneDps * dt);
      if (bot.hp <= 0) {
        this.triggerBotEliminationFX(bot);
        this.pushKillFeed(`${bot.name} was eliminated by Safe Zone`, false);
        this.checkVictory();
        return;
      }
    }

    bot.x = Math.max(-2350, Math.min(2350, bot.x));
    bot.z = Math.max(-2350, Math.min(2350, bot.z));
    bot.y = physics.sampleHardFloor(bot.x, bot.z);

    // Only render bots within 220m of player for crisp weak-phone FPS
    const distToPlayer = Math.hypot(bot.x - playerPos.x, bot.z - playerPos.z);
    bot.mesh.visible = bot.alive && distToPlayer < 220;
    if (bot.mesh.visible) {
      bot.mesh.position.set(bot.x, bot.y, bot.z);
      bot.mesh.rotation.y = bot.yaw + Math.PI;
    }
  }

  private pushKillFeed(text: string, headshot: boolean): void {
    this.killFeed.unshift({ text, headshot, timestamp: this.elapsedMatchSec });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private checkVictory(): void {
    if (this.phase !== 'active') return;
    const aliveBots = this.bots.filter((b) => b.alive).length;
    if (aliveBots === 0 && this.playerHp > 0) {
      this.phase = 'victory';
      this.eliminationSummary = {
        rank: 1,
        totalPlayers: this.bots.length + 1,
        killerName: '',
        killerWeapon: '',
        distanceMeters: 0,
        isStorm: false,
        kills: this.playerKills,
        headshots: this.playerHeadshots,
        damageDealt: this.playerDamage
      };
    }
  }

  public getHUDState(): MatchHUDState {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const playerAlive = this.phase !== 'eliminated' && this.playerHp > 0 ? 1 : 0;
    return {
      phase: this.phase,
      aliveCount: this.phase === 'free_roam' ? 1 : aliveBots + playerAlive,
      totalPlayers: this.phase === 'free_roam' ? 1 : this.bots.length + 1,
      playerKills: this.playerKills,
      playerHeadshots: this.playerHeadshots,
      playerDamage: this.playerDamage,
      playerHp: this.playerHp,
      playerMaxHp: MATCH_MAX_HP,
      playerGlooWalls: this.playerGlooWalls,
      playerGlooMax: MAX_GLOO_WALLS,
      glooRegenRemainingSec: this.playerGlooWalls < MAX_GLOO_WALLS ? Math.ceil(GLOO_REGEN_INTERVAL_SEC - this.glooRegenTimerSec) : 0,
      planeProgress: this.planeProgress,
      altitudeMeters: Math.max(0, Math.round(this.skydivePos.y)),
      parachuteOpen: this.parachuteOpen,
      safeZoneCenterX: Math.round(this.safeZoneCenter.x),
      safeZoneCenterZ: Math.round(this.safeZoneCenter.y),
      safeZoneRadius: Math.round(this.safeZoneRadius),
      safeZonePhase: this.safeZonePhase,
      playerOutsideZone:
        this.phase === 'active' &&
        Math.hypot(this.lastPlayerX - this.safeZoneCenter.x, this.lastPlayerZ - this.safeZoneCenter.y) > this.safeZoneRadius,
      zoneDamagePerSec: this.safeZonePhase === 1 ? 2 : this.safeZonePhase === 2 ? 4 : this.safeZonePhase === 3 ? 7 : this.safeZonePhase === 4 ? 12 : 18,
      inhalersLeft: this.inhalersLeft,
      medkitsLeft: this.medkitsLeft,
      playerKillStreak: this.playerKillStreak,
      eliminationSummary: this.eliminationSummary,
      killFeed: [...this.killFeed]
    };
  }

  public getLeaderboard(limit = 20): LeaderboardEntry[] {
    const rows: Omit<LeaderboardEntry, 'rank'>[] = [
      {
        id: 'player',
        name: 'YOU (Player)',
        isPlayer: true,
        tierLabel: 'PLAYER',
        alive: this.phase !== 'eliminated' && this.playerHp > 0,
        kills: this.playerKills,
        headshots: this.playerHeadshots,
        damageDealt: this.playerDamage,
        hp: this.playerHp
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        isPlayer: false,
        tierLabel: b.tier === 'advanced' ? 'ADV' : b.tier === 'normal_advanced' ? 'NORM-ADV' : 'NOOB',
        alive: b.alive,
        kills: b.kills,
        headshots: b.headshots,
        damageDealt: b.damageDealt,
        hp: b.hp
      }))
    ];

    rows.sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return b.damageDealt - a.damageDealt;
    });

    const ranked = rows.map((r, i) => ({ ...r, rank: i + 1 }));
    const top = ranked.slice(0, limit);
    if (!top.some((r) => r.isPlayer)) {
      const me = ranked.find((r) => r.isPlayer);
      if (me) top.push(me);
    }
    return top;
  }

  private recordPlayerElimination(killerName: string, killerWeapon: string, distanceMeters: number, isStorm: boolean): void {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    this.phase = 'eliminated';
    this.eliminationSummary = {
      rank: aliveBots + 1,
      totalPlayers: this.bots.length + 1,
      killerName,
      killerWeapon,
      distanceMeters,
      isStorm,
      kills: this.playerKills,
      headshots: this.playerHeadshots,
      damageDealt: this.playerDamage
    };
  }

  private triggerBotEliminationFX(bot: BotCombatant): void {
    if (!bot.alive) return;
    bot.alive = false;
    bot.dyingTimer = 1.5;
    // Drop a glowing amber loot crate right where the bot fell (capped at 45 active crates for performance)
    if (this.deathCrates.length >= 45) {
      const oldest = this.deathCrates.shift();
      if (oldest) this.group.remove(oldest.mesh);
    }
    const crate = new THREE.Mesh(this.crateGeo, this.crateMat);
    crate.position.set(bot.x, bot.y + 0.24, bot.z);
    crate.rotation.y = bot.yaw;
    this.group.add(crate);
    this.deathCrates.push({ mesh: crate, x: bot.x, y: bot.y, z: bot.z, age: 0 });

    // Quick spark/smoke puff at fall spot
    if (this.deathPuffs.length < 24) {
      const puff = new THREE.Mesh(this.deathPuffGeo, this.deathPuffMat);
      puff.position.set(bot.x, bot.y + 1.1, bot.z);
      this.group.add(puff);
      this.deathPuffs.push({ mesh: puff, age: 0, maxAge: 0.45 });
    }
  }

  private updateDeathFX(dt: number, playerPos: { x: number; y: number; z: number }): void {
    // 1. Tip dying bots over smoothly for 1.5 seconds before hiding
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive && b.dyingTimer > 0) {
        b.dyingTimer = Math.max(0, b.dyingTimer - dt);
        const progress = Math.min(1, (1.5 - b.dyingTimer) / 0.45);
        b.mesh.rotation.z = b.deathDir * progress * (Math.PI * 0.48);
        b.mesh.position.y = b.y + 0.15 * (1 - progress);
        if (b.dyingTimer <= 0) {
          b.mesh.visible = false;
          b.mesh.rotation.z = 0;
        }
      }
    }

    // 2. Pulse & animate glowing loot crates
    for (let i = 0; i < this.deathCrates.length; i++) {
      const c = this.deathCrates[i];
      c.age += dt;
      c.mesh.rotation.y += dt * 0.9;
      c.mesh.position.y = c.y + 0.26 + Math.sin(c.age * 3.5) * 0.05;
      c.mesh.visible = Math.hypot(c.x - playerPos.x, c.z - playerPos.z) < 220;
    }

    // 3. Expand & fade death smoke/spark puffs
    for (let i = this.deathPuffs.length - 1; i >= 0; i--) {
      const p = this.deathPuffs[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        this.group.remove(p.mesh);
        this.deathPuffs.splice(i, 1);
      } else {
        p.mesh.scale.setScalar(1 + t * 2.2);
        p.mesh.position.y += dt * 1.4;
      }
    }
  }

  private clearDeathFX(): void {
    for (const c of this.deathCrates) this.group.remove(c.mesh);
    this.deathCrates.length = 0;
    for (const p of this.deathPuffs) this.group.remove(p.mesh);
    this.deathPuffs.length = 0;
  }

  private clearBots(): void {
    for (const b of this.bots) {
      this.group.remove(b.mesh);
    }
    this.bots.length = 0;
  }

  public dispose(): void {
    this.clearBots();
    this.headGeo.dispose();
    this.torsoGeo.dispose();
    this.legsGeo.dispose();
    this.gunGeo.dispose();
    this.headMat.dispose();
    this.advMat.dispose();
    this.normMat.dispose();
    this.noobMat.dispose();
    this.gunMat.dispose();
    this.safeZoneWallMesh.geometry.dispose();
    (this.safeZoneWallMesh.material as THREE.Material).dispose();
    this.crateGeo.dispose();
    this.crateMat.dispose();
    this.deathPuffGeo.dispose();
    this.deathPuffMat.dispose();
  }
}
