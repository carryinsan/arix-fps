import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { WEAPON_CATALOG } from '../arsenal/weapons/catalog';
import { InventoryManager } from '../arsenal/inventory/inventorySystem';
import {
  generateWorldLootSpawns,
  summarizeLootDistribution,
  WorldLootManager
} from '../world/loot/LootSystem';
import { ENTERABLE_BUILDINGS } from '../world/architecture/BuildingRegistry';
import { ArchitecturalPalette, StructureBuilder } from '../world/buildings/ModularKits';
import { InteriorBuilder } from '../world/architecture/Interiors';
import { AdaptivePerformanceGovernor } from '../quality/AdaptivePerformanceGovernor';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('VEYRA V4.0 Unified Arsenal, Rarity Loot, Opaque Interiors & Weak-Phone Optimization', () => {
  it('verifies all 40 Arsenal weapons and their 3D GLB assets are merged into public/', () => {
    expect(WEAPON_CATALOG).toHaveLength(40);
    for (const w of WEAPON_CATALOG) {
      const full = path.join(PUBLIC_DIR, w.model.replace(/^\.?\//, ''));
      expect(fs.existsSync(full), `Missing weapon GLB: ${w.model}`).toBe(true);
    }
  });

  it('disperses all 40 weapons by strict rarity hierarchy, concentrated in all 22 buildings & scattered map-wide', () => {
    const hm = new VeyraHeightmap(202607);
    const spawns = generateWorldLootSpawns(hm, 202604);
    const summary = summarizeLootDistribution(spawns);

    // Concentrated in all 22 enterable buildings + scattered across map
    expect(summary.buildingsCovered).toBe(22);
    expect(summary.concentratedIn22Buildings).toBe(220);
    expect(summary.scatteredMapWide).toBeGreaterThanOrEqual(60);
    expect(summary.concentratedIn22Buildings).toBeGreaterThan(summary.scatteredMapWide);

    // All 40 weapons represented on the island
    expect(summary.uniqueWeaponsSpawned).toBe(40);

    // Strict rarity hierarchy: Common > Uncommon > Rare > Epic > Legendary
    const wr = summary.weaponRarityCounts;
    expect(wr.Common).toBeGreaterThan(wr.Uncommon);
    expect(wr.Uncommon).toBeGreaterThan(wr.Rare);
    expect(wr.Rare).toBeGreaterThan(wr.Epic);
    expect(wr.Epic).toBeGreaterThanOrEqual(wr.Legendary);
    expect(wr.Legendary).toBeGreaterThanOrEqual(1);
  });

  it('guarantees all 22 upgraded building interiors use 100% solid opaque materials and batch draw calls', () => {
    const palette = new ArchitecturalPalette();
    let totalBeforeBatch = 0;
    let totalAfterBatch = 0;

    for (const spec of ENTERABLE_BUILDINGS) {
      const colliders: any[] = [];
      const b = new StructureBuilder(`test_${spec.id}`, 0, 0, 0, colliders);
      InteriorBuilder.buildEnterableBuilding(b, palette, spec);

      const before = b.group.children.length;
      totalBeforeBatch += before;

      // Verify ZERO translucent / transparent meshes inside any building interior
      b.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            expect(m.transparent, `Translucent material found in ${spec.id}`).toBe(false);
            expect(m.opacity, `Non-opaque material found in ${spec.id}`).toBe(1);
            expect(m.depthWrite, `depthWrite disabled in ${spec.id}`).toBe(true);
          }
        }
      });

      b.optimizeStaticBatches();
      const after = b.group.children.length;
      totalAfterBatch += after;
      expect(after).toBeLessThan(before);
    }

    // Verify massive draw-call reduction (>= 65% fewer draw calls across all 22 buildings)
    const reductionRatio = 1 - totalAfterBatch / totalBeforeBatch;
    expect(reductionRatio).toBeGreaterThan(0.65);
    palette.dispose();
  });

  it('picks up identifiable 3D world loot directly into InventoryManager and culls distant loot', () => {
    const hm = new VeyraHeightmap(202607);
    const lootMgr = new WorldLootManager(hm, 202604);
    const inv = new InventoryManager();

    const firstWeapon = lootMgr.spawns.find((s) => s.kind === 'weapon')!;
    expect(firstWeapon).toBeTruthy();

    // Update at weapon's exact position -> should detect nearest pickup & cull distant map items
    const nearest = lootMgr.update(firstWeapon.x, firstWeapon.y, firstWeapon.z, 0.016);
    expect(nearest).toBeTruthy();
    expect(lootMgr.getActiveMeshCount()).toBeLessThan(40); // Culls 300+ distant items for weak phones

    const res = lootMgr.pickupItem(firstWeapon, inv);
    expect(res.ok).toBe(true);
    expect(firstWeapon.collected).toBe(true);
    expect(inv.getState().primary || inv.getState().sidearm).toBeTruthy();
    lootMgr.dispose();
  });

  it('scales resolution and shadow interval dynamically under load for weak phones', () => {
    const gov = new AdaptivePerformanceGovernor();
    let lastScale = gov.getTelemetry().dynamicScale;

    // Simulate 1.2s of sluggish 25 FPS frames (dt = 0.04s)
    for (let i = 0; i < 30; i++) {
      gov.recordFrame(0.04, 1.5);
    }
    expect(gov.getTelemetry().dynamicScale).toBeLessThan(lastScale);
    expect(gov.getTelemetry().shadowUpdateInterval).toBeGreaterThanOrEqual(4);
  });
});
