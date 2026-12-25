# VEYRA — Verified Full-Traversal & Interior Architecture Edition (v3.9.0)

**VEYRA** is an original 5,000 m × 5,000 m 3D browser-based island world built with **TypeScript 5.7**, **Three.js 0.170**, **Vite 6**, and **Rapier 3D 0.14 (WASM)**, deployable statically to GitHub and Vercel Hobby.

> **Scope**: V3.9.0 delivers end-to-end verified continuous Rapier traversal across all 22 designated enterable buildings spanning all 20 island POIs, richer 2-story interior layouts, verified async regional asset streaming refresh, and 14/14 embedded-texture GLB models. Distant skyline towers remain exterior landmarks to protect GPU frame rates; character models, combat, inventory, and multiplayer remain reserved for V4/V5.

## Preserved World Foundation
- **Island Dimensions**: `5000 m × 5000 m` (`-2500` to `+2500` on X and Z)
- **Terrain Streaming**: `16 × 16` chunk grid (`312.5 m` per chunk) with 3 LOD levels and crack-free mixed-LOD edge stitching
- **5 Geographical Regions**: `Frostpeak Highlands`, `Glasswater Coast`, `Meridian Basin`, `Emberline District`, `Suncoast Peninsula`
- **20 Named POIs**: All 20 original POI IDs and `(X, Z)` coordinates preserved identically from V1–V3.8
- **3 Exploration Modes**: 2D World Overview, First-Person Rapier Physics Exploration, and 3D Orbit Inspection

## What's New & Verified in V3.9.0
- **Continuous End-to-End Rapier Traversal Across All 22 Enterable Buildings (`interiors.test.ts`)**: Every single one of the 22 registered enterable buildings across all 20 POIs (17 two-story + 5 single-story) is verified by spawning a real Rapier 3D player capsule **outside** the entrance, walking continuously through the open doorway, navigating to the East staircase (with zero teleport shortcuts), climbing all 11 steps onto the 2nd-floor loft, and stopping at the solid North back wall.
- **Richer 2-Story Multi-Room Interior Architecture (`Interiors.ts`)**: Added West-wing room partition archways, glazed clerestory window bands, and furnished 2nd-floor lofts across all 17 two-story enterable buildings.
- **Verified Async Regional Streaming Refresh (`streaming.test.ts`)**: Automated test proves that when an asynchronously requested regional GLB pack finishes loading after arrival, `WorldContentStreamer` automatically rebuilds the already-active detailed district with the real GLB mesh.
- **True 14/14 Embedded-Texture GLBs (`assets.test.ts`)**: Added an embedded brushed-metal PNG texture to `street_lamp.glb` and tightened `assets.test.ts` to strictly assert `14/14` embedded-texture GLB models.
- **Updated Visual QA Script & Synchronized `3.9.0` Metadata**: Replaced all legacy `v3.6` output filenames in `scripts/visual-qa.mjs` with `v3.9.0` and synchronized version `3.9.0` across `package.json`, `package-lock.json`, `WORLD_CONFIG.version`, UI, and tests.

## Local Development & Verification

```bash
npm install
npm run dev          # Launch local Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Run all 10 Vitest test suites (31 tests)
npm run build        # Production build (dist/)
```

### Optional Local Browser Visual QA (Playwright installed separately)
```bash
npm install -D playwright
npx playwright install chromium
npm run qa:visual -- --update-baselines   # First run: capture v3.9.0 baselines
npm run qa:visual                         # Subsequent runs: compare against baselines
```
