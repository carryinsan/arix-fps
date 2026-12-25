import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BOT_MESH_POOL_SIZE,
  BattleRoyaleMatchSystem,
  KNOCKED_BLEEDOUT_SEC,
  REVIVE_DURATION_SEC,
  SHOP_PRICES,
  SQUAD_SIZE,
  TOTAL_PLAYERS,
  TOTAL_SQUADS
} from '../combat/BattleRoyaleMatchSystem';
import { GlooWallSystem } from '../combat/GlooWallSystem';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';

describe('VEYRA V9.0 — 400-Player Squad Battle Royale, 3-Tier LOD, 48-Rig Pool, Revive, Tokens, Shops & Launch Pads', () => {
  it('enforces strictly 400 players (100 squads of 4) with a 48-rig GPU pool and realistic Far-LOD pacing', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 9001);
    const bots = match.getBots();
    expect(TOTAL_SQUADS).toBe(100);
    expect(SQUAD_SIZE).toBe(4);
    expect(TOTAL_PLAYERS).toBe(400);
    expect(bots.length).toBe(399);
    expect(bots.filter((b) => b.isTeammate).length).toBe(3);
    expect(bots.filter((b) => !b.isTeammate).length).toBe(396);
    expect(match.getRigPoolSize()).toBe(BOT_MESH_POOL_SIZE);
    expect(match.getShops().length).toBe(12);
    expect(match.getLaunchPads().length).toBe(16);

    // Drop & land
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    // Run 15 seconds of live 400P simulation -> verify GPU pool never exceeds 48 and pacing is realistic (not wiping squads every 10s!)
    for (let i = 0; i < 15; i++) {
      match.update(1.0, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    const hud = match.getHUDState();
    expect(hud.pooledRigsActive).toBeLessThanOrEqual(48);
    expect(hud.aliveSquadsCount).toBeGreaterThan(80); // Realistic gradual pacing, NOT instant squad wipes

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('implements Knockdown (60s bleed-out), Squad Wipe, and Hold-[E] 5.0s Teammate Revive', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 9002);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    // 1. Knocking an enemy with living squadmates puts them into 'knocked' state with 60s bleed-out
    const sq1 = match.getBots().filter((b) => b.squadId === 1);
    expect(sq1.length).toBe(4);
    sq1[0].hp = 10;
    const hit = match.applyPlayerDamageToBot(sq1[0].id, 'ar_viper', 'body', 20, physics, glooWalls);
    expect(hit.applied).toBe(true);
    expect(hit.killed).toBe(false);
    expect(sq1[0].state).toBe('knocked');
    expect(sq1[0].bleedoutSec).toBe(KNOCKED_BLEEDOUT_SEC);

    // 2. Knocking the last standing member of Squad 1 triggers an instant Squad Wipe (all 4 dead!)
    sq1[1].state = 'knocked';
    sq1[2].state = 'knocked';
    sq1[3].hp = 10;
    const wipeHit = match.applyPlayerDamageToBot(sq1[3].id, 'ar_viper', 'head', 20, physics, glooWalls);
    expect(wipeHit.killed).toBe(true);
    expect(sq1.every((m) => m.state === 'dead' && !m.alive)).toBe(true);
    // Headshot kill awards +150 Tokens!
    expect(match.getPlayerTokens()).toBeGreaterThanOrEqual(150);

    // 3. Player holds [E] for 5.0s near a knocked teammate -> revives them to standing 'alive' state!
    const mate = match.getBots().find((b) => b.isTeammate)!;
    mate.state = 'knocked';
    mate.alive = true;
    mate.hp = 60;
    mate.bleedoutSec = 55;
    mate.x = 2;
    mate.z = 2;

    const steps = Math.ceil((REVIVE_DURATION_SEC + 0.4) / 0.25);
    for (let i = 0; i < steps; i++) {
      match.update(0.25, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls, true);
    }
    expect(mate.state).toBe('alive');
    expect(mate.hp).toBeGreaterThanOrEqual(50);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('supports Glowing Map Shop purchases (Revival Card 500 spawns dead teammates at living squadmates position) and Launch Pad fast rotation', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 9003);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    // Move player to (220, -140) and mark 1 teammate dead
    match.update(0.05, { x: 220, y: 100, z: -140 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    const deadMate = match.getBots().find((b) => b.isTeammate)!;
    deadMate.state = 'dead';
    deadMate.alive = false;
    deadMate.hp = 0;
    deadMate.x = -1800;
    deadMate.z = 1800;

    // Award 1250 tokens -> test Revival Card (500), Lv3 Vest (400), Gloo Pack (200), Medkit (150)
    const startTokens = match.getPlayerTokens();
    match.addPlayerTokens(1250);
    const revRes = match.buyShopItem('revival_card', physics);
    expect(revRes.ok).toBe(true);
    expect(deadMate.state).toBe('alive');
    expect(deadMate.alive).toBe(true);
    // Respawned right next to the living player/squadmates at (220, -140)!
    expect(Math.hypot(deadMate.x - 220, deadMate.z - -140)).toBeLessThan(15);
    expect(match.getPlayerTokens()).toBe(startTokens + 1250 - SHOP_PRICES.revival_card);

    const vestRes = match.buyShopItem('lv3_vest', physics);
    expect(vestRes.ok).toBe(true);
    expect(match.getHUDState().playerArmor).toBe(100);

    const glooRes = match.buyShopItem('gloo_pack', physics);
    expect(glooRes.ok).toBe(true);

    const medRes = match.buyShopItem('medkit', physics);
    expect(medRes.ok).toBe(true);
    expect(match.getPlayerTokens()).toBe(startTokens);

    // Test Launch Pad fast rotation across the 5 km map
    const pad = match.getLaunchPads()[0];
    const launched = match.triggerLaunchPad(pad.id, 0);
    expect(launched).toBe(true);
    expect(match.getPhase()).toBe('skydiving');

    let landedFromPad = false;
    let landingX = pad.x;
    let landingZ = pad.z;
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: pad.x, y: pad.y, z: pad.z }, { forward: 1, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) {
        landedFromPad = true;
        landingX = step.landedPos.x;
        landingZ = step.landedPos.z;
        break;
      }
    }
    expect(landedFromPad).toBe(true);
    expect(Math.hypot(landingX - pad.x, landingZ - pad.z)).toBeGreaterThan(180);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('enforces slow Safe Zone shrink for 60s then 60s full hold, lower storm DPS, and real Safe Zone deaths for Far-LOD bots', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 9101);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    const startHud = match.getHUDState();
    expect(startHud.safeZoneState).toBe('advancing');
    expect(startHud.zoneDamagePerSec).toBeLessThanOrEqual(1.5);
    const r0 = startHud.safeZoneRadius;

    // Advance 61s -> zone shrinks slowly (~4.2 m/s), then switches to 'holding' for 60s!
    for (let i = 0; i < 61; i++) {
      match.update(1.0, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    const holdStartHud = match.getHUDState();
    expect(holdStartHud.safeZoneState).toBe('holding');
    expect(holdStartHud.safeZoneRadius).toBeLessThan(r0);
    expect(r0 - holdStartHud.safeZoneRadius).toBeLessThan(300); // Slow shrink (<= 5 m/s)

    // Hold for 50s -> radius MUST remain completely stopped!
    const rHold = holdStartHud.safeZoneRadius;
    for (let i = 0; i < 50; i++) {
      match.update(1.0, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    expect(match.getHUDState().safeZoneState).toBe('holding');
    expect(match.getHUDState().safeZoneRadius).toBe(rHold);

    // Find any real Far-LOD enemy bot outside the Safe Zone (> 400m from player, outside zone radius), set low HP -> MUST die to Safe Zone Storm!
    const zcx = holdStartHud.safeZoneCenterX;
    const zcz = holdStartHud.safeZoneCenterZ;
    const outsideFarBot = match.getBots().find(
      (b) => !b.isTeammate && b.alive && Math.hypot(b.x, b.z) > 450 && Math.hypot(b.x - zcx, b.z - zcz) > rHold + 40
    )!;
    expect(outsideFarBot).toBeDefined();
    outsideFarBot.hp = 4;
    for (let i = 0; i < 15; i++) {
      match.update(1.0, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    }
    expect(outsideFarBot.alive).toBe(false);
    expect(outsideFarBot.state).toBe('dead');

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('V9.2.0: blocks ALL enemy bot shots (Close & Medium LOD) behind a deployed Gloo Wall with ZERO damage, wall flash/cracks, and hit-flinch/3D damage numbers', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 9201);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    const px = 0;
    const pz = 0;
    const py = physics.sampleHardFloor(px, pz);

    // Deploy a Smart Gloo Wall directly in front of the player facing North (-Z, yaw = 0)
    const wall = glooWalls.deploySmartWall('player', px, pz, 0, physics, 3.0);
    expect(glooWalls.getWalls().length).toBe(1);

    // Oriented segment test: bullet from (0, py+1.5, -25) to player (0, py+1.15, 0) MUST hit the Gloo Wall!
    const segHit = glooWalls.hitTestSegment(
      new THREE.Vector3(0, py + 1.5, -25),
      new THREE.Vector3(0, py + 1.15, 0)
    );
    expect(segHit).not.toBeNull();
    expect(segHit!.wall.id).toBe(wall.id);

    // Place a Close enemy bot at (0, -25) AND a Medium-LOD enemy bot at (0, -210) directly behind the Gloo Wall
    let blockedCount = 0;
    match.onGlooWallBlockedShot = () => { blockedCount++; };

    const enemies = match.getBots().filter((b) => !b.isTeammate && b.alive);
    const closeBot = enemies[0];
    const medBot = enemies[1];
    closeBot.x = 0;
    closeBot.z = -25;
    closeBot.y = physics.sampleHardFloor(0, -25);
    closeBot.reactionTimerSec = 0;
    closeBot.fireCooldownSec = 0;

    medBot.x = 0;
    medBot.z = -210;
    medBot.y = physics.sampleHardFloor(0, -210);
    medBot.reactionTimerSec = 0;
    medBot.fireCooldownSec = 0;

    // Move all other enemy bots far away so only closeBot & medBot engage through the Gloo Wall
    for (let i = 2; i < enemies.length; i++) {
      enemies[i].x = 1800;
      enemies[i].z = 1800;
    }

    const hpBefore = match.getPlayerHp();
    for (let i = 0; i < 12; i++) {
      // Keep bots lined up behind the Gloo Wall while they fire multiple bursts
      closeBot.x = 0;
      closeBot.z = -25;
      medBot.x = 0;
      medBot.z = -210;
      match.update(0.16, { x: px, y: py, z: pz }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      glooWalls.update(0.16);
    }

    // ZERO damage leaked through the Gloo Wall, and wall registered blocked impacts & cracks!
    expect(match.getPlayerHp()).toBe(hpBefore);
    expect(blockedCount).toBeGreaterThan(0);
    expect(wall.crackCount).toBeGreaterThan(0);

    // Test enemy hit-flinch, hit-flash & 3D floating damage number callback
    const dmgNumbers: Array<{ damage: number; headshot: boolean }> = [];
    match.onWorldDamageNumber = (ev) => dmgNumbers.push({ damage: ev.damage, headshot: ev.headshot });
    const res = match.applyPlayerDamageToBot(closeBot.id, 'ar_viper', 'head', 25, physics, glooWalls, {
      x: closeBot.x,
      y: closeBot.y + 2.1,
      z: closeBot.z
    });
    expect(res.applied).toBe(true);
    expect(closeBot.flinchTimer).toBeGreaterThan(0);
    expect(closeBot.hitFlashTimer).toBeGreaterThan(0);
    expect(dmgNumbers.length).toBe(1);
    expect(dmgNumbers[0].headshot).toBe(true);
    expect(dmgNumbers[0].damage).toBe(res.damage);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });
});
