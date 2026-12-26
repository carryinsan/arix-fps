import * as THREE from 'three';
import { POI_DATA } from '../world/locations/poi.data';
import { ENTERABLE_BUILDINGS } from '../world/architecture/BuildingRegistry';
import { WEAPON_CATALOG, getWeaponById } from '../arsenal/weapons/catalog';
import { computeRealWeaponDamage } from '../arsenal/weapons/BallisticPhysicsEngine';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { MAX_ACTIVE_PLAYER_GLOO_WALLS, type GlooWallSystem } from './GlooWallSystem';

export type BotSkillTier = 'advanced' | 'normal_advanced' | 'noob';
export type CombatantState = 'alive' | 'knocked' | 'dead';
export type MatchPhase = 'free_roam' | 'plane_drop' | 'skydiving' | 'active' | 'victory' | 'eliminated';
export type ShopItemId = 'revival_card' | 'gloo_pack' | 'medkit' | 'lv3_vest';
export type MatchMode = 'solo_1v100' | 'squad_4v400';
export type BotDifficulty = 'basic' | 'normal' | 'hard';

export interface BotCombatant {
  id: string;
  name: string;
  squadId: number;
  isTeammate: boolean;
  role: 'leader' | 'member';
  tier: BotSkillTier;
  state: CombatantState;
  /** True while standing or knocked (used for hitbox/radar checks). */
  alive: boolean;
  hp: number;
  maxHp: number;
  bleedoutSec: number;
  reviveProgressSec: number;
  revivingTargetId: string | null;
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
  reactionTimerSec: number;
  burstShotsLeft: number;
  targetPos: { x: number; z: number };
  strafeDir: number;
  strafeTimer: number;
  flankSign: number;
  medkitsLeft: number;
  healCooldownSec: number;
  dyingTimer: number;
  deathDir: number;
  // V9.2.0 Physical Gunfight reactions & movement
  flinchTimer: number;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  jumpOffsetY: number;
  jumpVelY: number;
  jumpCooldownSec: number;
  crouching: boolean;
  /** Dynamically bound from the 48-rig GPU pool when within 180m (null when far). */
  mesh: THREE.Group | null;
}

export interface SquadRecord {
  squadId: number;
  tokens: number;
  eliminated: boolean;
  memberIds: string[];
  /** Shared squad waypoint (used for Far-LOD & coordinated rotation). */
  anchorX: number;
  anchorZ: number;
  shopTargetId: string | null;
  nextFarSkirmishSec: number;
}

export interface MapShop {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
}

export interface LaunchPad {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  cooldownSec: number;
  mesh: THREE.Group;
}

export interface TokenStack {
  id: string;
  x: number;
  y: number;
  z: number;
  amount: number;
  collected: boolean;
  mesh: THREE.Mesh;
}

export interface TeammateHUDInfo {
  id: string;
  name: string;
  state: CombatantState;
  hp: number;
  maxHp: number;
  bleedoutSec: number;
  distanceMeters: number;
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
  matchMode: MatchMode;
  difficulty: BotDifficulty;
  aliveCount: number;
  aliveSquadsCount: number;
  totalPlayers: number;
  playerKills: number;
  playerHeadshots: number;
  playerDamage: number;
  playerHp: number;
  playerMaxHp: number;
  playerArmor: number;
  playerMaxArmor: number;
  playerState: CombatantState;
  playerBleedoutSec: number;
  playerTokens: number;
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
  safeZoneState: 'advancing' | 'holding';
  safeZoneTimerSec: number;
  playerOutsideZone: boolean;
  zoneDamagePerSec: number;
  inhalersLeft: number;
  medkitsLeft: number;
  playerKillStreak: number;
  teammates: TeammateHUDInfo[];
  revivingTeammateName: string | null;
  reviveProgress01: number;
  nearbyShop: { id: string; name: string } | null;
  nearbyLaunchPad: { id: string; name: string } | null;
  nearbyRevivableName: string | null;
  nearbyCrateCount: number;
  pooledRigsActive: number;
  eliminationSummary: PlayerEliminationSummary | null;
  killFeed: KillFeedEvent[];
}

export const MATCH_MAX_HP = 200;
export const MAX_GLOO_WALLS = MAX_ACTIVE_PLAYER_GLOO_WALLS;
export const GLOO_REGEN_INTERVAL_SEC = 60;
export const TOTAL_SQUADS = 100;
export const SQUAD_SIZE = 4;
export const TOTAL_PLAYERS = TOTAL_SQUADS * SQUAD_SIZE; // Strictly 400 players!
export const BOT_MESH_POOL_SIZE = 64; // Reusable pool of 48 3D rigs!
export const KNOCKED_BLEEDOUT_SEC = 60;
export const REVIVE_DURATION_SEC = 5.0;
export const SAFE_ZONE_ADVANCE_SEC = 60; // 1 minute advancing
export const SAFE_ZONE_HOLD_SEC = 60;    // 1 minute stopped

export const BOT_TIER_COUNTS = {
  advanced: 120,
  normal_advanced: 259,
  noob: 20
} as const; // 399 bots + 1 player = 400 total!

export const SHOP_PRICES: Record<ShopItemId, number> = {
  revival_card: 500,
  gloo_pack: 200,
  medkit: 150,
  lv3_vest: 400
};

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

export interface WorldDamageNumberEvent {
  x: number;
  y: number;
  z: number;
  damage: number;
  headshot: boolean;
  knocked: boolean;
  killed: boolean;
}

interface PooledBotRig {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  legsMesh: THREE.Mesh;
  visorMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  muzzleFlashMesh: THREE.Mesh;
  assignedBotId: string | null;
}

interface BotTracerBeam {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

/**
 * VEYRA V9.0.0 — 400-Player Squad Battle Royale Engine (100 Squads of 4):
 * - Strictly 400 players (You + 3 AI Teammates + 99 Enemy Squads = 399 bots + 1 player).
 * - 3-Tier AI Brain ("Distance LOD"): Close (0–180m full 3D), Medium (180–400m 5–10 Hz), Far (400m+ zero meshes, realistic paced squad math).
 * - Reusable GPU Pool of 48 3D Bot Rigs attached dynamically to the nearest bots within 180m.
 * - Full Knockdown (60s bleed-out, slow crawl), 5s Revive (AI throws Gloo Wall & revives you/allies), Squad Wipes.
 * - Token Economy (+100 Kill, +150 Headshot Kill, +100 Ground Stacks, +100 Death Crate, +100 Safe Zone Phase).
 * - Glowing Map Shops (Revival Card 500, Gloo Pack 200, Medkit 150, Lv3 Vest 400) & Launch Pads at major POIs!
 */
export class BattleRoyaleMatchSystem {
  public readonly group = new THREE.Group();
  public readonly planeGroup = new THREE.Group();
  public onPlayerDamaged?: (ev: PlayerDamagedEvent) => void;
  public onSquadAlert?: (msg: string, tone: 'info' | 'warn' | 'good') => void;
  public onGlooWallBlockedShot?: () => void;
  public onBulletWhizz?: () => void;
  public onWorldDamageNumber?: (ev: WorldDamageNumberEvent) => void;

  private readonly bots: BotCombatant[] = [];
  private readonly squads: SquadRecord[] = [];
  private readonly shops: MapShop[] = [];
  private readonly launchPads: LaunchPad[] = [];
  private readonly tokenStacks: TokenStack[] = [];
  private readonly rigPool: PooledBotRig[] = [];

  private phase: MatchPhase = 'free_roam';
  private matchMode: MatchMode = 'squad_4v400';
  private difficulty: BotDifficulty = 'normal';
  private activeTotalPlayers = TOTAL_PLAYERS;
  private activePlayerGlooCount = 0;
  private playerState: CombatantState = 'alive';
  private playerHp = MATCH_MAX_HP;
  private playerArmor = 0;
  private playerBleedoutSec = KNOCKED_BLEEDOUT_SEC;
  private playerTokens = 0;
  private playerKills = 0;
  private playerHeadshots = 0;
  private playerDamage = 0;
  private playerGlooWalls = MAX_GLOO_WALLS;
  private elapsedMatchSec = 0;
  private playerKillStreak = 0;
  private lastPlayerKillSec = -99;
  private eliminationSummary: PlayerEliminationSummary | null = null;
  private lastKillerInfo = { name: 'Enemy', weapon: 'Rifle', dist: 25, isStorm: false };

  // Player revive-hold state
  private revivingTeammateId: string | null = null;
  private playerReviveProgressSec = 0;

  // Drop Plane, Skydiving & Launch Pad gliding state
  private planeStart = new THREE.Vector3(-2100, 255, -1800);
  private planeEnd = new THREE.Vector3(2100, 255, 1800);
  private planeProgress = 0;
  private skydivePos = new THREE.Vector3(0, 255, 0);
  private skydiveVel = new THREE.Vector3(0, -28, 0);
  private parachuteOpen = false;
  private isLaunchPadGlide = false;

  // Advancing 5-Phase Safe Zone
  private safeZoneCenter = new THREE.Vector2(0, 0);
  private safeZoneRadius = 2250;
  private safeZonePhase = 1;
  private prevSafeZonePhase = 1;
  private safeZoneState: 'advancing' | 'holding' = 'advancing';
  private safeZoneTimerSec = SAFE_ZONE_ADVANCE_SEC;
  private playerFocusTargetId: string | null = null;
  private playerZoneDmgAcc = 0;
  private inhalersLeft = 5;
  private medkitsLeft = 3;
  private readonly safeZoneWallMesh: THREE.Mesh;

  // Death crates, puffs & V9.2.0 enemy tracers / muzzle lights
  private readonly deathCrates: Array<{ id: string; mesh: THREE.Mesh; x: number; y: number; z: number; age: number; looted: boolean }> = [];
  private readonly deathPuffs: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private readonly botTracers: BotTracerBeam[] = [];
  private readonly botMuzzleLights: Array<{ light: THREE.PointLight; timer: number }> = [];
  private readonly killFeed: KillFeedEvent[] = [];

  // LOD timers
  private mediumLodAcc = 0;
  private farLodAcc = 0;
  private rigPoolAcc = 0;
  private pooledRigsActive = 0;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;

  // Shared geometries & materials (V9.3.0: Bigger 1.32x hero-scale characters + far-distance identification beacons)
  private readonly headGeo = new THREE.SphereGeometry(0.38, 10, 10);
  private readonly torsoGeo = new THREE.BoxGeometry(1.02, 1.38, 0.58);
  private readonly legsGeo = new THREE.BoxGeometry(0.76, 1.12, 0.48);
  private readonly gunGeo = new THREE.BoxGeometry(0.13, 0.16, 0.88);
  private readonly visorGeo = new THREE.BoxGeometry(0.62, 0.18, 0.42);
  private readonly beaconGeo = new THREE.OctahedronGeometry(0.42, 0);
  private readonly headMat = new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.58 });
  private readonly allyMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.42, roughness: 0.42 });
  private readonly advMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.28, roughness: 0.48 });
  private readonly normMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1e3a8a, emissiveIntensity: 0.25, roughness: 0.52 });
  private readonly noobMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x14532d, emissiveIntensity: 0.22, roughness: 0.58 });
  private readonly enemyBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  private readonly allyBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  private readonly gunMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
  private readonly crateGeo = new THREE.BoxGeometry(0.72, 0.46, 0.56);
  private readonly crateMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.45 });
  private readonly deathPuffGeo = new THREE.SphereGeometry(0.45, 7, 7);
  private readonly deathPuffMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.85 });
  private readonly tokenGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 12);
  private readonly tokenMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.25 });
  private readonly hitFlashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private readonly botMuzzleGeo = new THREE.OctahedronGeometry(0.22, 0);
  private readonly botMuzzleMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.95 });
  private readonly botTracerGeo = new THREE.BoxGeometry(0.06, 0.06, 1.0);
  private readonly botTracerMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.92 });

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

    // Pre-allocate reusable pool of 48 3D Bot Rigs (Trick #2)
    this.initBotRigPool();
  }

  private initBotRigPool(): void {
    for (let i = 0; i < BOT_MESH_POOL_SIZE; i++) {
      const grp = new THREE.Group();
      const legsMesh = new THREE.Mesh(this.legsGeo, this.normMat);
      legsMesh.position.set(0, 0.56, 0);
      grp.add(legsMesh);

      const bodyMesh = new THREE.Mesh(this.torsoGeo, this.normMat);
      bodyMesh.position.set(0, 1.62, 0);
      grp.add(bodyMesh);

      const headMesh = new THREE.Mesh(this.headGeo, this.headMat);
      headMesh.position.set(0, 2.66, 0);
      grp.add(headMesh);

      const visorMesh = new THREE.Mesh(this.visorGeo, this.enemyBeaconMat);
      visorMesh.position.set(0, 2.70, 0.22);
      grp.add(visorMesh);

      const beaconMesh = new THREE.Mesh(this.beaconGeo, this.enemyBeaconMat);
      beaconMesh.position.set(0, 3.45, 0);
      grp.add(beaconMesh);

      const gun = new THREE.Mesh(this.gunGeo, this.gunMat);
      gun.position.set(0.44, 1.62, 0.52);
      grp.add(gun);

      const muzzleFlashMesh = new THREE.Mesh(this.botMuzzleGeo, this.botMuzzleMat);
      muzzleFlashMesh.position.set(0.44, 1.64, 1.04);
      muzzleFlashMesh.visible = false;
      grp.add(muzzleFlashMesh);

      grp.visible = false;
      this.group.add(grp);
      this.rigPool.push({ group: grp, bodyMesh, legsMesh, visorMesh, beaconMesh, muzzleFlashMesh, assignedBotId: null });
    }
    for (let i = 0; i < 6; i++) {
      const light = new THREE.PointLight(0xff9f1c, 0, 12, 2);
      this.group.add(light);
      this.botMuzzleLights.push({ light, timer: 0 });
    }
  }

  private buildDropPlane(): void {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.4 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55 });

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

  public setMatchMode(mode: MatchMode): void {
    this.matchMode = mode;
  }

  public getMatchMode(): MatchMode {
    return this.matchMode;
  }

  public setDifficulty(diff: BotDifficulty): void {
    this.difficulty = diff;
  }

  public getDifficulty(): BotDifficulty {
    return this.difficulty;
  }

  public getBots(): readonly BotCombatant[] {
    return this.bots;
  }

  public getAliveBots(): BotCombatant[] {
    return this.bots.filter((b) => b.alive);
  }

  public getShops(): readonly MapShop[] {
    return this.shops;
  }

  public getLaunchPads(): readonly LaunchPad[] {
    return this.launchPads;
  }

  public getRigPoolSize(): number {
    return this.rigPool.length;
  }

  public getPlayerHp(): number {
    return this.playerHp;
  }

  public getPlayerState(): CombatantState {
    return this.playerState;
  }

  public getPlayerTokens(): number {
    return this.playerTokens;
  }

  public healPlayer(amount: number): void {
    if (this.phase === 'eliminated' || this.playerState !== 'alive') return;
    this.playerHp = Math.min(MATCH_MAX_HP, this.playerHp + Math.max(0, amount));
  }

  public useSmartHeal(isMoving: boolean): { ok: boolean; item: 'inhaler' | 'medkit'; healed: number; message: string } {
    if (this.phase === 'eliminated') {
      return { ok: false, item: isMoving ? 'inhaler' : 'medkit', healed: 0, message: 'Eliminated.' };
    }
    if (this.playerState === 'knocked') {
      return { ok: false, item: isMoving ? 'inhaler' : 'medkit', healed: 0, message: 'Knocked down! Crawl to cover for teammate revive.' };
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
    if (this.playerState !== 'alive') return false;
    return true;
  }

  public addPlayerTokens(amount: number, reason?: string): void {
    if (amount <= 0) return;
    this.playerTokens += amount;
    if (this.squads[0]) this.squads[0].tokens = this.playerTokens;
    if (reason) this.onSquadAlert?.(`${reason} (+${amount} Tokens)`, 'good');
  }

  /**
   * Starts a brand new 400-Player (100 Squads of 4) Battle Royale Match!
   * - Squad 0 = You + 3 smart AI Teammates
   * - Squads 1..99 = 99 Enemy Squads spread smartly (~70 at 20 POIs, ~30 across outer roads/houses)
   * - Spawns 12 Glowing Map Shops, 16 Launch Pads at major POIs, and 60 Ground Token Stacks (+100 each)
   */
  public startMatch(
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem,
    seed = Date.now(),
    mode: MatchMode = this.matchMode,
    difficulty: BotDifficulty = this.difficulty
  ): void {
    this.matchMode = mode;
    this.difficulty = difficulty;
    const isSolo = mode === 'solo_1v100';
    const squadSize = isSolo ? 1 : SQUAD_SIZE;
    this.activeTotalPlayers = TOTAL_SQUADS * squadSize;
    this.activePlayerGlooCount = 0;
    this.clearMatchEntities();
    glooWalls.clearAll(physics);

    this.phase = 'plane_drop';
    this.playerState = 'alive';
    this.playerHp = MATCH_MAX_HP;
    this.playerArmor = 0;
    this.playerBleedoutSec = KNOCKED_BLEEDOUT_SEC;
    this.playerTokens = 100; // Starting pocket tokens
    this.playerKills = 0;
    this.playerHeadshots = 0;
    this.playerDamage = 0;
    this.playerGlooWalls = MAX_GLOO_WALLS;
    this.elapsedMatchSec = 0;
    this.playerKillStreak = 0;
    this.lastPlayerKillSec = -99;
    this.eliminationSummary = null;
    this.revivingTeammateId = null;
    this.playerReviveProgressSec = 0;
    this.killFeed.length = 0;
    this.parachuteOpen = false;
    this.isLaunchPadGlide = false;

    const rng = makeSeededRng(seed);
    this.safeZoneCenter.set((rng() - 0.5) * 900, (rng() - 0.5) * 900);
    this.safeZoneRadius = 2250;
    this.safeZonePhase = 1;
    this.prevSafeZonePhase = 1;
    this.safeZoneState = 'advancing';
    this.safeZoneTimerSec = SAFE_ZONE_ADVANCE_SEC;
    this.playerFocusTargetId = null;
    this.playerZoneDmgAcc = 0;
    this.inhalersLeft = 5;
    this.medkitsLeft = 3;
    this.safeZoneWallMesh.visible = true;
    this.safeZoneWallMesh.position.set(this.safeZoneCenter.x, 180, this.safeZoneCenter.y);
    this.safeZoneWallMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);

    const angle = rng() * Math.PI * 2;
    const dist = 2150;
    this.planeStart.set(Math.cos(angle) * dist, 255, Math.sin(angle) * dist);
    this.planeEnd.set(-Math.cos(angle) * dist, 255, -Math.sin(angle) * dist);
    this.planeProgress = 0.04;
    this.planeGroup.visible = true;
    this.syncPlaneTransform();

    // 1. Spawn 12 Glowing Map Shops & 16 Launch Pads at major POIs
    this.spawnShopsAndLaunchPads(physics);
    this.spawnGroundTokenStacks(physics, rng);

    // 2. Build 100 Squads (Squad 0 = Player + 3 AI Teammates; Squads 1..99 = 396 Enemy Bots)
    const combatWeapons = WEAPON_CATALOG.filter((w) => w.category !== 'Special');
    let botCounter = 0;

    // Tier pool scaled by MatchMode (99 bots in 1v100, 399 bots in 4v400) & Difficulty (Basic / Normal / Hard)
    const totalBotsToSpawn = this.activeTotalPlayers - 1;
    const advShare = difficulty === 'hard' ? 0.85 : difficulty === 'normal' ? 0.30 : 0.05;
    const normShare = difficulty === 'hard' ? 0.15 : difficulty === 'normal' ? 0.65 : 0.35;
    const advCount = Math.round(totalBotsToSpawn * advShare);
    const normCount = Math.round(totalBotsToSpawn * normShare);
    const noobCount = Math.max(0, totalBotsToSpawn - advCount - normCount);
    const tierPool: BotSkillTier[] = [
      ...Array<BotSkillTier>(advCount).fill('advanced'),
      ...Array<BotSkillTier>(normCount).fill('normal_advanced'),
      ...Array<BotSkillTier>(noobCount).fill('noob')
    ];

    for (let s = 0; s < TOTAL_SQUADS; s++) {
      let anchorX: number;
      let anchorZ: number;
      if (s === 0) {
        // Player's squad lands near Meridian City initially (repositions on player landing!)
        anchorX = 0;
        anchorZ = 0;
      } else if (s <= 70) {
        // Trick #3: ~70 squads spread 3-4 per POI across the 20 POIs
        const poi = POI_DATA[(s - 1) % POI_DATA.length];
        const a = rng() * Math.PI * 2;
        const r = 28 + rng() * 95;
        anchorX = poi.x + Math.cos(a) * r;
        anchorZ = poi.z + Math.sin(a) * r;
      } else {
        // ~30 squads spread across outer roads/houses across the 5x5 km map
        const bld = ENTERABLE_BUILDINGS[(s - 71) % ENTERABLE_BUILDINGS.length];
        const poi = POI_DATA.find((p) => p.id === bld?.poiId) ?? POI_DATA[s % POI_DATA.length];
        const a = rng() * Math.PI * 2;
        const r = 160 + rng() * 480;
        anchorX = poi.x + Math.cos(a) * r;
        anchorZ = poi.z + Math.sin(a) * r;
      }
      anchorX = Math.max(-2200, Math.min(2200, anchorX));
      anchorZ = Math.max(-2200, Math.min(2200, anchorZ));

      const memberIds: string[] = s === 0 ? ['player'] : [];
      const botsInSquad = s === 0 ? squadSize - 1 : squadSize;

      for (let m = 0; m < botsInSquad; m++) {
        const tier: BotSkillTier = s === 0 ? 'advanced' : (tierPool[botCounter] ?? 'normal_advanced');
        botCounter++;
        const offsetA = (m / 4) * Math.PI * 2 + rng() * 0.4;
        const offsetR = 4 + rng() * 12;
        const bx = Math.max(-2250, Math.min(2250, anchorX + Math.cos(offsetA) * offsetR));
        const bz = Math.max(-2250, Math.min(2250, anchorZ + Math.sin(offsetA) * offsetR));
        const by = physics.sampleHardFloor(bx, bz);
        const wpn = combatWeapons[Math.floor(rng() * combatWeapons.length)] ?? combatWeapons[0];
        const baseName = BOT_CALLSIGNS[(botCounter - 1) % BOT_CALLSIGNS.length];
        const id = `bot_${botCounter}`;
        const name = s === 0 ? `ALLY-${baseName}` : `${baseName}-${String(botCounter).padStart(3, '0')}`;
        memberIds.push(id);

        this.bots.push({
          id,
          name,
          squadId: s,
          isTeammate: s === 0,
          role: m === 0 && s !== 0 ? 'leader' : 'member',
          tier,
          state: 'alive',
          alive: true,
          hp: MATCH_MAX_HP,
          maxHp: MATCH_MAX_HP,
          bleedoutSec: KNOCKED_BLEEDOUT_SEC,
          reviveProgressSec: 0,
          revivingTargetId: null,
          kills: 0,
          headshots: 0,
          damageDealt: 0,
          x: bx,
          y: by,
          z: bz,
          yaw: rng() * Math.PI * 2,
          speed: tier === 'advanced' || s === 0 ? 6.6 : tier === 'normal_advanced' ? 5.9 : 4.8,
          weaponId: wpn.id,
          glooWallsLeft: tier === 'advanced' || s === 0 ? 5 : tier === 'normal_advanced' ? 3 : 2,
          glooCooldownSec: 0,
          fireCooldownSec: 0.15 + rng() * 0.3,
          reactionTimerSec: tier === 'advanced' || s === 0 ? 0.14 : tier === 'normal_advanced' ? 0.20 : 0.32,
          burstShotsLeft: 5,
          targetPos: { x: anchorX, z: anchorZ },
          strafeDir: rng() > 0.5 ? 1 : -1,
          strafeTimer: 0.65 + rng() * 0.65,
          flankSign: m % 2 === 0 ? 1 : -1,
          medkitsLeft: tier === 'advanced' || s === 0 ? 3 : tier === 'normal_advanced' ? 2 : 1,
          healCooldownSec: 0,
          dyingTimer: 0,
          deathDir: rng() > 0.5 ? 1 : -1,
          flinchTimer: 0,
          hitFlashTimer: 0,
          muzzleFlashTimer: 0,
          jumpOffsetY: 0,
          jumpVelY: 0,
          jumpCooldownSec: 0,
          crouching: false,
          mesh: null
        });
      }

      this.squads.push({
        squadId: s,
        tokens: s === 0 ? this.playerTokens : Math.floor(rng() * 350),
        eliminated: false,
        memberIds,
        anchorX,
        anchorZ,
        shopTargetId: null,
        nextFarSkirmishSec: 18 + rng() * 32 // Realistic staggered squad pacing!
      });
    }

    this.syncRigPool({ x: 0, y: 0, z: 0 });
  }

  private spawnShopsAndLaunchPads(physics: PhysicsWorld): void {
    const shopBodyGeo = new THREE.BoxGeometry(2.2, 2.8, 1.4);
    const shopBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
    const shopGlowGeo = new THREE.BoxGeometry(2.4, 0.55, 1.55);
    const shopGlowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9 });

    const padBaseGeo = new THREE.CylinderGeometry(2.4, 2.8, 0.35, 16);
    const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.6 });
    const padRingGeo = new THREE.TorusGeometry(2.05, 0.14, 8, 20);
    const padRingMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.1 });

    // Place 12 Glowing Shops & 16 Launch Pads across the 20 POIs
    for (let i = 0; i < POI_DATA.length; i++) {
      const poi = POI_DATA[i];
      if (i < 12) {
        const sx = poi.x + 18;
        const sz = poi.z + 14;
        const sy = physics.sampleHardFloor(sx, sz);
        const grp = new THREE.Group();
        const body = new THREE.Mesh(shopBodyGeo, shopBodyMat);
        body.position.y = 1.4;
        grp.add(body);
        const sign = new THREE.Mesh(shopGlowGeo, shopGlowMat);
        sign.position.y = 2.65;
        grp.add(sign);
        grp.position.set(sx, sy, sz);
        this.group.add(grp);
        this.shops.push({ id: `shop_${i + 1}`, name: `${poi.name} Shop`, x: sx, y: sy, z: sz, mesh: grp });
      }
      if (i < 16) {
        const lx = poi.x - 22;
        const lz = poi.z - 16;
        const ly = physics.sampleHardFloor(lx, lz);
        const grp = new THREE.Group();
        const base = new THREE.Mesh(padBaseGeo, padBaseMat);
        base.position.y = 0.18;
        grp.add(base);
        const ring = new THREE.Mesh(padRingGeo, padRingMat);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.y = 0.42;
        grp.add(ring);
        grp.position.set(lx, ly, lz);
        this.group.add(grp);
        this.launchPads.push({ id: `pad_${i + 1}`, name: `${poi.name} Launch Pad`, x: lx, y: ly, z: lz, cooldownSec: 0, mesh: grp });
      }
    }
  }

  private spawnGroundTokenStacks(physics: PhysicsWorld, rng: () => number): void {
    for (let i = 0; i < 60; i++) {
      const poi = POI_DATA[i % POI_DATA.length];
      const a = rng() * Math.PI * 2;
      const r = 12 + rng() * 140;
      const tx = Math.max(-2200, Math.min(2200, poi.x + Math.cos(a) * r));
      const tz = Math.max(-2200, Math.min(2200, poi.z + Math.sin(a) * r));
      const ty = physics.sampleHardFloor(tx, tz);
      const mesh = new THREE.Mesh(this.tokenGeo, this.tokenMat);
      mesh.position.set(tx, ty + 0.25, tz);
      this.group.add(mesh);
      this.tokenStacks.push({ id: `tok_${i + 1}`, x: tx, y: ty, z: tz, amount: 100, collected: false, mesh });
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
    this.isLaunchPadGlide = false;
    this.skydivePos.copy(this.planeGroup.position);
    this.skydivePos.y -= 5;
    this.skydiveVel.set(0, -30, 0);
    this.parachuteOpen = false;
    return true;
  }

  /** Launches player into a fast parabolic rotation glide (~380m) from a glowing Launch Pad! */
  public triggerLaunchPad(padId: string, yawRad: number): boolean {
    if (this.phase !== 'active' || this.playerState !== 'alive') return false;
    const pad = this.launchPads.find((p) => p.id === padId);
    if (!pad || pad.cooldownSec > 0) return false;
    pad.cooldownSec = 8.0;
    this.phase = 'skydiving';
    this.isLaunchPadGlide = true;
    this.parachuteOpen = false;
    this.skydivePos.set(pad.x, pad.y + 3.0, pad.z);
    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    this.skydiveVel.set(fwdX * 52, 46, fwdZ * 52);
    this.onSquadAlert?.(`🚀 Launch Pad Boost! Gliding across the island!`, 'good');
    return true;
  }

  public getSkydivePosition(): THREE.Vector3 {
    return this.skydivePos.clone();
  }

  /** Buy an item at a glowing Map Shop using Tokens! */
  public buyShopItem(itemId: ShopItemId, physics: PhysicsWorld): { ok: boolean; message: string } {
    if (this.playerState !== 'alive') {
      return { ok: false, message: 'Cannot use Shop while knocked down.' };
    }
    const price = SHOP_PRICES[itemId];
    if (this.playerTokens < price) {
      return { ok: false, message: `Need ${price} Tokens (you have ${this.playerTokens}).` };
    }

    if (itemId === 'revival_card') {
      const deadAllies = this.bots.filter((b) => b.isTeammate && b.state === 'dead');
      if (deadAllies.length === 0) {
        return { ok: false, message: 'No dead teammates to revive right now!' };
      }
      this.playerTokens -= price;
      if (this.squads[0]) this.squads[0].tokens = this.playerTokens;
      // Bring dead teammates back AT THE EXACT POSITION where living teammates (player) are!
      const spawnAnchor = this.getLivingSquadAnchor(0, { x: this.lastPlayerX, z: this.lastPlayerZ });
      deadAllies.forEach((ally, idx) => {
        const ang = (idx / Math.max(1, deadAllies.length)) * Math.PI * 2;
        ally.x = spawnAnchor.x + Math.cos(ang) * 4.5;
        ally.z = spawnAnchor.z + Math.sin(ang) * 4.5;
        ally.y = physics.sampleHardFloor(ally.x, ally.z);
        ally.state = 'alive';
        ally.alive = true;
        ally.hp = MATCH_MAX_HP;
        ally.bleedoutSec = KNOCKED_BLEEDOUT_SEC;
        ally.dyingTimer = 0;
        ally.glooWallsLeft = 3;
      });
      this.onSquadAlert?.(`🪂 Teammate Redeployed at Squad Position! (${deadAllies.length} back)`, 'good');
      return { ok: true, message: `Revival Card used! ${deadAllies.length} teammate(s) dropped at your squad's position!` };
    }

    this.playerTokens -= price;
    if (this.squads[0]) this.squads[0].tokens = this.playerTokens;

    if (itemId === 'gloo_pack') {
      this.addPlayerGlooWalls(3);
      return { ok: true, message: 'Bought Gloo Wall Pack (+3 Gloo Walls)!' };
    }
    if (itemId === 'medkit') {
      this.medkitsLeft += 2;
      this.inhalersLeft += 2;
      return { ok: true, message: 'Bought Medkit Bundle (+2 Medkits, +2 Inhalers)!' };
    }
    if (itemId === 'lv3_vest') {
      this.playerArmor = 100;
      return { ok: true, message: 'Equipped Lv3 Vest (+100 Armor, 40% bullet damage reduction)!' };
    }
    return { ok: false, message: 'Unknown shop item.' };
  }

  /** Try opening nearby glowing death crate (+100 tokens) or picking up ground token stack (+100). */
  public collectNearbyTokensOrCrate(playerPos: { x: number; z: number }): { ok: boolean; message: string } | null {
    for (const c of this.deathCrates) {
      if (!c.looted && Math.hypot(c.x - playerPos.x, c.z - playerPos.z) < 4.0) {
        c.looted = true;
        this.group.remove(c.mesh);
        this.addPlayerTokens(100, 'Opened Death Crate');
        this.inhalersLeft = Math.min(8, this.inhalersLeft + 1);
        return { ok: true, message: 'Looted Death Crate (+100 Tokens, +1 Inhaler)!' };
      }
    }
    for (const t of this.tokenStacks) {
      if (!t.collected && Math.hypot(t.x - playerPos.x, t.z - playerPos.z) < 3.6) {
        t.collected = true;
        t.mesh.visible = false;
        this.addPlayerTokens(t.amount, 'Picked up Token Stack');
        return { ok: true, message: `Picked up Token Stack (+${t.amount} Tokens)!` };
      }
    }
    return null;
  }

  private getLivingSquadAnchor(squadId: number, fallback: { x: number; z: number }): { x: number; z: number } {
    if (squadId === 0 && this.playerState !== 'dead') {
      return { x: this.lastPlayerX, z: this.lastPlayerZ };
    }
    const living = this.bots.find((b) => b.squadId === squadId && b.state === 'alive');
    if (living) return { x: living.x, z: living.z };
    return fallback;
  }

  /**
   * Applies REAL weapon damage to an enemy bot (strict head > body, never hits teammates!).
   * Supports Knockdown -> Squad Wipe -> +100 Kill / +150 Headshot Kill Tokens!
   */
  public applyPlayerDamageToBot(
    botId: string,
    weaponId: string,
    hitZone: 'head' | 'body',
    distanceMeters: number,
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem,
    hitWorldPos?: { x: number; y: number; z: number }
  ): { applied: boolean; killed: boolean; knocked: boolean; damage: number; remainingHp: number; botName: string; streak: number } {
    const bot = this.bots.find((b) => b.id === botId);
    const weapon = getWeaponById(weaponId);
    if (!bot || !bot.alive || bot.isTeammate || !weapon) {
      return { applied: false, killed: false, knocked: false, damage: 0, remainingHp: 0, botName: '', streak: 0 };
    }

    const dmg = computeRealWeaponDamage(weapon, hitZone, distanceMeters);
    bot.hp = Math.max(0, bot.hp - dmg);
    this.playerDamage += dmg;

    // V9.2.0: Immediate physical hit-flinch (0.12s) + brief white hit-flash (0.10s)
    bot.flinchTimer = 0.12;
    bot.hitFlashTimer = 0.10;

    let killed = false;
    let knocked = false;
    if (bot.hp <= 0) {
      if (bot.state === 'alive' && this.hasStandingSquadmate(bot.squadId, bot.id)) {
        bot.state = 'knocked';
        bot.hp = 100;
        bot.bleedoutSec = KNOCKED_BLEEDOUT_SEC;
        knocked = true;
        this.onSquadAlert?.(`Enemy Knocked: ${bot.name}! Push!`, 'info');
      } else {
        this.eliminateBot(bot, 'YOU', weapon.name, hitZone === 'head', true);
        killed = true;
      }
      this.checkSquadWipe(bot.squadId, 'YOU', weapon.name, hitZone === 'head', true);
    } else if (bot.state === 'alive') {
      // Focus-fire mark for player's 3 AI teammates!
      this.playerFocusTargetId = bot.id;
      // Instant pro threat awareness: snap-turn toward shooter & alert entire squad within 110m!
      const dxP = this.lastPlayerX - bot.x;
      const dzP = this.lastPlayerZ - bot.z;
      bot.yaw = Math.atan2(-dxP, -dzP);
      bot.reactionTimerSec = Math.min(bot.reactionTimerSec, 0.08);
      for (const mate of this.bots) {
        if (mate.squadId === bot.squadId && mate.alive && Math.hypot(mate.x - bot.x, mate.z - bot.z) < 110) {
          mate.reactionTimerSec = Math.min(mate.reactionTimerSec, 0.12);
          mate.targetPos.x = this.lastPlayerX;
          mate.targetPos.z = this.lastPlayerZ;
        }
      }
      if (bot.glooWallsLeft > 0 && bot.glooCooldownSec <= 0 && bot.hp < 180) {
        const deployChance = bot.tier === 'advanced' ? 0.92 : bot.tier === 'normal_advanced' ? 0.72 : 0.35;
        if (Math.random() < deployChance) {
          bot.glooWallsLeft--;
          bot.glooCooldownSec = 4.8;
          glooWalls.deploySmartWall(bot.id, bot.x, bot.z, bot.yaw, physics, 2.8);
        }
      }
    }

    // V9.2.0: Emit 3D floating damage number right above the exact hit spot!
    const numPos = hitWorldPos ?? {
      x: bot.x,
      y: bot.y + (hitZone === 'head' ? 2.18 : 1.35),
      z: bot.z
    };
    this.onWorldDamageNumber?.({
      x: numPos.x,
      y: numPos.y,
      z: numPos.z,
      damage: dmg,
      headshot: hitZone === 'head',
      knocked,
      killed
    });

    return { applied: true, killed, knocked, damage: dmg, remainingHp: bot.hp, botName: bot.name, streak: killed ? this.playerKillStreak : 0 };
  }

  private hasStandingSquadmate(squadId: number, excludeId: string): boolean {
    if (squadId === 0 && excludeId !== 'player' && this.playerState === 'alive') return true;
    return this.bots.some((b) => b.squadId === squadId && b.id !== excludeId && b.state === 'alive');
  }

  private eliminateBot(
    bot: BotCombatant,
    killerName: string,
    weaponName: string,
    headshot: boolean,
    byPlayer: boolean
  ): void {
    if (bot.state === 'dead') return;
    bot.state = 'dead';
    bot.alive = false;
    bot.hp = 0;
    bot.dyingTimer = 1.5;

    // Drop glowing amber loot crate right where they fell
    if (this.deathCrates.length >= 45) {
      const oldest = this.deathCrates.shift();
      if (oldest) this.group.remove(oldest.mesh);
    }
    const crate = new THREE.Mesh(this.crateGeo, this.crateMat);
    crate.position.set(bot.x, bot.y + 0.24, bot.z);
    crate.rotation.y = bot.yaw;
    this.group.add(crate);
    this.deathCrates.push({ id: `crate_${bot.id}_${Math.round(this.elapsedMatchSec)}`, mesh: crate, x: bot.x, y: bot.y, z: bot.z, age: 0, looted: false });

    if (this.deathPuffs.length < 24) {
      const puff = new THREE.Mesh(this.deathPuffGeo, this.deathPuffMat);
      puff.position.set(bot.x, bot.y + 1.1, bot.z);
      this.group.add(puff);
      this.deathPuffs.push({ mesh: puff, age: 0, maxAge: 0.45 });
    }

    if (byPlayer) {
      this.playerKills++;
      if (headshot) this.playerHeadshots++;
      if (this.elapsedMatchSec - this.lastPlayerKillSec <= 12) {
        this.playerKillStreak++;
      } else {
        this.playerKillStreak = 1;
      }
      this.lastPlayerKillSec = this.elapsedMatchSec;
      const tokenReward = headshot ? 150 : 100;
      this.addPlayerTokens(tokenReward, headshot ? 'HEADSHOT KILL!' : 'ELIMINATION!');
    }

    if (bot.isTeammate) {
      this.onSquadAlert?.(`☠ ${bot.name} Eliminated! Buy Revival Card (500) at a Shop!`, 'warn');
    }

    this.pushKillFeed(`${killerName} eliminated ${bot.name} (${weaponName}${headshot ? ' HS' : ''})`, headshot);
    this.checkVictory();
  }

  private checkSquadWipe(
    squadId: number,
    killerName: string,
    weaponName: string,
    headshot: boolean,
    byPlayer: boolean
  ): void {
    const sq = this.squads[squadId];
    if (!sq || sq.eliminated) return;

    const anyStanding =
      (squadId === 0 && this.playerState === 'alive') ||
      this.bots.some((b) => b.squadId === squadId && b.state === 'alive');
    if (anyStanding) return;

    // Every member of this squad is knocked or dead -> INSTANT SQUAD WIPE!
    sq.eliminated = true;
    for (const b of this.bots) {
      if (b.squadId === squadId && b.state !== 'dead') {
        this.eliminateBot(b, killerName, weaponName, headshot, byPlayer);
      }
    }
    if (squadId === 0 && this.playerState !== 'dead') {
      this.playerState = 'dead';
      this.playerHp = 0;
      this.recordPlayerElimination(
        this.lastKillerInfo.name,
        this.lastKillerInfo.weapon,
        this.lastKillerInfo.dist,
        this.lastKillerInfo.isStorm
      );
    }
  }

  public findAutoLockBodyTarget(
    eyePos: THREE.Vector3,
    aimDir: THREE.Vector3,
    physics: PhysicsWorld,
    maxDist = 145,
    maxAngleRad = 0.42,
    glooWalls?: GlooWallSystem
  ): { bot: BotCombatant; bodyWorldPos: THREE.Vector3 } | null {
    let best: { bot: BotCombatant; bodyWorldPos: THREE.Vector3; score: number } | null = null;
    const toTarget = new THREE.Vector3();

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive || b.isTeammate) continue;
      const bodyY = b.state === 'knocked' ? b.y + 0.55 : b.y + 1.25;
      const bodyPos = new THREE.Vector3(b.x, bodyY, b.z);
      toTarget.subVectors(bodyPos, eyePos);
      const dist = toTarget.length();
      if (dist < 1.5 || dist > maxDist) continue;
      toTarget.divideScalar(dist);
      const dot = aimDir.dot(toTarget);
      if (dot < Math.cos(maxAngleRad)) continue;
      if (glooWalls?.hitTestSegment(eyePos, bodyPos)) continue;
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
    glooWalls: GlooWallSystem,
    isHoldingInteract = false
  ): { landedPos?: THREE.Vector3 } {
    // V9.3.0: Unlimited Gloo Walls with max 4 active on map (FIFO)
    this.activePlayerGlooCount = glooWalls.getActiveCountForOwner('player');
    this.playerGlooWalls = this.activePlayerGlooCount;

    this.lastPlayerX = playerPos.x;
    this.lastPlayerZ = playerPos.z;
    if (this.phase === 'free_roam') return {};
    this.elapsedMatchSec += dt;

    // Cooldowns on launch pads & spinning token stacks
    for (const pad of this.launchPads) {
      if (pad.cooldownSec > 0) pad.cooldownSec = Math.max(0, pad.cooldownSec - dt);
    }
    for (const t of this.tokenStacks) {
      if (!t.collected && Math.hypot(t.x - playerPos.x, t.z - playerPos.z) < 2.2 && this.phase === 'active' && this.playerState === 'alive') {
        t.collected = true;
        t.mesh.visible = false;
        this.addPlayerTokens(t.amount, 'Ground Token Stack');
      }
    }

    // Auto-trigger Launch Pad when player steps directly onto its center ring!
    if (this.phase === 'active' && this.playerState === 'alive') {
      for (const pad of this.launchPads) {
        if (pad.cooldownSec <= 0 && Math.hypot(pad.x - playerPos.x, pad.z - playerPos.z) < 2.15) {
          this.triggerLaunchPad(pad.id, steerInput.yaw);
          break;
        }
      }
    }

    // Balanced 5-phase Safe Zone: Slow shrink for 60s, then STOPS for 60s (repeating cycle)!
    if (this.phase === 'active') {
      this.safeZoneTimerSec -= dt;
      if (this.safeZoneTimerSec <= 0) {
        if (this.safeZoneState === 'advancing') {
          this.safeZoneState = 'holding';
          this.safeZoneTimerSec = SAFE_ZONE_HOLD_SEC;
          this.onSquadAlert?.('⏸ Safe Zone Stopped for 60s — Loot & Regroup!', 'info');
        } else {
          this.safeZoneState = 'advancing';
          this.safeZoneTimerSec = SAFE_ZONE_ADVANCE_SEC;
          this.onSquadAlert?.('⚠ Safe Zone Advancing for 60s — Move Inside!', 'warn');
        }
      }
      if (this.safeZoneState === 'advancing') {
        const shrinkRate =
          this.safeZoneRadius > 1400 ? 4.2 :
          this.safeZoneRadius > 750 ? 3.2 :
          this.safeZoneRadius > 320 ? 2.2 : 1.4;
        this.safeZoneRadius = Math.max(25, this.safeZoneRadius - shrinkRate * dt);
      }
    }
    this.safeZonePhase =
      this.safeZoneRadius > 1400 ? 1 :
      this.safeZoneRadius > 750 ? 2 :
      this.safeZoneRadius > 320 ? 3 :
      this.safeZoneRadius > 110 ? 4 : 5;

    // Surviving a Safe Zone phase awards +100 Tokens!
    if (this.safeZonePhase > this.prevSafeZonePhase && this.phase === 'active' && this.playerState !== 'dead') {
      this.prevSafeZonePhase = this.safeZonePhase;
      this.addPlayerTokens(100, `Survived Zone Phase ${this.safeZonePhase - 1}`);
    }

    this.safeZoneWallMesh.position.set(this.safeZoneCenter.x, 180, this.safeZoneCenter.y);
    this.safeZoneWallMesh.scale.set(this.safeZoneRadius, 1, this.safeZoneRadius);

    // Player bleed-out timer while knocked
    if (this.phase === 'active' && this.playerState === 'knocked') {
      this.playerBleedoutSec = Math.max(0, this.playerBleedoutSec - dt);
      if (this.playerBleedoutSec <= 0) {
        this.playerState = 'dead';
        this.playerHp = 0;
        this.recordPlayerElimination(this.lastKillerInfo.name, this.lastKillerInfo.weapon, this.lastKillerInfo.dist, this.lastKillerInfo.isStorm);
      }
    }

    // Player hold-[E] 5-second revive of nearby knocked teammate!
    if (this.phase === 'active' && this.playerState === 'alive' && isHoldingInteract) {
      const knockedAlly = this.bots.find(
        (b) => b.isTeammate && b.state === 'knocked' && Math.hypot(b.x - playerPos.x, b.z - playerPos.z) < 4.5
      );
      if (knockedAlly) {
        this.revivingTeammateId = knockedAlly.id;
        this.playerReviveProgressSec += dt;
        if (this.playerReviveProgressSec >= REVIVE_DURATION_SEC) {
          knockedAlly.state = 'alive';
          knockedAlly.hp = 60;
          knockedAlly.bleedoutSec = KNOCKED_BLEEDOUT_SEC;
          this.revivingTeammateId = null;
          this.playerReviveProgressSec = 0;
          this.onSquadAlert?.(`✅ Revived ${knockedAlly.name}!`, 'good');
        }
      } else {
        this.revivingTeammateId = null;
        this.playerReviveProgressSec = 0;
      }
    } else {
      this.revivingTeammateId = null;
      this.playerReviveProgressSec = 0;
    }

    // Constant Safe Zone damage to Player if outside the advancing zone
    const zoneDps = this.safeZonePhase === 1 ? 1.2 : this.safeZonePhase === 2 ? 2.5 : this.safeZonePhase === 3 ? 4.5 : this.safeZonePhase === 4 ? 7.5 : 11;
    if (this.phase === 'active' && this.playerState !== 'dead') {
      const distFromZone = Math.hypot(playerPos.x - this.safeZoneCenter.x, playerPos.z - this.safeZoneCenter.y);
      if (distFromZone > this.safeZoneRadius) {
        this.playerZoneDmgAcc += zoneDps * dt;
        if (this.playerZoneDmgAcc >= 1) {
          const tickDmg = Math.floor(this.playerZoneDmgAcc);
          this.playerZoneDmgAcc -= tickDmg;
          this.applyDamageToPlayer(tickDmg, 'Safe Zone Storm', 'Storm', this.safeZoneCenter.x, this.safeZoneCenter.y, Math.round(distFromZone - this.safeZoneRadius), 'storm', true);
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

    // 2. Skydiving & Launch Pad parabolic gliding -> smooth landing
    let landedPos: THREE.Vector3 | undefined;
    if (this.phase === 'skydiving') {
      const groundY = physics.sampleHardFloor(this.skydivePos.x, this.skydivePos.z);
      const altitude = this.skydivePos.y - groundY;

      if (this.isLaunchPadGlide) {
        this.skydiveVel.y -= 18.5 * dt;
        if (this.skydiveVel.y < -12 && altitude <= 35) {
          this.parachuteOpen = true;
          this.skydiveVel.y = -9.5;
        }
        const fwdX = -Math.sin(steerInput.yaw);
        const fwdZ = -Math.cos(steerInput.yaw);
        this.skydivePos.x += (this.skydiveVel.x + fwdX * steerInput.forward * 14) * dt;
        this.skydivePos.z += (this.skydiveVel.z + fwdZ * steerInput.forward * 14) * dt;
        this.skydivePos.y += this.skydiveVel.y * dt;
      } else {
        if (altitude <= 38) this.parachuteOpen = true;
        this.skydiveVel.y = this.parachuteOpen ? -9.5 : -30.0;
        const horizSpeed = this.parachuteOpen ? 18 : 34;
        const fwdX = -Math.sin(steerInput.yaw);
        const fwdZ = -Math.cos(steerInput.yaw);
        const rightX = Math.cos(steerInput.yaw);
        const rightZ = -Math.sin(steerInput.yaw);
        this.skydivePos.x += (fwdX * steerInput.forward + rightX * steerInput.right) * horizSpeed * dt;
        this.skydivePos.z += (fwdZ * steerInput.forward + rightZ * steerInput.right) * horizSpeed * dt;
        this.skydivePos.y += this.skydiveVel.y * dt;
      }

      this.skydivePos.x = Math.max(-2320, Math.min(2320, this.skydivePos.x));
      this.skydivePos.z = Math.max(-2320, Math.min(2320, this.skydivePos.z));

      const newFloor = physics.sampleHardFloor(this.skydivePos.x, this.skydivePos.z);
      if (this.skydivePos.y <= newFloor + 0.25 && this.skydiveVel.y <= 0) {
        this.skydivePos.y = newFloor + 0.1;
        this.phase = 'active';
        this.planeGroup.visible = false;
        const wasInitialDrop = !this.isLaunchPadGlide;
        this.isLaunchPadGlide = false;
        landedPos = this.skydivePos.clone();

        // Land your 3 AI Teammates right near you on initial plane drop!
        if (wasInitialDrop) {
          const allies = this.bots.filter((b) => b.isTeammate && b.state === 'alive');
          allies.forEach((a, idx) => {
            const ang = (idx / 3) * Math.PI * 2;
            a.x = Math.max(-2280, Math.min(2280, landedPos!.x + Math.cos(ang) * 9));
            a.z = Math.max(-2280, Math.min(2280, landedPos!.z + Math.sin(ang) * 9));
            a.y = physics.sampleHardFloor(a.x, a.z);
          });
        }
      }
    }

    // 3. 3-Tier AI Brain ("Distance LOD") for all 399 bots (Trick #1)
    if (this.phase === 'active' || this.phase === 'plane_drop' || this.phase === 'skydiving') {
      this.mediumLodAcc += dt;
      this.farLodAcc += dt;
      this.rigPoolAcc += dt;

      const runMedium = this.mediumLodAcc >= 0.14; // ~7 Hz for 180-400m bots
      const medDt = runMedium ? this.mediumLodAcc : 0;
      if (runMedium) this.mediumLodAcc = 0;

      // Tier 1 (Close 0-180m) every frame + Tier 2 (Medium 180-400m) at ~7 Hz
      for (let i = 0; i < this.bots.length; i++) {
        const bot = this.bots[i];
        if (!bot.alive) continue;
        const dPlayer = Math.hypot(bot.x - playerPos.x, bot.z - playerPos.z);
        if (dPlayer <= 180 || bot.isTeammate) {
          this.tickCloseOrMediumBot(bot, dt, playerPos, physics, glooWalls, true);
        } else if (dPlayer <= 400 && runMedium) {
          this.tickCloseOrMediumBot(bot, medDt, playerPos, physics, glooWalls, false);
        }
      }

      // Tier 3 (Far 400m+, ~350 players): Zero 3D meshes, realistic squad-level math every 1.2s
      if (this.farLodAcc >= 1.2) {
        const fDt = this.farLodAcc;
        this.farLodAcc = 0;
        this.tickFarSquadsLOD(fDt, playerPos, physics);
      }

      // Bind the 48-Rig GPU Pool dynamically to the closest bots within 180m!
      if (this.rigPoolAcc >= 0.15) {
        this.rigPoolAcc = 0;
        this.syncRigPool(playerPos);
      }
    }

    this.updateDeathFX(dt, playerPos);
    return { landedPos };
  }

  private applyDamageToPlayer(
    rawDmg: number,
    attackerName: string,
    weaponName: string,
    attackerX: number,
    attackerZ: number,
    dist: number,
    zone: 'head' | 'body' | 'storm',
    isStorm: boolean
  ): void {
    if (this.playerState === 'dead') return;
    let dmg = rawDmg;
    if (!isStorm && this.playerArmor > 0) {
      const absorbed = Math.min(this.playerArmor, Math.round(dmg * 0.4));
      this.playerArmor = Math.max(0, this.playerArmor - absorbed);
      dmg = Math.max(2, dmg - absorbed);
    }

    this.playerHp = Math.max(0, this.playerHp - dmg);
    this.lastKillerInfo = { name: attackerName, weapon: weaponName, dist, isStorm };
    this.onPlayerDamaged?.({
      attackerName,
      attackerX,
      attackerZ,
      weaponName,
      damage: dmg,
      zone,
      distanceMeters: dist,
      isStorm
    });

    if (this.playerHp <= 0) {
      if (this.playerState === 'alive' && this.hasStandingSquadmate(0, 'player')) {
        // Player gets KNOCKED instead of instant death when teammates are still standing!
        this.playerState = 'knocked';
        this.playerHp = 100;
        this.playerBleedoutSec = KNOCKED_BLEEDOUT_SEC;
        this.onSquadAlert?.('⚠ YOU ARE KNOCKED! Crawl to cover — Teammate coming with Gloo Wall!', 'warn');
      } else {
        this.playerState = 'dead';
        this.checkSquadWipe(0, attackerName, weaponName, zone === 'head', false);
        if (this.phase !== 'eliminated') {
          this.recordPlayerElimination(attackerName, weaponName, dist, isStorm);
        }
        this.pushKillFeed(`${attackerName} eliminated YOU (${weaponName})`, zone === 'head');
      }
    }
  }

  private tickCloseOrMediumBot(
    bot: BotCombatant,
    dt: number,
    playerPos: { x: number; y: number; z: number },
    physics: PhysicsWorld,
    glooWalls: GlooWallSystem,
    isCloseTier: boolean
  ): void {
    const zoneDps = this.safeZonePhase === 1 ? 1.2 : this.safeZonePhase === 2 ? 2.5 : this.safeZonePhase === 3 ? 4.5 : this.safeZonePhase === 4 ? 7.5 : 11;
    const botZoneDist = Math.hypot(bot.x - this.safeZoneCenter.x, bot.z - this.safeZoneCenter.y);
    const outsideZone = botZoneDist > this.safeZoneRadius;

    // Handle Knocked bleed-out (faster if caught outside Safe Zone!)
    if (bot.state === 'knocked') {
      const stormMult = outsideZone ? 2.2 : 1.0;
      bot.bleedoutSec = Math.max(0, bot.bleedoutSec - dt * stormMult);
      if (bot.bleedoutSec <= 0) {
        this.eliminateBot(bot, outsideZone ? 'Safe Zone' : 'Bleed-Out', outsideZone ? 'Storm' : 'Knockdown', false, false);
        this.checkSquadWipe(bot.squadId, outsideZone ? 'Safe Zone' : 'Bleed-Out', outsideZone ? 'Storm' : 'Knockdown', false, false);
      }
      return;
    }

    bot.fireCooldownSec = Math.max(0, bot.fireCooldownSec - dt);
    bot.glooCooldownSec = Math.max(0, bot.glooCooldownSec - dt);
    bot.healCooldownSec = Math.max(0, bot.healCooldownSec - dt);
    bot.flinchTimer = Math.max(0, bot.flinchTimer - dt);
    bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
    bot.muzzleFlashTimer = Math.max(0, bot.muzzleFlashTimer - dt);
    bot.jumpCooldownSec = Math.max(0, bot.jumpCooldownSec - dt);
    if (bot.jumpOffsetY > 0 || bot.jumpVelY > 0) {
      bot.jumpVelY -= 19.5 * dt;
      bot.jumpOffsetY += bot.jumpVelY * dt;
      if (bot.jumpOffsetY <= 0) {
        bot.jumpOffsetY = 0;
        bot.jumpVelY = 0;
      }
    }
    bot.crouching = false;
    bot.strafeTimer -= dt;
    if (bot.strafeTimer <= 0) {
      bot.strafeDir = -bot.strafeDir;
      bot.strafeTimer = 0.52 + Math.random() * 0.68; // Snappy pro jiggle-strafe!
    }

    // Pro Self-Healing: if wounded (< 95 HP), pop cover Gloo Wall & use Medkit (+70 HP)!
    if (bot.hp < 95 && bot.medkitsLeft > 0 && bot.healCooldownSec <= 0) {
      bot.medkitsLeft--;
      bot.healCooldownSec = 8.5;
      bot.hp = Math.min(bot.maxHp, bot.hp + 70);
      if (isCloseTier && bot.glooWallsLeft > 0 && bot.glooCooldownSec <= 0) {
        bot.glooWallsLeft--;
        bot.glooCooldownSec = 5.0;
        glooWalls.deploySmartWall(bot.id, bot.x, bot.z, bot.yaw, physics, 2.7);
      }
    }

    // 1. Priority Tactic: Revive knocked squadmate (or knocked Player!) with Smart Gloo Wall + 5s Revive!
    let knockedMate: { id: string; x: number; z: number; isPlayer: boolean } | null = null;
    if (bot.isTeammate && this.playerState === 'knocked') {
      knockedMate = { id: 'player', x: playerPos.x, z: playerPos.z, isPlayer: true };
    } else {
      const dm = this.bots.find((b) => b.squadId === bot.squadId && b.id !== bot.id && b.state === 'knocked');
      if (dm) knockedMate = { id: dm.id, x: dm.x, z: dm.z, isPlayer: false };
    }

    if (knockedMate) {
      const dMate = Math.hypot(knockedMate.x - bot.x, knockedMate.z - bot.z);
      if (dMate > 3.2) {
        const dx = knockedMate.x - bot.x;
        const dz = knockedMate.z - bot.z;
        bot.yaw = Math.atan2(-dx, -dz);
        bot.x += (dx / dMate) * (bot.speed * 1.18) * dt;
        bot.z += (dz / dMate) * (bot.speed * 1.18) * dt;
        bot.reviveProgressSec = 0;
      } else {
        if (isCloseTier && bot.glooWallsLeft > 0 && bot.glooCooldownSec <= 0) {
          bot.glooWallsLeft--;
          bot.glooCooldownSec = 6.5;
          glooWalls.deploySmartWall(bot.id, bot.x, bot.z, bot.yaw + Math.PI, physics, 2.8);
          if (knockedMate.isPlayer) {
            this.onSquadAlert?.(`🛡 ${bot.name} threw a Gloo Wall & is reviving you!`, 'good');
          }
        }
        bot.reviveProgressSec += dt;
        if (bot.reviveProgressSec >= REVIVE_DURATION_SEC) {
          bot.reviveProgressSec = 0;
          if (knockedMate.isPlayer && this.playerState === 'knocked') {
            this.playerState = 'alive';
            this.playerHp = 80;
            this.playerBleedoutSec = KNOCKED_BLEEDOUT_SEC;
            this.onSquadAlert?.(`✅ ${bot.name} Revived You! (+80 HP)`, 'good');
          } else {
            const allyRef = this.bots.find((b) => b.id === knockedMate!.id);
            if (allyRef && allyRef.state === 'knocked') {
              allyRef.state = 'alive';
              allyRef.hp = 80;
              allyRef.bleedoutSec = KNOCKED_BLEEDOUT_SEC;
              if (bot.isTeammate) this.onSquadAlert?.(`✅ ${bot.name} revived ${allyRef.name}!`, 'good');
            }
          }
        }
      }
    } else {
      // 2. Pro Target Acquisition (Teammates prioritize player's focus target + enemies up to 175m!)
      let nearestEnemy: { kind: 'player' | 'bot'; x: number; y: number; z: number; dist: number; hp: number; botRef?: BotCombatant } | null = null;
      const isPro = bot.tier === 'advanced' || bot.isTeammate;
      const engageRange = isPro ? 175 : bot.tier === 'normal_advanced' ? 145 : 105;

      // Teammates focus-fire the enemy the player is actively shooting!
      if (bot.isTeammate && this.playerFocusTargetId) {
        const focusBot = this.bots.find((b) => b.id === this.playerFocusTargetId && b.alive);
        if (focusBot) {
          const dFocus = Math.hypot(focusBot.x - bot.x, focusBot.z - bot.z);
          if (dFocus < engageRange + 35) {
            nearestEnemy = { kind: 'bot', x: focusBot.x, y: focusBot.y, z: focusBot.z, dist: dFocus, hp: focusBot.hp, botRef: focusBot };
          }
        } else {
          this.playerFocusTargetId = null;
        }
      }

      if (!nearestEnemy && !bot.isTeammate && this.phase === 'active' && this.playerState !== 'dead') {
        const dp = Math.hypot(playerPos.x - bot.x, playerPos.z - bot.z);
        if (dp < engageRange) {
          nearestEnemy = { kind: 'player', x: playerPos.x, y: playerPos.y, z: playerPos.z, dist: dp, hp: this.playerHp };
        }
      }

      // Scan enemy bots (prefer closest standing threat)
      if (!nearestEnemy) {
        const stepStride = isCloseTier ? 1 : 2;
        for (let i = 0; i < this.bots.length; i += stepStride) {
          const other = this.bots[i];
          if (!other.alive || other.squadId === bot.squadId) continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (d < engageRange && (!nearestEnemy || d < nearestEnemy.dist)) {
            nearestEnemy = { kind: 'bot', x: other.x, y: other.y, z: other.z, dist: d, hp: other.hp, botRef: other };
          }
        }
      }

      if (nearestEnemy) {
        const dx = nearestEnemy.x - bot.x;
        const dz = nearestEnemy.z - bot.z;
        const safeDist = Math.max(0.1, nearestEnemy.dist);
        bot.yaw = Math.atan2(-dx, -dz);

        const from = new THREE.Vector3(bot.x, bot.y + 1.45 + bot.jumpOffsetY, bot.z);
        const to = new THREE.Vector3(nearestEnemy.x, nearestEnemy.y + 1.15, nearestEnemy.z);
        // V9.2.0 CRITICAL FIX: ALWAYS check oriented 3D Gloo Wall shield for BOTH Close AND Medium bots!
        const glooHit = glooWalls.hitTestSegment(from, to);
        const worldBlocked = this.isSegmentOccluded(from, to, physics);
        const blocked = glooHit !== null || worldBlocked;

        // V9.2.0 Close-Range & Tactical Movement:
        // - Crouch-peek when firing at medium/long range (> 45m)
        // - Jump-shot + strafe in close-range SMG/Shotgun duels (< 24m)
        // - Pop out laterally around Gloo Walls / cover mid-fight
        const wpnPeek = getWeaponById(bot.weaponId);
        const isCloseRangeGun = wpnPeek?.category === 'SMG' || wpnPeek?.category === 'Shotgun' || safeDist < 22;
        if (!blocked && safeDist > 45 && bot.burstShotsLeft > 1) {
          bot.crouching = true;
        }
        if (isCloseTier && !blocked && isCloseRangeGun && safeDist < 24 && bot.jumpOffsetY === 0 && bot.jumpCooldownSec <= 0 && Math.random() < dt * 1.4) {
          bot.jumpVelY = 6.2;
          bot.jumpCooldownSec = 1.65;
        }

        const enemyIsKnocked = nearestEnemy.botRef?.state === 'knocked' || (nearestEnemy.kind === 'player' && this.playerState === 'knocked');
        const shouldRush = enemyIsKnocked || nearestEnemy.hp < 95 || safeDist > 68;
        const strafeSpeed = isPro ? 5.8 : bot.tier === 'normal_advanced' ? 4.8 : 3.2;

        if (outsideZone && safeDist > 26) {
          const zdx = this.safeZoneCenter.x - bot.x;
          const zdz = this.safeZoneCenter.y - bot.z;
          const zd = Math.max(1, Math.hypot(zdx, zdz));
          bot.x += (zdx / zd) * bot.speed * dt;
          bot.z += (zdz / zd) * bot.speed * dt;
        } else if (blocked) {
          // Pop out laterally around Gloo Wall / obstacle to peek & shoot!
          const sideX = Math.cos(bot.yaw) * bot.flankSign;
          const sideZ = -Math.sin(bot.yaw) * bot.flankSign;
          bot.x += (sideX * 0.96 + (dx / safeDist) * 0.35) * bot.speed * 1.05 * dt;
          bot.z += (sideZ * 0.96 + (dz / safeDist) * 0.35) * bot.speed * 1.05 * dt;
        } else if (shouldRush && safeDist > 10) {
          const sideX = Math.cos(bot.yaw) * bot.strafeDir * 0.42;
          const sideZ = -Math.sin(bot.yaw) * bot.strafeDir * 0.42;
          bot.x += ((dx / safeDist) * 0.92 + sideX) * bot.speed * 1.06 * dt;
          bot.z += ((dz / safeDist) * 0.92 + sideZ) * bot.speed * 1.06 * dt;
        } else if (!bot.crouching) {
          const pushSign = safeDist < 14 ? -0.35 : safeDist > 48 ? 0.35 : 0;
          bot.x += (Math.cos(bot.yaw) * bot.strafeDir * strafeSpeed + (dx / safeDist) * pushSign * bot.speed) * dt;
          bot.z += (-Math.sin(bot.yaw) * bot.strafeDir * strafeSpeed + (dz / safeDist) * pushSign * bot.speed) * dt;
        }

        // Pro Reaction & Controlled High-Accuracy Burst Fire!
        if (bot.reactionTimerSec > 0) {
          bot.reactionTimerSec = Math.max(0, bot.reactionTimerSec - dt);
        } else if (bot.fireCooldownSec <= 0) {
          const wpn = getWeaponById(bot.weaponId);
          if (wpn) {
            bot.burstShotsLeft--;
            if (bot.burstShotsLeft <= 0) {
              bot.burstShotsLeft = isPro ? 5 : 4;
              bot.fireCooldownSec = (isPro ? 0.42 : bot.tier === 'normal_advanced' ? 0.56 : 0.85) + Math.random() * 0.22;
            } else {
              bot.fireCooldownSec = isPro ? 0.13 : 0.16;
            }

            const diffAccMult = this.difficulty === 'hard' ? 1.32 : this.difficulty === 'basic' ? 0.55 : 1.0;
            const diffCdMult = this.difficulty === 'hard' ? 0.80 : this.difficulty === 'basic' ? 1.35 : 1.0;
            bot.fireCooldownSec *= diffCdMult;

            // V9.3.0: If a Gloo Wall intercepts the shot, deduct real weapon damage from the wall (shatters at 0 HP!) with ZERO player damage!
            if (glooHit) {
              const wallDmg = computeRealWeaponDamage(wpn, 'body', safeDist);
              glooWalls.triggerWallImpact(glooHit.wall, glooHit.point, wallDmg, physics);
              if (nearestEnemy.kind === 'player' || isCloseTier) {
                this.onGlooWallBlockedShot?.();
              }
              if (isCloseTier) {
                this.triggerBotMuzzleAndTracer(bot, from, glooHit.point);
              }
            } else if (!blocked) {
              const baseAcc = (isPro ? 0.58 : bot.tier === 'normal_advanced' ? 0.46 : 0.24) * diffAccMult;
              const hitChance = Math.min(0.86, baseAcc * Math.max(0.32, 1 - safeDist / 215));
              const didHit = Math.random() < hitChance;

              // V9.2.0: Visible muzzle flash + glowing orange/yellow bullet tracer for nearby bots
              if (isCloseTier) {
                const tracerEnd = didHit
                  ? to
                  : new THREE.Vector3(
                      to.x + (Math.random() - 0.5) * 3.4,
                      to.y + (Math.random() - 0.5) * 1.4,
                      to.z + (Math.random() - 0.5) * 3.4
                    );
                this.triggerBotMuzzleAndTracer(bot, from, tracerEnd);
                // Bullet whizz/crack sound when a near-miss flies within 3m of the player's head!
                if (!didHit && nearestEnemy.kind === 'player') {
                  const headPos = new THREE.Vector3(playerPos.x, playerPos.y + 1.55, playerPos.z);
                  if (this.pointToSegmentDist(headPos, from, tracerEnd) <= 3.0) {
                    this.onBulletWhizz?.();
                  }
                }
              }

              if (didHit) {
                const hsChance = isPro ? 0.24 : bot.tier === 'normal_advanced' ? 0.15 : 0.06;
                const zone: 'head' | 'body' = Math.random() < hsChance ? 'head' : 'body';
                const dmg = computeRealWeaponDamage(wpn, zone, safeDist);

                if (nearestEnemy.kind === 'player') {
                  const realBotDmg = Math.max(8, Math.round(dmg * 0.85));
                  bot.damageDealt += realBotDmg;
                  this.applyDamageToPlayer(realBotDmg, bot.name, wpn.name, bot.x, bot.z, Math.round(safeDist), zone, false);
                } else if (nearestEnemy.botRef && nearestEnemy.botRef.alive) {
                  const v = nearestEnemy.botRef;
                  v.hp = Math.max(0, v.hp - dmg);
                  v.flinchTimer = 0.12;
                  v.hitFlashTimer = 0.09;
                  bot.damageDealt += dmg;
                  // Victim snaps back & deploys defensive Smart Gloo Wall!
                  if (v.hp > 0 && v.state === 'alive' && isCloseTier && v.glooWallsLeft > 0 && v.glooCooldownSec <= 0) {
                    if (Math.random() < 0.72) {
                      v.glooWallsLeft--;
                      v.glooCooldownSec = 5.2;
                      glooWalls.deploySmartWall(v.id, v.x, v.z, Math.atan2(-(bot.x - v.x), -(bot.z - v.z)), physics, 2.8);
                    }
                  }
                  if (v.hp <= 0) {
                    if (v.state === 'alive' && this.hasStandingSquadmate(v.squadId, v.id)) {
                      v.state = 'knocked';
                      v.hp = 100;
                      v.bleedoutSec = KNOCKED_BLEEDOUT_SEC;
                      if (v.isTeammate) this.onSquadAlert?.(`⚠ Teammate Down: ${v.name}! Hold [E] to revive!`, 'warn');
                      else if (bot.isTeammate) this.onSquadAlert?.(`🎯 ${bot.name} knocked ${v.name}!`, 'good');
                    } else {
                      bot.kills++;
                      if (zone === 'head') bot.headshots++;
                      if (this.squads[bot.squadId]) this.squads[bot.squadId].tokens += zone === 'head' ? 150 : 100;
                      if (bot.isTeammate) {
                        this.addPlayerTokens(zone === 'head' ? 75 : 50, `${bot.name} assist`);
                      }
                      this.eliminateBot(v, bot.name, wpn.name, zone === 'head', false);
                    }
                    this.checkSquadWipe(v.squadId, bot.name, wpn.name, zone === 'head', false);
                  }
                }
              }
            }
          }
        }
      } else {
        // 3. No immediate threat -> Teammates hold tactical diamond formation around Player; Enemies rotate into Safe Zone / Shops!
        bot.reactionTimerSec = isPro ? 0.14 : bot.tier === 'normal_advanced' ? 0.20 : 0.32;
        if (bot.isTeammate && this.phase === 'active') {
          const slotIdx = this.bots.filter((b) => b.isTeammate).indexOf(bot);
          const formAng = (slotIdx / 3) * Math.PI * 2 + 0.5;
          const desiredX = playerPos.x + Math.cos(formAng) * 14;
          const desiredZ = playerPos.z + Math.sin(formAng) * 14;
          const followDist = Math.hypot(desiredX - bot.x, desiredZ - bot.z);
          if (followDist > 6) {
            const dx = desiredX - bot.x;
            const dz = desiredZ - bot.z;
            bot.yaw = Math.atan2(-dx, -dz);
            bot.x += (dx / followDist) * Math.min(bot.speed * 1.15, 7.6) * dt;
            bot.z += (dz / followDist) * Math.min(bot.speed * 1.15, 7.6) * dt;
          }
        } else {
          const sq = this.squads[bot.squadId];
          if (botZoneDist > this.safeZoneRadius * 0.88) {
            bot.targetPos.x = this.safeZoneCenter.x + (Math.random() - 0.5) * this.safeZoneRadius * 0.25;
            bot.targetPos.z = this.safeZoneCenter.y + (Math.random() - 0.5) * this.safeZoneRadius * 0.25;
          } else if (sq && sq.tokens >= SHOP_PRICES.revival_card && this.bots.some((m) => m.squadId === bot.squadId && m.state === 'dead')) {
            const shop = this.findNearestShop(bot.x, bot.z);
            if (shop) {
              bot.targetPos.x = shop.x;
              bot.targetPos.z = shop.z;
              if (Math.hypot(shop.x - bot.x, shop.z - bot.z) < 6) {
                sq.tokens -= SHOP_PRICES.revival_card;
                const deadMates = this.bots.filter((m) => m.squadId === bot.squadId && m.state === 'dead');
                for (const dm of deadMates) {
                  dm.x = bot.x + (Math.random() - 0.5) * 6;
                  dm.z = bot.z + (Math.random() - 0.5) * 6;
                  dm.y = physics.sampleHardFloor(dm.x, dm.z);
                  dm.state = 'alive';
                  dm.alive = true;
                  dm.hp = MATCH_MAX_HP;
                  dm.dyingTimer = 0;
                }
              }
            }
          }
          const dx = bot.targetPos.x - bot.x;
          const dz = bot.targetPos.z - bot.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 3.5) {
            bot.yaw = Math.atan2(-dx, -dz);
            bot.x += (dx / dist) * bot.speed * dt;
            bot.z += (dz / dist) * bot.speed * dt;
          }
        }
      }
    }

    // Safe Zone storm damage to Close/Medium bots
    if (outsideZone) {
      bot.hp = Math.max(0, bot.hp - zoneDps * dt);
      if (bot.hp <= 0) {
        this.eliminateBot(bot, 'Safe Zone', 'Storm', false, false);
        this.checkSquadWipe(bot.squadId, 'Safe Zone', 'Storm', false, false);
        return;
      }
    }

    bot.x = Math.max(-2350, Math.min(2350, bot.x));
    bot.z = Math.max(-2350, Math.min(2350, bot.z));
    if (isCloseTier) {
      bot.y = physics.sampleHardFloor(bot.x, bot.z);
    }
    if (bot.mesh) {
      const flinchTilt = bot.flinchTimer > 0 ? -(bot.flinchTimer / 0.12) * 0.30 : 0;
      bot.mesh.position.set(bot.x, bot.y + bot.jumpOffsetY, bot.z);
      bot.mesh.rotation.y = bot.yaw + Math.PI;
      bot.mesh.rotation.x = flinchTilt;
      bot.mesh.scale.set(1, bot.crouching ? 0.76 : 1, 1);
    }
  }

  /**
   * Tier 3 (Far 400m+, ~350 players): ZERO 3D meshes!
   * Rotates squads toward Safe Zone, applies REAL Safe Zone storm damage & storm deaths,
   * and simulates realistic staggered Battle Royale skirmishes!
   */
  private tickFarSquadsLOD(dt: number, playerPos: { x: number; z: number }, physics: PhysicsWorld): void {
    const zoneDps = this.safeZonePhase === 1 ? 1.2 : this.safeZonePhase === 2 ? 2.5 : this.safeZonePhase === 3 ? 4.5 : this.safeZonePhase === 4 ? 7.5 : 11;

    for (let s = 1; s < this.squads.length; s++) {
      const sq = this.squads[s];
      if (sq.eliminated) continue;

      const dPlayer = Math.hypot(sq.anchorX - playerPos.x, sq.anchorZ - playerPos.z);
      if (dPlayer <= 400) continue; // Handled by Close/Medium tiers

      // Move squad anchor toward Safe Zone (some squads rotate smartly, late rotators can get caught in storm!)
      const dZone = Math.hypot(sq.anchorX - this.safeZoneCenter.x, sq.anchorZ - this.safeZoneCenter.y);
      const isLateRotator = sq.squadId % 4 === 0;
      const moveSpeed = isLateRotator ? 3.2 : 5.1;
      if (dZone > this.safeZoneRadius * 0.90) {
        const dx = this.safeZoneCenter.x - sq.anchorX;
        const dz = this.safeZoneCenter.y - sq.anchorZ;
        const step = Math.min(dZone, moveSpeed * dt);
        sq.anchorX += (dx / Math.max(1, dZone)) * step;
        sq.anchorZ += (dz / Math.max(1, dZone)) * step;
      }

      // Sync far squad members & apply REAL Safe Zone storm damage to every bot outside the ring!
      const livingMembers: BotCombatant[] = [];
      for (let i = 0; i < sq.memberIds.length; i++) {
        const b = this.bots.find((x) => x.id === sq.memberIds[i]);
        if (!b || !b.alive) continue;
        b.x = sq.anchorX + Math.cos(i * 1.6) * 8;
        b.z = sq.anchorZ + Math.sin(i * 1.6) * 8;

        const memberZoneDist = Math.hypot(b.x - this.safeZoneCenter.x, b.z - this.safeZoneCenter.y);
        if (memberZoneDist > this.safeZoneRadius) {
          b.hp = Math.max(0, b.hp - zoneDps * dt);
          if (b.hp <= 0) {
            b.y = physics.sampleHardFloor(b.x, b.z);
            this.eliminateBot(b, 'Safe Zone', 'Storm', false, false);
            this.checkSquadWipe(sq.squadId, 'Safe Zone', 'Storm', false, false);
            continue;
          }
        }
        livingMembers.push(b);
      }
      if (livingMembers.length === 0) {
        sq.eliminated = true;
        continue;
      }

      // Realistic staggered skirmish pacing (average 24-50s between engagements per far squad)
      sq.nextFarSkirmishSec -= dt;
      if (sq.nextFarSkirmishSec <= 0) {
        sq.nextFarSkirmishSec = 24 + Math.random() * 28;
        const rival = this.squads.find(
          (o) => !o.eliminated && o.squadId !== sq.squadId && o.squadId !== 0 && Math.hypot(o.anchorX - sq.anchorX, o.anchorZ - sq.anchorZ) < 220
        );
        if (rival) {
          const victim = this.bots.find((b) => b.squadId === rival.squadId && b.state === 'alive');
          const shooter = livingMembers[0];
          if (victim && shooter) {
            if (Math.random() < 0.55) {
              const wpn = getWeaponById(shooter.weaponId);
              const hs = Math.random() < 0.20;
              shooter.kills++;
              if (hs) shooter.headshots++;
              shooter.damageDealt += 190;
              sq.tokens += hs ? 150 : 100;
              victim.y = physics.sampleHardFloor(victim.x, victim.z);
              this.eliminateBot(victim, shooter.name, wpn?.name ?? 'Rifle', hs, false);
              this.checkSquadWipe(rival.squadId, shooter.name, wpn?.name ?? 'Rifle', hs, false);
            }
          }
        }
      }
    }
  }

  /**
   * Trick #2: Dynamically attach our reusable pool of 48 3D Bot Rigs ONLY to the closest
   * alive/dying bots within 180m (always prioritizing your 3 teammates!).
   */
  private syncRigPool(playerPos: { x: number; y: number; z: number }): void {
    const candidates: Array<{ bot: BotCombatant; distSq: number }> = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive && b.dyingTimer <= 0) {
        b.mesh = null;
        continue;
      }
      const dx = b.x - playerPos.x;
      const dz = b.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (b.isTeammate || dSq <= 380 * 380) {
        candidates.push({ bot: b, distSq: b.isTeammate ? dSq * 0.01 : dSq });
      } else {
        b.mesh = null;
      }
    }

    candidates.sort((a, b) => a.distSq - b.distSq);
    const activeSet = candidates.slice(0, this.rigPool.length);

    // Clear old assignments
    for (const b of this.bots) b.mesh = null;
    for (const r of this.rigPool) {
      r.assignedBotId = null;
      r.group.visible = false;
    }

    this.pooledRigsActive = activeSet.length;
    for (let i = 0; i < activeSet.length; i++) {
      const { bot } = activeSet[i];
      const rig = this.rigPool[i];
      rig.assignedBotId = bot.id;
      const mat = bot.isTeammate
        ? this.allyMat
        : bot.tier === 'advanced'
        ? this.advMat
        : bot.tier === 'normal_advanced'
        ? this.normMat
        : this.noobMat;
      const activeMat = bot.hitFlashTimer > 0 ? this.hitFlashMat : mat;
      const beaconMat = bot.isTeammate ? this.allyBeaconMat : this.enemyBeaconMat;
      const distMeters = Math.sqrt(Math.max(1, (bot.x - playerPos.x) ** 2 + (bot.z - playerPos.z) ** 2));
      const beaconScale = Math.max(0.85, Math.min(3.4, distMeters / 55));
      rig.bodyMesh.material = activeMat;
      rig.legsMesh.material = activeMat;
      rig.visorMesh.material = beaconMat;
      rig.beaconMesh.material = beaconMat;
      rig.beaconMesh.scale.setScalar(beaconScale);
      rig.beaconMesh.position.y = 3.35 + beaconScale * 0.22;
      rig.beaconMesh.rotation.y += 0.08;
      rig.muzzleFlashMesh.visible = bot.muzzleFlashTimer > 0;
      rig.group.visible = true;
      rig.group.position.set(bot.x, bot.state === 'knocked' ? bot.y - 0.65 : bot.y + bot.jumpOffsetY, bot.z);
      rig.group.rotation.y = bot.yaw + Math.PI;
      rig.group.rotation.x = bot.state === 'knocked' ? 0.72 : (bot.flinchTimer > 0 ? -(bot.flinchTimer / 0.12) * 0.30 : 0);
      rig.group.rotation.z = 0;
      rig.group.scale.set(1, bot.state === 'knocked' ? 0.68 : bot.crouching ? 0.76 : 1, 1);
      bot.mesh = rig.group;
    }
  }

  private findNearestShop(x: number, z: number): MapShop | null {
    let best: MapShop | null = null;
    let bestD = Infinity;
    for (const s of this.shops) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private pushKillFeed(text: string, headshot: boolean): void {
    this.killFeed.unshift({ text, headshot, timestamp: this.elapsedMatchSec });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private checkVictory(): void {
    if (this.phase !== 'active') return;
    const aliveEnemyBots = this.bots.filter((b) => !b.isTeammate && b.alive).length;
    if (aliveEnemyBots === 0 && this.playerState !== 'dead') {
      this.phase = 'victory';
      this.eliminationSummary = {
        rank: 1,
        totalPlayers: this.activeTotalPlayers,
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
    const playerAlive = this.phase !== 'eliminated' && this.playerState !== 'dead' ? 1 : 0;
    const aliveSquadsCount = this.squads.filter((s) => !s.eliminated).length;

    const teammates: TeammateHUDInfo[] = this.bots
      .filter((b) => b.isTeammate)
      .map((b) => ({
        id: b.id,
        name: b.name,
        state: b.state,
        hp: Math.round(b.hp),
        maxHp: b.maxHp,
        bleedoutSec: Math.ceil(b.bleedoutSec),
        distanceMeters: Math.round(Math.hypot(b.x - this.lastPlayerX, b.z - this.lastPlayerZ))
      }));

    let nearbyShop: { id: string; name: string } | null = null;
    for (const s of this.shops) {
      if (Math.hypot(s.x - this.lastPlayerX, s.z - this.lastPlayerZ) < 6.5) {
        nearbyShop = { id: s.id, name: s.name };
        break;
      }
    }

    let nearbyLaunchPad: { id: string; name: string } | null = null;
    for (const p of this.launchPads) {
      if (p.cooldownSec <= 0 && Math.hypot(p.x - this.lastPlayerX, p.z - this.lastPlayerZ) < 5.5) {
        nearbyLaunchPad = { id: p.id, name: p.name };
        break;
      }
    }

    const revivable = this.bots.find(
      (b) => b.isTeammate && b.state === 'knocked' && Math.hypot(b.x - this.lastPlayerX, b.z - this.lastPlayerZ) < 4.5
    );
    const nearbyCrateCount = this.deathCrates.filter(
      (c) => !c.looted && Math.hypot(c.x - this.lastPlayerX, c.z - this.lastPlayerZ) < 4.0
    ).length;

    const revTarget = this.revivingTeammateId ? this.bots.find((b) => b.id === this.revivingTeammateId) : null;

    return {
      phase: this.phase,
      matchMode: this.matchMode,
      difficulty: this.difficulty,
      aliveCount: this.phase === 'free_roam' ? 1 : aliveBots + playerAlive,
      aliveSquadsCount: this.phase === 'free_roam' ? 1 : Math.max(1, aliveSquadsCount),
      totalPlayers: this.phase === 'free_roam' ? 1 : this.activeTotalPlayers,
      playerKills: this.playerKills,
      playerHeadshots: this.playerHeadshots,
      playerDamage: this.playerDamage,
      playerHp: Math.round(this.playerHp),
      playerMaxHp: MATCH_MAX_HP,
      playerArmor: Math.round(this.playerArmor),
      playerMaxArmor: 100,
      playerState: this.playerState,
      playerBleedoutSec: Math.ceil(this.playerBleedoutSec),
      playerTokens: this.playerTokens,
      playerGlooWalls: this.activePlayerGlooCount,
      playerGlooMax: MAX_ACTIVE_PLAYER_GLOO_WALLS,
      glooRegenRemainingSec: 0,
      planeProgress: this.planeProgress,
      altitudeMeters: Math.max(0, Math.round(this.skydivePos.y)),
      parachuteOpen: this.parachuteOpen,
      safeZoneCenterX: Math.round(this.safeZoneCenter.x),
      safeZoneCenterZ: Math.round(this.safeZoneCenter.y),
      safeZoneRadius: Math.round(this.safeZoneRadius),
      safeZonePhase: this.safeZonePhase,
      safeZoneState: this.safeZoneState,
      safeZoneTimerSec: Math.ceil(Math.max(0, this.safeZoneTimerSec)),
      playerOutsideZone:
        this.phase === 'active' &&
        Math.hypot(this.lastPlayerX - this.safeZoneCenter.x, this.lastPlayerZ - this.safeZoneCenter.y) > this.safeZoneRadius,
      zoneDamagePerSec: this.safeZonePhase === 1 ? 1.2 : this.safeZonePhase === 2 ? 2.5 : this.safeZonePhase === 3 ? 4.5 : this.safeZonePhase === 4 ? 7.5 : 11,
      inhalersLeft: this.inhalersLeft,
      medkitsLeft: this.medkitsLeft,
      playerKillStreak: this.playerKillStreak,
      teammates,
      revivingTeammateName: revTarget?.name ?? null,
      reviveProgress01: Math.min(1, this.playerReviveProgressSec / REVIVE_DURATION_SEC),
      nearbyShop,
      nearbyLaunchPad,
      nearbyRevivableName: revivable?.name ?? null,
      nearbyCrateCount,
      pooledRigsActive: this.pooledRigsActive,
      eliminationSummary: this.eliminationSummary,
      killFeed: [...this.killFeed]
    };
  }

  public getLeaderboard(limit = 20): LeaderboardEntry[] {
    const rows: Omit<LeaderboardEntry, 'rank'>[] = [
      {
        id: 'player',
        name: 'YOU (Squad 1)',
        isPlayer: true,
        tierLabel: 'PLAYER',
        alive: this.phase !== 'eliminated' && this.playerState !== 'dead',
        kills: this.playerKills,
        headshots: this.playerHeadshots,
        damageDealt: this.playerDamage,
        hp: Math.round(this.playerHp)
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        isPlayer: false,
        tierLabel: b.isTeammate ? 'ALLY' : b.tier === 'advanced' ? 'ADV' : b.tier === 'normal_advanced' ? 'NORM-ADV' : 'NOOB',
        alive: b.alive,
        kills: b.kills,
        headshots: b.headshots,
        damageDealt: b.damageDealt,
        hp: Math.round(b.hp)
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
      totalPlayers: this.activeTotalPlayers,
      killerName,
      killerWeapon,
      distanceMeters,
      isStorm,
      kills: this.playerKills,
      headshots: this.playerHeadshots,
      damageDealt: this.playerDamage
    };
  }

  private triggerBotMuzzleAndTracer(bot: BotCombatant, from: THREE.Vector3, to: THREE.Vector3): void {
    bot.muzzleFlashTimer = 0.065;
    // Brief 3D orange muzzle light from reusable pool
    const slot = this.botMuzzleLights.find((l) => l.timer <= 0) ?? this.botMuzzleLights[0];
    if (slot) {
      slot.light.position.copy(from);
      slot.light.intensity = 4.2;
      slot.timer = 0.06;
    }
    // Glowing orange/yellow bullet tracer beam
    const len = Math.max(0.5, from.distanceTo(to));
    const beam = new THREE.Mesh(this.botTracerGeo, this.botTracerMat);
    beam.scale.set(1, 1, Math.min(len, 42));
    beam.position.lerpVectors(from, to, 0.5);
    beam.lookAt(to);
    this.group.add(beam);
    this.botTracers.push({ mesh: beam, age: 0, maxAge: 0.095 });
    if (this.botTracers.length > 40) {
      const oldest = this.botTracers.shift();
      if (oldest) this.group.remove(oldest.mesh);
    }
  }

  private pointToSegmentDist(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const lenSq = abx * abx + aby * aby + abz * abz;
    if (lenSq < 1e-6) return p.distanceTo(a);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq));
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const cz = a.z + abz * t;
    return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
  }

  private updateDeathFX(dt: number, playerPos: { x: number; y: number; z: number }): void {
    // V9.2.0: Sync per-frame bot muzzle flash stars, hit-flash material swaps & muzzle lights
    for (let i = 0; i < this.rigPool.length; i++) {
      const rig = this.rigPool[i];
      if (!rig.assignedBotId) continue;
      const bot = this.bots.find((b) => b.id === rig.assignedBotId);
      if (!bot) continue;
      rig.muzzleFlashMesh.visible = bot.muzzleFlashTimer > 0;
      if (bot.muzzleFlashTimer > 0) {
        rig.muzzleFlashMesh.rotation.z += dt * 28;
      }
      const baseMat = bot.isTeammate
        ? this.allyMat
        : bot.tier === 'advanced'
        ? this.advMat
        : bot.tier === 'normal_advanced'
        ? this.normMat
        : this.noobMat;
      const desiredMat = bot.hitFlashTimer > 0 ? this.hitFlashMat : baseMat;
      if (rig.bodyMesh.material !== desiredMat) {
        rig.bodyMesh.material = desiredMat;
        rig.legsMesh.material = desiredMat;
      }
    }
    for (let i = 0; i < this.botMuzzleLights.length; i++) {
      const ml = this.botMuzzleLights[i];
      if (ml.timer > 0) {
        ml.timer = Math.max(0, ml.timer - dt);
        ml.light.intensity = (ml.timer / 0.06) * 4.2;
      }
    }
    for (let i = this.botTracers.length - 1; i >= 0; i--) {
      const tr = this.botTracers[i];
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        this.group.remove(tr.mesh);
        this.botTracers.splice(i, 1);
      }
    }
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive && b.dyingTimer > 0) {
        b.dyingTimer = Math.max(0, b.dyingTimer - dt);
        if (b.mesh) {
          const progress = Math.min(1, (1.5 - b.dyingTimer) / 0.45);
          b.mesh.rotation.z = b.deathDir * progress * (Math.PI * 0.48);
          b.mesh.position.y = b.y + 0.15 * (1 - progress);
          if (b.dyingTimer <= 0) {
            b.mesh.visible = false;
            b.mesh.rotation.z = 0;
            b.mesh = null;
          }
        }
      }
    }

    for (let i = 0; i < this.deathCrates.length; i++) {
      const c = this.deathCrates[i];
      if (c.looted) continue;
      c.age += dt;
      c.mesh.rotation.y += dt * 0.9;
      c.mesh.position.y = c.y + 0.26 + Math.sin(c.age * 3.5) * 0.05;
      c.mesh.visible = Math.hypot(c.x - playerPos.x, c.z - playerPos.z) < 220;
    }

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

  private clearMatchEntities(): void {
    this.bots.length = 0;
    this.squads.length = 0;
    for (const r of this.rigPool) {
      r.assignedBotId = null;
      r.group.visible = false;
    }
    for (const s of this.shops) this.group.remove(s.mesh);
    this.shops.length = 0;
    for (const p of this.launchPads) this.group.remove(p.mesh);
    this.launchPads.length = 0;
    for (const t of this.tokenStacks) this.group.remove(t.mesh);
    this.tokenStacks.length = 0;
    for (const c of this.deathCrates) this.group.remove(c.mesh);
    this.deathCrates.length = 0;
    for (const p of this.deathPuffs) this.group.remove(p.mesh);
    this.deathPuffs.length = 0;
    for (const tr of this.botTracers) this.group.remove(tr.mesh);
    this.botTracers.length = 0;
  }

  public dispose(): void {
    this.clearMatchEntities();
    for (const r of this.rigPool) this.group.remove(r.group);
    this.rigPool.length = 0;
    this.headGeo.dispose();
    this.torsoGeo.dispose();
    this.legsGeo.dispose();
    this.gunGeo.dispose();
    this.headMat.dispose();
    this.allyMat.dispose();
    this.advMat.dispose();
    this.normMat.dispose();
    this.noobMat.dispose();
    this.gunMat.dispose();
    this.visorGeo.dispose();
    this.beaconGeo.dispose();
    this.enemyBeaconMat.dispose();
    this.allyBeaconMat.dispose();
    this.safeZoneWallMesh.geometry.dispose();
    (this.safeZoneWallMesh.material as THREE.Material).dispose();
    this.crateGeo.dispose();
    this.crateMat.dispose();
    this.deathPuffGeo.dispose();
    this.deathPuffMat.dispose();
    this.tokenGeo.dispose();
    this.tokenMat.dispose();
    this.hitFlashMat.dispose();
    this.botMuzzleGeo.dispose();
    this.botMuzzleMat.dispose();
    this.botTracerGeo.dispose();
    this.botTracerMat.dispose();
  }
}
