export interface ModelAssetEntry {
  id: string;
  url: string;
  category: 'architecture' | 'landmarks' | 'props' | 'vegetation' | 'environment';
  regionTags: string[];
  license: string;
  author: string;
  fallbackSize: [number, number, number];
  fallbackColor: number;
}

export interface PBRTextureSetEntry {
  id: string;
  albedo?: string;
  normal?: string;
  roughness?: string;
  ao?: string;
  metalness?: string;
  emissive?: string;
  expectedResolution: 512 | 1024 | 2048;
  repeat: [number, number];
  defaultColor: number;
  defaultRoughness: number;
  defaultMetalness: number;
  license: string;
}

export const MODEL_MANIFEST: Record<string, ModelAssetEntry> = {
  skyscraper_module: {
    id: 'skyscraper_module',
    url: './assets/models/architecture/skyscraper_module.glb',
    category: 'architecture',
    regionTags: ['meridian'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [24, 76, 24],
    fallbackColor: 0x3b4d63
  },
  residential_tower: {
    id: 'residential_tower',
    url: './assets/models/architecture/residential_tower.glb',
    category: 'architecture',
    regionTags: ['meridian', 'suncoast'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [15.6, 37.5, 13.6],
    fallbackColor: 0xd6cab8
  },
  shopfront_block: {
    id: 'shopfront_block',
    url: './assets/models/architecture/shopfront_block.glb',
    category: 'architecture',
    regionTags: ['meridian', 'glasswater', 'suncoast'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [16.8, 12.8, 11.8],
    fallbackColor: 0xe0d8c8
  },
  clocktower_hero: {
    id: 'clocktower_hero',
    url: './assets/models/architecture/clocktower_hero.glb',
    category: 'landmarks',
    regionTags: ['meridian'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [17, 64, 17],
    fallbackColor: 0xd1c7b5
  },
  chalet_module: {
    id: 'chalet_module',
    url: './assets/models/architecture/chalet_module.glb',
    category: 'architecture',
    regionTags: ['frostpeak'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [14.4, 14, 12.6],
    fallbackColor: 0x7a5438
  },
  observatory_dome: {
    id: 'observatory_dome',
    url: './assets/models/architecture/observatory_dome.glb',
    category: 'landmarks',
    regionTags: ['frostpeak'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [24.8, 21, 24.8],
    fallbackColor: 0xd6dce3
  },
  coastal_lighthouse: {
    id: 'coastal_lighthouse',
    url: './assets/models/architecture/coastal_lighthouse.glb',
    category: 'landmarks',
    regionTags: ['glasswater', 'suncoast'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [16, 32, 12],
    fallbackColor: 0xce2e26
  },
  cargo_crane: {
    id: 'cargo_crane',
    url: './assets/models/props/cargo_crane.glb',
    category: 'props',
    regionTags: ['glasswater', 'emberline'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [38, 24, 13],
    fallbackColor: 0xc23d2e
  },
  shipping_container: {
    id: 'shipping_container',
    url: './assets/models/props/shipping_container.glb',
    category: 'props',
    regionTags: ['glasswater', 'emberline', 'suncoast'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [6.1, 2.6, 2.5],
    fallbackColor: 0x295c8f
  },
  solar_array: {
    id: 'solar_array',
    url: './assets/models/props/solar_array.glb',
    category: 'props',
    regionTags: ['emberline'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [10.6, 4.6, 6.4],
    fallbackColor: 0x163464
  },
  street_lamp: {
    id: 'street_lamp',
    url: './assets/models/props/street_lamp.glb',
    category: 'props',
    regionTags: ['meridian', 'glasswater', 'suncoast', 'frostpeak', 'emberline'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [2.2, 6.6, 0.5],
    fallbackColor: 0x2e353f
  },
  park_bench: {
    id: 'park_bench',
    url: './assets/models/props/park_bench.glb',
    category: 'props',
    regionTags: ['meridian', 'suncoast', 'glasswater', 'frostpeak'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [2.05, 1.0, 0.7],
    fallbackColor: 0x8a5a33
  },
  alpine_pine: {
    id: 'alpine_pine',
    url: './assets/models/vegetation/alpine_pine.glb',
    category: 'vegetation',
    regionTags: ['frostpeak', 'glasswater'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [7.6, 15.0, 7.6],
    fallbackColor: 0x1c4529
  },
  tropical_palm: {
    id: 'tropical_palm',
    url: './assets/models/vegetation/tropical_palm.glb',
    category: 'vegetation',
    regionTags: ['suncoast'],
    license: 'CC0-1.0',
    author: 'VEYRA Environment Team',
    fallbackSize: [8.0, 11.0, 8.0],
    fallbackColor: 0x2e752e
  }
};

export const TEXTURE_MANIFEST: Record<string, PBRTextureSetEntry> = {
  concrete: {
    id: 'concrete',
    albedo: './assets/textures/concrete/albedo.png',
    normal: './assets/textures/concrete/normal.png',
    roughness: './assets/textures/concrete/roughness.png',
    ao: './assets/textures/concrete/ao.png',
    expectedResolution: 2048,
    repeat: [2, 2],
    defaultColor: 0xb8bdc2,
    defaultRoughness: 0.85,
    defaultMetalness: 0.06,
    license: 'CC0-1.0'
  },
  asphalt: {
    id: 'asphalt',
    albedo: './assets/textures/asphalt/albedo.png',
    normal: './assets/textures/asphalt/normal.png',
    roughness: './assets/textures/asphalt/roughness.png',
    expectedResolution: 2048,
    repeat: [4, 4],
    defaultColor: 0x2f343c,
    defaultRoughness: 0.9,
    defaultMetalness: 0.05,
    license: 'CC0-1.0'
  },
  glass: {
    id: 'glass',
    albedo: './assets/textures/glass/albedo.png',
    normal: './assets/textures/glass/normal.png',
    roughness: './assets/textures/glass/roughness.png',
    metalness: './assets/textures/glass/metalness.png',
    expectedResolution: 2048,
    repeat: [2, 3],
    defaultColor: 0x628eb8,
    defaultRoughness: 0.16,
    defaultMetalness: 0.48,
    license: 'CC0-1.0'
  },
  metal: {
    id: 'metal',
    albedo: './assets/textures/metal/albedo.png',
    normal: './assets/textures/metal/normal.png',
    roughness: './assets/textures/metal/roughness.png',
    expectedResolution: 2048,
    repeat: [2, 2],
    defaultColor: 0x6e7885,
    defaultRoughness: 0.36,
    defaultMetalness: 0.78,
    license: 'CC0-1.0'
  },
  stone: {
    id: 'stone',
    albedo: './assets/textures/stone/albedo.png',
    normal: './assets/textures/stone/normal.png',
    roughness: './assets/textures/stone/roughness.png',
    expectedResolution: 2048,
    repeat: [2, 2],
    defaultColor: 0xa69d8e,
    defaultRoughness: 0.86,
    defaultMetalness: 0.04,
    license: 'CC0-1.0'
  },
  timber: {
    id: 'timber',
    albedo: './assets/textures/timber/albedo.png',
    normal: './assets/textures/timber/normal.png',
    roughness: './assets/textures/timber/roughness.png',
    expectedResolution: 2048,
    repeat: [2, 2],
    defaultColor: 0x7d573a,
    defaultRoughness: 0.78,
    defaultMetalness: 0.04,
    license: 'CC0-1.0'
  },
  terrain_detail: {
    id: 'terrain_detail',
    albedo: './assets/textures/terrain/detail_albedo.png',
    normal: './assets/textures/terrain/detail_normal.png',
    expectedResolution: 1024,
    repeat: [12, 12],
    defaultColor: 0xffffff,
    defaultRoughness: 0.92,
    defaultMetalness: 0.02,
    license: 'CC0-1.0'
  },
  sandstone: {
    id: 'sandstone',
    albedo: './assets/textures/sandstone/albedo.png',
    normal: './assets/textures/sandstone/normal.png',
    roughness: './assets/textures/sandstone/roughness.png',
    expectedResolution: 1024,
    repeat: [2, 2],
    defaultColor: 0xc27e54,
    defaultRoughness: 0.88,
    defaultMetalness: 0.04,
    license: 'CC0-1.0'
  },
  plaster: {
    id: 'plaster',
    albedo: './assets/textures/plaster/albedo.png',
    normal: './assets/textures/plaster/normal.png',
    roughness: './assets/textures/plaster/roughness.png',
    expectedResolution: 1024,
    repeat: [2, 2],
    defaultColor: 0xebd9be,
    defaultRoughness: 0.84,
    defaultMetalness: 0.02,
    license: 'CC0-1.0'
  }
};
