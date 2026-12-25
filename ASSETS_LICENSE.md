# VEYRA V3.7.0 — Asset Licensing, Provenance & Budget Manifest

- **Source Code License**: MIT License (see root `LICENSE` file).
- **Art & Asset License (`public/assets/`)**: All 14 static GLB 3D models and 28 PBR PNG texture maps in `public/assets/` are original procedural assets authored for **VEYRA Island** and dedicated to the public domain under **CC0-1.0** (matching `src/assets/AssetManifest.ts` verbatim).

## Verified Asset Inventory (`public/assets/` — ~10.97 MB total)

### 1. Binary glTF 2.0 (`.glb`) 3D Models — 14 UV-Mapped Static Assets (with Embedded PNG PBR Textures)

| Asset ID | Exact File Path | Triangles | Category | Primary Regions | License |
| :--- | :--- | :---: | :--- | :--- | :---: |
| `skyscraper_module` | `public/assets/models/architecture/skyscraper_module.glb` | 1,026 | Architecture | Meridian Basin | CC0-1.0 |
| `residential_tower` | `public/assets/models/architecture/residential_tower.glb` | 1,380 | Architecture | Meridian, Suncoast | CC0-1.0 |
| `shopfront_block` | `public/assets/models/architecture/shopfront_block.glb` | 300 | Architecture | Meridian, Glasswater, Suncoast | CC0-1.0 |
| `clocktower_hero` | `public/assets/models/architecture/clocktower_hero.glb` | 414 | Landmarks | Meridian Basin | CC0-1.0 |
| `chalet_module` | `public/assets/models/architecture/chalet_module.glb` | 396 | Architecture | Frostpeak Highlands | CC0-1.0 |
| `observatory_dome` | `public/assets/models/architecture/observatory_dome.glb` | 1,312 | Landmarks | Frostpeak Highlands | CC0-1.0 |
| `coastal_lighthouse` | `public/assets/models/architecture/coastal_lighthouse.glb` | 468 | Landmarks | Glasswater, Suncoast | CC0-1.0 |
| `cargo_crane` | `public/assets/models/props/cargo_crane.glb` | 396 | Props | Glasswater, Emberline | CC0-1.0 |
| `shipping_container` | `public/assets/models/props/shipping_container.glb` | 708 | Props | Glasswater, Emberline, Suncoast | CC0-1.0 |
| `solar_array` | `public/assets/models/props/solar_array.glb` | 144 | Props | Emberline District | CC0-1.0 |
| `street_lamp` | `public/assets/models/props/street_lamp.glb` | 138 | Props | All 5 regions | CC0-1.0 |
| `park_bench` | `public/assets/models/props/park_bench.glb` | 216 | Props | All 5 regions | CC0-1.0 |
| `alpine_pine` | `public/assets/models/vegetation/alpine_pine.glb` | 1,326 | Vegetation | Frostpeak, Glasswater | CC0-1.0 |
| `tropical_palm` | `public/assets/models/vegetation/tropical_palm.glb` | 1,020 | Vegetation | Suncoast Peninsula | CC0-1.0 |

### 2. Tileable 8-Bit PNG PBR Texture Library — 28 Maps across 9 Material Sets (`CC0-1.0`)

**Hero Material Sets (2048 × 2048 px — 2K, 20 maps):**
- `public/assets/textures/asphalt/` (`albedo.png`, `normal.png`, `roughness.png`)
- `public/assets/textures/concrete/` (`albedo.png`, `normal.png`, `roughness.png`, `ao.png`)
- `public/assets/textures/glass/` (`albedo.png`, `normal.png`, `roughness.png`, `metalness.png`)
- `public/assets/textures/metal/` (`albedo.png`, `normal.png`, `roughness.png`)
- `public/assets/textures/stone/` (`albedo.png`, `normal.png`, `roughness.png`)
- `public/assets/textures/timber/` (`albedo.png`, `normal.png`, `roughness.png`)

**Regional & Terrain Material Sets (1024 × 1024 px — 1K, 8 maps):**
- `public/assets/textures/terrain/` (`detail_albedo.png`, `detail_normal.png`)
- `public/assets/textures/sandstone/` (`albedo.png`, `normal.png`, `roughness.png`)
- `public/assets/textures/plaster/` (`albedo.png`, `normal.png`, `roughness.png`)

## Hosting & Compatibility Guardrails
- **GitHub single-file limit**: Every asset is well below the 50 MiB warning / 100 MiB hard limit.
- **Vercel Hobby static deployment**: Total `public/assets/` footprint (~10.97 MB) stays comfortably within the 100 MB static budget enforced by `src/quality/AssetBudget.ts`.
