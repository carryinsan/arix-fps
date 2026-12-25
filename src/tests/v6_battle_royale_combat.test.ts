import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WEAPON_CATALOG } from '../arsenal/weapons/catalog';
import {
  BallisticPhysicsEngine,
  DEFAULT_CATEGORY_SCOPE_ZOOM,
  computeRealWeaponDamage
} from '../arsenal/weapons/BallisticPhysicsEngine';
import {
  BOT_TIER_COUNTS,
  BattleRoyaleMatchSystem,
  MATCH_MAX_HP,
  TOTAL_PLAYERS,
  TOTAL_SQUADS
} from '../combat/BattleRoyaleMatchSystem';
import { GlooWallSystem } from '../combat/GlooWallSystem';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VegetationSystem } from '../world/vegetation/VegetationSystem';
import { QUALITY_PRESETS } from '../config/world.config';
import { generateWorldLootSpawns } from '../world/loot/LootSystem';

describe('VEYRA Core Battle Royale — 400P Squads, Safe Zone, Smart [Q] Heal, Smart Gloo Walls & Opaque Cover', () => {
  it('guarantees strict Headshot > Bodyshot damage across all 40 weapons at all distances and correct default scopes', () => {
    expect(DEFAULT_CATEGORY_SCOPE_ZOOM.Sniper).toBe(8);
    expect(DEFAULT_CATEGORY_SCOPE_ZOOM.DMR).toBe(4);
    expect(DEFAULT_CATEGORY_SCOPE_ZOOM.AR).toBe(2);
    expect(DEFAULT_CATEGORY_SCOPE_ZOOM.SMG).toBe(1);

    for (const w of WEAPON_CATALOG) {
      for (const dist of [10, 45, 120, 250]) {
        const body = computeRealWeaponDamage(w, 'body', dist);
        const head = computeRealWeaponDamage(w, 'head', dist);
        expect(body, `${w.id}@${dist}m body`).toBeGreaterThanOrEqual(8);
        expect(head, `${w.id}@${dist}m head > body`).toBeGreaterThan(body);
        expect(head - body, `${w.id}@${dist}m headshot bonus`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('spawns exact 399 offline bots (100 Squads = 400 total), 200 HP, Drop Plane, Skydiving & Leaderboard', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 1337);
    const bots = match.getBots();
    expect(bots.length).toBe(TOTAL_PLAYERS - 1);
    expect(bots.filter((b) => b.tier === 'advanced').length).toBe(BOT_TIER_COUNTS.advanced);
    expect(bots.filter((b) => b.tier === 'normal_advanced').length).toBe(BOT_TIER_COUNTS.normal_advanced);
    expect(bots.filter((b) => b.tier === 'noob').length).toBe(BOT_TIER_COUNTS.noob);

    const hud = match.getHUDState();
    expect(hud.totalPlayers).toBe(400);
    expect(hud.aliveCount).toBe(400);
    expect(hud.aliveSquadsCount).toBe(TOTAL_SQUADS);
    expect(hud.playerHp).toBe(MATCH_MAX_HP);
    expect(hud.playerMaxHp).toBe(200);
    expect(hud.phase).toBe('plane_drop');
    expect(bots.every((b) => b.hp === 200 && b.maxHp === 200)).toBe(true);

    // Jump from plane -> skydiving -> land on ground -> active
    expect(match.jumpFromPlane()).toBe(true);
    expect(match.getPhase()).toBe('skydiving');

    let landed = false;
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 1, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
    expect(match.getPhase()).toBe('active');

    const lb = match.getLeaderboard(20);
    expect(lb.length).toBeGreaterThan(10);
    expect(lb.some((e) => e.isPlayer)).toBe(true);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('applies damage ONLY to enemy bots (zero to objects), blocks shots behind Smart Gloo Walls, and locks Auto-Lock strictly to body', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();
    const ballistics = new BallisticPhysicsEngine();

    match.startMatch(physics, glooWalls, 2026);
    const floorY = Math.max(physics.sampleHardFloor(0, 0), physics.sampleHardFloor(0, -3.2), physics.sampleHardFloor(0, -14));

    // Move teammates out of the line of fire and place an enemy bot directly in front
    for (const mate of match.getBots().filter((b) => b.isTeammate)) {
      mate.x = 120;
      mate.z = 120;
    }
    const targetBot = match.getBots().find((b) => !b.isTeammate)!;
    targetBot.x = 0;
    targetBot.y = floorY;
    targetBot.z = -14;
    targetBot.hp = 200;
    targetBot.glooWallsLeft = 0;

    // 1. Auto-Lock targets ENEMY BODY, NEVER head
    const lock = match.findAutoLockBodyTarget(
      new THREE.Vector3(0, floorY + 1.5, 0),
      new THREE.Vector3(0, 0, -1),
      physics
    );
    expect(lock).not.toBeNull();
    expect(lock!.bot.id).toBe(targetBot.id);
    expect(lock!.bodyWorldPos.y).toBeCloseTo(floorY + 1.25, 1);

    // 2. Deploy Smart Gloo Wall exact in front of player (at z = -3.2) -> blocks bullets with ZERO damage
    const wall = glooWalls.deploySmartWall('player', 0, 0, 0, physics, 3.2);
    expect(Math.hypot(wall.x - 0, wall.z - -3.2)).toBeLessThan(0.1);

    ballistics.setActiveWeapon('ar_viper');
    ballistics.update(0.2, physics);
    ballistics.fire(new THREE.Vector3(0, wall.y + 1.25, 0), new THREE.Vector3(0, 0, -1), true);
    let wallImpacts = 0;
    for (let i = 0; i < 15; i++) {
      const imps = ballistics.update(0.016, physics, match.getBots(), (id, wId, zone, d) =>
        match.applyPlayerDamageToBot(id, wId, zone, d, physics, glooWalls)
      );
      for (const imp of imps) {
        if (imp.surface === 'structure') {
          wallImpacts++;
          expect(imp.impactDamage).toBe(0);
        }
      }
    }
    expect(wallImpacts).toBeGreaterThan(0);
    expect(targetBot.hp).toBe(200);

    // 3. Remove Gloo Wall and fire directly at enemy bot BODY vs HEAD -> real damage applied, head > body!
    glooWalls.clearAll(physics);
    ballistics.update(0.25, physics);
    ballistics.fire(new THREE.Vector3(0, floorY + 0.9, 0), new THREE.Vector3(0, 0, -1), true);
    let bodyDmg = 0;
    for (let i = 0; i < 15; i++) {
      const imps = ballistics.update(0.016, physics, match.getBots(), (id, wId, zone, d) =>
        match.applyPlayerDamageToBot(id, wId, zone, d, physics, glooWalls)
      );
      for (const imp of imps) {
        if (imp.surface === 'bot_body') bodyDmg = imp.impactDamage;
      }
    }
    expect(bodyDmg).toBeGreaterThan(0);
    expect(targetBot.hp).toBe(200 - bodyDmg);

    // Fire at bot HEAD
    targetBot.hp = 200;
    targetBot.glooWallsLeft = 0;
    ballistics.update(0.25, physics);
    ballistics.fire(new THREE.Vector3(0, floorY + 2.08, 0), new THREE.Vector3(0, 0, -1), true);
    let headDmg = 0;
    for (let i = 0; i < 15; i++) {
      const imps = ballistics.update(0.016, physics, match.getBots(), (id, wId, zone, d) =>
        match.applyPlayerDamageToBot(id, wId, zone, d, physics, glooWalls)
      );
      for (const imp of imps) {
        if (imp.surface === 'bot_head') headDmg = imp.impactDamage;
      }
    }
    expect(headDmg).toBeGreaterThan(bodyDmg);
    expect(targetBot.hp).toBe(200 - headDmg);

    ballistics.dispose();
    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('builds opaque solid rock/tree colliders and disperses ground-level loot & Gloo Walls across the map', () => {
    const heightmap = new VeyraHeightmap();
    const veg = new VegetationSystem(heightmap, QUALITY_PRESETS.medium);
    expect(veg.getAllObstacleColliders().length).toBeGreaterThan(200);
    veg.dispose();

    const spawns = generateWorldLootSpawns(heightmap);
    const outdoorGround = spawns.filter((s) => s.buildingId === null);
    const glooPickups = spawns.filter((s) => s.kind === 'gloo_wall');
    expect(outdoorGround.length).toBeGreaterThan(150);
    expect(glooPickups.length).toBeGreaterThan(25);
  });

  it('regenerates Gloo Walls 1/min, deals Safe Zone constant damage outside the blue ring, and supports Smart [Q] Heal (Inhaler moving / Medkit stopped)', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 777);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }
    expect(match.getPhase()).toBe('active');

    // 1. Gloo wall regen 1/min
    expect(match.consumePlayerGlooWall()).toBe(true);
    expect(match.consumePlayerGlooWall()).toBe(true);
    expect(match.getHUDState().playerGlooWalls).toBe(3);

    // 2. Stand far outside the Safe Zone (x = 2400, z = 2400) -> takes constant storm damage
    const hpBeforeStorm = match.getHUDState().playerHp;
    for (let i = 0; i < 10; i++) {
      match.update(1.0, { x: 2400, y: 100, z: 2400 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    const hudAfterStorm = match.getHUDState();
    expect(hudAfterStorm.playerOutsideZone).toBe(true);
    expect(hudAfterStorm.playerHp).toBeLessThan(hpBeforeStorm);

    // 3. Smart [Q] Heal: while moving -> uses Inhaler (+35 HP)
    const hpBeforeInhaler = hudAfterStorm.playerHp;
    const movingHeal = match.useSmartHeal(true);
    expect(movingHeal.item).toBe('inhaler');
    expect(movingHeal.healed).toBeGreaterThan(0);
    expect(match.getHUDState().playerHp).toBeGreaterThan(hpBeforeInhaler);

    // Take more storm damage so we can test Medkit while stopped (+90 HP)
    for (let i = 0; i < 20; i++) {
      match.update(1.0, { x: 2400, y: 100, z: 2400 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    const hpBeforeMedkit = match.getHUDState().playerHp;
    const stoppedHeal = match.useSmartHeal(false);
    expect(stoppedHeal.item).toBe('medkit');
    expect(stoppedHeal.healed).toBeGreaterThan(0);
    expect(match.getHUDState().playerHp).toBeGreaterThan(hpBeforeMedkit);

    // Finish 60s total for Gloo Wall +1 regen
    for (let i = 0; i < 35; i++) {
      match.update(1.0, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    expect(match.getHUDState().playerGlooWalls).toBe(4);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });
});
