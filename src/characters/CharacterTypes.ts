export const CHARACTER_SYSTEM_VERSION = '4.0.0';

export type CharacterId =
  | 'aryan'
  | 'nyra'
  | 'kade'
  | 'zara'
  | 'ryder'
  | 'elena'
  | 'zero'
  | 'vex';

export type CharacterGender = 'male' | 'female';

export type CameraMode = 'third-person' | 'first-person';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouch'
  | 'jump'
  | 'fall'
  | 'land'
  | 'turn'
  | 'interact'
  | 'victory'
  | 'emote'
  | 'showcase';

export type SurfaceType = 'concrete' | 'grass' | 'gravel' | 'metal';

export type WardrobeSlot =
  | 'outfit'
  | 'upperBody'
  | 'lowerBody'
  | 'footwear'
  | 'hairstyle'
  | 'headwear'
  | 'accessory'
  | 'gloves'
  | 'emote';

export interface CosmeticOption {
  id: string;
  label: string;
  slot: WardrobeSlot;
  colorHex?: string;
  visible?: boolean;
  unlockLevel: number;
}

export interface CharacterCustomizationConfig {
  outfit: string;
  upperBody: string;
  lowerBody: string;
  footwear: string;
  hairstyle: string;
  headwear: string;
  accessory: string;
  gloves: string;
  emote: string;
}

export interface CharacterAbilitySpec {
  id: string;
  name: string;
  description: string;
  cooldownSec: number;
  durationSec: number;
  effectKind:
    | 'route_awareness'
    | 'survey_pulse'
    | 'terrain_read'
    | 'route_planner'
    | 'momentum'
    | 'field_recovery'
    | 'regional_data'
    | 'compass_trace';
  accentColor: string;
}

export interface CharacterProfile {
  id: CharacterId;
  number: string;
  name: string;
  callsign: string;
  starter: boolean;
  role: string;
  personality: string;
  biography: string;
  appearanceDescription: string;
  gender: CharacterGender;
  age: number;
  ethnicity: string;
  faceFeatures: string;
  heightMeters: number;
  modelPath: string;
  portraitPath: string;
  voicePreviewPath: string;
  voiceLineText: string;
  passiveAbility: {
    name: string;
    description: string;
  };
  activeAbility: CharacterAbilitySpec;
  defaultCustomization: CharacterCustomizationConfig;
  availableCosmetics: CosmeticOption[];
  accentColor: string;
}

export interface CharacterProgressRecord {
  level: number;
  xp: number;
  discoveredLandmarks: string[];
  distanceTraveledMeters: number;
  unlockedMilestones: number[];
}

export interface PersistedCharacterProfile {
  schemaVersion: number;
  selectedCharacterId: CharacterId;
  cameraMode: CameraMode;
  followDistance: number;
  customizationByCharacter: Partial<Record<CharacterId, CharacterCustomizationConfig>>;
  progressionByCharacter: Partial<Record<CharacterId, CharacterProgressRecord>>;
}
