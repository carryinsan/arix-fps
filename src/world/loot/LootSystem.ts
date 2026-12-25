import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WEAPON_CATALOG, getWeaponById } from '../../arsenal/weapons/catalog';
import type { Rarity, WeaponCategory, WeaponDefinition } from '../../arsenal/weapons/types';
import { AMMUNITION_CATALOG } from '../../arsenal/ammunition/catalog';
import { ARMOR_CATALOG } from '../../arsenal/armor/catalog';
import { ATTACHMENT_CATALOG } from '../../arsenal/attachments/catalog';
import { MEDICAL_CATALOG } from '../../arsenal/medical/catalog';
import { BACKPACK_TIERS, InventoryManager } from '../../arsenal/inventory/inventorySystem';
import { ENTERABLE_BUILDINGS } from '../architecture/BuildingRegistry';
import { POI_DATA } from '../locations/poi.data';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import type { RegionId } from '../../config/world.config';

export type LootItemKind = 'weapon' | 'ammo' | 'armor' | 'backpack' | 'medical' | 'attachment' | 'gloo_wall';

export interface WorldLootSpawn {
  id: string;
  kind: LootItemKind;
  itemId: string;
  displayName: string;
  categoryLabel: string;
  rarity: Rarity;
  quantity: number;
  x: number;
  y: number;
  z: number;
  poiId: string | null;
  buildingId: string | null;
  regionId: RegionId;
  floor: 1 | 2;
  collected: boolean;
}

export interface LootDistributionSummary {
  totalSpawns: number;
  concentratedIn22Buildings: number;
  scatteredMapWide: number;
  weaponSpawnsTotal: number;
  uniqueWeaponsSpawned: number;
  rarityCounts: Record<Rarity, number>;
  weaponRarityCounts: Record<Rarity, number>;
  buildingsCovered: number;
}

export const RARITY_COLORS: Record<Rarity, number> = {
  Common: 0xcbd5e1,
  Uncommon: 0x22c55e,
  Rare: 0x38bdf8,
  Epic: 0xa855f7,
  Legendary: 0xf59e0b
};

export const RARITY_HEX: Record<Rarity, string> = {
  Common: '#cbd5e1',
  Uncommon: '#22c55e',
  Rare: '#38bdf8',
  Epic: '#a855f7',
  Legendary: '#f59e0b'
};

/** Strictly monotonic rarity weights: Common > Uncommon > Rare > Epic > Legendary */
export const RARITY_WEIGHTS: Array<{ rarity: Rarity; weight: number }> = [
  { rarity: 'Common', weight: 46 },
  { rarity: 'Uncommon', weight: 27 },
  { rarity: 'Rare', weight: 15 },
  { rarity: 'Epic', weight: 8 },
  { rarity: 'Legendary', weight: 4 }
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRarity(rng: () => number, highTierBoost = false): Rarity {
  const roll = rng() * 100;
  if (highTierBoost) {
    // 2nd-floor lofts gently favor Uncommon/Rare/Epic while still respecting rarity hierarchy
    if (roll < 36) return 'Common';
    if (roll < 64) return 'Uncommon';
    if (roll < 83) return 'Rare';
    if (roll < 94) return 'Epic';
    return 'Legendary';
  }
  let acc = 0;
  for (const entry of RARITY_WEIGHTS) {
    acc += entry.weight;
    if (roll < acc) return entry.rarity;
  }
  return 'Common';
}

function makeCategorySilhouette(category: WeaponCategory, accentColor: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f36,
    roughness: 0.45,
    metalness: 0.72
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.5,
    emissive: accentColor,
    emissiveIntensity: 0.25
  });

  // Distinct silhouette per weapon class so every weapon is immediately identifiable
  const dims: Record<WeaponCategory, { len: number; h: number; w: number; magH: number; scope: boolean }> = {
    AR: { len: 0.92, h: 0.14, w: 0.08, magH: 0.18, scope: false },
    SMG: { len: 0.62, h: 0.13, w: 0.08, magH: 0.20, scope: false },
    Sniper: { len: 1.28, h: 0.12, w: 0.08, magH: 0.12, scope: true },
    Shotgun: { len: 1.02, h: 0.14, w: 0.10, magH: 0.06, scope: false },
    DMR: { len: 1.08, h: 0.13, w: 0.08, magH: 0.15, scope: true },
    LMG: { len: 1.12, h: 0.18, w: 0.14, magH: 0.22, scope: false },
    Pistol: { len: 0.34, h: 0.11, w: 0.06, magH: 0.12, scope: false },
    Special: { len: 0.88, h: 0.19, w: 0.13, magH: 0.10, scope: false }
  };

  const d = dims[category];
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(d.len * 0.58, d.h, d.w), bodyMat);
  g.add(receiver);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.025, d.len * 0.52, 8),
    bodyMat
  );
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.set(d.len * 0.36, d.h * 0.14, 0);
  g.add(barrel);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, d.magH, d.w * 0.85), accentMat);
  mag.position.set(0.06, -d.h * 0.5 - d.magH * 0.4, 0);
  g.add(mag);

  if (d.scope) {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.32, 8), accentMat);
    scope.rotation.z = Math.PI * 0.5;
    scope.position.set(0.04, d.h * 0.72, 0);
    g.add(scope);
  }
  return g;
}

function createLabelSprite(title: string, subtitle: string, rarity: Rarity): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
  ctx.fillRect(4, 4, 248, 60);
  ctx.strokeStyle = RARITY_HEX[rarity];
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 60);

  ctx.fillStyle = RARITY_HEX[rarity];
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`[${rarity.toUpperCase()}] ${subtitle}`, 14, 26);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(title.slice(0, 22), 14, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.44, 1);
  sprite.position.set(0, 0.78, 0);
  return sprite;
}

/**
 * Generates deterministic rarity-dispersed loot across the entire 5x5 km VEYRA island:
 * - Concentrated inside all 22 main enterable buildings (~69% of loot, both ground & 2nd floor)
 * - Scattered map-wide across all 5 regions (~31% of loot)
 * - All 40 Arsenal weapons guaranteed to spawn, strictly ordered by rarity frequency.
 */
export function generateWorldLootSpawns(heightmap: VeyraHeightmap, seed = 202604): WorldLootSpawn[] {
  const rng = mulberry32(seed);
  const spawns: WorldLootSpawn[] = [];
  const poiMap = new Map(POI_DATA.map((p) => [p.id, p]));

  const weaponsByRarity: Record<Rarity, WeaponDefinition[]> = {
    Common: [],
    Uncommon: [],
    Rare: [],
    Epic: [],
    Legendary: []
  };
  for (const w of WEAPON_CATALOG) {
    weaponsByRarity[w.rarity].push(w);
  }

  // Track weapon coverage so every one of the 40 weapons appears at least once on the map
  const remainingGuaranteed = [...WEAPON_CATALOG];
  let uid = 1;

  const pickWeapon = (highTierBoost: boolean): WeaponDefinition => {
    const rarity = pickRarity(rng, highTierBoost);
    const matchingGuaranteedIdx = remainingGuaranteed.findIndex((w) => w.rarity === rarity);
    if (matchingGuaranteedIdx >= 0) {
      return remainingGuaranteed.splice(matchingGuaranteedIdx, 1)[0];
    }
    const pool = weaponsByRarity[rarity];
    return pool[Math.floor(rng() * pool.length)];
  };

  const makeWeaponSpawn = (
    x: number,
    y: number,
    z: number,
    poiId: string | null,
    buildingId: string | null,
    regionId: RegionId,
    floor: 1 | 2,
    w: WeaponDefinition
  ): WorldLootSpawn => ({
    id: `loot_${uid++}`,
    kind: 'weapon',
    itemId: w.id,
    displayName: w.name,
    categoryLabel: w.category,
    rarity: w.rarity,
    quantity: 1,
    x,
    y,
    z,
    poiId,
    buildingId,
    regionId,
    floor,
    collected: false
  });

  const makeGearSpawn = (
    x: number,
    y: number,
    z: number,
    poiId: string | null,
    buildingId: string | null,
    regionId: RegionId,
    floor: 1 | 2,
    highTierBoost: boolean
  ): WorldLootSpawn => {
    const roll = rng();
    const rarity = pickRarity(rng, highTierBoost);
    if (roll < 0.34) {
      const ammo = AMMUNITION_CATALOG[Math.floor(rng() * AMMUNITION_CATALOG.length)];
      return {
        id: `loot_${uid++}`,
        kind: 'ammo',
        itemId: ammo.id,
        displayName: ammo.name,
        categoryLabel: 'AMMO',
        rarity: 'Common',
        quantity: 30,
        x,
        y,
        z,
        poiId,
        buildingId,
        regionId,
        floor,
        collected: false
      };
    } else if (roll < 0.56) {
      const med = MEDICAL_CATALOG[Math.floor(rng() * MEDICAL_CATALOG.length)];
      return {
        id: `loot_${uid++}`,
        kind: 'medical',
        itemId: med.id,
        displayName: med.name,
        categoryLabel: 'MED',
        rarity: med.rarity,
        quantity: 1,
        x,
        y,
        z,
        poiId,
        buildingId,
        regionId,
        floor,
        collected: false
      };
    } else if (roll < 0.74) {
      const armor = ARMOR_CATALOG[Math.floor(rng() * ARMOR_CATALOG.length)];
      return {
        id: `loot_${uid++}`,
        kind: 'armor',
        itemId: armor.id,
        displayName: armor.name,
        categoryLabel: armor.slot.toUpperCase(),
        rarity: armor.rarity,
        quantity: 1,
        x,
        y,
        z,
        poiId,
        buildingId,
        regionId,
        floor,
        collected: false
      };
    } else if (roll < 0.88) {
      const att = ATTACHMENT_CATALOG[Math.floor(rng() * ATTACHMENT_CATALOG.length)];
      return {
        id: `loot_${uid++}`,
        kind: 'attachment',
        itemId: att.id,
        displayName: att.name,
        categoryLabel: att.slot.toUpperCase(),
        rarity: att.rarity,
        quantity: 1,
        x,
        y,
        z,
        poiId,
        buildingId,
        regionId,
        floor,
        collected: false
      };
    } else {
      const bpPool = BACKPACK_TIERS.filter((b) => b.level > 0);
      const bp = bpPool[rarity === 'Legendary' || rarity === 'Epic' ? 2 : rarity === 'Rare' ? 1 : 0];
      return {
        id: `loot_${uid++}`,
        kind: 'backpack',
        itemId: bp.id,
        displayName: bp.name,
        categoryLabel: 'PACK',
        rarity: bp.level === 3 ? 'Epic' : bp.level === 2 ? 'Rare' : 'Common',
        quantity: 1,
        x,
        y,
        z,
        poiId,
        buildingId,
        regionId,
        floor,
        collected: false
      };
    }
  };

  // 1. CONCENTRATED LOOT INSIDE ALL 22 ENTERABLE BUILDINGS (10 spawns per building = 220 concentrated items!)
  for (const b of ENTERABLE_BUILDINGS) {
    const poi = poiMap.get(b.poiId);
    if (!poi) continue;
    const baseY = heightmap.getHeight(poi.x, poi.z);
    const bx = poi.x + b.localX;
    const bz = poi.z + b.localZ;
    const hw = b.width * 0.5 - 1.8;
    const hd = b.depth * 0.5 - 1.8;

    // 7 ground-floor interior spots (4 weapons + 3 tactical gear/ammo/meds)
    const groundOffsets: Array<[number, number, boolean]> = [
      [-hw * 0.65, -hd * 0.55, true],
      [hw * 0.45, -hd * 0.65, true],
      [-hw * 0.60, hd * 0.32, true],
      [hw * 0.10, -hd * 0.15, true],
      [-hw * 0.25, hd * 0.45, false],
      [hw * 0.55, hd * 0.15, false],
      [0.0, -hd * 0.72, false]
    ];

    for (const [ox, oz, isWeapon] of groundOffsets) {
      if (isWeapon) {
        spawns.push(makeWeaponSpawn(bx + ox, baseY + 0.45, bz + oz, poi.id, b.id, poi.region, 1, pickWeapon(false)));
      } else {
        spawns.push(makeGearSpawn(bx + ox, baseY + 0.45, bz + oz, poi.id, b.id, poi.region, 1, false));
      }
    }

    // 3 upstairs mezzanine loft spots (higher rarity chance!) or 3 rear-room spots on 1-story buildings
    const upperY = b.floors === 2 ? baseY + 4.15 : baseY + 0.45;
    const loftZ = b.floors === 2 ? bz - b.depth * 0.5 + 2.4 : bz - hd * 0.42;
    const loftFloor: 1 | 2 = b.floors === 2 ? 2 : 1;
    const loftOffsets: Array<[number, boolean]> = [
      [-hw * 0.52, true],
      [0.0, true],
      [hw * 0.32, false]
    ];
    for (const [ox, isWeapon] of loftOffsets) {
      if (isWeapon) {
        spawns.push(makeWeaponSpawn(bx + ox, upperY, loftZ, poi.id, b.id, poi.region, loftFloor, pickWeapon(b.floors === 2)));
      } else {
        spawns.push(makeGearSpawn(bx + ox, upperY, loftZ, poi.id, b.id, poi.region, loftFloor, b.floors === 2));
      }
    }
  }

  // 2. SCATTERED MAP-WIDE LOOT ACROSS ALL 5 REGIONS & 20 POIs (~100 outdoor pickups)
  // First ensure any remaining guaranteed weapons from the 40-weapon catalog are placed cleanly
  for (let i = 0; i < 100; i++) {
    const poi = POI_DATA[i % POI_DATA.length];
    const angle = rng() * Math.PI * 2;
    const dist = 36 + rng() * 380;
    const wx = Math.max(-2250, Math.min(2250, poi.x + Math.cos(angle) * dist));
    const wz = Math.max(-2250, Math.min(2250, poi.z + Math.sin(angle) * dist));
    const wy = heightmap.getHeight(wx, wz);
    if (wy < 2.0) {
      // Keep outdoor loot cleanly above sea level
      continue;
    }

    const forceWeapon = remainingGuaranteed.length > 0 || rng() < 0.58;
    if (forceWeapon) {
      const w =
        remainingGuaranteed.length > 0
          ? remainingGuaranteed.shift()!
          : pickWeapon(false);
      spawns.push(makeWeaponSpawn(wx, wy + 0.35, wz, poi.id, null, poi.region, 1, w));
    } else {
      spawns.push(makeGearSpawn(wx, wy + 0.35, wz, poi.id, null, poi.region, 1, false));
    }
  }

  
    // 2B. V6.0 Ground-Level Loot Spread: Outside all 22 main areas AND everywhere across the 5x5 km map ground
    for (let pIdx = 0; pIdx < POI_DATA.length; pIdx++) {
      const poi = POI_DATA[pIdx];
      for (let g = 0; g < 6; g++) {
        const ang = (g / 6) * Math.PI * 2 + rng() * 0.45;
        const rad = 14 + rng() * 58;
        const gx = Math.max(-2320, Math.min(2320, poi.x + Math.cos(ang) * rad));
        const gz = Math.max(-2320, Math.min(2320, poi.z + Math.sin(ang) * rad));
        const gy = heightmap.getHeight(gx, gz);
        if (gy < 2.2) continue;
        const roll = rng();
        if (roll < 0.62) {
          const rarity = pickRarity(rng, false);
          const pool = weaponsByRarity[rarity];
          const w = pool[Math.floor(rng() * pool.length)] ?? WEAPON_CATALOG[0];
          spawns.push({
            id: `ground_poi_${pIdx}_${g}`,
            kind: 'weapon',
            itemId: w.id,
            displayName: w.name,
            categoryLabel: w.category,
            rarity: w.rarity,
            quantity: 1,
            x: gx,
            y: gy + 0.16,
            z: gz,
            poiId: poi.id,
            buildingId: null,
            regionId: poi.region,
            floor: 1,
            collected: false
          });
        } else if (roll < 0.82) {
          spawns.push({
            id: `ground_gloo_${pIdx}_${g}`,
            kind: 'gloo_wall',
            itemId: 'gloo_wall_pack',
            displayName: 'Smart Gloo Wall ×2',
            categoryLabel: 'Tactical Cover',
            rarity: 'Uncommon',
            quantity: 2,
            x: gx,
            y: gy + 0.16,
            z: gz,
            poiId: poi.id,
            buildingId: null,
            regionId: poi.region,
            floor: 1,
            collected: false
          });
        } else {
          const med = MEDICAL_CATALOG[Math.floor(rng() * MEDICAL_CATALOG.length)];
          spawns.push({
            id: `ground_med_${pIdx}_${g}`,
            kind: 'medical',
            itemId: med.id,
            displayName: med.name,
            categoryLabel: 'Medical',
            rarity: 'Common',
            quantity: 1,
            x: gx,
            y: gy + 0.16,
            z: gz,
            poiId: poi.id,
            buildingId: null,
            regionId: poi.region,
            floor: 1,
            collected: false
          });
        }
      }
    }

    // 2C. Open-World Ground Dispersion across all 5 regions (roadsides, hills, beaches, fields)
    for (let k = 0; k < 120; k++) {
      const gx = (rng() - 0.5) * 4300;
      const gz = (rng() - 0.5) * 4300;
      const sample = heightmap.sample(gx, gz);
      if (sample.height < 2.2 || sample.isWater) continue;
      const roll = rng();
      if (roll < 0.65) {
        const rarity = pickRarity(rng, false);
        const pool = weaponsByRarity[rarity];
        const w = pool[Math.floor(rng() * pool.length)] ?? WEAPON_CATALOG[0];
        spawns.push({
          id: `open_ground_wpn_${k}`,
          kind: 'weapon',
          itemId: w.id,
          displayName: w.name,
          categoryLabel: w.category,
          rarity: w.rarity,
          quantity: 1,
          x: gx,
          y: sample.height + 0.16,
          z: gz,
          poiId: null,
          buildingId: null,
          regionId: sample.dominantRegion,
          floor: 1,
          collected: false
        });
      } else {
        spawns.push({
          id: `open_ground_gloo_${k}`,
          kind: 'gloo_wall',
          itemId: 'gloo_wall_pack',
          displayName: 'Smart Gloo Wall ×2',
          categoryLabel: 'Tactical Cover',
          rarity: 'Common',
          quantity: 2,
          x: gx,
          y: sample.height + 0.16,
          z: gz,
          poiId: null,
          buildingId: null,
          regionId: sample.dominantRegion,
          floor: 1,
          collected: false
        });
      }
    }

    return spawns;
}

export function summarizeLootDistribution(spawns: WorldLootSpawn[]): LootDistributionSummary {
  const rarityCounts: Record<Rarity, number> = { Common: 0, Uncommon: 0, Rare: 0, Epic: 0, Legendary: 0 };
  const weaponRarityCounts: Record<Rarity, number> = { Common: 0, Uncommon: 0, Rare: 0, Epic: 0, Legendary: 0 };
  const uniqueWeapons = new Set<string>();
  const buildings = new Set<string>();
  let inBuildings = 0;
  let scattered = 0;
  let weaponTotal = 0;

  for (const s of spawns) {
    rarityCounts[s.rarity]++;
    if (s.buildingId) {
      inBuildings++;
      buildings.add(s.buildingId);
    } else {
      scattered++;
    }
    if (s.kind === 'weapon') {
      weaponTotal++;
      uniqueWeapons.add(s.itemId);
      weaponRarityCounts[s.rarity]++;
    }
  }

  return {
    totalSpawns: spawns.length,
    concentratedIn22Buildings: inBuildings,
    scatteredMapWide: scattered,
    weaponSpawnsTotal: weaponTotal,
    uniqueWeaponsSpawned: uniqueWeapons.size,
    rarityCounts,
    weaponRarityCounts,
    buildingsCovered: buildings.size
  };
}

/**
 * Runtime 3D World Loot Manager:
 * - Distance-culls pickups beyond 85m so weak phones render only nearby loot (< 15 active nodes at a time).
 * - Lazy-loads and template-caches actual Arsenal weapon .glb models with instant identifiable silhouettes.
 * - Provides one-key pickup (`E`) directly into InventoryManager.
 */
export class WorldLootManager {
  public readonly group = new THREE.Group();
  public readonly spawns: WorldLootSpawn[];

  private readonly activeMeshes = new Map<string, THREE.Group>();
  private readonly glbTemplates = new Map<string, THREE.Group>();
  private readonly glbLoading = new Set<string>();
  private readonly loader = new GLTFLoader();
  private readonly ringGeo = new THREE.RingGeometry(0.28, 0.38, 16);
  private readonly ringMats = new Map<Rarity, THREE.MeshBasicMaterial>();
  private readonly crateGeo = new THREE.BoxGeometry(0.42, 0.26, 0.30);
  private time = 0;
  private cullRadiusSq = 85 * 85;
  private labelRadiusSq = 28 * 28;

  constructor(heightmap: VeyraHeightmap, seed = 202604) {
    this.group.name = 'veyra_world_loot';
    this.spawns = generateWorldLootSpawns(heightmap, seed);
    for (const r of ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as Rarity[]) {
      this.ringMats.set(
        r,
        new THREE.MeshBasicMaterial({
          color: RARITY_COLORS[r],
          side: THREE.DoubleSide
        })
      );
    }
  }

  public setCullDistance(meters: number): void {
    this.cullRadiusSq = meters * meters;
  }

  private ensureWeaponGLB(weaponId: string, modelUrl: string): void {
    if (this.glbTemplates.has(weaponId) || this.glbLoading.has(weaponId)) return;
    if (typeof window === 'undefined') return;
    this.glbLoading.add(weaponId);
    const fullUrl = modelUrl.startsWith('./') || modelUrl.startsWith('/') ? modelUrl : `./${modelUrl}`;
    this.loader.load(
      fullUrl,
      (gltf) => {
        this.glbLoading.delete(weaponId);
        const tpl = gltf.scene;
        tpl.scale.setScalar(1.35);
        this.glbTemplates.set(weaponId, tpl);
        // Upgrade any currently visible silhouettes of this weapon
        for (const s of this.spawns) {
          if (!s.collected && s.kind === 'weapon' && s.itemId === weaponId) {
            const node = this.activeMeshes.get(s.id);
            if (node) {
              const oldModel = node.getObjectByName('loot_model');
              if (oldModel) node.remove(oldModel);
              const clone = tpl.clone(true);
              clone.name = 'loot_model';
              clone.position.y = 0.28;
              node.add(clone);
            }
          }
        }
      },
      undefined,
      () => {
        this.glbLoading.delete(weaponId);
      }
    );
  }

  private buildLootNode(s: WorldLootSpawn): THREE.Group {
    const node = new THREE.Group();
    node.position.set(s.x, s.y, s.z);

    // Rarity halo ring on floor/table
    const ring = new THREE.Mesh(this.ringGeo, this.ringMats.get(s.rarity)!);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.03;
    node.add(ring);

    if (s.kind === 'weapon') {
      const def = getWeaponById(s.itemId);
      const tpl = this.glbTemplates.get(s.itemId);
      const model = tpl
        ? tpl.clone(true)
        : makeCategorySilhouette(def?.category ?? 'AR', RARITY_COLORS[s.rarity]);
      model.name = 'loot_model';
      model.position.y = 0.28;
      node.add(model);
      if (def && !tpl) {
        this.ensureWeaponGLB(def.id, def.model);
      }
    } else {
      const box = new THREE.Mesh(
        this.crateGeo,
        new THREE.MeshStandardMaterial({
          color: RARITY_COLORS[s.rarity],
          roughness: 0.55,
          metalness: 0.25
        })
      );
      box.name = 'loot_model';
      box.position.y = 0.22;
      node.add(box);
    }

    const label = createLabelSprite(s.displayName, s.categoryLabel, s.rarity);
    if (label) {
      label.name = 'loot_label';
      label.visible = false;
      node.add(label);
    }

    return node;
  }

  public update(playerX: number, playerY: number, playerZ: number, dt: number): WorldLootSpawn | null {
    this.time += dt;
    let nearest: WorldLootSpawn | null = null;
    let nearestDistSq = 3.8 * 3.8;

    for (const s of this.spawns) {
      if (s.collected) {
        const existing = this.activeMeshes.get(s.id);
        if (existing) {
          this.group.remove(existing);
          this.activeMeshes.delete(s.id);
        }
        continue;
      }

      const dx = s.x - playerX;
      const dz = s.z - playerZ;
      const distSq2D = dx * dx + dz * dz;

      if (distSq2D <= this.cullRadiusSq) {
        let node = this.activeMeshes.get(s.id);
        if (!node) {
          node = this.buildLootNode(s);
          this.group.add(node);
          this.activeMeshes.set(s.id, node);
        }
        const model = node.getObjectByName('loot_model');
        if (model) {
          model.rotation.y = this.time * 1.15;
          model.position.y = 0.28 + Math.sin(this.time * 2.4 + s.x) * 0.04;
        }
        const label = node.getObjectByName('loot_label');
        if (label) {
          label.visible = distSq2D <= this.labelRadiusSq;
        }

        const dy = s.y - playerY;
        const distSq3D = distSq2D + dy * dy;
        if (distSq3D < nearestDistSq) {
          nearestDistSq = distSq3D;
          nearest = s;
        }
      } else {
        const existing = this.activeMeshes.get(s.id);
        if (existing) {
          this.group.remove(existing);
          this.activeMeshes.delete(s.id);
        }
      }
    }

    return nearest;
  }

  public pickupItem(spawn: WorldLootSpawn, inventory: InventoryManager): { ok: boolean; message: string } {
    if (spawn.collected) return { ok: false, message: 'Already collected.' };

    if (spawn.kind === 'gloo_wall') {
      spawn.collected = true;
      return { ok: true, message: `Picked up ${spawn.displayName}` };
    }
    if (spawn.kind === 'weapon') {
      const def = getWeaponById(spawn.itemId);
      if (!def) return { ok: false, message: 'Unknown weapon.' };
      const slot = def.category === 'Pistol'
        ? 'sidearm'
        : !inventory.getState().primary
          ? 'primary'
          : !inventory.getState().secondary
            ? 'secondary'
            : 'primary';
      inventory.equipWeapon(slot, def.id);
      spawn.collected = true;
      return { ok: true, message: `Equipped ${def.name} (${def.category} • ${def.rarity}) in ${slot.toUpperCase()}` };
    }

    if (spawn.kind === 'armor') {
      inventory.equipArmor(spawn.itemId);
      spawn.collected = true;
      return { ok: true, message: `Equipped ${spawn.displayName} (${spawn.rarity})` };
    }

    if (spawn.kind === 'backpack') {
      const res = inventory.equipBackpack(spawn.itemId as 'backpack_lv1' | 'backpack_lv2' | 'backpack_lv3');
      if (res.ok) spawn.collected = true;
      return { ok: res.ok, message: res.ok ? `Equipped ${spawn.displayName}` : (res.reason ?? 'Cannot equip backpack') };
    }

    const res = inventory.addItem(spawn.itemId, spawn.quantity);
    if (res.ok) spawn.collected = true;
    return { ok: res.ok, message: res.ok ? `Picked up ${spawn.displayName} ×${spawn.quantity}` : (res.reason ?? 'Pack full') };
  }

  public getActiveMeshCount(): number {
    return this.activeMeshes.size;
  }

  public dispose(): void {
    for (const node of this.activeMeshes.values()) {
      this.group.remove(node);
    }
    this.activeMeshes.clear();
    this.ringGeo.dispose();
    this.crateGeo.dispose();
    for (const m of this.ringMats.values()) m.dispose();
    this.ringMats.clear();
  }
}
