import { WEAPON_CATALOG, WEAPON_CATEGORIES, getWeaponsByCategory } from '../weapons/catalog';
import type { WeaponCategory, WeaponDefinition } from '../weapons/types';

export interface DominanceViolation {
  category: WeaponCategory;
  dominatorId: string;
  dominatedId: string;
}

export interface BalanceAuditReport {
  totalWeapons: number;
  categoriesAudited: number;
  dominanceViolations: DominanceViolation[];
  missingProsOrCons: string[];
  passed: boolean;
}

/**
 * Extracts normalized "higher is better" vector across all 11 combat metrics.
 */
function combatVector(w: WeaponDefinition): number[] {
  const s = w.gameStats;
  return [
    s.damage,
    s.accuracy,
    s.effectiveRange,
    s.magazineCapacity,
    s.penetrationLevel,
    s.stability,
    s.fireRateRPM,
    -s.reloadDuration,
    -s.recoil,
    -s.gravityDrop,
    -s.weight,
  ];
}

/**
 * Returns true if weapon A strictly Pareto-dominates weapon B
 * (A is >= B on EVERY combat metric and > B on at least one).
 */
export function strictlyDominates(a: WeaponDefinition, b: WeaponDefinition): boolean {
  const va = combatVector(a);
  const vb = combatVector(b);
  let strictlyBetterOnAtLeastOne = false;
  for (let i = 0; i < va.length; i++) {
    if (va[i] < vb[i]) return false;
    if (va[i] > vb[i]) strictlyBetterOnAtLeastOne = true;
  }
  return strictlyBetterOnAtLeastOne;
}

/**
 * Runs a full Pareto non-dominance check across all 8 categories so there is
 * never a single "best gun" without real trade-offs.
 */
export function runBalanceAudit(): BalanceAuditReport {
  const violations: DominanceViolation[] = [];
  const missingProsOrCons: string[] = [];

  for (const w of WEAPON_CATALOG) {
    if (w.pros.length < 2 || w.cons.length < 2) {
      missingProsOrCons.push(w.id);
    }
  }

  for (const cat of WEAPON_CATEGORIES) {
    const group = getWeaponsByCategory(cat);
    for (let i = 0; i < group.length; i++) {
      for (let j = 0; j < group.length; j++) {
        if (i === j) continue;
        if (strictlyDominates(group[i], group[j])) {
          violations.push({
            category: cat,
            dominatorId: group[i].id,
            dominatedId: group[j].id,
          });
        }
      }
    }
  }

  return {
    totalWeapons: WEAPON_CATALOG.length,
    categoriesAudited: WEAPON_CATEGORIES.length,
    dominanceViolations: violations,
    missingProsOrCons,
    passed: violations.length === 0 && missingProsOrCons.length === 0,
  };
}
