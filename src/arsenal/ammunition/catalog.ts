import type { AmmoTypeName, Rarity, WeaponCategory } from '../weapons/types';

export interface AmmunitionDefinition {
  id: string;
  name: Exclude<AmmoTypeName, 'Special Charge'>;
  displayName: string;
  icon: string;
  stackLimit: number;
  weightPerUnit: number;
  maxCarriedQuantity: number;
  associatedCategories: WeaponCategory[];
  rarity: Rarity;
  description: string;
}

export const AMMUNITION_CATALOG: AmmunitionDefinition[] = [
  {
    id: 'ammo_ar',
    name: 'AR Ammo',
    displayName: 'AR Ammo (Intermediate)',
    icon: 'icons/ar_ammo.svg',
    stackLimit: 60,
    weightPerUnit: 0.45,
    maxCarriedQuantity: 240,
    associatedCategories: ['AR'],
    rarity: 'Common',
    description: 'Versatile mid-weight rifle cartridges balanced for medium-range engagements.',
  },
  {
    id: 'ammo_smg',
    name: 'SMG Ammo',
    displayName: 'SMG Ammo (Compact)',
    icon: 'icons/smg_ammo.svg',
    stackLimit: 90,
    weightPerUnit: 0.28,
    maxCarriedQuantity: 360,
    associatedCategories: ['SMG'],
    rarity: 'Common',
    description: 'Lightweight high-stack compact rounds built for rapid close-quarters fire.',
  },
  {
    id: 'ammo_sniper',
    name: 'Sniper Ammo',
    displayName: 'Sniper Ammo (Long-Range)',
    icon: 'icons/sniper_ammo.svg',
    stackLimit: 20,
    weightPerUnit: 1.15,
    maxCarriedQuantity: 60,
    associatedCategories: ['Sniper'],
    rarity: 'Rare',
    description: 'Heavy high-velocity precision rounds with flat trajectory and high armor penetration.',
  },
  {
    id: 'ammo_shotgun',
    name: 'Shotgun Ammo',
    displayName: 'Shotgun Ammo (Shells)',
    icon: 'icons/shotgun_ammo.svg',
    stackLimit: 24,
    weightPerUnit: 0.95,
    maxCarriedQuantity: 72,
    associatedCategories: ['Shotgun'],
    rarity: 'Common',
    description: 'Close-range spread shells delivering high burst impact within short distances.',
  },
  {
    id: 'ammo_pistol',
    name: 'Pistol Ammo',
    displayName: 'Pistol Ammo (Sidearm)',
    icon: 'icons/pistol_ammo.svg',
    stackLimit: 60,
    weightPerUnit: 0.25,
    maxCarriedQuantity: 180,
    associatedCategories: ['Pistol'],
    rarity: 'Common',
    description: 'Compact sidearm rounds with minimal inventory footprint for backup weapons.',
  },
  {
    id: 'ammo_dmr',
    name: 'DMR Ammo',
    displayName: 'DMR Ammo (Marksman)',
    icon: 'icons/dmr_ammo.svg',
    stackLimit: 30,
    weightPerUnit: 0.78,
    maxCarriedQuantity: 120,
    associatedCategories: ['DMR'],
    rarity: 'Uncommon',
    description: 'Match-grade marksman cartridges engineered for controlled semi-auto accuracy.',
  },
  {
    id: 'ammo_lmg',
    name: 'LMG Ammo',
    displayName: 'LMG Ammo (Belt-Linked)',
    icon: 'icons/lmg_ammo.svg',
    stackLimit: 100,
    weightPerUnit: 0.55,
    maxCarriedQuantity: 300,
    associatedCategories: ['LMG'],
    rarity: 'Uncommon',
    description: 'High-capacity linked rounds for sustained squad suppression; heavy to carry in bulk.',
  },
];

export function getAmmoByName(name: string): AmmunitionDefinition | undefined {
  return AMMUNITION_CATALOG.find((a) => a.name === name);
}
