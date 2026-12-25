import type { Rarity } from '../weapons/types';

export interface MedicalItemDefinition {
  id: string;
  name: string;
  rarity: Rarity;
  healthRestore: number;
  staminaRestore: number;
  temporaryRecoveryBonus: number;
  temporaryStaminaBonus: number;
  buffDurationSec: number;
  useTimeSec: number;
  stackLimit: number;
  inventoryUnits: number;
  weight: number;
  model: string;
  icon: string;
  effectSummary: string;
}

export const MEDICAL_CATALOG: MedicalItemDefinition[] = [
  {
    id: 'med_medkit',
    name: 'Medkit',
    rarity: 'Epic',
    healthRestore: 100,
    staminaRestore: 0,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 0,
    buffDurationSec: 0,
    useTimeSec: 8,
    stackLimit: 1,
    inventoryUnits: 20,
    weight: 1.4,
    model: 'models/medical/medkit.glb',
    icon: 'icons/medical_medkit.svg',
    effectSummary: '+100 health (8s use time)',
  },
  {
    id: 'med_first_aid',
    name: 'First Aid Kit',
    rarity: 'Rare',
    healthRestore: 50,
    staminaRestore: 0,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 0,
    buffDurationSec: 0,
    useTimeSec: 4,
    stackLimit: 3,
    inventoryUnits: 12,
    weight: 0.75,
    model: 'models/medical/first_aid_kit.glb',
    icon: 'icons/medical_first_aid_kit.svg',
    effectSummary: '+50 health (4s use time)',
  },
  {
    id: 'med_bandage',
    name: 'Bandage',
    rarity: 'Common',
    healthRestore: 15,
    staminaRestore: 0,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 0,
    buffDurationSec: 0,
    useTimeSec: 3,
    stackLimit: 10,
    inventoryUnits: 3,
    weight: 0.15,
    model: 'models/medical/bandage.glb',
    icon: 'icons/medical_bandage.svg',
    effectSummary: '+15 health (3s use time)',
  },
  {
    id: 'med_inhaler',
    name: 'Inhaler',
    rarity: 'Uncommon',
    healthRestore: 0,
    staminaRestore: 40,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 0,
    buffDurationSec: 0,
    useTimeSec: 2,
    stackLimit: 4,
    inventoryUnits: 4,
    weight: 0.12,
    model: 'models/medical/inhaler.glb',
    icon: 'icons/medical_inhaler.svg',
    effectSummary: '+40 stamina (2s use time)',
  },
  {
    id: 'med_energy_drink',
    name: 'Energy Drink',
    rarity: 'Common',
    healthRestore: 0,
    staminaRestore: 30,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 0,
    buffDurationSec: 0,
    useTimeSec: 3,
    stackLimit: 5,
    inventoryUnits: 5,
    weight: 0.35,
    model: 'models/medical/energy_drink.glb',
    icon: 'icons/medical_energy_drink.svg',
    effectSummary: '+30 stamina (3s use time)',
  },
  {
    id: 'med_pain_relief',
    name: 'Pain Relief',
    rarity: 'Uncommon',
    healthRestore: 0,
    staminaRestore: 0,
    temporaryRecoveryBonus: 25,
    temporaryStaminaBonus: 0,
    buffDurationSec: 30,
    useTimeSec: 3,
    stackLimit: 4,
    inventoryUnits: 5,
    weight: 0.2,
    model: 'models/medical/pain_relief.glb',
    icon: 'icons/medical_pain_relief.svg',
    effectSummary: 'Temporary recovery bonus over 30s (3s use time)',
  },
  {
    id: 'med_adrenaline',
    name: 'Adrenaline Kit',
    rarity: 'Rare',
    healthRestore: 0,
    staminaRestore: 20,
    temporaryRecoveryBonus: 0,
    temporaryStaminaBonus: 45,
    buffDurationSec: 35,
    useTimeSec: 4,
    stackLimit: 2,
    inventoryUnits: 8,
    weight: 0.28,
    model: 'models/medical/adrenaline_kit.glb',
    icon: 'icons/medical_adrenaline_kit.svg',
    effectSummary: 'Temporary stamina bonus over 35s (4s use time)',
  },
];

export interface PlayerVitalsState {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  activeRecoveryBonus: number;
  activeStaminaBonus: number;
}

export function applyMedicalItem(vitals: PlayerVitalsState, itemId: string): PlayerVitalsState {
  const item = MEDICAL_CATALOG.find((m) => m.id === itemId);
  if (!item) return vitals;
  return {
    ...vitals,
    health: Math.min(vitals.maxHealth, vitals.health + item.healthRestore),
    stamina: Math.min(vitals.maxStamina, vitals.stamina + item.staminaRestore),
    activeRecoveryBonus: Math.max(vitals.activeRecoveryBonus, item.temporaryRecoveryBonus),
    activeStaminaBonus: Math.max(vitals.activeStaminaBonus, item.temporaryStaminaBonus),
  };
}
