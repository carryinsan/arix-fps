# VEYRA V8.0.0 — Game Feel & Vibe Edition (200P Battle Royale)

A standalone 5 × 5 km 3D Battle Royale web game powered by Three.js, Rapier 3D physics, 40 military-inspired weapons, 8 playable characters, 200 total combatants, an advancing Safe Zone storm, and full combat "game feel" audio-visual feedback.

## What's New in V8.0.0 ("Game Feel & Vibe Edition")
1. **Unmistakable Danger & Low-HP Feedback**:
   - **Directional Red Hit Arrow**: Curved red arc around the crosshair pointing toward the attacker on every incoming shot.
   - **Hit-Flash + Camera Punch + Thud**: Red edge flash, micro camera jolt, and body-hit thud sound on bullet impacts.
   - **Low-HP "Panic Mode" (< 50 HP)**: Pulsing red screen edges paired with a Web Audio heartbeat that speeds up as HP drops.
   - **Storm Feedback**: Frosty/electric blue pulsing edges + pulsing `OUTSIDE SAFE ZONE` warning.
2. **Dramatic Eliminations (Both Ways)**:
   - **Your Kills**: Crisp kill sound + loud metallic **DING!** on headshots, bold 1.5s center-screen Kill Badge (`HEADSHOT ELIMINATION`, `DOUBLE KILL` / `TRIPLE KILL` streaks), plus **physical 1.5s bot tip-over**, smoke/spark puff, and a **glowing loot crate** drop.
   - **Your Elimination**: 1.5-second slow-motion camera pull-back watching your character fall, dark grey/red fade, heavy defeat stinger, and a clean **Match Summary Card** (Rank `#N / 200`, Killer + Gun + Distance, Kills/Headshots/Damage, and a glowing **PLAY AGAIN** button).
3. **Punchy Shooting & Movement Feel**:
   - **Reactive Crosshair**: Widens when firing, flashes white `X` (body), gold `X` (headshot), and bold red `X` (kill).
   - **Brighter Bullet Tracers & Impact Puffs**, heavy-gun micro camera shake, sprint FOV boost (`+6°`), and snappy Gloo Wall whoosh/boom audio.
4. **Inviting First 10 Seconds**:
   - **Real 3D Lobby on Launch**: Opens directly to your 3D character standing on a golden-hour island overlook with slow camera orbit, live 8-character Switch strip, Mute button, and a big glowing **PLAY BATTLE ROYALE** button (dev/benchmark tools tucked inside Settings).
   - **Procedural Sound & Music Atmosphere**: Soft energetic lobby music, plane engine roar, skydiving wind, and Final-10 tension pulse.
   - **Golden-Hour Mood & Cohesive Theme**: Warm `16:48` sunlight, soft haze, gold/amber translucent panels, and a glowing HP bar (green → yellow → flashing red).

## Quick Start
```bash
npm install
npm run dev
```
Verification:
```bash
npm test
npm run build
```
