# VEYRA — Living World Edition (v3.6.0)

**VEYRA** is an original 5,000 m × 5,000 m 3D browser-based island world built with **TypeScript 5.7**, **Three.js 0.170**, **Vite 6**, and **Rapier 3D 0.14 (WASM)**. It is engineered as a static frontend application deployable directly to GitHub and Vercel Hobby.

> **Scope**: V3.6.0 focuses strictly on world realism, architecture, interiors, lighting, vegetation, streaming, and performance reliability. Character models, combat, inventory, and multiplayer are reserved for future V4/V5 milestones.

## Preserved World Foundation
- **Island Dimensions**: `5000 m × 5000 m` (`-2500` to `+2500` on X and Z)
- **Terrain Streaming**: `16 × 16` chunk grid (`312.5 m` per chunk) with 3 LOD levels and crack-free mixed-LOD edge stitching
- **5 Geographical Regions**: `Frostpeak Highlands`, `Glasswater Coast`, `Meridian Basin`, `Emberline District`, `Suncoast Peninsula`
- **20 Named POIs**: All 20 original POI IDs and `(X, Z)` coordinates preserved identically from V1–V2.8
- **3 Exploration Modes**: 2D World Overview, First-Person Rapier Physics Exploration, and 3D Orbit Inspection

## What's New in V3.0.0 – V3.6.0
- **V3.0.0–V3.0.1 Asset & Budget Pipeline**: Expanded `public/assets/` to **12 multi-primitive static GLB models** (120–1,536 triangles) and **28 tileable PNG PBR textures** (6 hero sets at 1024×1024 + 3 regional/terrain sets at 512×512, ~6.5 MB total), plus `AssetBudget.ts` and `AssetStreamingQueue.ts`.
- **V3.1.0–V3.1.1 Meridian Basin & Walk-In Interiors**: Upgraded Meridian City, Clocktower Plaza, Lantern Market, and Greenline Gardens with hero GLB architecture (`skyscraper_module`, `residential_tower`, `clocktower_hero`, `shopfront_block`) and **3 accessible walk-in interiors** (`Meridian Central Lobby`, `Lantern Market Covered Hall`, `Greenline Botanical Conservatory`) with verified unobstructed doorways and solid perimeter colliders.
- **V3.2.0–V3.3.0 Four-Region Realism Pass**: Added regional `sandstone` and `plaster` PBR materials and wired `observatory_dome`, `chalet_module`, `cargo_crane`, `shipping_container`, `alpine_pine`, and `tropical_palm` across Frostpeak Highlands, Glasswater Coast, Emberline District, and Suncoast Peninsula.
- **V3.4.0–V3.5.0 Atmospheric & Living World Systems**: Added PMREM `RoomEnvironment` image-based lighting (`EnvironmentLighting.ts`) for realistic reflections on glass and metal, plus GPU vertex-shader canopy sway (`FoliageWind.ts`) driven continuously in `WorldEngine`.
- **V3.6.0 Release Hardening**: Full TypeScript check, 9 Vitest test suites (24 tests including walk-in doorway clearance and shared-resource disposal), clean Vite production build, and updated five-region browser visual QA script (`scripts/visual-qa.mjs`).

## Local Development & Verification

```bash
npm install
npm run dev          # Launch local Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Run all 9 Vitest test suites (24 tests)
npm run build        # Production build (dist/)
```

### Optional Local Browser Visual QA (requires Playwright)
```bash
npx playwright install chromium
npm run qa:visual
```
Captures screenshots and telemetry across all 5 regions into `qa-artifacts/`.

## Deployment (GitHub + Vercel Hobby)
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- No backend server or environment secrets are required.
