# VEYRA V3.6.0 — Asset Licensing, Provenance & Budget Manifest

All 3D models and PBR texture maps shipped in `public/assets/` are original procedural static assets authored specifically for the **VEYRA Island** project and released under the **MIT License** (free for commercial and non-commercial use, modification, and static redistribution on GitHub and Vercel).

## Verified Asset Inventory (`public/assets/` — ~6.5 MB total)

### 1. Binary glTF 2.0 (`.glb`) 3D Models — 12 Static Assets

| Asset ID | Path | Triangles | Category | Primary Regions |
| :--- | :--- | :---: | :--- | :--- |
| `skyscraper_module` | `public/assets/models/skyscraper_module.glb` | 1,188 | Building | Meridian Basin |
| `residential_tower` | `public/assets/models/residential_tower.glb` | 1,536 | Building | Meridian Basin |
| `shopfront_block` | `public/assets/models/shopfront_block.glb` | 432 | Building | Meridian, Glasswater, Suncoast |
| `clocktower_hero` | `public/assets/models/clocktower_hero.glb` | 390 | Landmark | Meridian Basin (Clocktower Plaza) |
| `chalet_module` | `public/assets/models/chalet_module.glb` | 276 | Building | Frostpeak Highlands |
| `observatory_dome` | `public/assets/models/observatory_dome.glb` | 870 | Landmark | Frostpeak Highlands |
| `cargo_crane` | `public/assets/models/cargo_crane.glb` | 324 | Industrial | Glasswater, Emberline |
| `shipping_container` | `public/assets/models/shipping_container.glb` | 468 | Industrial | Glasswater, Emberline, Suncoast |
| `street_lamp` | `public/assets/models/street_lamp.glb` | 120 | Prop | All 5 regions |
| `park_bench` | `public/assets/models/park_bench.glb` | 228 | Prop | All 5 regions |
| `alpine_pine` | `public/assets/models/alpine_pine.glb` | 246 | Foliage | Frostpeak Highlands |
| `tropical_palm` | `public/assets/models/tropical_palm.glb` | 702 | Foliage | Suncoast Peninsula |

### 2. Tileable 8-Bit PNG PBR Texture Library — 28 Maps across 9 Material Sets

**Hero Material Sets (1024 × 1024 px — 20 maps):**
- `asphalt/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`
- `concrete/` (4 maps): `albedo.png`, `normal.png`, `roughness.png`, `ao.png`
- `glass/` (4 maps): `albedo.png`, `normal.png`, `roughness.png`, `metalness.png`
- `metal/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`
- `stone/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`
- `timber/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`

**Regional & Terrain Material Sets (512 × 512 px — 8 maps):**
- `terrain/` (2 maps): `detail_albedo.png`, `detail_normal.png`
- `sandstone/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`
- `plaster/` (3 maps): `albedo.png`, `normal.png`, `roughness.png`

## Hosting & Compatibility Guardrails
- **GitHub single-file limit**: All individual assets are well under the 50 MiB warning / 100 MiB hard limit.
- **Vercel Hobby static deployment**: Total `public/assets/` footprint (~6.5 MB) stays comfortably within the 100 MB static budget enforced by `src/quality/AssetBudget.ts`.
- **Format**: Standard 8-bit PNG and uncompressed binary glTF 2.0 (`.glb`) for universal WebGL2 compatibility without requiring external WASM transcoders.
