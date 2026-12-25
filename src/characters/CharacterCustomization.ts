import * as THREE from 'three';
import { getCharacterById } from './CharacterRegistry';
import type {
  CharacterCustomizationConfig,
  CharacterId,
  CosmeticOption,
  WardrobeSlot,
} from './CharacterTypes';

/**
 * Applies real cosmetic customizations onto a live 3D character rig without
 * altering physics capsule dimensions, hitboxes, or movement speed.
 */
export function applyCustomizationToRig(
  rig: THREE.Object3D,
  characterId: CharacterId,
  config: CharacterCustomizationConfig
): void {
  const profile = getCharacterById(characterId);
  const findOpt = (optId: string): CosmeticOption | undefined =>
    profile.availableCosmetics.find((o) => o.id === optId);

  const outfitOpt = findOpt(config.outfit);
  const upperOpt = findOpt(config.upperBody);
  const lowerOpt = findOpt(config.lowerBody);
  const bootOpt = findOpt(config.footwear);
  const hairOpt = findOpt(config.hairstyle);
  const headwearOpt = findOpt(config.headwear);
  const accOpt = findOpt(config.accessory);
  const glovesOpt = findOpt(config.gloves);

  // Toggle optional geometry nodes (Headwear, Accessory, Hair)
  const headwearNode = rig.getObjectByName('Headwear');
  if (headwearNode) {
    headwearNode.visible = headwearOpt?.visible ?? false;
  }
  const accNode = rig.getObjectByName('Accessory');
  if (accNode) {
    accNode.visible = accOpt?.visible ?? true;
  }

  // Apply material color tints cleanly on cloned character materials
  const tintMaterial = (matName: string, hex?: string) => {
    if (!hex) return;
    const color = new THREE.Color(hex);
    rig.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && m.name === matName && 'color' in m) {
            (m as THREE.MeshStandardMaterial).color.copy(color);
          }
        }
      }
    });
  };

  // Outfit preset overrides base upper color when non-primary outfit is chosen
  const upperHex =
    outfitOpt && outfitOpt.id !== `${characterId}_outfit_primary`
      ? outfitOpt.colorHex
      : upperOpt?.colorHex;

  tintMaterial('upper', upperHex);
  tintMaterial('lower', lowerOpt?.colorHex);
  tintMaterial('boots', bootOpt?.colorHex);
  tintMaterial('gloves', glovesOpt?.colorHex);
  if (hairOpt?.colorHex) tintMaterial('hair', hairOpt.colorHex);
  if (headwearOpt?.colorHex) tintMaterial('accent', headwearOpt.colorHex);
}

export function getCosmeticsForSlot(
  characterId: CharacterId,
  slot: WardrobeSlot,
  currentLevel: number
): Array<CosmeticOption & { unlocked: boolean }> {
  const profile = getCharacterById(characterId);
  return profile.availableCosmetics
    .filter((o) => o.slot === slot)
    .map((o) => ({ ...o, unlocked: currentLevel >= o.unlockLevel }));
}
