# VEYRA V6.1.0 — 100-Player Offline Battle Royale (Gameplay Polish & Combat Precision Update)

Refined offline 100-player Battle Royale unifying the **5 × 5 km VEYRA Island** (20 POIs, 22 opaque enterable buildings), **8 sculpted 4M/4F characters**, **40 Arsenal weapons**, **99 offline AI bots**, **3D Drop Plane**, and **Smart Gloo Walls**.

## V6.1.0 Playtest Fixes & Upgrades
- **Zero Mid-Way Flying**: Grounded slope clamp strictly limits non-jump upward motion to actual terrain/road slope, adds smooth downhill glue, and locks ground physics while in the Drop Plane or skydiving.
- **Instant Drop Plane Jump & Zero Drop Lag**: Blurs focused UI buttons on match start + capture-phase `Space` listener so tapping `Space` drops on the very first press; throttles chunk/district/loot/bot streaming while airborne so the plane drop runs smoothly.
- **Instant Smart Gloo Wall (`[F]`) + 1/min Auto-Regeneration + Minimal HUD**: Capture-phase `[F]` deploys an opaque Gloo Wall immediately in front of you; bulky `FIRE / Reload / TPP / Unstuck` buttons are hidden in favor of a clean **`X/5 G`** badge that regenerates `+1` Gloo Wall every 60 seconds when below 5.
- **Scope-Scaled Sensitivity**: Mouse look sensitivity drops automatically as scope zoom increases (least sensitive on **8x Sniper**, followed by **4x DMR**, **2x AR**, **1x SMG**).
- **Easy, Accurate Aiming & Working Auto-Lock (Body Only)**: Upright torso posture (no awkward forward gun bend), exact crosshair trajectory convergence (eliminates third-person parallax misses), and wider responsive **Settings → Auto-Lock (Enemy Body Only)** locking cleanly onto torso center (never head).
- **Bigger Characters, Bigger Bot Heads, Main-Area Hot Drops & Fair Advanced AI**: Scaled characters (`1.26–1.28×`) with slightly larger bot heads, 80 of 99 bots concentrated around the 22 main areas, and balanced tactical bots that strafe and deploy Gloo Walls without being unplayable.

## Quick Start
```bash
npm install
npm run dev
```
