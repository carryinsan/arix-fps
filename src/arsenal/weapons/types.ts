export const ARSENAL_VERSION = '1.5.0';

export type WeaponCategory =
  | 'AR'
  | 'SMG'
  | 'Sniper'
  | 'Shotgun'
  | 'DMR'
  | 'LMG'
  | 'Pistol'
  | 'Special';

export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export type AmmoTypeName =
  | 'AR Ammo'
  | 'SMG Ammo'
  | 'Sniper Ammo'
  | 'Shotgun Ammo'
  | 'Pistol Ammo'
  | 'DMR Ammo'
  | 'LMG Ammo'
  | 'Special Charge';

export type AttachmentSlot =
  | 'optic'
  | 'magazine'
  | 'underbarrel'
  | 'stock'
  | 'muzzle'
  | 'rail';

export type FireMode = 'Single' | 'Burst' | 'Auto' | 'Pump' | 'Bolt' | 'Deploy';

export interface WeaponGameStats {
  /** Fictional game-only base damage per shot/pellet cluster */
  damage: number;
  /** Fictional game-only accuracy rating (0-100) */
  accuracy: number;
  /** Fictional game-only effective engagement range in meters */
  effectiveRange: number;
  /** Magazine / chamber capacity */
  magazineCapacity: number;
  /** Standard carried reserve ammo capacity */
  reserveCapacity: number;
  /** Ammunition family consumed */
  ammoType: AmmoTypeName;
  /** Reload duration in seconds */
  reloadDuration: number;
  /** Relative fictional projectile gravity drop multiplier (lower = flatter arc) */
  gravityDrop: number;
  /** Armor/cover penetration tier (1-5, game-only balancing value) */
  penetrationLevel: number;
  /** Recoil kick intensity (0-100, lower = easier to control) */
  recoil: number;
  /** Handling & sway stability (0-100, higher = steadier) */
  stability: number;
  /** Fictional encumbrance weight in kg (lower = faster handling) */
  weight: number;
  /** Fictional cyclic fire rate in rounds per minute */
  fireRateRPM: number;
}

export interface AttachmentMountPoint {
  position: [number, number, number];
  scale: number;
}

export interface WeaponAnimationSet {
  idle: string;
  equip: string;
  unequip: string;
  fire: string;
  reload: string;
  empty: string;
  inspect: string;
}

export interface WeaponDefinition {
  id: string;
  name: string;
  category: WeaponCategory;
  role: string;
  rarity: Rarity;
  fireModes: FireMode[];
  gameStats: WeaponGameStats;
  pros: string[];
  cons: string[];
  audioProfile: string;
  audioSample: string;
  model: string;
  icon: string;
  animations: WeaponAnimationSet;
  compatibleAttachments: string[];
  mountPoints: Partial<Record<AttachmentSlot, AttachmentMountPoint>>;
}

export interface EquippedAttachments {
  optic?: string;
  magazine?: string;
  underbarrel?: string;
  stock?: string;
  muzzle?: string;
  rail?: string;
}
