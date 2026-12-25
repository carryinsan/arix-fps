import { WEAPON_CATALOG } from '../weapons/catalog';
import type { WeaponDefinition } from '../weapons/types';

export interface SpecialEquipmentBehavior {
  weaponId: string;
  effectType: 'signal_flare' | 'smoke_screen' | 'location_marker' | 'audio_decoy';
  effectRadiusMeters: number;
  effectDurationSec: number;
  cooldownSec: number;
  tacticalSummary: string;
}

export const SPECIAL_EQUIPMENT_BEHAVIORS: SpecialEquipmentBehavior[] = [
  {
    weaponId: 'special_flare',
    effectType: 'signal_flare',
    effectRadiusMeters: 60,
    effectDurationSec: 25,
    cooldownSec: 4,
    tacticalSummary: 'Launches a high-visibility signal flare illuminating terrain and marking squad coordinates.',
  },
  {
    weaponId: 'special_smoke',
    effectType: 'smoke_screen',
    effectRadiusMeters: 12,
    effectDurationSec: 18,
    cooldownSec: 2,
    tacticalSummary: 'Generates a dense opaque smoke cloud to conceal revives, rotations, and crossings.',
  },
  {
    weaponId: 'special_marker',
    effectType: 'location_marker',
    effectRadiusMeters: 250,
    effectDurationSec: 45,
    cooldownSec: 1.5,
    tacticalSummary: 'Places an optical rangefinder waypoint shared across the tactical squad HUD.',
  },
  {
    weaponId: 'special_decoy',
    effectType: 'audio_decoy',
    effectRadiusMeters: 45,
    effectDurationSec: 14,
    cooldownSec: 3,
    tacticalSummary: 'Emits intermittent gunfire-like acoustic impulses to misdirect nearby opponents.',
  },
];

export function getSpecialEquipmentWeapons(): WeaponDefinition[] {
  return WEAPON_CATALOG.filter((w) => w.category === 'Special');
}
