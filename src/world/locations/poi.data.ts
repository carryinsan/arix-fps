import type { RegionId } from '../../config/world.config';

export interface POIDefinition {
  id: string;
  number: number;
  name: string;
  region: RegionId;
  x: number;
  z: number;
  identity: string;
  description: string;
  flattenRadius: number;
  targetElevationHint?: number;
  viewpointOffset: { x: number; y: number; z: number; yawDeg: number };
  tags: string[];
}

/**
 * Approved VEYRA Island 20 Major Points of Interest.
 * Exact blueprint coordinates preserved (1 unit = 1 metre, centre = (0,0), +X East, +Z South).
 */
export const POI_DATA: POIDefinition[] = [
  // Region 1 — Frostpeak Highlands
  {
    id: 'cloudrest-observatory',
    number: 1,
    name: 'Cloudrest Observatory',
    region: 'frostpeak',
    x: -1800,
    z: -1850,
    identity: 'Mountain research complex and observatory',
    description:
      'High-altitude astronomical domes, deep-space radar array, alpine weather masts, and a cantilevered research wing perched above the northern peaks.',
    flattenRadius: 72,
    targetElevationHint: 595,
    viewpointOffset: { x: 46, y: 2.2, z: 54, yawDeg: 40 },
    tags: ['Observatory', 'Alpine', 'Research', 'Helipad']
  },
  {
    id: 'pineglass-village',
    number: 2,
    name: 'Pineglass Village',
    region: 'frostpeak',
    x: -1200,
    z: -1500,
    identity: 'Traditional alpine settlement',
    description:
      'Timber-framed pitched-roof chalets clustered around a stone village square, alpine bell tower, and snow-dusted pine groves.',
    flattenRadius: 80,
    targetElevationHint: 410,
    viewpointOffset: { x: 52, y: 2.0, z: 58, yawDeg: 42 },
    tags: ['Village', 'Chalets', 'Alpine', 'Timber']
  },
  {
    id: 'silverfall-dam',
    number: 3,
    name: 'Silverfall Dam',
    region: 'frostpeak',
    x: -2050,
    z: -850,
    identity: 'Massive hydroelectric dam and reservoir',
    description:
      'Monumental curved concrete arch dam impounding the highland reservoir, complete with spillway chutes, gantry crane, and powerhouse turbines.',
    flattenRadius: 85,
    targetElevationHint: 255,
    viewpointOffset: { x: 64, y: 26, z: 48, yawDeg: 52 },
    tags: ['Hydroelectric', 'Dam', 'Reservoir', 'Concrete']
  },
  {
    id: 'summit-cable-terminal',
    number: 4,
    name: 'Summit Cable Terminal',
    region: 'frostpeak',
    x: -800,
    z: -1050,
    identity: 'High-altitude transport station',
    description:
      'Steel-and-glass alpine gondola terminal with heavy suspension pylons, observation deck, and panoramic views down into Meridian Basin.',
    flattenRadius: 65,
    targetElevationHint: 360,
    viewpointOffset: { x: 44, y: 2.2, z: 46, yawDeg: 45 },
    tags: ['Cable Car', 'Transit', 'Viewpoint', 'Steel']
  },

  // Region 2 — Glasswater Coast
  {
    id: 'northglass-port',
    number: 5,
    name: 'Northglass Port',
    region: 'glasswater',
    x: 1400,
    z: -1900,
    identity: 'Large commercial harbour',
    description:
      'Deep-water shipping terminal with towering ship-to-shore gantry cranes, colourful container stacks, freight warehouses, concrete quays, and docked vessels.',
    flattenRadius: 110,
    targetElevationHint: 14,
    viewpointOffset: { x: -72, y: 2.5, z: 68, yawDeg: -45 },
    tags: ['Harbour', 'Cranes', 'Containers', 'Railhead']
  },
  {
    id: 'beacon-cape',
    number: 6,
    name: 'Beacon Cape',
    region: 'glasswater',
    x: 2200,
    z: -1500,
    identity: 'Lighthouse and dramatic cliffs',
    description:
      'Striped coastal lighthouse with rotating beacon lantern, stone keeper’s cottage, foghorn station, and windswept sea cliffs overlooking the northeastern ocean.',
    flattenRadius: 55,
    targetElevationHint: 68,
    viewpointOffset: { x: -42, y: 2.2, z: 36, yawDeg: -50 },
    tags: ['Lighthouse', 'Cliffs', 'Coastal', 'Landmark']
  },
  {
    id: 'saltwind-old-town',
    number: 7,
    name: 'Saltwind Old Town',
    region: 'glasswater',
    x: 1150,
    z: -900,
    identity: 'Dense historic coastal settlement',
    description:
      'Tiered stone-and-stucco coastal townhouses with terracotta roofs, stepped alleys, waterfront promenade, and an old harbour watchtower.',
    flattenRadius: 85,
    targetElevationHint: 44,
    viewpointOffset: { x: -55, y: 2.2, z: 54, yawDeg: -45 },
    tags: ['Historic', 'Old Town', 'Terracotta', 'Coastal']
  },
  {
    id: 'tidemill-works',
    number: 8,
    name: 'Tidemill Works',
    region: 'glasswater',
    x: 2200,
    z: -650,
    identity: 'Tidal energy and industrial complex',
    description:
      'Coastal tidal barrage facility featuring twin turbine halls, cylindrical storage silos, cooling stacks, and high-voltage grid substations.',
    flattenRadius: 82,
    targetElevationHint: 18,
    viewpointOffset: { x: -58, y: 2.4, z: 52, yawDeg: -48 },
    tags: ['Tidal Power', 'Industrial', 'Turbines', 'Coastal']
  },

  // Region 3 — Meridian Basin
  {
    id: 'meridian-city',
    number: 9,
    name: 'Meridian City',
    region: 'meridian',
    x: -350,
    z: -200,
    identity: 'Main metropolitan district',
    description:
      'Veyra’s skyline core: modern glass curtain-wall skyscrapers, terraced mid-rise avenues, rooftop helipads, urban plazas, and riverfront promenades.',
    flattenRadius: 145,
    targetElevationHint: 92,
    viewpointOffset: { x: 88, y: 2.4, z: 92, yawDeg: 44 },
    tags: ['Skyscrapers', 'Downtown', 'Urban', 'Skyline']
  },
  {
    id: 'clocktower-plaza',
    number: 10,
    name: 'Clocktower Plaza',
    region: 'meridian',
    x: 200,
    z: -350,
    identity: 'Monumental central public square',
    description:
      'Grand civic plaza anchored by an illuminated limestone clocktower, symmetrical colonnade pavilions, tiered central fountain, and stone amphitheatre steps.',
    flattenRadius: 85,
    targetElevationHint: 96,
    viewpointOffset: { x: 56, y: 2.2, z: 58, yawDeg: 45 },
    tags: ['Monument', 'Civic Square', 'Clocktower', 'Fountain']
  },
  {
    id: 'lantern-market',
    number: 11,
    name: 'Lantern Market',
    region: 'meridian',
    x: -650,
    z: 500,
    identity: 'Dense market district',
    description:
      'Vibrant bazaar quarter of narrow pedestrian lanes, colourful fabric awnings, multi-level shopfronts, and glowing overhead lantern canopies.',
    flattenRadius: 82,
    targetElevationHint: 86,
    viewpointOffset: { x: 52, y: 2.0, z: 54, yawDeg: 42 },
    tags: ['Market', 'Bazaar', 'Lanterns', 'Dense Urban']
  },
  {
    id: 'greenline-gardens',
    number: 12,
    name: 'Greenline Gardens',
    region: 'meridian',
    x: 500,
    z: 550,
    identity: 'Botanical gardens and glass conservatory',
    description:
      'Lush central park featuring a grand arched glass-and-iron botanical conservatory dome, reflecting pools, stone pergolas, and manicured arboretum paths.',
    flattenRadius: 90,
    targetElevationHint: 74,
    viewpointOffset: { x: 58, y: 2.2, z: 58, yawDeg: 45 },
    tags: ['Botanical', 'Conservatory', 'Park', 'Glass Dome']
  },

  // Region 4 — Emberline District
  {
    id: 'redstone-quarry',
    number: 13,
    name: 'Redstone Quarry',
    region: 'emberline',
    x: -1900,
    z: 1000,
    identity: 'Large terraced rock quarry',
    description:
      'Stepped open-pit red-sandstone excavation benches, industrial rock crusher plant, elevated conveyor belts, haul trucks, and perimeter floodlight towers.',
    flattenRadius: 105,
    targetElevationHint: 195,
    viewpointOffset: { x: 74, y: 8, z: 68, yawDeg: 46 },
    tags: ['Quarry', 'Mining', 'Terraced', 'Industrial']
  },
  {
    id: 'solstice-energy-park',
    number: 14,
    name: 'Solstice Energy Park',
    region: 'emberline',
    x: -1100,
    z: 1450,
    identity: 'Solar and energy infrastructure',
    description:
      'Concentrated solar power tower with glowing thermal receiver surrounded by ordered photovoltaic arrays, inverter stations, and transmission pylons.',
    flattenRadius: 95,
    targetElevationHint: 165,
    viewpointOffset: { x: 64, y: 2.2, z: 64, yawDeg: 45 },
    tags: ['Solar', 'Energy', 'Power Tower', 'Grid']
  },
  {
    id: 'westline-freight-yard',
    number: 15,
    name: 'Westline Freight Yard',
    region: 'emberline',
    x: -2100,
    z: 2050,
    identity: 'Railway and logistics complex',
    description:
      'Southern rail terminus with parallel sidings, locomotive maintenance depot, rail gantry cranes, tanker cars, and industrial grain silos.',
    flattenRadius: 98,
    targetElevationHint: 135,
    viewpointOffset: { x: 66, y: 2.4, z: -62, yawDeg: 135 },
    tags: ['Railway', 'Freight', 'Logistics', 'Depot']
  },
  {
    id: 'drywash-hamlet',
    number: 16,
    name: 'Drywash Hamlet',
    region: 'emberline',
    x: -800,
    z: 2100,
    identity: 'Small settlement beside a dry river',
    description:
      'Sun-baked adobe and timber frontier buildings perched beside an arid canyon wash, with an elevated wooden water tower and dusty crossroads.',
    flattenRadius: 72,
    targetElevationHint: 118,
    viewpointOffset: { x: 48, y: 2.0, z: -48, yawDeg: 135 },
    tags: ['Settlement', 'Frontier', 'Arid', 'Water Tower']
  },

  // Region 5 — Suncoast Peninsula
  {
    id: 'azure-marina',
    number: 17,
    name: 'Azure Marina',
    region: 'suncoast',
    x: 1100,
    z: 900,
    identity: 'Coastal marina',
    description:
      'Sheltered timber-and-concrete yacht harbour with finger piers, moored sailboats, whitewashed marina clubhouse, and palm-lined waterfront promenade.',
    flattenRadius: 85,
    targetElevationHint: 12,
    viewpointOffset: { x: -58, y: 2.2, z: -52, yawDeg: -132 },
    tags: ['Marina', 'Yachts', 'Piers', 'Waterfront']
  },
  {
    id: 'palmgrove-resort',
    number: 18,
    name: 'Palmgrove Resort',
    region: 'suncoast',
    x: 1950,
    z: 1100,
    identity: 'Tropical resort and gardens',
    description:
      'Curved luxury beachfront hotel complex with turquoise infinity pools, thatched beach cabanas, white sand shoreline, and tropical palm terraces.',
    flattenRadius: 92,
    targetElevationHint: 14,
    viewpointOffset: { x: -64, y: 2.2, z: 54, yawDeg: -50 },
    tags: ['Resort', 'Beach', 'Pools', 'Tropical']
  },
  {
    id: 'reedwater-reserve',
    number: 19,
    name: 'Reedwater Reserve',
    region: 'suncoast',
    x: 1100,
    z: 2000,
    identity: 'Mangroves, wetlands and lagoons',
    description:
      'Expansive river delta wetlands laced with elevated timber boardwalks, stilt ecology huts, a wooden birdwatching tower, and dense mangrove groves.',
    flattenRadius: 88,
    targetElevationHint: 5,
    viewpointOffset: { x: -54, y: 3.5, z: -54, yawDeg: -135 },
    tags: ['Wetlands', 'Mangroves', 'Boardwalks', 'Lagoon']
  },
  {
    id: 'southpoint-airfield',
    number: 20,
    name: 'Southpoint Airfield',
    region: 'suncoast',
    x: 2150,
    z: 2150,
    identity: 'Airport, terminals and hangars',
    description:
      'Coastal island airfield featuring a striped asphalt runway, approach lights, glass air-traffic control tower, arched steel hangars, and passenger terminal.',
    flattenRadius: 135,
    targetElevationHint: 16,
    viewpointOffset: { x: -82, y: 2.5, z: -76, yawDeg: -135 },
    tags: ['Airfield', 'Runway', 'ATC Tower', 'Hangars']
  }
];

export const POI_BY_ID: Record<string, POIDefinition> = Object.fromEntries(
  POI_DATA.map((poi) => [poi.id, poi])
);
