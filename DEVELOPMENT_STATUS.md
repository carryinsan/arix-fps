# VEYRA — Development Status (v3.9.0)

| Milestone | Status | Summary |
| :--- | :---: | :--- |
| **V1.0–V2.8** | Complete | 5×5 km procedural island, 5 regions, 20 POIs, 16×16 terrain LOD, Rapier physics, PBR & GLB pipeline, GPU teardown |
| **V3.0–V3.8** | Complete | 14 UV-mapped GLBs, 2K hero / 1K regional PBR maps, outdoor sky PMREM IBL, multi-tiered foliage, rigid unburied roads, anti-stuck/anti-flying physics, 22 enterable buildings across all 20 POIs |
| **V3.9.0** | Complete | **Verified Full-Traversal & Interior Architecture Edition**: 22/22 continuous end-to-end Rapier walk-through & 17/17 zero-teleport staircase climb verification, 2-story West-wing room archways + clerestory windows + furnished lofts, verified async regional streaming post-load district refresh, strict 14/14 embedded-texture GLB validation, clean `v3.9.0` visual QA filenames & synchronized metadata |

## Hardware Target
- Target baseline: **GTX 1650 (4 GB VRAM)** laptop at 1080p Medium (45–60 FPS goal, 30+ FPS 1% low goal).
- Live GPU frame-rate numbers and Playwright screenshot baselines (`qa-baselines/`) must be captured locally on target hardware.
