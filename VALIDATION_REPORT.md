# VEYRA V6.0.0 — Automated Validation Report

- **Version**: `6.0.0` (100-Player Offline Battle Royale Edition)
- **TypeScript (`tsc --noEmit`)**: PASS (0 errors)
- **Automated Test Suite (`vitest run`)**: PASS — **13/13 test files, 44/44 tests passing**
- **Production Bundle (`vite build`)**: PASS — 69 modules transformed, clean bundle

## Verified V6.0.0 Guarantees
1. **Strict Headshot > Bodyshot Invariant**: Verified across all 40 weapons at 10m, 45m, 120m, and 250m — headshots ALWAYS deal strictly higher damage than body shots (zero inversion or fake damage).
2. **Bot-Only Damage & Zero Object Damage**: Verified bullets hitting opaque walls, rocks, trees, ground, or Smart Gloo Walls report `impactDamage === 0` and block shots from reaching bots behind cover.
3. **Default Weapon Scopes**: Verified Sniper `8x`, DMR `4x`, AR `2x`, SMG `1x`.
4. **100-Player Offline Match & 200 Max HP**: Verified exact 99 bots (`30` Advanced, `64` Normal-to-Advanced, `5` Noob) + 1 Player = `100/100` combatants at `200 HP`, 3D Drop Plane launch, jump/skydive/parachute landing, bot Gloo Wall deployment, and live Leaderboard.
5. **Settings Auto-Lock (Body Only)**: Verified `findAutoLockBodyTarget` locks strictly to visible bot body center (`y + 1.05m`), never head (`y + 1.66m`), and respects opaque cover occlusion.
6. **Opaque Solid Cover & Ground Loot**: Verified 200+ solid rock/tree trunk colliders in `VegetationSystem` with `transparent: false, opacity: 1.0`, plus 220 concentrated building spawns and 320+ ground-level main-area & open-map loot/Gloo Wall spawns.
