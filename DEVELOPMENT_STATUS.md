# VEYRA Island — Development Status (V2.8)

**Current Release:** `2.8.0` — Final Reliability Release (Pre-V3 Milestone)  
**Scope:** Map & Environment Only (no character model, combat, weapons, inventory, multiplayer, or backend database).

## Completed in V2.8

| Area | Status | Details |
| --- | --- | --- |
| Complete Engine GPU Teardown | **Completed** | Added idempotent `dispose()` to `WaterSystem`, `InfrastructureSystem`, `VegetationSystem`, and `VeyraLighting`; wired all into `WorldEngine.dispose()`. |
| Teardown Unit Tests | **Added** | `src/tests/teardown.test.ts` verifies single-disposal and idempotency across all 4 subsystems (no leaks, no double-dispose on shared materials). |
| Visual Regression & Browser QA | **Upgraded** | `scripts/visual-qa.mjs` performs pixel-level PNG regression diffs against `qa-baselines/`, fails on HTTP >= 400 / failed network requests, JS/WebGL errors, missing baselines, or incomplete benchmark output. |
| Benchmark Percentile Math | **Fixed** | `BenchmarkRunner.ts` uses nearest-rank percentile indexing (`ceil(p * n) - 1`) and reports both true `onePercentLowFps` (mean of slowest 1% frames) and `p99Fps` (`1000 / p99FrameMs`). |
| Asset Inventory Accuracy | **Fixed** | Corrected docs to exact verified **22** PNG textures (512 × 512) and **7** static modular `.glb` models, enforced 1:1 in `src/tests/assets.test.ts`. |
| Automated Test Suite | **Expanded** | 8 test files, 23 tests passing locally in build environment. |

## Ready for VEYRA V3.0 (Photorealistic World Edition)

V2.8 closes the pre-V3 reliability phase. Next milestone: capture your local GTX 1650 baseline via the `F3` benchmark or `scripts/visual-qa.mjs`, then begin replacing modular primitives and 512 px maps with high-detail architectural assets and 2K close-up PBR materials starting with the **Meridian City** showcase.
