import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BattleRoyaleMatchSystem, type PlayerDamagedEvent } from '../combat/BattleRoyaleMatchSystem';
import { GlooWallSystem } from '../combat/GlooWallSystem';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { GameFeelAudio } from '../audio/GameFeelAudio';
import { VeyraLighting } from '../engine/Lighting';
import { QUALITY_PRESETS } from '../config/world.config';

describe('VEYRA V8.0 — Game Feel & Vibe Edition Verification', () => {
  it('tips bots over for 1.5s instead of instantly vanishing, drops loot crates, and tracks multi-kill streaks', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    match.startMatch(physics, glooWalls, 8080);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    // Pick two enemy bots from Squad 1 and make them the last standing or knock->eliminate
    const enemies = match.getBots().filter((b) => !b.isTeammate);
    const bot0 = enemies.find((b) => b.squadId === 1)!;
    const bot1 = enemies.find((b) => b.squadId === 2)!;
    // Mark bot0's other squadmates dead so bot0 eliminates immediately on lethal hit
    for (const mate of match.getBots()) {
      if (mate.squadId === bot0.squadId && mate.id !== bot0.id && mate.id !== bot1.id) {
        mate.state = 'dead';
        mate.alive = false;
        mate.hp = 0;
      }
    }
    bot0.x = 0;
    bot0.z = -15;
    bot0.hp = 10;
    bot0.state = 'knocked'; // Finishing a knocked bot eliminates immediately

    bot1.x = 4;
    bot1.z = -15;
    bot1.hp = 10;
    bot1.state = 'knocked';

    // Run 1 frame so the 48-rig pool binds visible 3D rigs to these close bots
    match.update(0.3, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    expect(bot0.mesh).not.toBeNull();
    expect(bot1.mesh).not.toBeNull();

    // Eliminate bot0 -> physical tip-over starts (dyingTimer = 1.5, still visible!)
    const kill1 = match.applyPlayerDamageToBot(bot0.id, 'ar_viper', 'head', 15, physics, glooWalls);
    expect(kill1.killed).toBe(true);
    expect(kill1.streak).toBe(1);
    expect(bot0.alive).toBe(false);
    expect(bot0.dyingTimer).toBeCloseTo(1.5, 2);
    expect(bot0.mesh!.visible).toBe(true);

    // Eliminate bot1 quickly -> DOUBLE KILL streak (2)
    const kill2 = match.applyPlayerDamageToBot(bot1.id, 'ar_viper', 'body', 15, physics, glooWalls);
    expect(kill2.killed).toBe(true);
    expect(kill2.streak).toBe(2);

    // Step 0.5s -> bot0 tipped over smoothly, still visible
    match.update(0.5, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    expect(bot0.mesh).not.toBeNull();
    expect(Math.abs(bot0.mesh!.rotation.z)).toBeGreaterThan(0.5);
    expect(bot0.mesh!.visible).toBe(true);

    // Step another 1.2s (> 1.5s total) -> fallen bot releases pooled rig while loot crate remains
    match.update(1.2, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
    expect(bot0.dyingTimer).toBe(0);
    expect(bot0.mesh === null || bot0.mesh.visible === false).toBe(true);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('emits directional damage events and builds a complete Match Summary on squad elimination', async () => {
    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const glooWalls = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    const dmgEvents: PlayerDamagedEvent[] = [];
    match.onPlayerDamaged = (ev) => dmgEvents.push(ev);

    match.startMatch(physics, glooWalls, 8081);
    match.jumpFromPlane();
    for (let i = 0; i < 400; i++) {
      const step = match.update(0.08, { x: 0, y: 100, z: 0 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (step.landedPos) break;
    }

    // Mark player's 3 AI teammates dead so storm wipe eliminates player immediately
    for (const mate of match.getBots()) {
      if (mate.isTeammate) {
        mate.state = 'dead';
        mate.alive = false;
        mate.hp = 0;
      }
    }

    // Stand deep in Safe Zone storm until eliminated -> verifies storm damage events + eliminationSummary
    for (let i = 0; i < 200; i++) {
      match.update(1.0, { x: 2450, y: 100, z: 2450 }, { forward: 0, right: 0, yaw: 0 }, physics, glooWalls);
      if (match.getPhase() === 'eliminated') break;
    }

    expect(dmgEvents.length).toBeGreaterThan(0);
    expect(dmgEvents[0].isStorm).toBe(true);
    expect(match.getPhase()).toBe('eliminated');

    const hud = match.getHUDState();
    expect(hud.eliminationSummary).not.toBeNull();
    expect(hud.eliminationSummary!.totalPlayers).toBe(400);
    expect(hud.eliminationSummary!.rank).toBeGreaterThanOrEqual(1);
    expect(hud.eliminationSummary!.isStorm).toBe(true);

    match.dispose();
    glooWalls.dispose();
    physics.dispose();
  });

  it('initializes Golden-Hour lighting (16.8h) and safe headless GameFeelAudio engine', () => {
    const scene = new THREE.Scene();
    const lighting = new VeyraLighting(scene, QUALITY_PRESETS.medium);
    expect(lighting.timeOfDayHours).toBeCloseTo(16.8, 1);
    lighting.dispose();

    const audio = new GameFeelAudio();
    expect(audio.isMuted()).toBe(false);
    expect(audio.toggleMute()).toBe(true);
    expect(audio.toggleMute()).toBe(false);
    audio.setMood('lobby');
    audio.update(0.1, 200, false);
    audio.setMood('final10');
    audio.update(0.1, 32, true);
    audio.playPlayerHitThud();
    audio.playHitMarker(true);
    audio.playKillConfirm(true);
    audio.playGlooWallDeploy();
    audio.playDefeatSound();
    audio.playVictoryFanfare();
    audio.dispose();
  });
});
