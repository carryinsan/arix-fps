export interface ModelAssetEntry {
  id: string;
  url: string;
  category: 'architecture' | 'landmarks' | 'props' | 'vegetation' | 'environment';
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
  emissive?: string;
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
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [20, 62, 20],
    fallbackColor: 0x3b4d63
  },
  chalet_module: {
    id: 'chalet_module',
    url: './assets/models/architecture/chalet_module.glb',
    category: 'architecture',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [12, 10, 10],
    fallbackColor: 0x6e4a2d
  },
  street_lamp: {
    id: 'street_lamp',
    url: './assets/models/props/street_lamp.glb',
    category: 'props',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [0.4, 6.2, 0.4],
    fallbackColor: 0x333a44
  },
  park_bench: {
    id: 'park_bench',
    url: './assets/models/props/park_bench.glb',
    category: 'props',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [2.1, 0.9, 0.6],
    fallbackColor: 0x6b4423
  },
  shipping_container: {
    id: 'shipping_container',
    url: './assets/models/props/shipping_container.glb',
    category: 'props',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [12.0, 2.9, 2.5],
    fallbackColor: 0xb8382c
  },
  alpine_pine: {
    id: 'alpine_pine',
    url: './assets/models/vegetation/alpine_pine.glb',
    category: 'vegetation',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [4.5, 13.5, 4.5],
    fallbackColor: 0x1d422a
  },
  tropical_palm: {
    id: 'tropical_palm',
    url: './assets/models/vegetation/tropical_palm.glb',
    category: 'vegetation',
    license: 'CC0-1.0 (Original VEYRA V2 Asset Pipeline)',
    author: 'VEYRA Environment Team',
    fallbackSize: [4.5, 10.5, 4.5],
    fallbackColor: 0x347837
  }
};

export const TEXTURE_MANIFEST: Record<string, PBRTextureSetEntry> = {
  concrete: {
    id: 'concrete',
    albedo: './assets/textures/concrete/albedo.png',
    normal: './assets/textures/concrete/normal.png',
    roughness: './assets/textures/concrete/roughness.png',
    ao: './assets/textures/concrete/ao.png',
    repeat: [2, 2],
    defaultColor: 0xb8bdc2,
    defaultRoughness: 0.85,
    defaultMetalness: 0.06,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  asphalt: {
    id: 'asphalt',
    albedo: './assets/textures/asphalt/albedo.png',
    normal: './assets/textures/asphalt/normal.png',
    roughness: './assets/textures/asphalt/roughness.png',
    repeat: [3, 3],
    defaultColor: 0x2d3138,
    defaultRoughness: 0.88,
    defaultMetalness: 0.04,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  glass: {
    id: 'glass',
    albedo: './assets/textures/glass/albedo.png',
    normal: './assets/textures/glass/normal.png',
    roughness: './assets/textures/glass/roughness.png',
    emissive: './assets/textures/glass/emissive.png',
    repeat: [2, 4],
    defaultColor: 0x2e4a66,
    defaultRoughness: 0.22,
    defaultMetalness: 0.68,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  metal: {
    id: 'metal',
    albedo: './assets/textures/metal/albedo.png',
    normal: './assets/textures/metal/normal.png',
    roughness: './assets/textures/metal/roughness.png',
    repeat: [2, 2],
    defaultColor: 0x525d6b,
    defaultRoughness: 0.42,
    defaultMetalness: 0.72,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  stone: {
    id: 'stone',
    albedo: './assets/textures/stone/albedo.png',
    normal: './assets/textures/stone/normal.png',
    roughness: './assets/textures/stone/roughness.png',
    repeat: [2, 2],
    defaultColor: 0x9c8e7d,
    defaultRoughness: 0.9,
    defaultMetalness: 0.04,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  timber: {
    id: 'timber',
    albedo: './assets/textures/timber/albedo.png',
    normal: './assets/textures/timber/normal.png',
    roughness: './assets/textures/timber/roughness.png',
    repeat: [2, 2],
    defaultColor: 0x6b472b,
    defaultRoughness: 0.88,
    defaultMetalness: 0.02,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  },
  terrain: {
    id: 'terrain',
    normal: './assets/textures/terrain/normal.png',
    roughness: './assets/textures/terrain/roughness.png',
    repeat: [14, 14],
    defaultColor: 0xffffff,
    defaultRoughness: 0.9,
    defaultMetalness: 0.04,
    license: 'CC0-1.0 (Original VEYRA V2 PBR Library)'
  }
};
