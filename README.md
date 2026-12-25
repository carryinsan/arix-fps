# VEYRA V7.0.0 — 200-Player Advancing Safe Zone Battle Royale Edition

A standalone 5 × 5 km 3D Battle Royale web experience powered by Three.js, Rapier 3D physics, 40 realistic military-inspired weapons, 8 playable sculpted characters, 200 total combatants (199 offline AI bots + 1 player), an advancing multi-phase Safe Zone storm, and real-time enemy radar.

## What's New in V7.0.0
- **Unobstructed Minimap & Clean HUD**: Circular minimap moved to the top-left corner with zero overlapping UI elements; bottom-right inventory bar hidden during gameplay (`[I]` opens Inventory & Roster).
- **200-Player Offline Battle Royale**: 199 bots (`60` Advanced, `129` Normal-to-Advanced, `10` Noob) fighting both you and each other, with `160/199` concentrated around the 22 main areas.
- **Advancing Safe Zone + Constant Storm Damage**: Visible 3D blue storm wall and shrinking ring across 5 phases (`2250m → 25m`), dealing constant damage (`2 → 4 → 7 → 12 → 18 HP/s`) to both the player and bots outside the zone.
- **Enemy Radar Dots & Full Bot Awareness**: Uncongested red radar dots for all alive enemies on both the Minimap and 2D Overview, plus mutual radar awareness for bots so they actively hunt and fight.
- **Fixed `[F]` Smart Gloo Wall & ANY-KEY Plane Drop**: Wired `onGlooWallRequest`, `onPlaneJumpRequest`, and `onQuickHealRequest` cleanly in `WorldEngine.ts`; pressing any key in the drop plane jumps immediately.
- **Smart `[Q]` Quick Heal**: Tapping `Q` uses an **Inhaler** (`+35 HP`) while moving (`speed > 0.45 m/s`) or a **Medkit** (`+90 HP`) when stopped.
- **Zero Mid-Air Flying / Getting Stuck & Full Weapon Speed**: Pure horizontal depenetration (no vertical launch probes), tighter Rapier autostep (`0.36m`), player-safe rock/tree collider streaming, and full movement speed even with snipers or heavy guns.

## Controls
- **WASD / Shift / Space**: Move, Sprint, Jump (press **ANY KEY** in the Drop Plane to jump immediately)
- **LMB / RMB**: Continuous Auto-Fire / ADS Scope (`8x` Sniper, `4x` DMR, `2x` AR/LMG, `1x` SMG)
- **F**: Deploy Smart Gloo Wall directly in front of you (`5/5`, regenerates 1/min)
- **Q**: Smart Quick Heal (Inhaler while moving, Medkit when stopped)
- **E / R / I / V / M / Tab**: Pick up loot / Reload / Inventory & Roster / TPP-FPP / 2D Map / Leaderboard

## Quick Start
```bash
npm install
npm run dev
```
Run verification suite:
```bash
npm test
npm run build
```
