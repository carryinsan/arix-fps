# VEYRA Island — Asset Licensing & Provenance (`ASSETS_LICENSE.md`)

All bundled 3D models (`.glb`) and PBR surface textures (`.png`) in `public/assets/` are original project assets authored specifically for **VEYRA Island (V2.8)** and dedicated to the public domain under **CC0 1.0 Universal (CC0-1.0)**.

No third-party copyrighted textures, scanned photogrammetry packs, or restricted commercial models are bundled in this repository.

## 1. Bundled 3D Models (`public/assets/models/` — 7 GLB Files)

All 7 models are valid binary **glTF 2.0 (`.glb`)** files containing unrigged, multi-primitive static modular geometry (single node/mesh, vertex normals, and PBR `metallicRoughness` materials; no skeletal rigs or animations).

| Asset ID | Path | Triangles | License | Provenance |
| --- | --- | --- | --- | --- |
| `skyscraper_module` | `public/assets/models/architecture/skyscraper_module.glb` | 588 | CC0-1.0 | Original VEYRA static modular multi-tier tower |
| `chalet_module` | `public/assets/models/architecture/chalet_module.glb` | 212 | CC0-1.0 | Original VEYRA static modular alpine chalet |
| `street_lamp` | `public/assets/models/props/street_lamp.glb` | 92 | CC0-1.0 | Original VEYRA static modular civic lamppost |
| `park_bench` | `public/assets/models/props/park_bench.glb` | 168 | CC0-1.0 | Original VEYRA static modular slatted bench |
| `shipping_container` | `public/assets/models/props/shipping_container.glb` | 240 | CC0-1.0 | Original VEYRA static modular corrugated ISO container |
| `alpine_pine` | `public/assets/models/vegetation/alpine_pine.glb` | 140 | CC0-1.0 | Original VEYRA static modular alpine conifer |
| `tropical_palm` | `public/assets/models/vegetation/tropical_palm.glb` | 340 | CC0-1.0 | Original VEYRA static modular coastal palm |

## 2. Bundled PBR Texture Library (`public/assets/textures/` — 22 PNG Files)

All **22** texture maps are **512 × 512, 8-bit PNG** tileable PBR maps, matched 1:1 with `TEXTURE_MANIFEST` in `src/assets/AssetManifest.ts` and verified programmatically by `src/tests/assets.test.ts`.

| Material Set | Maps Included | Count | Resolution | License |
| --- | --- | --- | --- | --- |
| `asphalt` | `albedo.png`, `normal.png`, `roughness.png` | 3 | 512 × 512 | CC0-1.0 |
| `concrete` | `albedo.png`, `ao.png`, `normal.png`, `roughness.png` | 4 | 512 × 512 | CC0-1.0 |
| `glass` | `albedo.png`, `emissive.png`, `normal.png`, `roughness.png` | 4 | 512 × 512 | CC0-1.0 |
| `metal` | `albedo.png`, `normal.png`, `roughness.png` | 3 | 512 × 512 | CC0-1.0 |
| `stone` | `albedo.png`, `normal.png`, `roughness.png` | 3 | 512 × 512 | CC0-1.0 |
| `terrain` | `normal.png`, `roughness.png` | 2 | 512 × 512 | CC0-1.0 |
| `timber` | `albedo.png`, `normal.png`, `roughness.png` | 3 | 512 × 512 | CC0-1.0 |
| **Total** | | **22** | **512 × 512** | **CC0-1.0** |

## 3. Replacing with External CC0 / Studio Assets in V3

`src/assets/AssetManifest.ts` is structured so bundled `.glb` and `.png` assets can be replaced progressively with higher-detail Blender exports and 2K close-up PBR packs in V3. Record external source URLs, authors, and licenses in this file whenever third-party assets are added.
