import { getWeaponById } from '../arsenal/weapons/catalog';
import * as THREE from 'three';
import {
  QUALITY_PRESETS,
  WORLD_CONFIG,
  type ExplorerMode,
  type QualityPreset,
  type QualitySettings
} from '../config/world.config';
import { VeyraRenderer } from './Renderer';
import { VeyraCamera } from './Camera';
import { VeyraLighting } from './Lighting';
import { EnvironmentLighting } from '../rendering/EnvironmentLighting';
import { AssetManager, type AssetStats } from '../assets/AssetManager';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { ChunkStreamer } from '../world/streaming/ChunkStreamer';
import { WorldContentStreamer } from '../world/streaming/WorldContentStreamer';
import { RegionSystem, type RegionalContext } from '../world/regions/RegionSystem';
import { WaterSystem } from '../world/water/WaterSystem';
import { InfrastructureSystem } from '../world/roads/InfrastructureSystem';
import { VegetationSystem } from '../world/vegetation/VegetationSystem';
import { WeatherSystem, type WeatherMode } from '../world/atmosphere/WeatherSystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { ExplorerController } from '../controls/ExplorerController';
import { OrbitInspector } from '../controls/OrbitInspector';
import { PerformanceMonitor } from '../quality/PerformanceMonitor';
import { AdaptivePerformanceGovernor } from '../quality/AdaptivePerformanceGovernor';
import { InventoryManager } from '../arsenal/inventory/inventorySystem';
import { WorldLootManager, type WorldLootSpawn } from '../world/loot/LootSystem';
import { BallisticPhysicsEngine, type ProjectileImpactEvent, type WeaponCombatTelemetry } from '../arsenal/weapons/BallisticPhysicsEngine';
import { GlooWallSystem } from '../combat/GlooWallSystem';
import { BattleRoyaleMatchSystem, type MatchHUDState, type PlayerEliminationSummary } from '../combat/BattleRoyaleMatchSystem';
import { GameFeelAudio } from '../audio/GameFeelAudio';
import { ArsenalSoundEngine } from '../arsenal/audio/soundEngine';
import { PlayerAvatarSystem } from '../characters/PlayerAvatarSystem';
import type { CharacterId } from '../characters/CharacterTypes';
import { BenchmarkRunner, type BenchmarkReport } from '../quality/BenchmarkRunner';
import { getMemoryDisposalStats } from '../quality/MemoryManager';
import type { POIDefinition } from '../world/locations/poi.data';

export type WorldLayerKey =
  | 'terrain'
  | 'buildings'
  | 'roads'
  | 'water'
  | 'vegetation'
  | 'weather';

export interface EngineTelemetry {
  fps: number;
  onePercentLowFps: number;
  frameTimeMs: number;
  p95FrameMs: number;
  drawCalls: number;
  triangles: number;
  loadedChunks: number;
  detailedDistricts: number;
  simplifiedDistricts: number;
  terrainColliders: number;
  staticColliders: number;
  physicsReady: boolean;
  assets: AssetStats;
  disposedGeometries: number;
  position: { x: number; y: number; z: number };
  headingDeg: number;
  context: RegionalContext;
}

/**
 * V3.9 Master WorldEngine coordinating Three.js rendering, AssetManager (GLB + 512px PBR PNGs),
 * ChunkStreamer (16x16 terrain), WorldContentStreamer (20 districts + LOD + safe disposal),
 * WeatherSystem, OrbitInspector (3D World Inspection), and Rapier 3D physics.
 */
export class WorldEngine {
  public readonly scene: THREE.Scene;
  public readonly heightmap: VeyraHeightmap;
  public readonly veyraRenderer: VeyraRenderer;
  public readonly veyraCamera: VeyraCamera;
  public readonly assets: AssetManager;
  public readonly lighting: VeyraLighting;
  public readonly envLighting: EnvironmentLighting;
  public readonly regionSystem: RegionSystem;
  public readonly physics: PhysicsWorld;
  public readonly controller: ExplorerController;
  public readonly orbitInspector: OrbitInspector;
  public readonly inventory: InventoryManager;
  public readonly loot: WorldLootManager;
  public readonly perfGovernor: AdaptivePerformanceGovernor;
  public readonly ballistics: BallisticPhysicsEngine;
  public readonly avatar: PlayerAvatarSystem;
  public readonly weaponAudio: ArsenalSoundEngine;
  public readonly gameAudio: GameFeelAudio;
  public readonly glooWalls: GlooWallSystem;
  public readonly match: BattleRoyaleMatchSystem;
  public onMatchHUDUpdate?: (hud: MatchHUDState) => void;
  public onBotHitFeedback?: (impact: ProjectileImpactEvent) => void;
  public onQuickActionToast?: (msg: string) => void;
  public onPlayerHitJuice?: (ev: { relativeBearingDeg: number; isStorm: boolean; damage: number }) => void;
  public onPlayerFired?: (recoilStrength: number) => void;
  public onPlayerKillJuice?: (ev: { victimName: string; headshot: boolean; streak: number }) => void;
  public onMatchEndSequence?: (summary: PlayerEliminationSummary, isVictory: boolean, stage: 'start' | 'summary') => void;
  private deathSlowMoTimer = 0;
  private deathSequenceTriggered = false;
  private deathSummaryShown = false;
  private lastCoverStreamPos = new THREE.Vector2(1e9, 1e9);
  private aerialStreamTimer = 0;
  private currentAutoLockBodyPos: THREE.Vector3 | null = null;
  public onNearbyLootChange?: (nearest: WorldLootSpawn | null) => void;
  public onCombatTelemetry?: (telemetry: WeaponCombatTelemetry) => void;

  private readonly chunkStreamer: ChunkStreamer;
  private readonly contentStreamer: WorldContentStreamer;
  private readonly waterSystem: WaterSystem;
  private readonly infrastructure: InfrastructureSystem;
  private readonly vegetation: VegetationSystem;
  private readonly weatherSystem: WeatherSystem;
  private readonly perfMonitor: PerformanceMonitor;
  private readonly benchmarkRunner = new BenchmarkRunner();
  private benchmarkResolve: ((report: BenchmarkReport) => void) | null = null;

  private quality: QualitySettings;
  private mode: ExplorerMode = 'lobby';
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private physicsAccumulator = 0;
  private telemetryTimer = 0;
  private lastNearestLootId: string | null = null;
  private currentNearestLoot: WorldLootSpawn | null = null;
  private onTelemetry?: (t: EngineTelemetry) => void;

  constructor(
    container: HTMLElement,
    initialPreset?: QualityPreset,
    onPointerLockChange?: (locked: boolean) => void
  ) {
    this.perfGovernor = new AdaptivePerformanceGovernor();
    const resolvedPreset = initialPreset ?? this.perfGovernor.getRecommendedPreset();
    this.quality = { ...QUALITY_PRESETS[resolvedPreset] };
    this.scene = new THREE.Scene();
    this.heightmap = new VeyraHeightmap(202607);
    this.perfMonitor = new PerformanceMonitor();

    this.veyraRenderer = new VeyraRenderer(container, this.quality);
    this.assets = new AssetManager(this.veyraRenderer.renderer);

    this.veyraCamera = new VeyraCamera(
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      this.quality.fov
    );
    this.lighting = new VeyraLighting(this.scene, this.quality);
    this.envLighting = new EnvironmentLighting(this.scene, this.veyraRenderer.renderer);
    this.regionSystem = new RegionSystem(this.heightmap);
    this.physics = new PhysicsWorld(this.heightmap);

    this.chunkStreamer = new ChunkStreamer(
      this.heightmap,
      this.quality,
      {
        onChunkLoaded: (cx, cz) => this.physics.addTerrainChunkCollider(cx, cz),
        onChunkUnloaded: (cx, cz) => this.physics.removeTerrainChunkCollider(cx, cz)
      },
      this.assets
    );
    this.scene.add(this.chunkStreamer.group);

    this.contentStreamer = new WorldContentStreamer(
      this.heightmap,
      this.quality,
      this.assets,
      {
        onDistrictCollidersAdded: (poiId, boxes) =>
          this.physics.addDistrictColliders(poiId, boxes),
        onDistrictCollidersRemoved: (poiId) =>
          this.physics.removeDistrictColliders(poiId)
      }
    );
    this.scene.add(this.contentStreamer.group);

    this.waterSystem = new WaterSystem(this.heightmap, this.quality);
    this.scene.add(this.waterSystem.group);

    this.infrastructure = new InfrastructureSystem(this.heightmap);
    this.scene.add(this.infrastructure.group);
    // V5.0 Hard Solid Roads: register exact road/bridge deck sampler into PhysicsWorld
    this.physics.setRoadHeightSampler(this.infrastructure.sampleRoadSurfaceHeight);

    this.vegetation = new VegetationSystem(this.heightmap, this.quality);
    this.scene.add(this.vegetation.group);

    this.weatherSystem = new WeatherSystem();
    this.scene.add(this.weatherSystem.group);

    this.inventory = new InventoryManager();
    this.inventory.equipWeapon('primary', 'ar_viper');
    this.loot = new WorldLootManager(this.heightmap);
    this.loot.setCullDistance(this.perfGovernor.getTelemetry().lootCullMeters);
    this.scene.add(this.loot.group);

    this.ballistics = new BallisticPhysicsEngine();
    this.glooWalls = new GlooWallSystem();
    this.match = new BattleRoyaleMatchSystem();
    this.scene.add(this.ballistics.group);
    this.scene.add(this.glooWalls.group);
    this.scene.add(this.match.group);
    this.ballistics.setActiveWeapon('ar_viper');

    this.weaponAudio = new ArsenalSoundEngine();
    this.gameAudio = new GameFeelAudio();
    this.match.onPlayerDamaged = (ev) => {
      if (!ev.isStorm) {
        this.gameAudio.playPlayerHitThud();
        this.controller.triggerCameraPunch(0.065);
      }
      const p = this.physics.getPlayerPosition();
      const dx = ev.attackerX - p.x;
      const dz = ev.attackerZ - p.z;
      const worldAngle = Math.atan2(-dx, -dz);
      const relRad = this.controller.getYawRad() - worldAngle;
      const relDeg = (relRad * 180) / Math.PI;
      this.onPlayerHitJuice?.({ relativeBearingDeg: relDeg, isStorm: ev.isStorm, damage: ev.damage });
    };
    this.avatar = new PlayerAvatarSystem();
    this.scene.add(this.avatar.group);
    this.scene.add(this.veyraCamera.camera);
    this.veyraCamera.camera.add(this.avatar.fpViewmodel);
    this.avatar.setCameraMode('third-person');
    this.avatar.setEquippedWeapon('ar_viper');
    void this.avatar.selectCharacter('aryan');

    this.controller = new ExplorerController(
      this.veyraCamera.camera,
      this.veyraRenderer.renderer.domElement,
      this.physics,
      onPointerLockChange
    );
    this.controller.onGlooWallRequest = () => {
      const ok = this.deploySmartGlooWall();
      this.onQuickActionToast?.(ok ? 'Smart Gloo Wall deployed!' : 'Gloo Wall regenerating (1/min)...');
    };
    this.controller.onPlaneJumpRequest = () => {
      this.jumpFromMatchPlane();
    };
    this.controller.onQuickHealRequest = () => {
      const res = this.useSmartQuickHeal();
      this.onQuickActionToast?.(res.message);
    };

    this.controller.onCameraModeChange = (m) => this.avatar.setCameraMode(m);
    this.controller.onReloadRequest = () => this.reloadEquippedWeapon();
    this.orbitInspector = new OrbitInspector(
      this.veyraCamera.camera,
      this.veyraRenderer.renderer.domElement,
      this.heightmap
    );

    window.addEventListener('resize', this.handleResize);
  }

  public async init(onProgress?: (pct: number, label: string) => void): Promise<void> {
    onProgress?.(20, 'Preloading bundled V3.9 GLB models & 2K/1K PBR textures...');
    await this.assets.preloadCoreAssets();

    onProgress?.(48, 'Initializing Rapier 3D WebAssembly physics...');
    await this.physics.init();

    onProgress?.(68, 'Registering bridge & infrastructure collision decks...');
    this.physics.addStaticBoxColliders(this.infrastructure.colliders);

    onProgress?.(85, 'Streaming initial island terrain & Meridian Basin districts...');
    this.chunkStreamer.update(0, 0, true);
    this.contentStreamer.update(0, 0, 0.016, true);

    onProgress?.(100, 'Veyra V3.9 World Quality Assurance Edition ready.');
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setTelemetryHandler(cb: (t: EngineTelemetry) => void): void {
    this.onTelemetry = cb;
  }

  public setMode(mode: ExplorerMode): void {
    this.mode = mode;
    this.controller.setActive(mode === 'first-person');
    this.orbitInspector.setActive(mode === 'inspect-3d');
    this.contentStreamer.setForceOverviewSilhouettes(mode === 'inspect-3d');

    if (mode === 'overview') {
      this.veyraCamera.setScenicOverview();
    } else if (mode === 'inspect-3d') {
      this.orbitInspector.update(0.016);
    }
  }

  public getMode(): ExplorerMode {
    return this.mode;
  }

  public setLayerVisible(layer: WorldLayerKey, visible: boolean): void {
    switch (layer) {
      case 'terrain':
        this.chunkStreamer.group.visible = visible;
        break;
      case 'buildings':
        this.contentStreamer.group.visible = visible;
        break;
      case 'roads':
        this.infrastructure.group.visible = visible;
        break;
      case 'water':
        this.waterSystem.group.visible = visible;
        break;
      case 'vegetation':
        this.vegetation.group.visible = visible;
        break;
      case 'weather':
        this.weatherSystem.group.visible = visible;
        break;
    }
  }

  public inspectPOIIn3D(poi: POIDefinition): void {
    this.setMode('inspect-3d');
    this.orbitInspector.focusPoint(poi.x, poi.z, 260);
    this.chunkStreamer.update(poi.x, poi.z, true);
    this.contentStreamer.update(poi.x, poi.z, 0.016, true);
  }

  public explorePOI(poi: POIDefinition): void {
    const wx = poi.x + poi.viewpointOffset.x;
    const wz = poi.z + poi.viewpointOffset.z;
    const wy = this.heightmap.getHeight(wx, wz) + poi.viewpointOffset.y;

    this.chunkStreamer.update(wx, wz, true);
    this.contentStreamer.update(wx, wz, 0.016, true);
    this.setMode('first-person');
    this.controller.teleport(wx, wy, wz, poi.viewpointOffset.yawDeg);
  }

  public exploreCoordinates(wx: number, wz: number): void {
    const wy = this.heightmap.getHeight(wx, wz) + 2.2;
    this.chunkStreamer.update(wx, wz, true);
    this.contentStreamer.update(wx, wz, 0.016, true);
    this.setMode('first-person');
    this.controller.teleport(wx, wy, wz, 0);
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.quality = { ...QUALITY_PRESETS[preset] };
    this.veyraRenderer.applyQuality(this.quality);
    this.lighting.setQuality(this.quality);
    this.chunkStreamer.setQuality(this.quality);
    this.contentStreamer.setQuality(this.quality);
    this.waterSystem.setQuality(this.quality);
    this.vegetation.rebuild(this.quality);
    this.veyraCamera.setFov(this.quality.fov);
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.weatherSystem.setMode(mode);
  }

  public setTimeOfDay(hours: number): void {
    this.lighting.setTimeOfDay(hours);
  }

  public setFov(fov: number): void {
    this.quality.fov = fov;
    this.veyraCamera.setFov(fov);
  }

  public setAmbientAudio(enabled: boolean): void {
    this.regionSystem.setAudioEnabled(enabled);
  }


  public getGpuRendererString(): string {
    try {
      const gl = this.veyraRenderer.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        return String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
      }
      return String(gl.getParameter(gl.RENDERER));
    } catch {
      return 'unknown-webgl';
    }
  }

  public isBenchmarkRunning(): boolean {
    return this.benchmarkRunner.isRunning();
  }

  /**
   * Runs the deterministic 5-region GPU benchmark in 3D Inspection mode and resolves
   * with a structured BenchmarkReport containing real measured FPS, 1% lows, and draw calls.
   */
  public runBenchmark(): Promise<BenchmarkReport> {
    return new Promise<BenchmarkReport>((resolve) => {
      this.benchmarkResolve = resolve;
      const firstWp = this.benchmarkRunner.start();
      this.inspectPOIIn3D(BenchmarkRunner.findPOIForWaypoint(firstWp));
    });
  }

  private readonly loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const rawStepDt = Math.min(0.1, Math.max(0.0001, rawDt));
    const isDeathSlowMo = this.deathSlowMoTimer > 0;
    const dt = isDeathSlowMo ? rawStepDt * 0.28 : rawStepDt;
    this.elapsed += dt;
    this.perfMonitor.recordFrame(rawDt * 1000);

    if (this.mode === 'first-person') {
      this.physicsAccumulator += dt;
      const step = WORLD_CONFIG.physicsStep;
      let substeps = 0;
      while (this.physicsAccumulator >= step && substeps < 4) {
        this.controller.fixedUpdate(step);
        this.physicsAccumulator -= step;
        substeps++;
      }
    } else if (this.mode === 'inspect-3d') {
      this.orbitInspector.update(dt);
    } else if (this.mode === 'lobby') {
      const lx = 18;
      const lz = 22;
      const ly = this.heightmap.getHeight(lx, lz);
      this.avatar.group.visible = true;
      this.avatar.fpViewmodel.visible = false;
      this.avatar.setCameraMode('third-person');
      this.avatar.setAiming(false);
      this.avatar.group.rotation.z = 0;
      this.avatar.update(rawStepDt, { x: lx, y: ly, z: lz }, Math.PI, {
        speedMetersPerSec: 0,
        grounded: true,
        verticalVelocity: 0,
        crouching: false,
        turningRate: 0
      });
      const orbitAngle = Math.sin(this.elapsed * 0.28) * 0.55;
      const camDist = 3.55;
      this.veyraCamera.camera.position.set(
        lx + Math.sin(orbitAngle) * camDist,
        ly + 1.55,
        lz + Math.cos(orbitAngle) * camDist
      );
      this.veyraCamera.camera.lookAt(lx - 0.15, ly + 1.28, lz);
    } else {
      const orbitAngle = this.elapsed * 0.032;
      this.veyraCamera.camera.position.set(
        Math.sin(orbitAngle) * 2100,
        1380,
        Math.cos(orbitAngle) * 2100
      );
      this.veyraCamera.camera.lookAt(0, 90, 0);
    }

    const focusPos =
      this.mode === 'inspect-3d'
        ? this.orbitInspector.getTarget()
        : this.veyraCamera.camera.position;
    const camPos = this.veyraCamera.camera.position;

    const isAerialPhase = this.match.getPhase() === 'plane_drop' || this.match.getPhase() === 'skydiving';
    this.controller.setAerialLocked(isAerialPhase);
    this.aerialStreamTimer += dt;
    if (!isAerialPhase || this.aerialStreamTimer >= 0.30) {
      this.aerialStreamTimer = 0;
      this.chunkStreamer.update(focusPos.x, focusPos.z, false);
      this.contentStreamer.update(focusPos.x, focusPos.z, dt, false);
    }
    this.lighting.update(camPos);
    this.envLighting.update(this.lighting.daylightFactor);
    this.vegetation.update(this.elapsed);

    const regionId = this.heightmap.getDominantRegion(focusPos.x, focusPos.z);
    this.regionSystem.updateAtmosphere(
      this.scene,
      focusPos.x,
      focusPos.z,
      this.lighting.daylightFactor,
      dt,
      this.weatherSystem.getFogMultiplier()
    );

    this.weatherSystem.update(camPos, regionId, dt);

    const perfStep = this.perfGovernor.recordFrame(dt, this.quality.pixelRatioMax);
    if (perfStep.changed) {
      this.veyraRenderer.setDynamicPixelRatio(perfStep.targetPixelRatio);
      this.loot.setCullDistance(perfStep.lootCullMeters);
    }
    if (perfStep.shouldUpdateShadows) {
      this.veyraRenderer.markShadowMapDirty();
    }

    const playerPos = this.mode === 'first-person' ? this.physics.getPlayerPosition() : focusPos;
    const nearest = isAerialPhase ? null : this.loot.update(playerPos.x, playerPos.y, playerPos.z, dt);
    this.currentNearestLoot = nearest;
    const nearestId = nearest ? nearest.id : null;
    if (nearestId !== this.lastNearestLootId) {
      this.lastNearestLootId = nearestId;
      this.onNearbyLootChange?.(nearest);
    }

    // Sync active weapon from inventory -> avatar & ballistics
    const activeWpnId =
      this.inventory.getState().primary?.weaponId ??
      this.inventory.getState().secondary?.weaponId ??
      this.inventory.getState().sidearm?.weaponId ??
      null;
    this.ballistics.setActiveWeapon(activeWpnId);
    this.avatar.setEquippedWeapon(activeWpnId);

    // Stream solid opaque rock & tree trunk colliders around player (skip while aerial to prevent drop lag)
    if (this.mode === 'first-person' && !isAerialPhase) {
      const pNow = this.physics.getPlayerPosition();
      if (Math.hypot(pNow.x - this.lastCoverStreamPos.x, pNow.z - this.lastCoverStreamPos.y) > 22) {
        this.lastCoverStreamPos.set(pNow.x, pNow.z);
        this.physics.addDistrictColliders(
          'nearby_rocks_trees',
          this.vegetation.getNearbyObstacleColliders(pNow.x, pNow.z, 95).filter((b) => Math.hypot(b.cx - pNow.x, b.cz - pNow.z) > Math.max(b.hx, b.hz) + 1.35)
        );
      }
    }

    // Step 100-Player Offline Battle Royale Match (Drop Plane, Skydiving, 99 Bots)
    const matchPhase = this.match.getPhase();
    const matchStep = this.match.update(
      dt,
      playerPos,
      this.controller.getSteerInput(),
      this.physics,
      this.glooWalls
    );
    if (matchStep.landedPos) {
      this.controller.teleport(matchStep.landedPos.x, matchStep.landedPos.y, matchStep.landedPos.z);
    }

    const isAerial = matchPhase === 'plane_drop' || matchPhase === 'skydiving';
    if (this.mode === 'first-person' && isAerial) {
      if (matchPhase === 'plane_drop') {
        const planePos = this.match.getPlanePosition();
        this.controller.setAerialCamera(
          new THREE.Vector3(planePos.x - 36, planePos.y + 16, planePos.z - 36),
          planePos
        );
      } else {
        const divePos = this.match.getSkydivePosition();
        this.controller.setAerialCamera(
          new THREE.Vector3(divePos.x, divePos.y + 10, divePos.z + 12),
          divePos
        );
      }
    }

    // Update character 3D rig, diagonal weapon hold, ADS scope zoom, Auto-Lock (Body Only) & autonomous firing
    const showAvatar = this.mode === 'first-person' && !isAerial;
    if (this.mode !== 'lobby') {
      this.avatar.group.visible = showAvatar;
    }
    if (showAvatar) {
      const aiming = this.controller.isAiming();
      const firing = this.controller.isFirePressed();
      this.avatar.setAiming(aiming || firing);
      this.controller.updateScopeZoom(dt, this.ballistics.getActiveScopeZoom());

      // Settings -> Auto-Lock (Enemy Body Only, never head!): locks smoothly whenever enabled & enemy is in sight cone
      this.currentAutoLockBodyPos = null;
      if (this.controller.isAutoLockBodyEnabled()) {
        const lockTarget = this.match.findAutoLockBodyTarget(
          this.veyraCamera.camera.position,
          this.controller.getAimDirection(),
          this.physics
        );
        if (lockTarget) {
          this.currentAutoLockBodyPos = lockTarget.bodyWorldPos;
          this.controller.applyAutoLockAim(lockTarget.bodyWorldPos, dt);
        }
      }

      this.avatar.update(
        dt,
        this.controller.getFeetPosition(),
        this.controller.getYawRad(),
        this.controller.getLocomotionState()
      );
      if (firing) {
        this.fireEquippedWeapon();
      }
    } else {
      this.avatar.fpViewmodel.visible = false;
    }

    // Step real 3D ballistic projectiles: opaque walls/rocks/trees/Gloo Walls block with ZERO damage;
    // ONLY bots receive real head/body damage!
    const impacts = this.ballistics.update(
      dt,
      this.physics,
      this.match.getBots(),
      (botId, weaponId, hitZone, dist) =>
        this.match.applyPlayerDamageToBot(botId, weaponId, hitZone, dist, this.physics, this.glooWalls)
    );
    for (let i = 0; i < impacts.length; i++) {
      const imp = impacts[i];
      if (imp.surface === 'bot_head' || imp.surface === 'bot_body') {
        const isHead = imp.surface === 'bot_head';
        this.onBotHitFeedback?.(imp);
        if (imp.killed) {
          this.gameAudio.playKillConfirm(isHead);
          const hudNow = this.match.getHUDState();
          this.onPlayerKillJuice?.({
            victimName: imp.targetBotName ?? 'Enemy',
            headshot: isHead,
            streak: Math.max(1, hudNow.playerKillStreak)
          });
        } else {
          this.gameAudio.playHitMarker(isHead);
        }
      }
    }
    this.glooWalls.update(dt);
    this.onCombatTelemetry?.(this.ballistics.getTelemetry());
    const hudState = this.match.getHUDState();
    this.onMatchHUDUpdate?.(hudState);

    // Dramatic 1.5s slow-motion elimination pull-back or Victory fanfare
    if (hudState.phase === 'eliminated' && hudState.eliminationSummary) {
      if (!this.deathSequenceTriggered) {
        this.deathSequenceTriggered = true;
        this.deathSummaryShown = false;
        this.deathSlowMoTimer = 1.5;
        this.controller.setAerialLocked(true);
        this.gameAudio.playDefeatSound();
        this.onMatchEndSequence?.(hudState.eliminationSummary, false, 'start');
      }
      if (this.deathSlowMoTimer > 0) {
        this.deathSlowMoTimer = Math.max(0, this.deathSlowMoTimer - rawStepDt);
        const prog = 1 - this.deathSlowMoTimer / 1.5;
        this.avatar.group.rotation.z = Math.min(Math.PI * 0.48, prog * 2.2);
        this.controller.setDeathPullbackCamera(this.controller.getFeetPosition(), prog);
      } else if (!this.deathSummaryShown) {
        this.deathSummaryShown = true;
        this.onMatchEndSequence?.(hudState.eliminationSummary, false, 'summary');
      }
    } else if (hudState.phase === 'victory' && hudState.eliminationSummary && !this.deathSequenceTriggered) {
      this.deathSequenceTriggered = true;
      this.deathSummaryShown = true;
      this.gameAudio.playVictoryFanfare();
      this.onMatchEndSequence?.(hudState.eliminationSummary, true, 'summary');
    }

    // Update dynamic audio atmosphere (lobby music, plane roar, skydiving wind, final 10 tension, low-HP heartbeat)
    const mood =
      this.mode === 'lobby'
        ? 'lobby'
        : hudState.phase === 'plane_drop'
        ? 'plane'
        : hudState.phase === 'skydiving'
        ? 'skydive'
        : hudState.phase === 'eliminated'
        ? 'dead'
        : hudState.phase === 'active' && hudState.aliveCount <= 10
        ? 'final10'
        : hudState.phase === 'active'
        ? 'combat'
        : 'silent';
    this.gameAudio.setMood(mood);
    this.gameAudio.update(rawStepDt, hudState.playerHp, hudState.phase === 'active');
    this.waterSystem.update(
      this.elapsed,
      this.lighting.sunDirection,
      this.lighting.sunLight.color,
      this.lighting.skyColor
    );

    this.veyraRenderer.render(this.scene, this.veyraCamera.camera);

    if (this.benchmarkRunner.isRunning()) {
      const rStats = this.veyraRenderer.getStats();
      const stepRes = this.benchmarkRunner.recordFrame(rawDt, {
        frameMs: rawDt * 1000,
        drawCalls: rStats.calls,
        triangles: rStats.triangles,
        loadedChunks: this.chunkStreamer.getLoadedChunkCount()
      });
      if (stepRes.nextWaypoint) {
        this.inspectPOIIn3D(BenchmarkRunner.findPOIForWaypoint(stepRes.nextWaypoint));
      } else if (stepRes.completed && this.benchmarkResolve) {
        const report = this.benchmarkRunner.buildReport({
          gpuRenderer: this.getGpuRendererString(),
          qualityPreset: this.quality.preset,
          width: window.innerWidth,
          height: window.innerHeight,
          dpr: window.devicePixelRatio || 1
        });
        const done = this.benchmarkResolve;
        this.benchmarkResolve = null;
        done(report);
      }
    }

    this.telemetryTimer += rawDt;
    if (this.telemetryTimer >= 0.25) {
      this.telemetryTimer = 0;
      if (this.onTelemetry) {
        const snap = this.perfMonitor.getSnapshot();
        const rStats = this.veyraRenderer.getStats();
        const pStats = this.physics.getStats();
        const cStats = this.contentStreamer.getStats();
        const mStats = getMemoryDisposalStats();
        const pos =
          this.mode === 'first-person'
            ? this.physics.getPlayerPosition()
            : { x: focusPos.x, y: focusPos.y, z: focusPos.z };

        this.onTelemetry({
          fps: snap.fps,
          onePercentLowFps: snap.onePercentLowFps,
          frameTimeMs: snap.avgFrameMs,
          p95FrameMs: snap.p95FrameMs,
          drawCalls: rStats.calls,
          triangles: rStats.triangles,
          loadedChunks: this.chunkStreamer.getLoadedChunkCount(),
          detailedDistricts: cStats.detailed,
          simplifiedDistricts: cStats.simplified,
          terrainColliders: pStats.terrainColliders,
          staticColliders: pStats.staticColliders,
          physicsReady: pStats.ready,
          assets: this.assets.getStats(),
          disposedGeometries: mStats.disposedGeometries,
          position: pos,
          headingDeg: this.controller.getHeadingDeg(),
          context: this.regionSystem.getContextAt(pos.x, pos.z)
        });
      }
    }
  };

  private readonly handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.veyraCamera.resize(w, h);
    this.veyraRenderer.resize(w, h);
  };

  public pickupNearestLoot(): { ok: boolean; message: string } | null {
    if (!this.currentNearestLoot) return null;
    const res = this.loot.pickupItem(this.currentNearestLoot, this.inventory);
    if (res.ok) {
      if (this.currentNearestLoot.kind === 'gloo_wall') {
        this.match.addPlayerGlooWalls(this.currentNearestLoot.quantity);
      }
      this.currentNearestLoot = null;
      this.lastNearestLootId = null;
      this.onNearbyLootChange?.(null);
    }
    return res;
  }

  public fireEquippedWeapon(): boolean {
    const muzzle = this.avatar.getMuzzleWorldPosition(
      this.veyraCamera.camera,
      this.veyraCamera.camera.position
    );
    const camPos = this.veyraCamera.camera.position;
    const camDir = this.controller.getAimDirection();
    // Converge muzzle trajectory onto exact crosshair world point (or Auto-Lock body center) -> zero TPP parallax miss!
    const targetPoint = this.currentAutoLockBodyPos
      ? this.currentAutoLockBodyPos.clone()
      : camPos.clone().addScaledVector(camDir, 110);
    const aimDir = targetPoint.sub(muzzle).normalize();
    const res = this.ballistics.fire(muzzle, aimDir, this.controller.isAiming());
    if (res.fired && res.weapon) {
      this.avatar.triggerFire(res.recoilKick);
      this.controller.applyRecoilKick(res.recoilKick);
      const heavy = res.weapon.category === 'Sniper' || res.weapon.category === 'Shotgun' || res.weapon.category === 'LMG';
      this.controller.triggerCameraPunch(heavy ? 0.042 : 0.014);
      this.onPlayerFired?.(heavy ? 1.5 : 0.9);
      void this.weaponAudio.playEvent(res.weapon, 'fire', { environment: 'outdoor', distanceMeters: 0, occluded: false, suppressed: false, material: 'concrete' });
      return true;
    }
    if (res.needsReload && res.weapon) {
      this.avatar.triggerReload(res.weapon.gameStats.reloadDuration);
    }
    return false;
  }

  public reloadEquippedWeapon(): boolean {
    const started = this.ballistics.startReload();
    if (started) {
      const tel = this.ballistics.getTelemetry();
      this.avatar.triggerReload(1.8);
      const wpn = tel.weaponId ? getWeaponById(tel.weaponId) : undefined;
      if (wpn) {
        void this.weaponAudio.playEvent(wpn, 'reload', { environment: 'outdoor', distanceMeters: 0, occluded: false, suppressed: false, material: 'concrete' });
      }
    }
    return started;
  }


  public setAutoLockBody(enabled: boolean): void {
    this.controller.setAutoLockBody(enabled);
  }

  public startBattleRoyaleMatch(): void {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.deathSlowMoTimer = 0;
    this.deathSequenceTriggered = false;
    this.deathSummaryShown = false;
    this.avatar.group.rotation.z = 0;
    this.setMode('first-person');
    this.controller.setAerialLocked(true);
    this.match.startMatch(this.physics, this.glooWalls);
    this.onMatchHUDUpdate?.(this.match.getHUDState());
  }

  public jumpFromMatchPlane(): boolean {
    const jumped = this.match.jumpFromPlane();
    if (jumped) {
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }
    if (jumped) {
      this.onMatchHUDUpdate?.(this.match.getHUDState());
    }
    return jumped;
  }

  public useSmartQuickHeal(): { ok: boolean; item: 'inhaler' | 'medkit'; healed: number; message: string } {
    const speed = this.controller.getLocomotionState().speedMetersPerSec;
    const isMoving = speed > 0.45;
    const res = this.match.useSmartHeal(isMoving);
    this.onMatchHUDUpdate?.(this.match.getHUDState());
    return res;
  }

  public deploySmartGlooWall(): boolean {
    if (this.mode !== 'first-person') return false;
    const phase = this.match.getPhase();
    if (phase === 'plane_drop' || phase === 'skydiving') return false;
    if (!this.match.consumePlayerGlooWall()) return false;
    const pos = this.physics.getPlayerPosition();
    this.glooWalls.deploySmartWall('player', pos.x, pos.z, this.controller.getYawRad(), this.physics, 3.0);
    this.gameAudio.playGlooWallDeploy();
    this.controller.triggerCameraPunch(0.025);
    this.onMatchHUDUpdate?.(this.match.getHUDState());
    return true;
  }

  public async selectPlayableCharacter(id: CharacterId): Promise<void> {
    await this.avatar.selectCharacter(id);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.controller.dispose();
    this.orbitInspector.dispose();
    this.chunkStreamer.dispose();
    this.contentStreamer.dispose();
    this.waterSystem.dispose();
    this.infrastructure.dispose();
    this.vegetation.dispose();
    this.loot.dispose();
    this.ballistics.dispose();
    this.glooWalls.dispose();
    this.match.dispose();
    this.avatar.dispose();
    this.gameAudio.dispose();
    this.weatherSystem.dispose();
    this.regionSystem.dispose();
    this.lighting.dispose();
    this.envLighting.dispose();
    this.assets.dispose();
    this.physics.dispose();
    this.veyraRenderer.dispose();
  }
}
