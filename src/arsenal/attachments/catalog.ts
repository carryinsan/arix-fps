import type { AttachmentSlot, Rarity, WeaponCategory } from '../weapons/types';

export interface AttachmentModifiers {
  accuracy?: number;
  effectiveRange?: number;
  magazineCapacityPct?: number;
  reloadDurationDelta?: number;
  recoil?: number;
  stability?: number;
  weight?: number;
  gravityDropDelta?: number;
  suppressedAudio?: boolean;
  muzzleFlashReductionPct?: number;
}

export interface AttachmentDefinition {
  id: string;
  name: string;
  slot: AttachmentSlot;
  rarity: Rarity;
  weight: number;
  inventoryUnits: number;
  compatibleCategories: WeaponCategory[];
  modifiers: AttachmentModifiers;
  pros: string[];
  cons: string[];
  model: string;
  icon: string;
}

export const ATTACHMENT_CATALOG: AttachmentDefinition[] = [
  {
    id: 'att_red_dot',
    name: 'Red Dot',
    slot: 'optic',
    rarity: 'Common',
    weight: 0.18,
    inventoryUnits: 6,
    compatibleCategories: ['AR', 'SMG', 'Shotgun', 'DMR', 'LMG', 'Pistol'],
    modifiers: { accuracy: 5, stability: 4, weight: 0.18 },
    pros: ['Fast close-to-mid target acquisition', 'Minimal weight penalty'],
    cons: ['No magnification for long-range precision'],
    model: 'models/attachments/red_dot.glb',
    icon: 'icons/attachment_red_dot.svg',
  },
  {
    id: 'att_holographic',
    name: 'Holographic Sight',
    slot: 'optic',
    rarity: 'Uncommon',
    weight: 0.28,
    inventoryUnits: 7,
    compatibleCategories: ['AR', 'SMG', 'Shotgun', 'DMR', 'LMG'],
    modifiers: { accuracy: 7, effectiveRange: 5, stability: 6, weight: 0.28 },
    pros: ['Crisp reticle housing improves sustained burst tracking', '+5m effective clarity'],
    cons: ['Bulkier frame than Red Dot', 'Adds 0.28 kg handling weight'],
    model: 'models/attachments/holographic_sight.glb',
    icon: 'icons/attachment_holographic_sight.svg',
  },
  {
    id: 'att_scope',
    name: 'Scope',
    slot: 'optic',
    rarity: 'Rare',
    weight: 0.56,
    inventoryUnits: 10,
    compatibleCategories: ['AR', 'Sniper', 'DMR', 'LMG'],
    modifiers: { accuracy: 14, effectiveRange: 25, stability: -5, weight: 0.56 },
    pros: ['Major long-range accuracy and effective range extension'],
    cons: ['Slower close-quarters handling (-5 stability)', 'Heavy optic (+0.56 kg)'],
    model: 'models/attachments/scope.glb',
    icon: 'icons/attachment_scope.svg',
  },
  {
    id: 'att_extended_mag',
    name: 'Extended Magazine',
    slot: 'magazine',
    rarity: 'Uncommon',
    weight: 0.35,
    inventoryUnits: 8,
    compatibleCategories: ['AR', 'SMG', 'Sniper', 'DMR', 'Pistol'],
    modifiers: { magazineCapacityPct: 0.35, reloadDurationDelta: 0.35, stability: -3, weight: 0.35 },
    pros: ['+35% magazine capacity for longer engagements'],
    cons: ['+0.35s slower reload cycle', 'Slightly heavier weapon balance'],
    model: 'models/attachments/extended_magazine.glb',
    icon: 'icons/attachment_extended_magazine.svg',
  },
  {
    id: 'att_foregrip',
    name: 'Foregrip',
    slot: 'underbarrel',
    rarity: 'Uncommon',
    weight: 0.22,
    inventoryUnits: 7,
    compatibleCategories: ['AR', 'SMG', 'Shotgun', 'DMR', 'LMG'],
    modifiers: { recoil: -10, stability: 8, weight: 0.22 },
    pros: ['Cuts vertical recoil (-10) and improves sustained control (+8 stability)'],
    cons: ['Adds front-end weight (+0.22 kg)'],
    model: 'models/attachments/foregrip.glb',
    icon: 'icons/attachment_foregrip.svg',
  },
  {
    id: 'att_stock',
    name: 'Stock',
    slot: 'stock',
    rarity: 'Rare',
    weight: 0.32,
    inventoryUnits: 9,
    compatibleCategories: ['AR', 'SMG', 'Sniper', 'Shotgun', 'DMR', 'LMG'],
    modifiers: { recoil: -7, stability: 11, accuracy: 4, weight: 0.32 },
    pros: ['Substantial sway reduction (+11 stability) and tighter grouping'],
    cons: ['Increases overall rifle length and weight (+0.32 kg)'],
    model: 'models/attachments/stock.glb',
    icon: 'icons/attachment_stock.svg',
  },
  {
    id: 'att_suppressor',
    name: 'Suppressor',
    slot: 'muzzle',
    rarity: 'Epic',
    weight: 0.44,
    inventoryUnits: 10,
    compatibleCategories: ['AR', 'SMG', 'Sniper', 'DMR', 'Pistol'],
    modifiers: {
      recoil: -5,
      effectiveRange: -6,
      gravityDropDelta: 0.08,
      weight: 0.44,
      suppressedAudio: true,
      muzzleFlashReductionPct: 90,
    },
    pros: ['Dramatically lowers audible signature and eliminates 90% muzzle flash', 'Mild recoil dampening'],
    cons: ['Reduces effective range (-6m) and slightly increases projectile drop', 'Heavy muzzle attachment'],
    model: 'models/attachments/suppressor.glb',
    icon: 'icons/attachment_suppressor.svg',
  },
  {
    id: 'att_flash_hider',
    name: 'Flash Hider',
    slot: 'muzzle',
    rarity: 'Common',
    weight: 0.14,
    inventoryUnits: 5,
    compatibleCategories: ['AR', 'SMG', 'Sniper', 'Shotgun', 'DMR', 'LMG'],
    modifiers: { recoil: -6, accuracy: 3, weight: 0.14, muzzleFlashReductionPct: 65 },
    pros: ['Hides muzzle signature in low-light fights without hurting range', 'Light recoil control'],
    cons: ['Does not muffle gunshot report like a Suppressor'],
    model: 'models/attachments/flash_hider.glb',
    icon: 'icons/attachment_flash_hider.svg',
  },
  {
    id: 'att_laser_sight',
    name: 'Laser Sight',
    slot: 'rail',
    rarity: 'Uncommon',
    weight: 0.16,
    inventoryUnits: 6,
    compatibleCategories: ['AR', 'SMG', 'Shotgun', 'DMR', 'LMG', 'Pistol'],
    modifiers: { accuracy: 6, stability: 5, weight: 0.16 },
    pros: ['Improves point-shooting accuracy (+6) and rapid target transitions'],
    cons: ['Can betray aim angle in dark interiors', 'Minor side-rail weight'],
    model: 'models/attachments/laser_sight.glb',
    icon: 'icons/attachment_laser_sight.svg',
  },
];

export function getAttachmentById(id: string): AttachmentDefinition | undefined {
  return ATTACHMENT_CATALOG.find((a) => a.id === id);
}

export function isAttachmentCompatible(attachmentId: string, weaponCompatibleIds: string[]): boolean {
  return weaponCompatibleIds.includes(attachmentId);
}
