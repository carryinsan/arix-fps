import { describe, it, expect } from 'vitest';
import { POI_DATA } from '../world/locations/poi.data';
import { normalizedMapToWorld, worldToNormalizedMap } from '../ui/WorldOverview';

const APPROVED_COORDS: Record<string, [number, number]> = {
  'Cloudrest Observatory': [-1800, -1850],
  'Pineglass Village': [-1200, -1500],
  'Silverfall Dam': [-2050, -850],
  'Summit Cable Terminal': [-800, -1050],
  'Northglass Port': [1400, -1900],
  'Beacon Cape': [2200, -1500],
  'Saltwind Old Town': [1150, -900],
  'Tidemill Works': [2200, -650],
  'Meridian City': [-350, -200],
  'Clocktower Plaza': [200, -350],
  'Lantern Market': [-650, 500],
  'Greenline Gardens': [500, 550],
  'Redstone Quarry': [-1900, 1000],
  'Solstice Energy Park': [-1100, 1450],
  'Westline Freight Yard': [-2100, 2050],
  'Drywash Hamlet': [-800, 2100],
  'Azure Marina': [1100, 900],
  'Palmgrove Resort': [1950, 1100],
  'Reedwater Reserve': [1100, 2000],
  'Southpoint Airfield': [2150, 2150]
};

describe('VEYRA Coordinates & POI Catalogue Verification', () => {
  it('contains all 20 approved POIs with exact blueprint coordinates', () => {
    expect(POI_DATA.length).toBe(20);
    for (const poi of POI_DATA) {
      const expected = APPROVED_COORDS[poi.name];
      expect(expected, `Missing approved coordinates for ${poi.name}`).toBeDefined();
      expect(poi.x).toBe(expected[0]);
      expect(poi.z).toBe(expected[1]);
    }
  });

  it('assigns exactly 4 major POIs to each of the 5 geographical regions', () => {
    const counts = new Map<string, number>();
    for (const poi of POI_DATA) {
      counts.set(poi.region, (counts.get(poi.region) ?? 0) + 1);
    }
    expect(counts.size).toBe(5);
    for (const [, count] of counts.entries()) {
      expect(count).toBe(4);
    }
  });

  it('projects world coordinates to map overview and back with sub-millimetre precision', () => {
    for (const poi of POI_DATA) {
      const { u, v } = worldToNormalizedMap(poi.x, poi.z);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);

      const roundTrip = normalizedMapToWorld(u, v);
      expect(Math.abs(roundTrip.x - poi.x)).toBeLessThan(1e-6);
      expect(Math.abs(roundTrip.z - poi.z)).toBeLessThan(1e-6);
    }
  });
});
