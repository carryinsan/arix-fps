import type { Rarity } from '../weapons/types';

export type ArmorSlot = 'helmet' | 'vest';

export interface ArmorDefinition {
  id: string;
  name: string;
  slot: ArmorSlot;
  level: 1 | 2 | 3;
  protection: number;
  maxDurability: number;
  rarity: Rarity;
  weight: number;
  model: string;
  icon: string;
}

export interface RepairKitDefinition {
  id: string;
  name: string;
  targetSlot: ArmorSlot;
  durabilityRestore: number;
  useTimeSec: number;
  inventoryUnits: number;
  weight: number;
  icon: string;
}

export interface ArmorCosmeticSkin {
  id: string;
  name: string;
  slot: ArmorSlot | 'both';
  hexColor: string;
  finishNote: string;
}

export interface BackpackAttachmentDefinition {
  id: string;
  name: string;
  bonusCapacity: number;
  weight: number;
  description: string;
}

export const ARMOR_CATALOG: ArmorDefinition[] = [
  {
    id: 'helmet_lv1',
    name: 'Helmet Level 1',
    slot: 'helmet',
    level: 1,
    protection: 20,
    maxDurability: 100,
    rarity: 'Common',
    weight: 1.1,
    model: 'models/armor/helmet_lv1.glb',
    icon: 'icons/armor_helmet_lv1.svg',
  },
  {
    id: 'helmet_lv2',
    name: 'Helmet Level 2',
    slot: 'helmet',
    level: 2,
    protection: 40,
    maxDurability: 150,
    rarity: 'Uncommon',
    weight: 1.45,
    model: 'models/armor/helmet_lv2.glb',
    icon: 'icons/armor_helmet_lv2.svg',
  },
  {
    id: 'helmet_lv3',
    name: 'Helmet Level 3',
    slot: 'helmet',
    level: 3,
    protection: 60,
    maxDurability: 200,
    rarity: 'Epic',
    weight: 1.95,
    model: 'models/armor/helmet_lv3.glb',
    icon: 'icons/armor_helmet_lv3.svg',
  },
  {
    id: 'vest_lv1',
    name: 'Vest Level 1',
    slot: 'vest',
    level: 1,
    protection: 20,
    maxDurability: 100,
    rarity: 'Common',
    weight: 2.2,
    model: 'models/armor/vest_lv1.glb',
    icon: 'icons/armor_vest_lv1.svg',
  },
  {
    id: 'vest_lv2',
    name: 'Vest Level 2',
    slot: 'vest',
    level: 2,
    protection: 40,
    maxDurability: 175,
    rarity: 'Uncommon',
    weight: 3.1,
    model: 'models/armor/vest_lv2.glb',
    icon: 'icons/armor_vest_lv2.svg',
  },
  {
    id: 'vest_lv3',
    name: 'Vest Level 3',
    slot: 'vest',
    level: 3,
    protection: 60,
    maxDurability: 250,
    rarity: 'Epic',
    weight: 4.2,
    model: 'models/armor/vest_lv3.glb',
    icon: 'icons/armor_vest_lv3.svg',
  },
];

export const REPAIR_KIT_CATALOG: RepairKitDefinition[] = [
  {
    id: 'kit_helmet_repair',
    name: 'Helmet Repair Kit',
    targetSlot: 'helmet',
    durabilityRestore: 80,
    useTimeSec: 4,
    inventoryUnits: 10,
    weight: 0.6,
    icon: 'icons/helmet_repair_kit.svg',
  },
  {
    id: 'kit_vest_repair',
    name: 'Vest Repair Kit',
    targetSlot: 'vest',
    durabilityRestore: 100,
    useTimeSec: 5,
    inventoryUnits: 12,
    weight: 0.85,
    icon: 'icons/vest_repair_kit.svg',
  },
];

export const ARMOR_COSMETIC_SKINS: ArmorCosmeticSkin[] = [
  { id: 'skin_olive', name: 'Tactical Olive', slot: 'both', hexColor: '#4d5841', finishNote: 'Standard matte military drab' },
  { id: 'skin_slate', name: 'Matte Slate', slot: 'both', hexColor: '#485058', finishNote: 'Urban steel-gray finish' },
  { id: 'skin_desert', name: 'Desert Tan', slot: 'both', hexColor: '#9b8868', finishNote: 'Arid operational khaki' },
  { id: 'skin_charcoal', name: 'Urban Charcoal', slot: 'both', hexColor: '#2d3136', finishNote: 'Low-visibility dark matte' },
  { id: 'skin_woodland', name: 'Woodland Moss', slot: 'both', hexColor: '#3f4b37', finishNote: 'Forest field webbing tone' },
];

export const BACKPACK_ATTACHMENTS: BackpackAttachmentDefinition[] = [
  { id: 'bp_att_pouch', name: 'MOLLE Utility Pouch', bonusCapacity: 15, weight: 0.35, description: 'External side pouch for extra bandages and ammo.' },
  { id: 'bp_att_sling', name: 'Tactical Equipment Sling', bonusCapacity: 10, weight: 0.25, description: 'Quick-access strap for special tactical gear.' },
  { id: 'bp_att_hydro', name: 'Hydration Carrier', bonusCapacity: 12, weight: 0.4, description: 'Rear sleeve for stamina drinks and field supplies.' },
];

export interface EquippedArmorState {
  armorId: string;
  currentDurability: number;
  skinId: string;
}

export function repairArmor(state: EquippedArmorState, kitId: string): EquippedArmorState {
  const armor = ARMOR_CATALOG.find((a) => a.id === state.armorId);
  const kit = REPAIR_KIT_CATALOG.find((k) => k.id === kitId);
  if (!armor || !kit || armor.slot !== kit.targetSlot) return state;
  return {
    ...state,
    currentDurability: Math.min(armor.maxDurability, state.currentDurability + kit.durabilityRestore),
  };
}
