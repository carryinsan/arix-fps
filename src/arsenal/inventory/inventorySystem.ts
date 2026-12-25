import { AMMUNITION_CATALOG } from '../ammunition/catalog';
import { ARMOR_CATALOG, BACKPACK_ATTACHMENTS, repairArmor, type EquippedArmorState } from '../armor/catalog';
import { ATTACHMENT_CATALOG, isAttachmentCompatible } from '../attachments/catalog';
import { applyMedicalItem, MEDICAL_CATALOG, type PlayerVitalsState } from '../medical/catalog';
import { getWeaponById } from '../weapons/catalog';
import type { AttachmentSlot, EquippedAttachments } from '../weapons/types';

export interface BackpackTier {
  id: 'no_backpack' | 'backpack_lv1' | 'backpack_lv2' | 'backpack_lv3';
  name: string;
  level: 0 | 1 | 2 | 3;
  capacityUnits: number;
  weight: number;
  model: string | null;
  icon: string;
}

export const BACKPACK_TIERS: BackpackTier[] = [
  { id: 'no_backpack', name: 'No Backpack', level: 0, capacityUnits: 100, weight: 0, model: null, icon: 'icons/no_backpack.svg' },
  { id: 'backpack_lv1', name: 'Backpack Level 1', level: 1, capacityUnits: 150, weight: 0.8, model: 'models/backpacks/backpack_lv1.glb', icon: 'icons/backpack_lv1.svg' },
  { id: 'backpack_lv2', name: 'Backpack Level 2', level: 2, capacityUnits: 200, weight: 1.25, model: 'models/backpacks/backpack_lv2.glb', icon: 'icons/backpack_lv2.svg' },
  { id: 'backpack_lv3', name: 'Backpack Level 3', level: 3, capacityUnits: 250, weight: 1.75, model: 'models/backpacks/backpack_lv3.glb', icon: 'icons/backpack_lv3.svg' },
];

export type InventorySlotKind =
  | 'primary'
  | 'secondary'
  | 'sidearm'
  | 'helmet'
  | 'vest'
  | 'backpack'
  | 'medical'
  | 'ammunition'
  | 'attachments'
  | 'special';

export const INVENTORY_SLOT_TYPES: InventorySlotKind[] = [
  'primary', 'secondary', 'sidearm', 'helmet', 'vest',
  'backpack', 'medical', 'ammunition', 'attachments', 'special',
];

export type PackItemCategory = 'medical' | 'ammunition' | 'attachments' | 'special' | 'repair';

export interface InventoryItemStack {
  uid: string;
  itemId: string;
  name: string;
  category: PackItemCategory;
  quantity: number;
  maxStack: number;
  unitVolume: number;
  unitWeight: number;
  icon: string;
}

export interface EquippedWeaponSlot {
  weaponId: string;
  attachments: EquippedAttachments;
}

export interface InventoryState {
  primary: EquippedWeaponSlot | null;
  secondary: EquippedWeaponSlot | null;
  sidearm: EquippedWeaponSlot | null;
  helmet: EquippedArmorState | null;
  vest: EquippedArmorState | null;
  backpackId: BackpackTier['id'];
  backpackAttachmentId: string | null;
  packItems: InventoryItemStack[];
  groundItems: InventoryItemStack[];
  vitals: PlayerVitalsState;
}

export interface CapacityStatus {
  usedUnits: number;
  maxUnits: number;
  remainingUnits: number;
  utilizationPct: number;
  totalWeightKg: number;
}

let uidCounter = 1;
function nextUid(prefix = 'stk'): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export function createStarterInventory(): InventoryState {
  return {
    primary: {
      weaponId: 'ar_viper',
      attachments: { optic: 'att_red_dot', underbarrel: 'att_foregrip' },
    },
    secondary: {
      weaponId: 'sniper_longshot',
      attachments: { optic: 'att_scope' },
    },
    sidearm: {
      weaponId: 'pistol_classic',
      attachments: {},
    },
    helmet: { armorId: 'helmet_lv2', currentDurability: 110, skinId: 'skin_olive' },
    vest: { armorId: 'vest_lv2', currentDurability: 130, skinId: 'skin_desert' },
    backpackId: 'backpack_lv2',
    backpackAttachmentId: 'bp_att_pouch',
    packItems: [
      makeItemStack('ammo_ar', 60)!,
      makeItemStack('ammo_sniper', 20)!,
      makeItemStack('ammo_pistol', 45)!,
      makeItemStack('med_first_aid', 2)!,
      makeItemStack('med_bandage', 6)!,
      makeItemStack('med_energy_drink', 2)!,
      makeItemStack('att_suppressor', 1)!,
      makeItemStack('att_extended_mag', 1)!,
      makeItemStack('special_smoke', 2)!,
      makeItemStack('kit_vest_repair', 1)!,
    ],
    groundItems: [
      makeItemStack('med_medkit', 1)!,
      makeItemStack('att_holographic', 1)!,
      makeItemStack('special_flare', 1)!,
      makeItemStack('ammo_smg', 60)!,
    ],
    vitals: {
      health: 72,
      maxHealth: 100,
      stamina: 65,
      maxStamina: 100,
      activeRecoveryBonus: 0,
      activeStaminaBonus: 0,
    },
  };
}

export function makeItemStack(itemId: string, quantity: number): InventoryItemStack | null {
  const ammo = AMMUNITION_CATALOG.find((a) => a.id === itemId);
  if (ammo) {
    return {
      uid: nextUid('ammo'),
      itemId: ammo.id,
      name: ammo.name,
      category: 'ammunition',
      quantity: Math.min(quantity, ammo.stackLimit),
      maxStack: ammo.stackLimit,
      unitVolume: ammo.weightPerUnit,
      unitWeight: ammo.weightPerUnit * 0.04,
      icon: ammo.icon,
    };
  }
  const med = MEDICAL_CATALOG.find((m) => m.id === itemId);
  if (med) {
    return {
      uid: nextUid('med'),
      itemId: med.id,
      name: med.name,
      category: 'medical',
      quantity: Math.min(quantity, med.stackLimit),
      maxStack: med.stackLimit,
      unitVolume: med.inventoryUnits,
      unitWeight: med.weight,
      icon: med.icon,
    };
  }
  const att = ATTACHMENT_CATALOG.find((a) => a.id === itemId);
  if (att) {
    return {
      uid: nextUid('att'),
      itemId: att.id,
      name: att.name,
      category: 'attachments',
      quantity: 1,
      maxStack: 1,
      unitVolume: att.inventoryUnits,
      unitWeight: att.weight,
      icon: att.icon,
    };
  }
  const special = getWeaponById(itemId);
  if (special && special.category === 'Special') {
    return {
      uid: nextUid('spc'),
      itemId: special.id,
      name: special.name,
      category: 'special',
      quantity: Math.min(quantity, 4),
      maxStack: 4,
      unitVolume: 10,
      unitWeight: special.gameStats.weight,
      icon: special.icon,
    };
  }
  if (itemId === 'kit_helmet_repair' || itemId === 'kit_vest_repair') {
    return {
      uid: nextUid('rep'),
      itemId,
      name: itemId === 'kit_helmet_repair' ? 'Helmet Repair Kit' : 'Vest Repair Kit',
      category: 'repair',
      quantity: 1,
      maxStack: 2,
      unitVolume: itemId === 'kit_helmet_repair' ? 10 : 12,
      unitWeight: itemId === 'kit_helmet_repair' ? 0.6 : 0.85,
      icon: itemId === 'kit_helmet_repair' ? 'icons/helmet_repair_kit.svg' : 'icons/vest_repair_kit.svg',
    };
  }
  return null;
}

export class InventoryManager {
  private state: InventoryState;

  constructor(initial?: InventoryState) {
    this.state = initial ? structuredClone(initial) : createStarterInventory();
  }

  public getState(): InventoryState {
    return this.state;
  }

  public getCapacityStatus(): CapacityStatus {
    const tier = BACKPACK_TIERS.find((b) => b.id === this.state.backpackId) ?? BACKPACK_TIERS[0];
    const bpAtt = BACKPACK_ATTACHMENTS.find((a) => a.id === this.state.backpackAttachmentId);
    const maxUnits = tier.capacityUnits + (bpAtt ? bpAtt.bonusCapacity : 0);
    const usedUnits = Number(
      this.state.packItems.reduce((sum, s) => sum + s.unitVolume * s.quantity, 0).toFixed(1)
    );
    let totalWeightKg = tier.weight + (bpAtt ? bpAtt.weight : 0);
    totalWeightKg += this.state.packItems.reduce((sum, s) => sum + s.unitWeight * s.quantity, 0);

    for (const slot of [this.state.primary, this.state.secondary, this.state.sidearm]) {
      if (!slot) continue;
      const w = getWeaponById(slot.weaponId);
      if (w) totalWeightKg += w.gameStats.weight;
      for (const attId of Object.values(slot.attachments)) {
        const a = ATTACHMENT_CATALOG.find((x) => x.id === attId);
        if (a) totalWeightKg += a.weight;
      }
    }
    if (this.state.helmet) {
      const h = ARMOR_CATALOG.find((a) => a.id === this.state.helmet!.armorId);
      if (h) totalWeightKg += h.weight;
    }
    if (this.state.vest) {
      const v = ARMOR_CATALOG.find((a) => a.id === this.state.vest!.armorId);
      if (v) totalWeightKg += v.weight;
    }

    return {
      usedUnits,
      maxUnits,
      remainingUnits: Number(Math.max(0, maxUnits - usedUnits).toFixed(1)),
      utilizationPct: Math.min(100, Math.round((usedUnits / maxUnits) * 100)),
      totalWeightKg: Number(totalWeightKg.toFixed(2)),
    };
  }

  public addItem(itemId: string, quantity: number): { ok: boolean; reason?: string } {
    const template = makeItemStack(itemId, quantity);
    if (!template) return { ok: false, reason: `Unknown item: ${itemId}` };
    const cap = this.getCapacityStatus();
    const neededVol = template.unitVolume * quantity;
    if (usedExceeds(cap.usedUnits + neededVol, cap.maxUnits)) {
      return { ok: false, reason: 'Insufficient backpack capacity' };
    }

    let remaining = quantity;
    for (const existing of this.state.packItems) {
      if (existing.itemId === itemId && existing.quantity < existing.maxStack) {
        const addable = Math.min(remaining, existing.maxStack - existing.quantity);
        existing.quantity += addable;
        remaining -= addable;
        if (remaining <= 0) return { ok: true };
      }
    }
    while (remaining > 0) {
      const chunk = Math.min(remaining, template.maxStack);
      const stack = makeItemStack(itemId, chunk);
      if (stack) this.state.packItems.push(stack);
      remaining -= chunk;
    }
    return { ok: true };
  }

  public splitStack(uid: string, splitAmount?: number): { ok: boolean; newUid?: string; reason?: string } {
    const idx = this.state.packItems.findIndex((s) => s.uid === uid);
    if (idx === -1) return { ok: false, reason: 'Item not found' };
    const src = this.state.packItems[idx];
    if (src.quantity < 2) return { ok: false, reason: 'Stack too small to split' };
    const amt = splitAmount ?? Math.floor(src.quantity / 2);
    if (amt <= 0 || amt >= src.quantity) return { ok: false, reason: 'Invalid split amount' };
    src.quantity -= amt;
    const copy: InventoryItemStack = { ...src, uid: nextUid('spl'), quantity: amt };
    this.state.packItems.splice(idx + 1, 0, copy);
    return { ok: true, newUid: copy.uid };
  }

  public dropItem(uid: string): { ok: boolean } {
    const idx = this.state.packItems.findIndex((s) => s.uid === uid);
    if (idx === -1) return { ok: false };
    const [removed] = this.state.packItems.splice(idx, 1);
    this.state.groundItems.push(removed);
    return { ok: true };
  }

  public pickupGroundItem(uid: string): { ok: boolean; reason?: string } {
    const idx = this.state.groundItems.findIndex((s) => s.uid === uid);
    if (idx === -1) return { ok: false, reason: 'Ground item not found' };
    const item = this.state.groundItems[idx];
    const res = this.addItem(item.itemId, item.quantity);
    if (!res.ok) return res;
    this.state.groundItems.splice(idx, 1);
    return { ok: true };
  }

  public reorderPackItems(fromUid: string, toUid: string): boolean {
    const fromIdx = this.state.packItems.findIndex((s) => s.uid === fromUid);
    const toIdx = this.state.packItems.findIndex((s) => s.uid === toUid);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return false;
    const from = this.state.packItems[fromIdx];
    const to = this.state.packItems[toIdx];
    // Merge stacks if same itemId and space available
    if (from.itemId === to.itemId && to.quantity < to.maxStack) {
      const move = Math.min(from.quantity, to.maxStack - to.quantity);
      to.quantity += move;
      from.quantity -= move;
      if (from.quantity === 0) this.state.packItems.splice(fromIdx, 1);
      return true;
    }
    // Otherwise swap positions
    this.state.packItems[fromIdx] = to;
    this.state.packItems[toIdx] = from;
    return true;
  }

  public swapPrimarySecondary(): void {
    const tmp = this.state.primary;
    this.state.primary = this.state.secondary;
    this.state.secondary = tmp;
  }

  public equipWeapon(slot: 'primary' | 'secondary' | 'sidearm', weaponId: string): { ok: boolean; reason?: string } {
    const w = getWeaponById(weaponId);
    if (!w) return { ok: false, reason: 'Weapon not found' };
    if (slot === 'sidearm' && w.category !== 'Pistol') {
      return { ok: false, reason: 'Sidearm slot only accepts Pistols' };
    }
    if (slot !== 'sidearm' && (w.category === 'Pistol' || w.category === 'Special')) {
      return { ok: false, reason: 'Primary/Secondary slots require rifle, SMG, sniper, shotgun, DMR, or LMG' };
    }
    this.state[slot] = { weaponId: w.id, attachments: {} };
    return { ok: true };
  }

  public equipBackpack(tierId: BackpackTier['id']): { ok: boolean; reason?: string } {
    const tier = BACKPACK_TIERS.find((b) => b.id === tierId);
    if (!tier) return { ok: false, reason: 'Invalid backpack tier' };
    const bpAtt = BACKPACK_ATTACHMENTS.find((a) => a.id === this.state.backpackAttachmentId);
    const newMax = tier.capacityUnits + (tier.level > 0 && bpAtt ? bpAtt.bonusCapacity : 0);
    const currentUsed = this.getCapacityStatus().usedUnits;
    if (usedExceeds(currentUsed, newMax)) {
      return { ok: false, reason: `Cannot downgrade: carried items (${currentUsed}) exceed ${newMax} units` };
    }
    this.state.backpackId = tierId;
    if (tier.level === 0) this.state.backpackAttachmentId = null;
    return { ok: true };
  }

  public equipArmor(armorId: string): { ok: boolean } {
    const armor = ARMOR_CATALOG.find((a) => a.id === armorId);
    if (!armor) return { ok: false };
    const prevSkin = armor.slot === 'helmet'
      ? (this.state.helmet?.skinId ?? 'skin_olive')
      : (this.state.vest?.skinId ?? 'skin_olive');
    const next: EquippedArmorState = {
      armorId: armor.id,
      currentDurability: armor.maxDurability,
      skinId: prevSkin,
    };
    if (armor.slot === 'helmet') this.state.helmet = next;
    else this.state.vest = next;
    return { ok: true };
  }

  public setArmorSkin(slot: 'helmet' | 'vest', skinId: string): boolean {
    const target = this.state[slot];
    if (!target) return false;
    target.skinId = skinId;
    return true;
  }

  public attachFromPack(slot: 'primary' | 'secondary' | 'sidearm', packUid: string): { ok: boolean; reason?: string } {
    const wSlot = this.state[slot];
    if (!wSlot) return { ok: false, reason: 'No weapon in target slot' };
    const weapon = getWeaponById(wSlot.weaponId);
    if (!weapon) return { ok: false, reason: 'Invalid weapon' };
    const idx = this.state.packItems.findIndex((s) => s.uid === packUid && s.category === 'attachments');
    if (idx === -1) return { ok: false, reason: 'Attachment not found in pack' };
    const item = this.state.packItems[idx];
    const att = ATTACHMENT_CATALOG.find((a) => a.id === item.itemId);
    if (!att) return { ok: false, reason: 'Unknown attachment' };
    if (!isAttachmentCompatible(att.id, weapon.compatibleAttachments)) {
      return { ok: false, reason: `${att.name} is incompatible with ${weapon.name}` };
    }

    const prevAttId = wSlot.attachments[att.slot];
    wSlot.attachments[att.slot] = att.id;
    this.state.packItems.splice(idx, 1);
    if (prevAttId) {
      this.addItem(prevAttId, 1);
    }
    return { ok: true };
  }

  public detachToPack(slot: 'primary' | 'secondary' | 'sidearm', attSlot: AttachmentSlot): { ok: boolean; reason?: string } {
    const wSlot = this.state[slot];
    if (!wSlot || !wSlot.attachments[attSlot]) return { ok: false, reason: 'No attachment in slot' };
    const attId = wSlot.attachments[attSlot]!;
    const added = this.addItem(attId, 1);
    if (!added.ok) return added;
    delete wSlot.attachments[attSlot];
    return { ok: true };
  }

  public useMedical(uid: string): { ok: boolean; reason?: string } {
    const idx = this.state.packItems.findIndex((s) => s.uid === uid && s.category === 'medical');
    if (idx === -1) return { ok: false, reason: 'Medical item not found' };
    const stack = this.state.packItems[idx];
    this.state.vitals = applyMedicalItem(this.state.vitals, stack.itemId);
    stack.quantity -= 1;
    if (stack.quantity <= 0) this.state.packItems.splice(idx, 1);
    return { ok: true };
  }

  public useRepairKit(uid: string): { ok: boolean; reason?: string } {
    const idx = this.state.packItems.findIndex((s) => s.uid === uid && s.category === 'repair');
    if (idx === -1) return { ok: false, reason: 'Repair kit not found' };
    const stack = this.state.packItems[idx];
    const targetSlot = stack.itemId === 'kit_helmet_repair' ? 'helmet' : 'vest';
    const equipped = this.state[targetSlot];
    if (!equipped) return { ok: false, reason: `No ${targetSlot} equipped` };
    this.state[targetSlot] = repairArmor(equipped, stack.itemId);
    stack.quantity -= 1;
    if (stack.quantity <= 0) this.state.packItems.splice(idx, 1);
    return { ok: true };
  }
}

function usedExceeds(used: number, max: number): boolean {
  return used - max > 1e-6;
}
