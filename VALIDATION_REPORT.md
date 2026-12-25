# VEYRA v3.7.0 — Automated Validation Report

This report records only commands and assertions actually executed against the **VEYRA v3.7.0** codebase prior to packaging.

## 1. Executed Build & Static Checks

| Check | Command | Result |
| :--- | :--- | :--- |
| QA Script Syntax | `node --check scripts/visual-qa.mjs` | **PASS** (0 syntax errors) |
| TypeScript Check | `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) |
| Production Bundle | `npm run build` (`tsc --noEmit && vite build`) | **PASS** (49 modules transformed in 2.84s) |

### Production Bundle Output (`dist/`)
- `dist/index.html`: `6.62 kB` (`2.14 kB` gzip)
- `dist/assets/index-Oh_WMeTd.css`: `11.67 kB` (`2.85 kB` gzip)
- `dist/assets/index-CNo2mnjq.js`: `209.18 kB` (`63.75 kB` gzip)
- `dist/assets/three-BY-9xpX0.js`: `531.04 kB` (`134.44 kB` gzip)
- `dist/assets/rapier-DpxwuBBO.js`: `2,056.49 kB` (`765.59 kB` gzip)

## 2. Executed Unit & Integration Tests (`vitest run`)

**Result**: **10/10 test files passed — 29/29 tests passed** (5.18s).

| Test Suite | Tests | Scope Verified |
| :--- | :---: | :--- |
| `src/tests/assets.test.ts` | 4 | All 14 GLB models parse via `GLTFLoader` with `TEXCOORD_0` UVs & embedded PNG textures; all 28 PNG PBR textures match 2048px/1024px dimensions; 100% of manifest GLBs are actively wired in `POIGenerator.ts`; `ASSETS_LICENSE.md` paths and `CC0-1.0` licenses match 1-to-1 |
| `src/tests/roads.test.ts` | 2 | Every triangle on all highway and railway surfaces has strictly upward (`+Y`) front-face normals (fixing the road transparency/back-face culling bug), and a real Rapier 3D player walks smoothly onto and along Meridian highway |
| `src/tests/interiors.test.ts` | 2 | Unobstructed doorway clearance plus real Rapier 3D player capsule walk-through traversal into Meridian Central Lobby, Lantern Market Covered Hall, and Greenline Botanical Conservatory (and solid back-wall collision stop) |
| `src/tests/streaming.test.ts` | 4 | 3-state district LOD streaming, GPU shared-resource protection, and true distance-based on-demand regional GLB streaming (`meridian` at startup, distant regions loaded on proximity) |
| `src/tests/terrain.test.ts` | 5 | Deterministic heightmap, 16×16 chunk bounds, and adjacent/mixed-LOD edge-seam continuity |
| `src/tests/teardown.test.ts` | 4 | Complete, idempotent GPU resource and collider teardown across `InfrastructureSystem`, `WaterSystem`, `VegetationSystem`, and `WeatherSystem` |
| `src/tests/benchmark.test.ts` | 3 | 5-region benchmark camera route, version `3.7.0` metadata, and telemetry math |
| `src/tests/coordinates.test.ts` | 3 | All 20 immutable POI IDs, `(X, Z)` coordinates, and 5 exact region names |
| `src/tests/physics.test.ts` | 1 | Rapier 3D WASM world initialization, gravity, and ground collision |
| `src/tests/weather.test.ts` | 1 | Non-compounding fog target calculation across regional weather presets |

## 3. Items Requiring Local GPU Verification
- Live WebGL2 frame rates (Avg FPS / 1% low FPS) and visual screenshot inspection on a GTX 1650 (4 GB VRAM) laptop were not executed in this headless container; run `npm run dev` or `npm run qa:visual -- --update-baselines` locally after installing Playwright to capture real GPU telemetry.
