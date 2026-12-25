# VEYRA v3.9.0 — Automated Validation Report

This report records only commands and assertions actually executed against the **VEYRA v3.9.0** codebase prior to packaging.

## 1. Executed Build & Static Checks

| Check | Command | Result |
| :--- | :--- | :--- |
| QA Script Syntax | `node --check scripts/visual-qa.mjs` | **PASS** (0 syntax errors; `v3.9.0` output filenames) |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) |
| Production Bundle | `npm run build` (`tsc --noEmit && vite build`) | **PASS** (50 modules transformed in 2.73s) |

### Production Bundle Output (`dist/`)
- `dist/index.html`: `6.62 kB` (`2.15 kB` gzip)
- `dist/assets/index-Oh_WMeTd.css`: `11.67 kB` (`2.85 kB` gzip)
- `dist/assets/index-BWtSN18R.js`: `217.20 kB` (`65.66 kB` gzip)
- `dist/assets/three-BY-9xpX0.js`: `531.04 kB` (`134.44 kB` gzip)
- `dist/assets/rapier-DpxwuBBO.js`: `2,056.49 kB` (`765.59 kB` gzip)

## 2. Executed Unit & Integration Tests (`vitest run`)

**Result**: **10/10 test files passed — 31/31 tests passed** (5.88s).

| Test Suite | Tests | Scope Verified |
| :--- | :---: | :--- |
| `src/tests/interiors.test.ts` | 2 | All 20 POIs have registered enterable buildings (22 total across 6 styles); real Rapier 3D player capsule walks continuously from outside through **all 22/22 doorways** and climbs **all 17/17 two-story staircases** onto 2nd-floor lofts with zero teleport shortcuts |
| `src/tests/streaming.test.ts` | 5 | 3-state district LOD streaming, GPU shared-resource protection, distance-based regional GLB streaming, and verified automatic refresh of an already-active detailed district once async regional GLBs resolve |
| `src/tests/assets.test.ts` | 4 | All **14/14 GLBs** parse via `GLTFLoader` with `TEXCOORD_0` UVs and **14/14 embedded PNG textures**; all 28 PNG PBR maps match 2K/1K dimensions; 100% wired in `POIGenerator.ts`; `ASSETS_LICENSE.md` paths & `CC0-1.0` match 1-to-1 |
| `src/tests/roads.test.ts` | 2 | Strictly upward (`+Y`) normals on every highway/rail triangle and real Rapier first-person highway walkability |
| `src/tests/physics.test.ts` | 1 | Rapier WASM grounding, anti-stuck diagonal wall-slide without locking, and anti-flying stability across sloped terrain |
| `src/tests/benchmark.test.ts` | 4 | 5-region benchmark camera route, percentile math, and `package.json` ↔ `WORLD_CONFIG.version` `3.9.0` synchronization |
| `src/tests/terrain.test.ts` | 5 | Deterministic heightmap, 16×16 chunk bounds, and adjacent/mixed-LOD edge-seam continuity |
| `src/tests/teardown.test.ts` | 4 | Complete, idempotent GPU resource & collider teardown across world systems |
| `src/tests/coordinates.test.ts` | 3 | All 20 immutable POI IDs, `(X, Z)` coordinates, and 5 exact region names |
| `src/tests/weather.test.ts` | 1 | Non-compounding fog target calculation across regional weather presets |

## 3. Items Requiring Local GPU Verification
- Playwright is not bundled in `package.json` and `qa-baselines/` is not pre-generated in this headless environment. Install Playwright locally (`npm install -D playwright && npx playwright install chromium`) and run `npm run qa:visual -- --update-baselines` on your GTX 1650 laptop to capture live WebGL2 screenshots and real GPU frame rates.
