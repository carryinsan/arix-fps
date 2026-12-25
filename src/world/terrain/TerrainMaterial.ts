import * as THREE from 'three';
import type { RegionWeights } from './Heightmap';
import { WORLD_CONFIG } from '../../config/world.config';
import type { AssetManager } from '../../assets/AssetManager';

/**
 * V2 PBR Terrain Material using real tiled normal & roughness maps from TextureManager
 * combined with high-resolution altitude/slope/biome vertex colour blending.
 */
export function createTerrainMaterial(assets?: AssetManager): THREE.MeshStandardMaterial {
  let normalMap: THREE.Texture | null = null;
  let roughnessMap: THREE.Texture | null = null;

  if (assets) {
    normalMap = assets.textures.loadTexture('./assets/textures/terrain/normal.png', false, [14, 14]);
    roughnessMap = assets.textures.loadTexture('./assets/textures/terrain/roughness.png', false, [14, 14]);
  }

  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.04,
    normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap,
    flatShading: false
  });
}

// Physically motivated PBR surface palette
const C_DEEP_SAND = [0.68, 0.62, 0.46];
const C_WET_SAND = [0.46, 0.41, 0.31];
const C_BEACH_SAND = [0.84, 0.78, 0.62];
const C_SNOW = [0.92, 0.95, 0.98];
const C_ALPINE_ROCK = [0.35, 0.38, 0.42];
const C_PINE_GRASS = [0.21, 0.33, 0.21];
const C_COAST_GRASS = [0.27, 0.43, 0.26];
const C_MEADOW_GRASS = [0.31, 0.47, 0.24];
const C_RED_ROCK = [0.59, 0.31, 0.21];
const C_DRY_SOIL = [0.64, 0.48, 0.33];
const C_TROPICAL_GRASS = [0.24, 0.46, 0.23];
const C_MARSH_MUD = [0.23, 0.26, 0.18];
const C_CLIFF_SLATE = [0.31, 0.33, 0.36];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function computeTerrainVertexColor(
  height: number,
  slope: number,
  weights: RegionWeights,
  riverDist: number,
  detailNoise: number,
  out: [number, number, number]
): void {
  let r =
    C_PINE_GRASS[0] * weights.frostpeak +
    C_COAST_GRASS[0] * weights.glasswater +
    C_MEADOW_GRASS[0] * weights.meridian +
    C_DRY_SOIL[0] * weights.emberline +
    C_TROPICAL_GRASS[0] * weights.suncoast;

  let g =
    C_PINE_GRASS[1] * weights.frostpeak +
    C_COAST_GRASS[1] * weights.glasswater +
    C_MEADOW_GRASS[1] * weights.meridian +
    C_DRY_SOIL[1] * weights.emberline +
    C_TROPICAL_GRASS[1] * weights.suncoast;

  let b =
    C_PINE_GRASS[2] * weights.frostpeak +
    C_COAST_GRASS[2] * weights.glasswater +
    C_MEADOW_GRASS[2] * weights.meridian +
    C_DRY_SOIL[2] * weights.emberline +
    C_TROPICAL_GRASS[2] * weights.suncoast;

  // Shoreline wet-sand & golden beach blending
  if (height < WORLD_CONFIG.seaLevel + 8.0) {
    const sandT = clamp01(1 - (height - (WORLD_CONFIG.seaLevel - 2)) / 10.0);
    const isMarsh = weights.suncoast > 0.35 && riverDist < 195;
    const target = isMarsh
      ? C_MARSH_MUD
      : height < WORLD_CONFIG.seaLevel + 1.6
        ? C_WET_SAND
        : weights.suncoast > 0.3
          ? C_BEACH_SAND
          : C_DEEP_SAND;
    r = r * (1 - sandT) + target[0] * sandT;
    g = g * (1 - sandT) + target[1] * sandT;
    b = b * (1 - sandT) + target[2] * sandT;
  }

  // Riverbank pebbles & damp soil
  if (riverDist < 68 && height > WORLD_CONFIG.seaLevel + 1.0) {
    const bankT = clamp01(1 - riverDist / 68) * 0.58;
    r = r * (1 - bankT) + C_WET_SAND[0] * bankT;
    g = g * (1 - bankT) + C_WET_SAND[1] * bankT;
    b = b * (1 - bankT) + C_WET_SAND[2] * bankT;
  }

  // Exposed geological cliff strata on steep slopes
  const rockMask = clamp01((slope - 0.13) / 0.22);
  if (rockMask > 0.001) {
    const strata = Math.sin(height * 0.35) * 0.035;
    const rockR =
      C_ALPINE_ROCK[0] * weights.frostpeak +
      C_CLIFF_SLATE[0] * (weights.glasswater + weights.meridian + weights.suncoast) +
      C_RED_ROCK[0] * weights.emberline + strata;
    const rockG =
      C_ALPINE_ROCK[1] * weights.frostpeak +
      C_CLIFF_SLATE[1] * (weights.glasswater + weights.meridian + weights.suncoast) +
      C_RED_ROCK[1] * weights.emberline + strata * 0.8;
    const rockB =
      C_ALPINE_ROCK[2] * weights.frostpeak +
      C_CLIFF_SLATE[2] * (weights.glasswater + weights.meridian + weights.suncoast) +
      C_RED_ROCK[2] * weights.emberline + strata * 0.6;

    r = r * (1 - rockMask) + rockR * rockMask;
    g = g * (1 - rockMask) + rockG * rockMask;
    b = b * (1 - rockMask) + rockB * rockMask;
  }

  // Alpine snow line
  const snowLine = 420 + detailNoise * 38;
  if (height > snowLine) {
    const snowT = clamp01((height - snowLine) / 92) * clamp01(1 - slope * 1.45);
    r = r * (1 - snowT) + C_SNOW[0] * snowT;
    g = g * (1 - snowT) + C_SNOW[1] * snowT;
    b = b * (1 - snowT) + C_SNOW[2] * snowT;
  }

  const jitter = detailNoise * 0.045;
  out[0] = clamp01(r + jitter);
  out[1] = clamp01(g + jitter);
  out[2] = clamp01(b + jitter * 0.8);
}
