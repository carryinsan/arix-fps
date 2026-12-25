import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getCharacterById } from './CharacterRegistry';
import type { CharacterId } from './CharacterTypes';

export interface LoadedCharacterAsset {
  characterId: CharacterId;
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  isFallback: boolean;
}

interface CachedTemplate {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

/**
 * Lazy-loads ONLY the requested character's GLB model, caches shared templates,
 * clones skeletons via SkeletonUtils.clone, and falls back gracefully if an asset is missing.
 */
export class CharacterAssetLoader {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<CharacterId, CachedTemplate>();

  public getCachedIds(): CharacterId[] {
    return Array.from(this.cache.keys());
  }

  public async loadCharacter(characterId: CharacterId): Promise<LoadedCharacterAsset> {
    const profile = getCharacterById(characterId);
    let tmpl = this.cache.get(characterId);

    if (!tmpl) {
      try {
        const gltf = await this.loader.loadAsync(`./${profile.modelPath}`);
        tmpl = { scene: gltf.scene, clips: gltf.animations ?? [] };
        this.cache.set(characterId, tmpl);
      } catch {
        // Missing or failed GLB -> clean articulated fallback without crashing
        const fallback = this.createFallbackRig(profile.accentColor, profile.heightMeters);
        return {
          characterId,
          scene: fallback,
          clips: [],
          isFallback: true,
        };
      }
    }

    const cloned = SkeletonUtils.clone(tmpl.scene);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Clone materials per instance so wardrobe customization never mutates cached template
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
      }
    });

    return {
      characterId,
      scene: cloned,
      clips: tmpl.clips,
      isFallback: false,
    };
  }

  /**
   * Disposes ONLY instance-owned materials, preserving cached shared geometry/textures.
   */
  public disposeInstance(instance: THREE.Object3D): void {
    instance.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          m?.dispose();
        }
      }
    });
  }

  public disposeAllCache(): void {
    for (const tmpl of this.cache.values()) {
      tmpl.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) m?.dispose();
        }
      });
    }
    this.cache.clear();
  }

  private createFallbackRig(accentHex: string, heightMeters: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'CharacterFallbackRoot';
    const scale = heightMeters / 1.8;
    const mat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22 * scale, 0.92 * scale, 6, 12), mat);
    body.name = 'Hips';
    body.position.y = 0.85 * scale;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 12, 10), mat);
    head.name = 'Head';
    head.position.y = 1.62 * scale;
    group.add(body, head);
    return group;
  }
}
