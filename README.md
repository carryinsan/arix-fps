# VEYRA — High-Fidelity Art & Environment Edition (v3.7.0)

**VEYRA** is an original 5,000 m × 5,000 m 3D browser-based island world built with **TypeScript 5.7**, **Three.js 0.170**, **Vite 6**, and **Rapier 3D 0.14 (WASM)**, deployable statically to GitHub and Vercel Hobby.

> **Scope**: V3.7.0 is dedicated to visual realism, art quality, outdoor lighting, walkable road/bridge reliability, and distance-based asset streaming. Character models, combat, inventory, and multiplayer remain reserved for V4/V5.

## Preserved World Foundation
- **Island Dimensions**: `5000 m × 5000 m` (`-2500` to `+2500` on X and Z)
- **Terrain Streaming**: `16 × 16` chunk grid (`312.5 m` per chunk) with 3 LOD levels and crack-free mixed-LOD edge stitching
- **5 Geographical Regions**: `Frostpeak Highlands`, `Glasswater Coast`, `Meridian Basin`, `Emberline District`, `Suncoast Peninsula`
- **20 Named POIs**: All 20 original POI IDs and `(X, Z)` coordinates preserved identically from V1–V3.6
- **3 Exploration Modes**: 2D World Overview, First-Person Rapier Physics Exploration, and 3D Orbit Inspection

## Major Upgrades & Fixes in V3.7.0
- **Critical Road Bug Fixed (`InfrastructureSystem.ts`)**: Corrected inverted highway/railway triangle winding (`-Y` normals caused roads to back-face cull and turn transparent from above) to strictly upward `+Y` front faces, added solid 3D curb skirts, smoothstep walkable bridge approach ramps, and continuous Rapier deck colliders across every river bridge.
- **14 High-Detail UV-Mapped GLB Models with Embedded PNG Textures**: Upgraded all architectural, prop, and vegetation GLBs with real `TEXCOORD_0` UVs and embedded PNG PBR textures, added `coastal_lighthouse.glb` and `solar_array.glb`, and wired `alpine_pine.glb` into Frostpeak & Glasswater POIs so 100% of registered models are actively used.
- **2K Hero & 1K Regional PBR Texture Library**: Upgraded all 6 hero PBR sets (`concrete`, `asphalt`, `glass`, `metal`, `stone`, `timber`) to **2048 × 2048 (2K)** and all 3 regional/terrain sets (`terrain`, `sandstone`, `plaster`) to **1024 × 1024 (1K)** while keeping total `public/assets/` compact at ~10.97 MB.
- **Custom Outdoor Sky & Horizon PMREM IBL (`EnvironmentLighting.ts`)**: Replaced studio `RoomEnvironment` with a procedural outdoor hemisphere sky, golden solar disc, cloud horizon banks, and ocean lower hemisphere for realistic reflections on glass skyscrapers, steel, and water.
- **Multi-Tiered Island-Wide Vegetation (`VegetationSystem.ts`)**: Replaced single-cone/dodecahedron placeholders with merged multi-tiered pine boughs, clustered broadleaf crowns, arched 8-frond palm canopies, and per-instance color variation driven by `FoliageWind`.
- **True Distance-Based On-Demand Regional Streaming (`AssetManager.ts` + `WorldContentStreamer.ts`)**: Startup preloads only Meridian Basin core assets; distant regional GLB packs stream asynchronously on-demand as the camera approaches each region.
- **Richer Walk-In Interiors + Real Rapier Capsule Traversal Tests**: Added entrance canopies, wainscoting, mezzanine gallery, and coffered ceilings to the 3 walk-in halls, verified with a real Rapier 3D capsule walk-through test in `src/tests/interiors.test.ts`.
- **Unified Licensing & Path Verification**: Added root `LICENSE` (MIT code / CC0-1.0 assets) and automated path/license checks between `AssetManifest.ts` and `ASSETS_LICENSE.md`.

## Local Development & Verification

```bash
npm install
npm run dev          # Launch local Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Run all 10 Vitest test suites (29 tests)
npm run build        # Production build (dist/)
```

### Optional Local Browser Visual QA (requires Playwright)
```bash
npm install -D playwright
npx playwright install chromium
npm run qa:visual -- --update-baselines   # First run: capture baselines
npm run qa:visual                         # Subsequent runs: compare against baselines
```
