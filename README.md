# VEYRA V6.0.0 — 100-Player Offline Battle Royale Edition

Complete offline Battle Royale release unifying the **5 × 5 km VEYRA Island** (20 POIs, 22 opaque enterable buildings), **8 sculpted 4M/4F playable characters**, **40 realistic Arsenal weapons**, **99 offline AI bots (100 total players)**, **3D Transport Drop Plane**, **Smart Gloo Walls**, **default weapon scopes**, **real bot-only head/body damage**, and **200 Max HP**.

## Key V6.0.0 Features
- **100-Player Offline Match + 3D Drop Plane**: Click **✈ PLAY MATCH (100P)** in the top bar to board the flying transport plane, press `Space` (or click Jump) to drop anywhere on the 5 × 5 km island, steer in mid-air (`WASD`), and land smoothly with auto-parachute deployment.
- **99 High-Quality Offline AI Bots**: 30 Advanced, 64 Normal-to-Advanced, and 5 Noob bots (99 bots + you = 100 total) that roam POIs, fight each other and the player using real ballistics, and deploy Smart Gloo Walls when taking fire.
- **Proper Combat Controls & Default Scopes**:
  - **Left-Click (Hold)**: Autonomous continuous firing at exact weapon RPM (whether aimed or not).
  - **Right-Click (Hold)**: ADS Scope zoom with weapon-category default optics (**Sniper 8x**, **Marksman/DMR 4x**, **Assault Rifle 2x**, **SMG 1x**).
  - **Proper Diagonal Gun Hold**: Character holds rifles diagonally across the torso from right upper chest down to left lower abdomen in low-ready, raising smoothly to shoulder aim when firing/ADS.
- **Real Bot-Only Damage (200 Max HP & Strict Headshot > Bodyshot)**:
  - Damage applies **only to bots/players** (zero damage to rocks, trees, walls, ground, or Gloo Walls).
  - Headshots are mathematically guaranteed to deal strictly higher damage than body shots across all 40 weapons and all distances.
  - **Settings → Auto-Lock Aim (Enemy Body Only)**: Optional aim lock strictly onto visible enemy torso/body (never head).
- **Opaque Solid Cover & Smart Gloo Wall (`[F]`)**: Stones/rocks, tree trunks, building walls, and Smart Gloo Walls are 100% opaque with solid colliders so neither players nor bullets can pass through to damage opponents behind cover.
- **Ground & Main-Area Loot Spread**: Weapons, medkits, armor, ammo, and Gloo Wall packs are dispersed both on the ground everywhere across the map and concentrated around/inside all 22 main areas.
- **Compact Top-Right HUD & Live Leaderboard**: Small top-right `ALIVE` & `KILLS` counter + kill feed, plus `[Tab]` Match Leaderboard.

## Quick Start
```bash
npm install
npm run dev
```

## Verification
```bash
npx tsc --noEmit
npm test
npm run build
```
