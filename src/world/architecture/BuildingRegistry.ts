export type InteriorStyle =
  | 'civic_lobby'
  | 'bazaar_hall'
  | 'botanical_conservatory'
  | 'alpine_chalet'
  | 'industrial_warehouse'
  | 'coastal_villa';

export interface EnterableBuildingSpec {
  id: string;
  poiId: string;
  label: string;
  style: InteriorStyle;
  floors: 1 | 2;
  localX: number;
  localZ: number;
  width: number;
  depth: number;
  height: number;
  doorWidth: number;
  doorSide: 'south';
}

/**
 * VEYRA V3.8 Master Enterable Building Registry:
 * Guarantees at least one uniquely identified, fully enterable multi-room / multi-story
 * building in EVERY SINGLE ONE of the 20 island POIs (22 enterable buildings total across
 * 6 distinct architectural interior kits), while distant skyline towers remain lightweight
 * exterior landmarks to protect GPU frame rates.
 */
export const ENTERABLE_BUILDINGS: EnterableBuildingSpec[] = [
  // === MERIDIAN BASIN ===
  {
    id: 'meridian-central-lobby',
    poiId: 'meridian-city',
    label: 'Meridian Central Tower Lobby',
    style: 'civic_lobby',
    floors: 2,
    localX: 0,
    localZ: 34,
    width: 22,
    depth: 18,
    height: 8.2,
    doorWidth: 5.4,
    doorSide: 'south'
  },
  {
    id: 'meridian-west-arcade',
    poiId: 'meridian-city',
    label: 'Meridian West Retail Arcade',
    style: 'bazaar_hall',
    floors: 1,
    localX: -62,
    localZ: 58,
    width: 18,
    depth: 18,
    height: 6.4,
    doorWidth: 5.0,
    doorSide: 'south'
  },
  {
    id: 'clocktower-civic-hall',
    poiId: 'clocktower-plaza',
    label: 'Clocktower Civic Exchange',
    style: 'civic_lobby',
    floors: 2,
    localX: 0,
    localZ: -46,
    width: 20,
    depth: 18,
    height: 8.0,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'lantern-market-hall',
    poiId: 'lantern-market',
    label: 'Lantern Market Covered Hall',
    style: 'bazaar_hall',
    floors: 1,
    localX: 0,
    localZ: 24,
    width: 20,
    depth: 22,
    height: 6.8,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'lantern-teahouse',
    poiId: 'lantern-market',
    label: 'Lantern Quarter Two-Story Teahouse',
    style: 'coastal_villa',
    floors: 2,
    localX: -32,
    localZ: 56,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },
  {
    id: 'greenline-conservatory-hall',
    poiId: 'greenline-gardens',
    label: 'Greenline Botanical Conservatory',
    style: 'botanical_conservatory',
    floors: 1,
    localX: 0,
    localZ: 26,
    width: 20,
    depth: 22,
    height: 8.2,
    doorWidth: 5.2,
    doorSide: 'south'
  },

  // === FROSTPEAK HIGHLANDS ===
  {
    id: 'cloudrest-research-lodge',
    poiId: 'cloudrest-observatory',
    label: 'Cloudrest Astronomy Research Lodge',
    style: 'alpine_chalet',
    floors: 2,
    localX: 0,
    localZ: 44,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },
  {
    id: 'pineglass-timber-inn',
    poiId: 'pineglass-village',
    label: 'Pineglass Alpine Timber Inn',
    style: 'alpine_chalet',
    floors: 2,
    localX: 0,
    localZ: 46,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },
  {
    id: 'silverfall-control-house',
    poiId: 'silverfall-dam',
    label: 'Silverfall Hydro Control House',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 46,
    width: 20,
    depth: 18,
    height: 8.2,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'summit-cable-lodge',
    poiId: 'summit-cable-terminal',
    label: 'Summit Cable Boarding Hall',
    style: 'alpine_chalet',
    floors: 2,
    localX: 0,
    localZ: 44,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },

  // === GLASSWATER COAST ===
  {
    id: 'northglass-cargo-depot',
    poiId: 'northglass-port',
    label: 'Northglass Port Cargo Depot',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 74,
    width: 22,
    depth: 18,
    height: 8.4,
    doorWidth: 5.6,
    doorSide: 'south'
  },
  {
    id: 'beacon-keepers-villa',
    poiId: 'beacon-cape',
    label: 'Beacon Cape Lighthouse Keeper House',
    style: 'coastal_villa',
    floors: 2,
    localX: -24,
    localZ: 24,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },
  {
    id: 'saltwind-fish-market',
    poiId: 'saltwind-old-town',
    label: 'Saltwind Old Town Harbor Market',
    style: 'bazaar_hall',
    floors: 1,
    localX: 0,
    localZ: 52,
    width: 18,
    depth: 18,
    height: 6.6,
    doorWidth: 5.0,
    doorSide: 'south'
  },
  {
    id: 'tidemill-turbine-hall',
    poiId: 'tidemill-works',
    label: 'Tidemill Generator Hall',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 48,
    width: 20,
    depth: 18,
    height: 8.2,
    doorWidth: 5.2,
    doorSide: 'south'
  },

  // === EMBERLINE DISTRICT ===
  {
    id: 'redstone-mining-depot',
    poiId: 'redstone-quarry',
    label: 'Redstone Quarry Operations Depot',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 54,
    width: 20,
    depth: 18,
    height: 8.2,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'solstice-grid-center',
    poiId: 'solstice-energy-park',
    label: 'Solstice Solar Grid Control Center',
    style: 'civic_lobby',
    floors: 2,
    localX: 44,
    localZ: 0,
    width: 20,
    depth: 18,
    height: 8.0,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'westline-freight-shed',
    poiId: 'westline-freight-yard',
    label: 'Westline Rail Freight Shed',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 56,
    width: 22,
    depth: 18,
    height: 8.4,
    doorWidth: 5.6,
    doorSide: 'south'
  },
  {
    id: 'drywash-canyon-saloon',
    poiId: 'drywash-hamlet',
    label: 'Drywash Canyon Outpost Lodge',
    style: 'coastal_villa',
    floors: 2,
    localX: 0,
    localZ: 44,
    width: 18,
    depth: 16,
    height: 7.8,
    doorWidth: 4.8,
    doorSide: 'south'
  },

  // === SUNCOAST PENINSULA ===
  {
    id: 'azure-yacht-club',
    poiId: 'azure-marina',
    label: 'Azure Marina Yacht Clubhouse',
    style: 'coastal_villa',
    floors: 2,
    localX: 0,
    localZ: 54,
    width: 20,
    depth: 16,
    height: 7.8,
    doorWidth: 5.0,
    doorSide: 'south'
  },
  {
    id: 'palmgrove-resort-pavilion',
    poiId: 'palmgrove-resort',
    label: 'Palmgrove Grand Resort Pavilion',
    style: 'coastal_villa',
    floors: 2,
    localX: 0,
    localZ: 58,
    width: 20,
    depth: 18,
    height: 8.0,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'reedwater-eco-station',
    poiId: 'reedwater-reserve',
    label: 'Reedwater Wetland Research Pavilion',
    style: 'botanical_conservatory',
    floors: 1,
    localX: 0,
    localZ: 46,
    width: 18,
    depth: 18,
    height: 7.6,
    doorWidth: 5.0,
    doorSide: 'south'
  },
  {
    id: 'southpoint-airfield-hangar',
    poiId: 'southpoint-airfield',
    label: 'Southpoint Airfield Terminal & Hangar',
    style: 'industrial_warehouse',
    floors: 2,
    localX: 0,
    localZ: 56,
    width: 22,
    depth: 18,
    height: 8.4,
    doorWidth: 5.6,
    doorSide: 'south'
  }
];

export function getEnterableBuildingsForPOI(poiId: string): EnterableBuildingSpec[] {
  return ENTERABLE_BUILDINGS.filter((b) => b.poiId === poiId);
}
