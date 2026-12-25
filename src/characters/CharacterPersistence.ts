import { CHARACTER_REGISTRY, isValidCharacterId } from './CharacterRegistry';
import type {
  CameraMode,
  CharacterCustomizationConfig,
  CharacterId,
  CharacterProgressRecord,
  PersistedCharacterProfile,
} from './CharacterTypes';

export const STORAGE_KEY = 'arix_character_profile_v3_6';
export const SCHEMA_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createDefaultPersistedProfile(): PersistedCharacterProfile {
  const customizationByCharacter: Partial<Record<CharacterId, CharacterCustomizationConfig>> = {};
  const progressionByCharacter: Partial<Record<CharacterId, CharacterProgressRecord>> = {};

  for (const ch of CHARACTER_REGISTRY) {
    customizationByCharacter[ch.id] = { ...ch.defaultCustomization };
    progressionByCharacter[ch.id] = {
      level: ch.id === 'aryan' ? 12 : 1,
      xp: ch.id === 'aryan' ? 720 : 0,
      discoveredLandmarks: ch.id === 'aryan' ? ['central_plaza'] : [],
      distanceTraveledMeters: 0,
      unlockedMilestones: ch.id === 'aryan' ? [5, 10] : [],
    };
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    selectedCharacterId: 'aryan',
    cameraMode: 'third-person',
    followDistance: 3.8,
    customizationByCharacter,
    progressionByCharacter,
  };
}

function getSafeStorage(override?: StorageLike): StorageLike | null {
  if (override) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadPersistedProfile(storageOverride?: StorageLike): PersistedCharacterProfile {
  const defaults = createDefaultPersistedProfile();
  const store = getSafeStorage(storageOverride);
  if (!store) return defaults;

  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedCharacterProfile>;
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
      return defaults;
    }

    const selectedCharacterId: CharacterId = isValidCharacterId(parsed.selectedCharacterId)
      ? parsed.selectedCharacterId
      : defaults.selectedCharacterId;

    const cameraMode: CameraMode =
      parsed.cameraMode === 'first-person' || parsed.cameraMode === 'third-person'
        ? parsed.cameraMode
        : 'third-person';

    const followDistance =
      typeof parsed.followDistance === 'number' &&
      Number.isFinite(parsed.followDistance) &&
      parsed.followDistance >= 2.2 &&
      parsed.followDistance <= 6.5
        ? parsed.followDistance
        : 3.8;

    return {
      schemaVersion: SCHEMA_VERSION,
      selectedCharacterId,
      cameraMode,
      followDistance,
      customizationByCharacter: {
        ...defaults.customizationByCharacter,
        ...(parsed.customizationByCharacter ?? {}),
      },
      progressionByCharacter: {
        ...defaults.progressionByCharacter,
        ...(parsed.progressionByCharacter ?? {}),
      },
    };
  } catch {
    // Corrupted JSON or storage error -> clean fallback without crashing
    return defaults;
  }
}

export function savePersistedProfile(
  profile: PersistedCharacterProfile,
  storageOverride?: StorageLike
): boolean {
  const store = getSafeStorage(storageOverride);
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ ...profile, schemaVersion: SCHEMA_VERSION }));
    return true;
  } catch {
    return false;
  }
}
