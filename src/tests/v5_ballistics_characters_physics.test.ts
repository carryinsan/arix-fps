import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { CHARACTER_REGISTRY } from '../characters/CharacterRegistry';
import { CharacterAnimator } from '../characters/CharacterAnimator';
import {
  BallisticPhysicsEngine,
  CATEGORY_BALLISTIC_PROFILES
} from '../arsenal/weapons/BallisticPhysicsEngine';
import { WEAPON_CATALOG, getWeaponById } from '../arsenal/weapons/catalog';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { InfrastructureSystem } from '../world/roads/InfrastructureSystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { WORLD_CONFIG } from '../config/world.config';

describe('VEYRA V5.0 — Unified Characters, Weapon Ballistics & Physics Hardening', () => {
  it('bundles all 8 sculpted 4M/4F ARIX character GLBs with valid binary headers', () => {
    expect(CHARACTER_REGISTRY.length).toBe(8);
    const males = CHARACTER_REGISTRY.filter((c) => c.gender === 'male');
    const females = CHARACTER_REGISTRY.filter((c) => c.gender === 'female');
    expect(males.length).toBe(4);
    expect(females.length).toBe(4);

    for (const c of CHARACTER_REGISTRY) {
      const glbPath = path.resolve(process.cwd(), 'public', c.modelPath.replace(/^\.?\//, ''));
      expect(fs.existsSync(glbPath), `Missing character GLB: ${glbPath}`).toBe(true);
      const buf = fs.readFileSync(glbPath);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(buf.byteLength).toBeGreaterThan(20_000);
    }
  });

  it('animates weapon hold stance, fire recoil kick, and reload cycle on CharacterAnimator', () => {
    const rig = new THREE.Group();
    const names = [
      'Hips', 'Spine', 'Chest', 'Head',
      'LeftUpperArm', 'LeftForearm', 'RightUpperArm', 'RightForearm',
      'LeftThigh', 'LeftShin', 'RightThigh', 'RightShin'
    ];
    for (const n of names) {
      const node = new THREE.Group();
      node.name = n;
      rig.add(node);
    }
    const anim = new CharacterAnimator();
    anim.bind(rig, []);
    anim.setWeaponStance('rifle');
    expect(anim.getWeaponStance()).toBe('rifle');

    const rightArm = rig.getObjectByName('RightUpperArm')!;
    const idleLoc = { speedMetersPerSec: 0, grounded: true, verticalVelocity: 0, crouching: false, turningRate: 0 };
    anim.update(0.016, idleLoc);
    const holdRotX = rightArm.rotation.x;

    anim.triggerFireRecoil(0.9);
    anim.update(0.016, idleLoc);
    expect(rightArm.rotation.x).not.toBeCloseTo(holdRotX, 2);

    anim.triggerReload(1.5);
    anim.update(0.05, idleLoc);
    expect(anim.getWeaponStance()).toBe('rifle');
  });

  it('simulates real weapon-type ballistic velocities, shotgun pellets, gravity drop, and swept wall/ground collision', async () => {
    expect(CATEGORY_BALLISTIC_PROFILES.Sniper.muzzleVelocityMps).toBeGreaterThan(
      CATEGORY_BALLISTIC_PROFILES.AR.muzzleVelocityMps
    );
    expect(CATEGORY_BALLISTIC_PROFILES.AR.muzzleVelocityMps).toBeGreaterThan(
      CATEGORY_BALLISTIC_PROFILES.Pistol.muzzleVelocityMps
    );
    expect(CATEGORY_BALLISTIC_PROFILES.Shotgun.pellets).toBeGreaterThanOrEqual(8);

    const heightmap = new VeyraHeightmap();
    const physics = new PhysicsWorld(heightmap);
    await physics.init();

    const ballistics = new BallisticPhysicsEngine();
    const ar = getWeaponById('ar_viper')!;
    ballistics.setActiveWeapon(ar.id);
    ballistics.update(0.15, physics);

    const baseY = Math.max(physics.sampleHardFloor(0, 0), physics.sampleHardFloor(0, -20)) + 25;
    // Place a solid wall collider 20m ahead of muzzle
    physics.addStaticBoxColliders([
      { cx: 0, cy: baseY, cz: -20, hx: 5, hy: 5, hz: 1 }
    ]);

    const fireRes = ballistics.fire(new THREE.Vector3(0, baseY, 0), new THREE.Vector3(0, 0, -1));
    expect(fireRes.fired).toBe(true);
    expect(fireRes.pelletsSpawned).toBe(1);
    expect(ballistics.getTelemetry().activeProjectiles).toBe(1);
    expect(ballistics.getTelemetry().magAmmo).toBe(ar.gameStats.magazineCapacity - 1);

    for (let i = 0; i < 12; i++) {
      ballistics.update(0.016, physics);
    }
    const telAfterHit = ballistics.getTelemetry();
    expect(telAfterHit.activeProjectiles).toBe(0);
    expect(telAfterHit.lastImpact).not.toBeNull();
    expect(telAfterHit.lastImpact!.surface).toBe('structure');
    expect(telAfterHit.lastImpact!.impactDamage).toBeGreaterThan(0);

    // Reload refills magazine
    expect(ballistics.startReload()).toBe(true);
    expect(ballistics.getTelemetry().reloading).toBe(true);
    for (let i = 0; i < 160; i++) {
      ballistics.update(0.02, physics);
    }
    expect(ballistics.getTelemetry().reloading).toBe(false);
    expect(ballistics.getTelemetry().magAmmo).toBe(ar.gameStats.magazineCapacity);

    // Shotgun spawns 8 pellets in a single shot
    const shotgun = WEAPON_CATALOG.find((w) => w.category === 'Shotgun')!;
    ballistics.setActiveWeapon(shotgun.id);
    ballistics.update(0.15, physics);
    const sgRes = ballistics.fire(new THREE.Vector3(0, baseY, 0), new THREE.Vector3(1, 0, 0));
    expect(sgRes.fired).toBe(true);
    expect(sgRes.pelletsSpawned).toBe(8);
    expect(ballistics.getTelemetry().activeProjectiles).toBe(8);

    // High-gravity special launcher arcs downward into the hard floor
    const special = WEAPON_CATALOG.find((w) => w.category === 'Special')!;
    ballistics.setActiveWeapon(special.id);
    ballistics.update(0.15, physics);
    const groundY = physics.sampleHardFloor(50, 50);
    ballistics.fire(new THREE.Vector3(50, groundY + 1.8, 50), new THREE.Vector3(1, 0, 0));
    for (let i = 0; i < 120; i++) {
      ballistics.update(0.02, physics);
    }
    expect(ballistics.getTelemetry().lastImpact?.surface).toBe('ground');

    ballistics.dispose();
    physics.dispose();
  });

  it('enforces solid hard roads (zero sinking), prevents downhill flying, and recovers from collider locks', async () => {
    const heightmap = new VeyraHeightmap();
    const infra = new InfrastructureSystem(heightmap);
    const physics = new PhysicsWorld(heightmap);
    await physics.init();
    physics.setRoadHeightSampler((x, z) => infra.sampleRoadSurfaceHeight(x, z));

    // Verify hard road surface sampling at Meridian City highway ring
    let testedRoadSample = false;
    for (let x = -400; x <= 400 && !testedRoadSample; x += 15) {
      for (let z = -400; z <= 400 && !testedRoadSample; z += 15) {
        const roadY = infra.sampleRoadSurfaceHeight(x, z);
        if (roadY !== null) {
          testedRoadSample = true;
          const terrainY = heightmap.getHeight(x, z);
          const hardFloor = physics.sampleHardFloor(x, z);
          expect(hardFloor).toBeGreaterThanOrEqual(roadY - 0.001);
          expect(hardFloor).toBeGreaterThanOrEqual(terrainY - 0.001);

          // Spawn player on road and step forward 20 frames — must NEVER sink beneath road deck
          physics.teleportPlayer(x, roadY + 0.05, z);
          for (let f = 0; f < 20; f++) {
            const res = physics.movePlayer(0.12, -0.4, 0);
            const floorHere = physics.sampleHardFloor(res.x, res.z);
            expect(res.y).toBeGreaterThanOrEqual(floorHere - 0.08);
          }
        }
      }
    }
    expect(testedRoadSample).toBe(true);

    // Anti-flying downhill test: walk fast down a sloped hillside
    const startX = 620;
    const startZ = -480;
    const startY = physics.sampleHardFloor(startX, startZ);
    physics.teleportPlayer(startX, startY + 0.02, startZ);
    let maxHeightAboveFloor = 0;
    for (let f = 0; f < 60; f++) {
      const res = physics.movePlayer(0.18, -0.055, 0.14);
      const floorY = physics.sampleHardFloor(res.x, res.z);
      const feetY = res.y - (WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius);
      maxHeightAboveFloor = Math.max(maxHeightAboveFloor, feetY - floorY);
    }
    expect(maxHeightAboveFloor).toBeLessThan(0.65);

    // Anti-lock test: place player overlapping a solid box collider and verify they can still move & free themselves
    const lockX = 100;
    const lockZ = 100;
    const lockY = physics.sampleHardFloor(lockX, lockZ);
    physics.addStaticBoxColliders([
      { cx: lockX, cy: lockY + 1.0, cz: lockZ, hx: 1.0, hy: 1.5, hz: 1.0 }
    ]);
    physics.teleportPlayer(lockX, lockY + 0.05, lockZ);

    let movedDist = 0;
    let prev = physics.getPlayerPosition();
    for (let f = 0; f < 20; f++) {
      const res = physics.movePlayer(0.15, -0.05, 0.0);
      movedDist += Math.hypot(res.x - prev.x, res.z - prev.z);
      prev = new THREE.Vector3(res.x, res.y, res.z);
    }
    expect(movedDist).toBeGreaterThan(0.5);

    // Explicit emergency unstuck always places player at or above hard floor
    const unstuck = physics.unstuckPlayer();
    expect(unstuck.y).toBeGreaterThanOrEqual(physics.sampleHardFloor(unstuck.x, unstuck.z));

    physics.dispose();
    infra.dispose();
  });
});
