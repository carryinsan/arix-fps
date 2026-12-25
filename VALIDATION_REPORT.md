# VEYRA V2.8 — Validation Report

> **Verification Note:** The build and unit/integration test outputs below are **project-reported results** executed directly against the V2.8 source tree in the build environment. Live GPU frame rates and Playwright browser visual-regression runs require a local browser/GPU environment and are not claimed from this headless build environment.

## 1. Build, Syntax & TypeScript Verification

- **`node --check scripts/visual-qa.mjs`:** Passed with **0 syntax errors**.
- **`npm run typecheck` (`tsc --noEmit`):** Passed with **0 errors**.
- **`npm run build` (`tsc --noEmit && vite build`):** Passed cleanly (`45 modules transformed`, built in `2.63s`).
  - `dist/index.html`: `6.63 kB` (gzip `2.15 kB`)
  - `dist/assets/index-*.css`: `11.67 kB` (gzip `2.85 kB`)
  - `dist/assets/index-*.js`: `191.19 kB` (gzip `58.29 kB`)
  - `dist/assets/three-*.js`: `530.60 kB` (gzip `134.31 kB`)
  - `dist/assets/rapier-*.js`: `2,056.49 kB` (gzip `765.59 kB`)

## 2. Automated Test Results (`vitest run`)

**8 / 8 test files passed — 23 / 23 tests passed**

| Test File | Tests | What Is Verified |
| --- | --- | --- |
| `src/tests/assets.test.ts` | 3 | Parses binary glTF 2.0 JSON+BIN chunks, loads all 7 `.glb` files through Three.js `GLTFLoader.parse()`, validates PNG `IHDR`/`IDAT`/`IEND` chunks (512×512, 8-bit), and asserts exact **22** PNG parity between filesystem and `TEXTURE_MANIFEST`. |
| `src/tests/terrain.test.ts` | 5 | World dimensions, 5-region elevations, matching LOD-0 seams, mixed-LOD (`LOD-0`↔`LOD-1`, `LOD-1`↔`LOD-2`) shared-vertex alignment + 12 m skirt coverage, and all 20 POIs above sea level. |
| `src/tests/teardown.test.ts` | 4 | Idempotent GPU resource disposal across `WaterSystem`, `InfrastructureSystem`, `VegetationSystem`, and `VeyraLighting` (verifying every geometry, material, and light is disposed once and never double-disposed). |
| `src/tests/streaming.test.ts` | 3 | 3-state district LOD streaming, shared GLB geometry survival across district unloads, and `ArchitecturalPalette.dispose()` ownership without double-disposing `TextureManager` cache. |
| `src/tests/benchmark.test.ts` | 3 | Nearest-rank percentile indexing (`ceil(p * n) - 1`), distinction between true `onePercentLowFps` (`1000 / mean(slowest 1% frames)`) and `p99Fps` (`1000 / p99FrameMs`), and 5-region `BenchmarkRunner` report schema. |
| `src/tests/coordinates.test.ts` | 3 | All 20 approved POI IDs, exact `(X, Z)` coordinates, and island bounds. |
| `src/tests/physics.test.ts` | 1 | Rapier 3D WASM initialization, simulation stepping, and terrain ground contact. |
| `src/tests/weather.test.ts` | 1 | 600-frame fog convergence across `regional`, `mist`, `rain`, and `clear` modes without exponential drift. |

## 3. Verified Asset Inventory

- **7 static modular `.glb` models** (92–588 triangles, unrigged, multi-primitive glTF 2.0).
- **22 tileable 512 × 512 PNG PBR texture maps** across 7 material categories (`asphalt`: 3, `concrete`: 4, `glass`: 4, `metal`: 3, `stone`: 3, `terrain`: 2, `timber`: 3).
