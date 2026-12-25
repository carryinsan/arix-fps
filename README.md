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
