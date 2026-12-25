# VEYRA — Development Status (v3.7.0)

| Milestone | Status | Summary |
| :--- | :---: | :--- |
| **V1.0** | Complete | 5×5 km procedural island, 5 regions, 20 POIs, 16×16 terrain LOD, Rapier physics, 2D Overview & FP Explorer |
| **V2.0–V2.8** | Complete | Modular PBR & GLB pipeline, weather, 3D Orbit Inspection, GPU resource ownership, mixed-LOD seam tests |
| **V3.0–V3.6** | Complete | Living World architecture, 3 walk-in interiors, streaming queue, foliage wind, benchmark & QA automation |
| **V3.7.0** | Complete | **High-Fidelity Art & Environment Edition**: fixed road transparency & bridge walkability (`+Y` normals + smooth ramps + continuous colliders), 14 UV-mapped GLBs with embedded PNG textures (100% wired), 2K hero / 1K regional PBR textures, custom outdoor sky PMREM IBL, multi-tiered instanced vegetation, true distance-based regional streaming, Rapier walk-through interior & road tests, unified MIT/CC0-1.0 licensing |

## Hardware Target
- Target baseline: **GTX 1650 (4 GB VRAM)** laptop at 1080p Medium (45–60 FPS goal, 30+ FPS 1% low goal).
- Live GPU frame-rate numbers should be captured on target hardware using the in-app **5-Region Benchmark** or `npm run qa:visual`.
