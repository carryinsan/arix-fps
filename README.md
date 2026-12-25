# VEYRA Island — V2.8 Final Reliability Release

An original **5 × 5 km** 3D browser-based island world built with **TypeScript, Vite, Three.js, and Rapier 3D (WASM)**, deployable statically to GitHub + Vercel Hobby.

> **Scope (Map & Environment Only):** V2.8 is the final pre-V3 reliability and QA maintenance release. Character models, combat, weapons, inventory, multiplayer, and backend databases remain intentionally out of scope.

## What V2.8 Completes Over V2.7

1. **Engine-Wide GPU Resource Teardown (`WaterSystem.ts`, `InfrastructureSystem.ts`, `VegetationSystem.ts`, `Lighting.ts`, `WorldEngine.ts`)** — Added idempotent `dispose()` methods across every world subsystem (disposing geometries, materials, canvas textures, shadow maps, and detaching lights/sky/fog cleanly without double-disposing shared resources), wired into `WorldEngine.dispose()` and verified by `src/tests/teardown.test.ts`.
2. **Genuine Visual Regression & Browser Integration QA (`scripts/visual-qa.mjs`)** — Upgraded the Playwright QA script with zero-dependency PNG pixel diffing against approved `qa-baselines/` images (configurable `--max-diff-pct` and `--channel-tol`), strict failure on failed network requests (`requestfailed`, HTTP `>= 400`), JavaScript/WebGL errors, missing baselines, or incomplete 5-region benchmark reports.
3. **Corrected Benchmark Percentile & 1% Low Methodology (`src/quality/BenchmarkRunner.ts`)** — Uses nearest-rank percentile indexing (`clamp(ceil(p * n) - 1, 0, n - 1)`) and reports **both** true `onePercentLowFps` (`1000 / mean(slowest ceil(0.01 * n) frames)`) and percentile-derived `p99Fps` (`1000 / p99FrameMs`), alongside `p95FrameMs` and `p99FrameMs`.
4. **Verified Asset Inventory Parity (`ASSETS_LICENSE.md`, `src/tests/assets.test.ts`)** — Corrected documentation to the exact verified count of **22** bundled 512 × 512 PNG texture maps across 7 material categories and **7** static modular `.glb` models, enforced 1:1 between filesystem and manifest in automated tests.

## World Overview (Preserved Exactly)

- **Dimensions:** 5,000 m × 5,000 m (`-2500` to `+2500` on X and Z, `16 × 16` streaming terrain chunks).
- **5 Regions:** Frostpeak Highlands, Glasswater Coast, Meridian Basin, Emberline District, Suncoast Peninsula.
- **20 Districts / POIs:** All 20 approved names, IDs, and `(X, Z)` coordinates preserved identically.
- **3 Exploration Modes:** 2D Interactive Overview (Mode A), First-Person Rapier Physics Explorer (Mode B), and 3D Orbit World Inspection (Mode C).

## Quick Start & Verification

```bash
npm install
npm run dev          # Local development server
npm run typecheck    # tsc --noEmit
npm test             # vitest run (8 files, 23 tests)
npm run build        # tsc --noEmit && vite build
```

## Running Browser Visual Regression & GPU QA Locally

```bash
npm run build && npm run preview
# Capture approved reference baselines first:
node scripts/visual-qa.mjs http://localhost:4173 --update-baselines
# Run strict visual regression + network/WebGL/benchmark verification:
node scripts/visual-qa.mjs http://localhost:4173 --max-diff-pct=1.5 --channel-tol=12
```
