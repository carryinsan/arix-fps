import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { POI_DATA } from '../world/locations/poi.data';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import {
  GlooWallSystem,
  GLOO_WALL_MAX_HP,
  MAX_ACTIVE_PLAYER_GLOO_WALLS
} from '../combat/GlooWallSystem';
import { BattleRoyaleMatchSystem } from '../combat/BattleRoyaleMatchSystem';

describe('VEYRA V9.3.0 — Ground-Level POIs, Unlimited Max-4 FIFO Destructible Gloo Walls, 1v100 / 4v400 Modes & Difficulties', () => {
  it('places ALL 20 POIs cleanly ON natural ground (never sunk into underground pits)', () => {
    const heightmap = new VeyraHeightmap(202607);
    for (const poi of POI_DATA) {
      const actualY = heightmap.getHeight(poi.x, poi.z);
      const naturalY = Math.max(4.5, heightmap.computeNaturalHeight(poi.x, poi.z));
      // POI plateau elevation must match natural ground level (never carved 50-100m below ground!)
      expect(Math.abs(actualY - naturalY), `${poi.id} must sit at natural ground height`).toBeLessThan(0.05);
      // Every point inside the building zone (within flattenRadius) must be flat and level with actualY
      const edgeY = heightmap.getHeight(poi.x + poi.flattenRadius * 0.85, poi.z);
      expect(Math.abs(edgeY - actualY), `${poi.id} inner plateau must stay level`).toBeLessThan(0.1);
    }
  });

  it('supports unlimited player Gloo Walls with strict FIFO max-4 active cap (5th removes 1st) and shatters under sustained gunfire', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const gloo = new GlooWallSystem();

    // Deploy 5 player Gloo Walls -> 1st wall disappears, walls 2..5 remain (strictly 4 active!)
    const w1 = gloo.deploySmartWall('player', 0, 0, 0, physics, 3.0);
    const w2 = gloo.deploySmartWall('player', 10, 0, 0, physics, 3.0);
    const w3 = gloo.deploySmartWall('player', 20, 0, 0, physics, 3.0);
    const w4 = gloo.deploySmartWall('player', 30, 0, 0, physics, 3.0);
    expect(gloo.getActiveCountForOwner('player')).toBe(MAX_ACTIVE_PLAYER_GLOO_WALLS);
    expect(gloo.getWalls().map((w) => w.id)).toEqual([w1.id, w2.id, w3.id, w4.id]);

    const w5 = gloo.deploySmartWall('player', 40, 0, 0, physics, 3.0);
    expect(gloo.getActiveCountForOwner('player')).toBe(MAX_ACTIVE_PLAYER_GLOO_WALLS);
    expect(gloo.getWalls().map((w) => w.id)).toEqual([w2.id, w3.id, w4.id, w5.id]);

    // Sustained gunfire damages & shatters w5 completely (450 HP -> 10 hits of 50 dmg breaks it!)
    let brokenEvent = false;
    gloo.onWallBroken = () => {
      brokenEvent = true;
    };
    const hitPt = new THREE.Vector3(w5.x, w5.y + 1.4, w5.z);
    expect(w5.hp).toBe(GLOO_WALL_MAX_HP);
    for (let i = 0; i < 8; i++) {
      const res = gloo.triggerWallImpact(w5, hitPt, 50, physics);
      expect(res.broken).toBe(false);
    }
    expect(w5.hp).toBe(50);
    const finalRes = gloo.triggerWallImpact(w5, hitPt, 55, physics);
    expect(finalRes.broken).toBe(true);
    expect(brokenEvent).toBe(true);
    expect(gloo.getActiveCountForOwner('player')).toBe(3);
    expect(gloo.getWalls().find((w) => w.id === w5.id)).toBeUndefined();

    gloo.dispose();
    physics.dispose();
  });

  it('supports distinct 1 v 100 Solo and 4 v 400 Squads modes with Basic, Normal, and Hard bot difficulty', async () => {
    const heightmap = new VeyraHeightmap(202607);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    const gloo = new GlooWallSystem();
    const match = new BattleRoyaleMatchSystem();

    // 1. 1 v 100 Solo (Basic)
    match.startMatch(physics, gloo, 9301, 'solo_1v100', 'basic');
    expect(match.getBots().length).toBe(99);
    expect(match.getBots().filter((b) => b.isTeammate).length).toBe(0);
    expect(match.getHUDState().totalPlayers).toBe(100);
    expect(match.getHUDState().matchMode).toBe('solo_1v100');
    expect(match.getHUDState().difficulty).toBe('basic');
    const basicNoobs = match.getBots().filter((b) => b.tier === 'noob').length;
    expect(basicNoobs).toBeGreaterThan(45);

    // 2. 1 v 100 Solo (Hard)
    match.startMatch(physics, gloo, 9302, 'solo_1v100', 'hard');
    expect(match.getBots().length).toBe(99);
    const hardAdvs = match.getBots().filter((b) => b.tier === 'advanced').length;
    expect(hardAdvs).toBeGreaterThan(75);

    // 3. 4 v 400 Squads (Normal)
    match.startMatch(physics, gloo, 9303, 'squad_4v400', 'normal');
    expect(match.getBots().length).toBe(399);
    expect(match.getBots().filter((b) => b.isTeammate).length).toBe(3);
    expect(match.getHUDState().totalPlayers).toBe(400);
    expect(match.getHUDState().matchMode).toBe('squad_4v400');
    expect(match.getHUDState().difficulty).toBe('normal');

    match.dispose();
    gloo.dispose();
    physics.dispose();
  });
});
