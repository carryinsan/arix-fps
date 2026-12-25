# VEYRA V9.0.0 — Validation & Verification Report

## Automated Checks (All Passing)
- **TypeScript (`tsc --noEmit`)**: 0 errors
- **Vitest (`vitest run`)**: **15 / 15 test suites passed (51 / 51 tests passed)**
- **Vite Production Build (`vite build`)**: Built cleanly (`dist/index.html`, JS & CSS chunks verified)

## Key V9.0.0 Verified Behaviors (`src/tests/v9_squad_400p.test.ts` + core suites)
1. **Strictly 400 Players (100 Squads of 4)**: Verified `TOTAL_SQUADS = 100`, `SQUAD_SIZE = 4`, `TOTAL_PLAYERS = 400` (`399` bots: `3` AI teammates in Squad 0 + `396` enemies across Squads 1–99).
2. **48-Rig GPU Pool & 3-Tier Distance LOD**: Verified `BOT_MESH_POOL_SIZE = 48`, `pooledRigsActive <= 48` at all times, and realistic Far-LOD pacing (`aliveSquadsCount > 80` after 15s, preventing unrealistic mass squad wipes).
3. **Knockdown (`60s`), 5.0s Hold-`[E]` Revive & Instant Squad Wipe**: Verified knocking a squad member with living teammates enters `knocked` state (`60s` bleed-out), knocking the last standing member wipes the full squad, and holding `[E]` for `5.0s` revives a knocked teammate.
4. **Tokens & Glowing Map Shops (12 Kiosks)**: Verified `+100` kill / `+150` headshot kill rewards, and buying **Revival Card (`500`)** respawns dead teammates within `< 15m` of living teammates' exact position, alongside **Lv3 Vest (`400`)**, **Gloo Wall Pack (`200`)**, and **Medkit (`150`)**.
5. **Glowing Launch Pads (16 Pads)**: Verified `triggerLaunchPad()` launches the player into a high-speed parabolic glide covering `> 180m` with auto-parachute landing.
6. **Zero Regression on V3.9–V8.0 Systems**: Continuous Rapier traversal across all 22 buildings & 17 staircases, strict `Headshot > Bodyshot` across all 40 weapons, Smart Gloo Wall blocking, Smart `[Q]` Heal, Safe Zone storm damage, and Golden-Hour 3D Lobby & Game Feel effects all pass 100%.
