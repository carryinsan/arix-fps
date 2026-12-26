# VEYRA V9.2.1 — Physical Gunfight & Gloo Shield Edition

## V9.3.0 — Natural-Ground POIs, Unlimited Destructible Gloo (Max 4 FIFO), 1v100 / 4v400 Modes, Difficulty Tiers & Bigger Far-Visible Characters
- **Roads & Rail Tracks Removed**: Removed all highway meshes, railway tracks, road height samplers, and map road/rail overlays for a clean natural island landscape.
- **All 20 POIs On Normal Ground (`Heightmap.ts`)**: Replaced low hardcoded POI elevation pits with precomputed natural ground-level plateaus (`innerR = flattenRadius * 1.12`) so every single POI and building sits cleanly ON normal ground.
- **Unlimited Smart Gloo Walls (Max 4 Active FIFO + Destructible)**: Tap `F` anytime with unlimited supply; placing a 5th Gloo Wall automatically removes your oldest 1st wall. Every Gloo Wall has 450 HP and cracks/shatters into ice shards under sustained gunfire (player or bot bullets).
- **Separate `1 v 100` Solo & `4 v 400` Squads Modes + `Basic` / `Normal` / `Hard` Difficulty**: Select your mode and bot difficulty directly in the 3D Lobby before launching.
- **Bigger Hero-Scale Characters + Far-Distance Identification**: Scaled both your character (`1.58×`) and all bots (`1.32×` with bigger head hitbox `2.66 m`) larger, extended bot render range to `380 m` (64-rig pool), and added high-contrast visors plus distance-scaled overhead diamond beacons (red for enemies, green for teammates).

## V9.2.1 — Ground-Lock & Heightfield Fix
- **Column-Major Rapier Heightfield (`src/physics/PhysicsWorld.ts`)**: Fixed heightfield indexing from row-major `heights[iz * (segs + 1) + ix]` to Rapier 3D's required column-major `heights[ix * (segs + 1) + iz]`, eliminating the diagonal terrain-collider mirror that created invisible hills over flat ground and POIs.
- **Real Supported-Floor Check (`sampleSupportedFloor`)**: Replaced the height-offset `onElevatedStructure` heuristic with an exact check against terrain/roads plus real static building floors and stairs within the player capsule footprint.
- **Strict Non-Jump Ground Clamp**: Removed the `+0.18 m/frame` upward step allowance when not jumping; non-jump movement now locks strictly to `targetCenterY = supportFloorY + capsuleBottomOffset + 0.05` (or falls smoothly under gravity when stepping off a balcony) so the player can never float or climb into mid-air.
- **Automated Regression Test (`src/tests/physics.test.ts`)**: Added a 100 m non-diagonal hill (`x !== z`) and 100 m main POI (`meridian-city`) walk test verifying feet stay strictly within `0.15 m` of real ground with zero flying.

## What's New in V9.2.0
- **Bulletproof Gloo Wall Shield Blocking (Bug Fix):** Enforced exact oriented 3D `GlooWallSystem.hitTestSegment(from, to)` with slope-spanning vertical bounds for **all** bots (Close & Medium LOD) and player projectiles—zero damage ever leaks through a Gloo Wall, even on steep hills. Absorbed shots visibly flash the Gloo Wall icy-white, etch glowing crack marks, burst sparks, and play a heavy polymer-shield thud.
- **Real Camera Recoil Kick + Smooth Settle-Back:** Shots kick camera pitch upward by weapon category (tiny SMG/Pistol, medium AR/LMG, heavy Sniper/Shotgun punch) with horizontal shake, then smoothly spring back when firing pauses.
- **Enemy Hit-Flinch, Hit-Flash, 3D Floating Damage Numbers & Armor/Headshot Sparks:** Hit bots tilt backward (`0.12s`) and flash white (`0.10s`); Free-Fire-style 3D-projected floating damage numbers pop directly above the hit point (crisp white `-34` body, giant red/gold `-168!` rising on headshot/knockdown) with blue armor sparks or red/gold headshot bursts.
- **Enemy Muzzle Flashes, Glowing Bullet Tracers & Bullet Whizz:** Nearby bots flash a 3D orange muzzle star + pooled dynamic light, fire visible orange/yellow tracers, and trigger a sharp supersonic bullet whizz/crack when rounds pass within `3 m` of your head.
- **Player Gun Muzzle Flash, Walk/Sprint Bob, Mouse Sway & Smooth 0.15s ADS:** Barrel muzzle star + warm light (scaled by weapon class, muted on suppressed guns), walk/sprint bob, mouse-turn sway inertia, and smooth `0.15s` ADS zoom-in transition.
- **Headshot & Knockdown Micro-Punch:** Simultaneous loud helmet-crack + metallic DING, `35ms` camera micro-punch, explosive crosshair ring, and knee-collapse crawling pose for knocked enemies.
- **Tactical Close-Range Bot Movement:** Crouch-peeking at range (`> 45m`), jump-shot strafing in close-range SMG/Shotgun duels (`< 24m`), and lateral peek-out around Gloo Walls.

# VEYRA V9.0.0 — 400-Player Squad Battle Royale Edition

A 5 km × 5 km offline 3D Battle Royale built with **Three.js**, **Rapier 3D (WASM)**, and **TypeScript + Vite** — running **strictly 400 players (100 squads of 4)** smoothly at 60 FPS in the browser.

## What's New in V9.0.0
1. **Strictly 400 Players (100 Squads of 4)**: Squad #1 is you + 3 smart AI teammates; Squads #2–#100 are 396 enemy combatants (`120` Advanced, `259` Normal-Advanced, `20` Noob), distributed across the 20 main POIs and outer roads/compounds.
2. **Zero-Lag 3-Tier AI Distance LOD & 48-Rig GPU Pool**:
   - **Close (`0–180 m`)**: Full 3D character rigs (from a reusable 48-rig GPU pool), real bullets, Gloo Walls, flanking, rushing knocked targets, and reviving.
   - **Medium (`180–400 m`)**: Throttled ~7 Hz realistic pacing.
   - **Far (`400 m+`)**: Zero 3D meshes rendered — lightweight squad rotation and realistic staggered skirmish math (no instant squad wipes every 10s).
3. **Smart Tactics + Human-Like Aim**: Squads land, loot, flank, rush knocked targets, deploy Gloo Walls to revive, and rotate to Map Shops when they have 500+ Tokens — paired with realistic reaction delay (`0.35s`), burst firing, natural spread, and mostly body shots with occasional headshots.
4. **Knockdown, 5s Revive & Squad Wipe**:
   - Downed players enter a `60s` bleed-out state with slow crawl (`1.8 m/s`) and cannot shoot or use items.
   - Hold `[E]` for `5.0s` near a knocked teammate to revive them (AI teammates also deploy Gloo Walls and revive you).
   - If all 4 squad members are knocked/dead simultaneously, the entire squad is wiped instantly.
5. **Token Economy & 12 Glowing Map Shops**:
   - Earn Tokens from Kills (`+100`), **Headshot Kills (`+150`)**, Ground Token Stacks (`+100`), Glowing Death Crates (`+100`), and surviving each Safe Zone Phase (`+100`).
   - Press `[E]` at any Glowing Map Shop (gold square on minimap) to buy **Revival Card (`500`)** — redeploying dead teammates **at your living squadmates' exact position** — plus **Gloo Wall Pack (`200`)**, **Medkit (`150`)**, and **Lv3 Vest (`400`)**.
6. **16 Glowing Launch Pads**: Step up and press `[E]` at any Launch Pad (cyan ring on minimap) to launch high into the sky for a fast ~380 m parabolic glide with auto-parachute across the 5 km map.
7. **Controls & On-Screen Squad Callouts**:
   - `[1]` Primary, `[2]` Secondary, `[3]` Sidearm instant weapon switching
   - `[E]` Pick up / Open Map Shop / Launch Pad / Loot Crate / Hold `5.0s` to Revive
   - `[F]` Smart Gloo Wall (auto-regens 1/min up to 5) · `[Q]` Smart Heal (Inhaler moving / Medkit stopped)
   - **360° Mouse Free-Look** while riding the Drop Plane (press any key to drop)
   - Compact live Squad Status Panel & quick on-screen squad alerts

## Quick Start
```bash
npm install
npm run dev
```
Open the local Vite URL in Chrome/Edge/Firefox and click **✈ PLAY BATTLE ROYALE**.

## Verification
```bash
npm run typecheck
npm test
npm run build
```
