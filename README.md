# VEYRA V4.0.0 — Unified Island & Tactical Arsenal Edition

A single unified, production-verified 3D open-world island and tactical arsenal web application merging **VEYRA Island (5 × 5 km, 5 regions, 20 POIs, 22 enterable buildings)** with **VEYRA Arsenal (40 original weapons, ammunition, armor, attachments, medical, backpacks, and inventory)**.

## Key Upgrades in V4.0.0

- **Merged 40-Weapon Arsenal + Live World Loot (`src/arsenal/`, `src/world/loot/LootSystem.ts`)**:
  - All 40 weapons and their 3D `.glb` models, audio cues, ammo, armor, attachments, medical items, and backpacks are integrated directly into the 5 × 5 km island.
  - **Strict Rarity-Dispersed Spawning**: Weapon frequency strictly follows `Common (46%) > Uncommon (27%) > Rare (15%) > Epic (8%) > Legendary (4%)`, with all 40/40 unique weapons guaranteed to spawn on the island.
  - **Concentrated in All 22 Main Enterable Buildings + Scattered Map-Wide**: 220 concentrated interior spawns across all 22 enterable buildings (ground floors + higher-tier 2nd-floor lofts) plus map-wide outdoor caches across all 5 regions.
  - **Identifiable 3D Pickups & Tactical Inventory**: Each pickup renders its actual weapon `.glb` model (with instant category-distinct silhouette fallback), color-coded rarity pedestal ring, floating nameplate tag (`[RARITY] NAME • CATEGORY`), one-key pickup (`E` / `F`), and full `[I]` Tactical Inventory & Loadout Drawer.
- **100% Solid Opaque Building Interiors (`src/world/architecture/Interiors.ts`, `ModularKits.ts`)**:
  - Eliminated all translucent/transparent walls, ceilings, and balcony railings across all 22 enterable buildings.
  - Upgraded to thick `0.72 m` solid exterior walls, opaque interior plaster/wood cladding, baseboards, crown molding, structural pilasters, opaque framed reflective windows, solid steel-and-timber 2nd-floor balustrades, coffered ceilings, weapon racks, and supply crates — preserving full Rapier 3D doorway traversal and all 17 walkable staircases.
- **Weak-Phone & Mobile Precision Performance Engine (`src/quality/AdaptivePerformanceGovernor.ts`, `ModularKits.ts`)**:
  - **Static Geometry Batching (`optimizeStaticBatches`)**: Merges static building/POI meshes by material into single draw calls, slashing draw calls by >65% with zero visual loss.
  - **Auto-Detected Mobile Precision + Dynamic Resolution Scaling (DRS) + Shadow Throttling + Distance-Culled Loot (`85 m` / `62 m` mobile)**: Keeps frame pacing smooth even on entry-level phones without sacrificing solid interiors or identifiable weapons.

## Quick Start & Verification

```bash
npm install
npm run dev         # Launch locally
npm run typecheck   # TypeScript strict check (0 errors)
npm test            # Vitest automated suite (11 files, 36 tests)
npm run build       # Production Vite bundle to dist/
```

## Controls

- `W A S D` + `Shift` + `Space`: Move, sprint, and jump in First-Person mode
- `E` / `F`: Pick up nearby identifiable weapon, ammo, armor, backpack, or medical item
- `I`: Open / close Tactical Arsenal & Inventory Drawer
- `M` / Mode Bar: Switch between Topographic Overview, 3D World Inspect, and First-Person Exploration
