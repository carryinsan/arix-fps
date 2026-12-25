# VEYRA — Development Status (v3.6.0)

| Milestone | Status | Summary |
| :--- | :---: | :--- |
| **V1.0** | Complete | 5×5 km procedural island, 5 regions, 20 POIs, 16×16 terrain LOD, Rapier physics, 2D Overview & FP Explorer |
| **V2.0–V2.8** | Complete | Modular PBR & GLB pipeline, weather, 3D Orbit Inspection, GPU resource ownership, mixed-LOD seam tests, benchmark & visual QA scripts |
| **V3.0.0** | Complete | V3 asset architecture: 12 static GLB models (120–1,536 tris), 28 PNG PBR textures (1024px hero + 512px regional), `AssetBudget.ts` |
| **V3.0.1** | Complete | Priority-ordered background `AssetStreamingQueue.ts` and manifest integrity tests |
| **V3.1.0** | Complete | Meridian Basin hero architecture (`skyscraper_module`, `residential_tower`, `clocktower_hero`, `shopfront_block`) |
| **V3.1.1** | Complete | 3 accessible walk-in interiors (`Interiors.ts`) with open doorways, interior furnishings, and collider clearance tests |
| **V3.2.0** | Complete | Frostpeak Highlands & Glasswater Coast realism (`observatory_dome`, `chalet_module`, `cargo_crane`, `alpine_pine`) |
| **V3.3.0** | Complete | Emberline District & Suncoast Peninsula realism (`sandstone` & `plaster` PBR materials, `tropical_palm`, industrial & coastal props) |
| **V3.4.0** | Complete | Physically based IBL reflections via `EnvironmentLighting.ts` (PMREM `RoomEnvironment` with idempotent disposal) |
| **V3.5.0** | Complete | GPU vertex-shader foliage wind sway (`FoliageWind.ts`) integrated into `VegetationSystem` & `WorldEngine` |
| **V3.6.0** | Complete | Release polish, version sync (`3.6.0`), 9/9 Vitest suites (24/24 tests), clean `tsc` & `vite build` |

## Hardware Target
- Target baseline: **GTX 1650 (4 GB VRAM)** laptop at 1080p Medium (45–60 FPS goal, 30+ FPS 1% low goal).
- Live GPU frame-rate numbers should be captured on target hardware using the in-app **5-Region Benchmark** or `npm run qa:visual`.
