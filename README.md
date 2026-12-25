# VEYRA V5.0.0 — Complete Unified Trilogy (Island + Sculpted ARIX Characters + Ballistic Arsenal)

Single unified TypeScript + Three.js + Rapier 3D release combining the **5 × 5 km VEYRA Island** (20 POIs, 22 solid opaque enterable buildings), the **40-weapon Arsenal** with rarity-weighted loot dispersion, and the **8 sculpted 4M/4F ARIX playable characters** with live weapon holding, fire/reload animations, real ballistic projectile physics, and hardened ground/road/anti-lock physics.

## What's New in V5.0.0
- **Unified Sculpted Character Roster**: All 8 sculpted anatomical 4M/4F characters (`Aryan`, `Nyra`, `Kade`, `Zara`, `Ryder`, `Elena`, `Zero`, `Vex`) live in the island world with instant character switching in `[I]` Roster & Arsenal.
- **Character Weapon Holding & Fire/Reload Animations**: Equipped Arsenal weapons attach directly to the character's `RightForearm` hand socket in Third-Person (default) and via a dedicated First-Person Viewmodel (`[V]` toggle), with rifle/pistol hold stances, recoil kick animations, reload animations (`[R]`), muzzle flash, and weapon audio.
- **Real Weapon-Type Ballistic Physics**: Actual 3D flying projectiles with category-accurate muzzle velocity (`Sniper 820 m/s`, `DMR 710 m/s`, `AR 620 m/s`, `LMG 590 m/s`, `SMG 390 m/s`, `Shotgun 360 m/s` × 8 pellets, `Pistol 340 m/s`, `Special 145 m/s` high-arc), real gravity drop, air drag, spread, distance damage falloff, and swept collision against hard roads, terrain, and building colliders.
- **Hard Solid Roads (Zero Sinking)**: O(1) spatial-grid road surface sampling (`InfrastructureSystem.sampleRoadSurfaceHeight`) wired directly into `PhysicsWorld.sampleHardFloor` so players never sink under highways, streets, bridges, or rail decks.
- **Anti-Flying Downhill & Anti-Lock Recovery**: Strong downhill ground snap (`1.15m`), strict upward spike clamping, tangential wall-slide + 8-direction radial depenetration solver, automatic free-space lift if pinched, and `[U]` emergency unstuck.

## Controls
- **Move / Sprint / Jump / Crouch**: `WASD` / `Shift` / `Space` / `C`
- **Fire / Reload**: `Left-Click` or `G` / `R` (plus touch-friendly HUD buttons)
- **Switch Third-Person / First-Person**: `V`
- **Pick Up Nearby Loot**: `E` or `F`
- **Character Roster & Tactical Arsenal**: `I`
- **Emergency Unstuck**: `U`
- **World Map / Debug Telemetry**: `M` / `F3`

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
