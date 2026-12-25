import { getAttachmentById } from '../attachments/catalog';
import type { EquippedAttachments, WeaponDefinition, WeaponGameStats } from './types';

export interface EffectiveWeaponStats extends WeaponGameStats {
  suppressedAudio: boolean;
  muzzleFlashReductionPct: number;
  estimatedDPS: number;
}

export interface BallisticSamplePoint {
  distanceMeters: number;
  dropMeters: number;
  damageAtDistance: number;
  damageVsLv2Vest: number;
  damageVsLv3Vest: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes fictional game-only effective stats after applying equipped attachments.
 */
export function computeEffectiveStats(
  weapon: WeaponDefinition,
  equipped: EquippedAttachments = {}
): EffectiveWeaponStats {
  const base = weapon.gameStats;
  let accuracy = base.accuracy;
  let effectiveRange = base.effectiveRange;
  let magPct = 0;
  let reloadDuration = base.reloadDuration;
  let recoil = base.recoil;
  let stability = base.stability;
  let weight = base.weight;
  let gravityDrop = base.gravityDrop;
  let suppressedAudio = false;
  let muzzleFlashReductionPct = 0;

  for (const attId of Object.values(equipped)) {
    if (!attId || !weapon.compatibleAttachments.includes(attId)) continue;
    const att = getAttachmentById(attId);
    if (!att) continue;
    const m = att.modifiers;
    if (m.accuracy) accuracy += m.accuracy;
    if (m.effectiveRange) effectiveRange += m.effectiveRange;
    if (m.magazineCapacityPct) magPct += m.magazineCapacityPct;
    if (m.reloadDurationDelta) reloadDuration += m.reloadDurationDelta;
    if (m.recoil) recoil += m.recoil;
    if (m.stability) stability += m.stability;
    if (m.weight) weight += m.weight;
    if (m.gravityDropDelta) gravityDrop += m.gravityDropDelta;
    if (m.suppressedAudio) suppressedAudio = true;
    if (m.muzzleFlashReductionPct) {
      muzzleFlashReductionPct = Math.max(muzzleFlashReductionPct, m.muzzleFlashReductionPct);
    }
  }

  const magazineCapacity = Math.max(1, Math.round(base.magazineCapacity * (1 + magPct)));
  const estimatedDPS = Number(((base.damage * base.fireRateRPM) / 60).toFixed(1));

  return {
    ...base,
    accuracy: clamp(Math.round(accuracy), 1, 100),
    effectiveRange: Math.max(5, Math.round(effectiveRange)),
    magazineCapacity,
    reloadDuration: Number(Math.max(0.6, reloadDuration).toFixed(2)),
    gravityDrop: Number(Math.max(0.05, gravityDrop).toFixed(2)),
    recoil: clamp(Math.round(recoil), 1, 100),
    stability: clamp(Math.round(stability), 1, 100),
    weight: Number(Math.max(0.2, weight).toFixed(2)),
    suppressedAudio,
    muzzleFlashReductionPct,
    estimatedDPS,
  };
}

/**
 * Fictional game-only ballistic drop & armor-penetration damage model.
 */
export function computeDamageVsArmor(
  rawDamage: number,
  penetrationLevel: number,
  armorProtectionPct: number
): number {
  // Higher penetration level reduces effective armor mitigation (fictional game formula)
  const penBypass = clamp((penetrationLevel - 1) * 0.14, 0, 0.56);
  const effectiveMitigation = (armorProtectionPct / 100) * (1 - penBypass);
  return Number((rawDamage * (1 - effectiveMitigation)).toFixed(1));
}

export function sampleBallisticCurve(
  stats: EffectiveWeaponStats,
  maxDistanceMeters: number = 250,
  steps: number = 10
): BallisticSamplePoint[] {
  const out: BallisticSamplePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = Math.round((maxDistanceMeters * i) / steps);
    // Fictional parabolic drop scaled by gravityDrop
    const dropMeters = Number((0.00018 * stats.gravityDrop * d * d).toFixed(3));
    // Full damage up to effectiveRange, linear decay down to 48% floor by 2.2x effectiveRange
    let falloff = 1.0;
    if (d > stats.effectiveRange) {
      const over = (d - stats.effectiveRange) / Math.max(1, stats.effectiveRange * 1.2);
      falloff = clamp(1.0 - over * 0.52, 0.48, 1.0);
    }
    const dmg = Number((stats.damage * falloff).toFixed(1));
    out.push({
      distanceMeters: d,
      dropMeters,
      damageAtDistance: dmg,
      damageVsLv2Vest: computeDamageVsArmor(dmg, stats.penetrationLevel, 40),
      damageVsLv3Vest: computeDamageVsArmor(dmg, stats.penetrationLevel, 60),
    });
  }
  return out;
}
