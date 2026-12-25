import * as THREE from 'three';
import { TEXTURE_MANIFEST, type PBRTextureSetEntry } from './AssetManifest';

/**
 * Manages bundled 512×512 PNG PBR surface textures (BaseColor, Normal, Roughness, AO, Emissive)
 * with anisotropic filtering, repeat tiling, material caching, and deterministic GPU disposal.
 */
export class TextureManager {
  private readonly textureLoader: THREE.TextureLoader;
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private maxAnisotropy = 4;

  constructor(renderer?: THREE.WebGLRenderer) {
    this.textureLoader = new THREE.TextureLoader();
    if (renderer) {
      this.attachRenderer(renderer);
    }
  }

  public attachRenderer(renderer: THREE.WebGLRenderer): void {
    this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }

  public loadTexture(
    url: string,
    isColor: boolean,
    repeat: [number, number] = [1, 1]
  ): THREE.Texture | null {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      return null;
    }

    const cacheKey = `${url}|${repeat[0]}x${repeat[1]}`;
    const existing = this.textureCache.get(cacheKey);
    if (existing) return existing;

    const tex = this.textureLoader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = this.maxAnisotropy;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  /**
   * Builds and caches a full PBR MeshStandardMaterial from TEXTURE_MANIFEST
   * supporting albedo, normal, roughness, AO, and emissive maps.
   */
  public getPBRMaterial(
    id: string,
    overrides: Partial<THREE.MeshStandardMaterialParameters> = {}
  ): THREE.MeshStandardMaterial {
    const hasOverrides = Object.keys(overrides).length > 0;
    if (!hasOverrides && this.materialCache.has(id)) {
      return this.materialCache.get(id)!;
    }

    const entry: PBRTextureSetEntry | undefined = TEXTURE_MANIFEST[id];
    if (!entry) {
      return new THREE.MeshStandardMaterial({
        color: 0x999999,
        roughness: 0.8,
        ...overrides
      });
    }

    const params: THREE.MeshStandardMaterialParameters = {
      color: entry.albedo ? 0xffffff : entry.defaultColor,
      roughness: entry.defaultRoughness,
      metalness: entry.defaultMetalness
    };

    if (entry.albedo) {
      const map = this.loadTexture(entry.albedo, true, entry.repeat);
      if (map) params.map = map;
    }
    if (entry.normal) {
      const normalMap = this.loadTexture(entry.normal, false, entry.repeat);
      if (normalMap) {
        params.normalMap = normalMap;
        params.normalScale = new THREE.Vector2(0.85, 0.85);
      }
    }
    if (entry.roughness) {
      const rMap = this.loadTexture(entry.roughness, false, entry.repeat);
      if (rMap) params.roughnessMap = rMap;
    }
    if (entry.ao) {
      const aoMap = this.loadTexture(entry.ao, false, entry.repeat);
      if (aoMap) {
        params.aoMap = aoMap;
        params.aoMapIntensity = 0.7;
      }
    }
    if (entry.emissive) {
      const eMap = this.loadTexture(entry.emissive, true, entry.repeat);
      if (eMap) {
        params.emissiveMap = eMap;
        params.emissive = new THREE.Color(0xfff1cc);
        params.emissiveIntensity = 0.65;
      }
    }

    const mat = new THREE.MeshStandardMaterial({ ...params, ...overrides });
    if (!hasOverrides) {
      this.materialCache.set(id, mat);
    }
    return mat;
  }

  public getStats(): { cachedTextures: number; cachedMaterials: number } {
    return {
      cachedTextures: this.textureCache.size,
      cachedMaterials: this.materialCache.size
    };
  }

  public dispose(): void {
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.textureCache.clear();
    this.materialCache.clear();
  }
}
