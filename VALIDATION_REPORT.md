# VEYRA v3.6.0 — Automated Validation Report

This report records only commands and assertions actually executed against the **VEYRA v3.6.0** codebase prior to packaging.

## 1. Executed Build & Static Checks

| Check | Command | Result |
| :--- | :--- | :--- |
| QA Script Syntax | `node --check scripts/visual-qa.mjs` | **PASS** (0 syntax errors) |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) |
| Production Bundle | `npm run build` (`tsc --noEmit && vite build`) | **PASS** (50 modules transformed in 2.76s) |

### Production Bundle Output (`dist/`)
- `dist/index.html`: `6.62 kB` (`2.14 kB` gzip)
- `dist/assets/index-Oh_WMeTd.css`: `11.67 kB` (`2.85 kB` gzip)
- `dist/assets/index-J4fvK5Sz.js`: `201.60 kB` (`61.35 kB` gzip)
- `dist/assets/three-Bmrwezna.js`: `530.61 kB` (`134.32 kB` gzip)
- `dist/assets/rapier-DpxwuBBO.js`: `2,056.49 kB` (`765.59 kB` gzip)

## 2. Executed Unit & Integration Tests (`vitest run`)

**Result**: **9/9 test files passed — 24/24 tests passed** (4.00s).

| Test Suite | Tests | Scope Verified |
| :--- | :---: | :--- |
| `src/tests/assets.test.ts` | 3 | All 12 GLB models parse via `GLTFLoader`, all 28 PNG PBR textures match 1024px/512px dimensions, and total asset size passes `AssetBudget` |
| `src/tests/terrain.test.ts` | 5 | Deterministic heightmap, 16×16 chunk bounds, and adjacent/mixed-LOD edge-seam continuity |
| `src/tests/teardown.test.ts` | 4 | Safe disposal without corrupting shared `ArchitecturalPalette` or cached GLB GPU resources |
| `src/tests/streaming.test.ts` | 3 | Distance-based district LOD streaming and `AssetStreamingQueue` deduplication |
| `src/tests/benchmark.test.ts` | 3 | 5-region benchmark camera route, version `3.6.0` metadata, and telemetry math |
| `src/tests/coordinates.test.ts` | 3 | All 20 immutable POI IDs, `(X, Z)` coordinates, and 5 exact region names |
| `src/tests/interiors.test.ts` | 1 | Unobstructed doorway clearance and solid back-wall colliders for Meridian Central Lobby, Lantern Market Covered Hall, and Greenline Botanical Conservatory |
| `src/tests/physics.test.ts` | 1 | Rapier 3D WASM world initialization, gravity, and ground collision |
| `src/tests/weather.test.ts` | 1 | Non-compounding fog target calculation across regional weather presets |

## 3. Items Requiring Local GPU Verification
- Live WebGL2 frame rates (Avg FPS / 1% low FPS) and visual screenshot inspection on a GTX 1650 (4 GB VRAM) laptop were not executed in this headless container; run `npm run dev` or `npm run qa:visual` locally to capture real GPU telemetry.
