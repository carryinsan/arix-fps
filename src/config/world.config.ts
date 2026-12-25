export type RegionId =
  | 'frostpeak'
  | 'glasswater'
  | 'meridian'
  | 'emberline'
  | 'suncoast';

export type QualityPreset = 'low' | 'medium' | 'high';

export type ExplorerMode = 'lobby' | 'overview' | 'first-person' | 'inspect-3d';

export interface RegionDefinition {
  id: RegionId;
  index: number;
  name: string;
  subtitle: string;
  direction: string;
  mapColor: string;
  accentColor: string;
  fogColor: number;
  fogDensity: number;
  elevationRange: [number, number];
  description: string;
  ambientProfile: 'alpine' | 'coastal' | 'urban' | 'industrial' | 'tropical';
}

export interface QualitySettings {
  preset: QualityPreset;
  pixelRatioMax: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  viewDistanceChunks: number;
  lodHighRadius: number;
  lodMediumRadius: number;
  vegetationDensity: number;
  waterReflections: boolean;
  antialias: boolean;
  fov: number;
}

export interface WorldConfig {
  name: string;
  version: string;
  sizeMeters: number;
  halfSizeMeters: number;
  chunksPerAxis: number;
  chunkSizeMeters: number;
  seaLevel: number;
  maxElevation: number;
  gravity: number;
  physicsStep: number;
  playerEyeHeight: number;
  playerRadius: number;
  playerHalfHeight: number;
  walkSpeed: number;
  sprintSpeed: number;
  jumpVelocity: number;
  maxSlopeAngleDeg: number;
  stepHeight: number;
}

export const WORLD_CONFIG: WorldConfig = {
  name: 'VEYRA',
  version: 'v9.0.0 — 400-Player Squad Battle Royale Edition (100 Squads + 3-Tier LOD)',
  sizeMeters: 5000,
  halfSizeMeters: 2500,
  chunksPerAxis: 16,
  chunkSizeMeters: 5000 / 16, // 312.5m exact
  seaLevel: 0,
  maxElevation: 700,
  gravity: -9.81,
  physicsStep: 1 / 60,
  playerEyeHeight: 1.72,
  playerRadius: 0.42,
  playerHalfHeight: 0.65,
  walkSpeed: 7.5,
  sprintSpeed: 18.0,
  jumpVelocity: 6.8,
  maxSlopeAngleDeg: 46,
  stepHeight: 0.55
};

export const QUALITY_PRESETS: Record<QualityPreset, QualitySettings> = {
  low: {
    preset: 'low',
    pixelRatioMax: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 1024,
    viewDistanceChunks: 3,
    lodHighRadius: 420,
    lodMediumRadius: 950,
    vegetationDensity: 0.35,
    waterReflections: false,
    antialias: false,
    fov: 72
  },
  medium: {
    preset: 'medium',
    pixelRatioMax: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    viewDistanceChunks: 5,
    lodHighRadius: 680,
    lodMediumRadius: 1550,
    vegetationDensity: 0.7,
    waterReflections: true,
    antialias: true,
    fov: 74
  },
  high: {
    preset: 'high',
    pixelRatioMax: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 4096,
    viewDistanceChunks: 7,
    lodHighRadius: 980,
    lodMediumRadius: 2200,
    vegetationDensity: 1.0,
    waterReflections: true,
    antialias: true,
    fov: 75
  }
};

export const REGIONS: Record<RegionId, RegionDefinition> = {
  frostpeak: {
    id: 'frostpeak',
    index: 1,
    name: 'Frostpeak Highlands',
    subtitle: 'North',
    direction: 'N / NW',
    mapColor: '#7cb5d9',
    accentColor: '#9cd2f5',
    fogColor: 0xc2d4e4,
    fogDensity: 0.00042,
    elevationRange: [500, 700],
    description:
      'High alpine peaks, snow-dusted pine valleys, cascading waterfalls, an astronomical observatory, and the massive Silverfall hydroelectric dam.',
    ambientProfile: 'alpine'
  },
  glasswater: {
    id: 'glasswater',
    index: 2,
    name: 'Glasswater Coast',
    subtitle: 'Northeast',
    direction: 'NE',
    mapColor: '#3caea3',
    accentColor: '#56d1c5',
    fogColor: 0xb8d4dc,
    fogDensity: 0.00034,
    elevationRange: [10, 220],
    description:
      'Deep-water commercial harbour, sheer coastal cliffs, Beacon Cape lighthouse, historic tiered Saltwind Old Town, and tidal energy infrastructure.',
    ambientProfile: 'coastal'
  },
  meridian: {
    id: 'meridian',
    index: 3,
    name: 'Meridian Basin',
    subtitle: 'Centre',
    direction: 'Centre',
    mapColor: '#e2a93b',
    accentColor: '#f5c25b',
    fogColor: 0xcbd5df,
    fogDensity: 0.00028,
    elevationRange: [60, 140],
    description:
      'The island’s metropolitan heart: glass-and-steel skyscrapers, monumental Clocktower Plaza, Lantern Market alleys, Greenline botanical conservatory, and riverfront bridges.',
    ambientProfile: 'urban'
  },
  emberline: {
    id: 'emberline',
    index: 4,
    name: 'Emberline District',
    subtitle: 'Southwest',
    direction: 'SW',
    mapColor: '#d96b43',
    accentColor: '#f0865d',
    fogColor: 0xd6c7ba,
    fogDensity: 0.00032,
    elevationRange: [150, 350],
    description:
      'Terraced red-rock quarry, rocky mesas, Solstice solar energy park, Westline rail freight yards, dry riverbeds, and weathered frontier settlements.',
    ambientProfile: 'industrial'
  },
  suncoast: {
    id: 'suncoast',
    index: 5,
    name: 'Suncoast Peninsula',
    subtitle: 'Southeast',
    direction: 'SE',
    mapColor: '#52b788',
    accentColor: '#74d3a6',
    fogColor: 0xc5dde2,
    fogDensity: 0.00025,
    elevationRange: [0, 50],
    description:
      'White-sand beaches, Azure Marina yacht slips, Palmgrove luxury resort, Reedwater mangrove lagoons, and Southpoint international airfield.',
    ambientProfile: 'tropical'
  }
};

export const REGION_LIST: RegionDefinition[] = [
  REGIONS.frostpeak,
  REGIONS.glasswater,
  REGIONS.meridian,
  REGIONS.emberline,
  REGIONS.suncoast
];

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Main river spine from Silverfall Reservoir in Frostpeak through Meridian Basin
 * widening into Reedwater Reserve wetlands and out to the southeastern sea.
 */
export const RIVER_PATH: Vec2[] = [
  { x: -2050, z: -850 },
  { x: -1650, z: -720 },
  { x: -1200, z: -560 },
  { x: -780, z: -380 },
  { x: -320, z: -120 },
  { x: 60, z: 120 },
  { x: 420, z: 380 },
  { x: 760, z: 760 },
  { x: 960, z: 1260 },
  { x: 1100, z: 1780 },
  { x: 1160, z: 2180 },
  { x: 1240, z: 2480 }
];

/**
 * Primary continuous coastal & inland highway loops connecting all 5 regions.
 */
export const HIGHWAY_LOOPS: Vec2[][] = [
  // Outer ring highway
  [
    { x: -1200, z: -1500 },
    { x: -400, z: -1580 },
    { x: 550, z: -1620 },
    { x: 1400, z: -1900 },
    { x: 1920, z: -1450 },
    { x: 1900, z: -650 },
    { x: 1550, z: 150 },
    { x: 1220, z: 850 },
    { x: 1850, z: 1150 },
    { x: 1920, z: 1950 },
    { x: 1050, z: 1850 },
    { x: 120, z: 1820 },
    { x: -800, z: 2100 },
    { x: -1850, z: 1920 },
    { x: -1780, z: 1050 },
    { x: -1880, z: 150 },
    { x: -1850, z: -780 },
    { x: -1200, z: -1500 }
  ],
  // Central cross-island arterial (North-South through Meridian)
  [
    { x: -1200, z: -1500 },
    { x: -800, z: -1050 },
    { x: -350, z: -480 },
    { x: -350, z: -200 },
    { x: 200, z: -350 },
    { x: 500, z: 550 },
    { x: 1100, z: 900 }
  ],
  // West-East Meridian arterial
  [
    { x: -1780, z: 1050 },
    { x: -1100, z: 1450 },
    { x: -650, z: 500 },
    { x: -350, z: -200 },
    { x: 450, z: -620 },
    { x: 1150, z: -900 },
    { x: 1900, z: -650 }
  ],
  // Mountain observatory spur
  [
    { x: -1200, z: -1500 },
    { x: -1520, z: -1700 },
    { x: -1800, z: -1850 }
  ]
];

/**
 * Freight & passenger railway: Northglass Port -> Saltwind -> Meridian -> Solstice -> Westline Freight Yard
 */
export const RAILWAY_PATH: Vec2[] = [
  { x: 1400, z: -1900 },
  { x: 1120, z: -1350 },
  { x: 860, z: -780 },
  { x: 350, z: -420 },
  { x: -240, z: -80 },
  { x: -720, z: 420 },
  { x: -1140, z: 1180 },
  { x: -1580, z: 1680 },
  { x: -2100, z: 2050 }
];
