import {
  RIVER_PATH,
  WORLD_CONFIG,
  type RegionId,
  type Vec2
} from '../../config/world.config';
import { POI_DATA } from '../locations/poi.data';
import { SeededNoise } from './Noise';

export interface RegionWeights {
  frostpeak: number;
  glasswater: number;
  meridian: number;
  emberline: number;
  suncoast: number;
}

export interface TerrainSample {
  height: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  slope: number; // 0 = flat, 1 = vertical
  dominantRegion: RegionId;
  weights: RegionWeights;
  riverDistance: number;
  isWater: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Minimum distance from point (px, pz) to a polyline, plus normalized t along polyline [0..1]. */
export function distanceToPolyline(
  px: number,
  pz: number,
  pts: Vec2[]
): { dist: number; t: number } {
  let minSq = Infinity;
  let bestT = 0;
  const segCount = pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    let proj = 0;
    if (lenSq > 1e-6) {
      proj = clamp(((px - a.x) * dx + (pz - a.z) * dz) / lenSq, 0, 1);
    }
    const cx = a.x + proj * dx;
    const cz = a.z + proj * dz;
    const dSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (dSq < minSq) {
      minSq = dSq;
      bestT = (i + proj) / segCount;
    }
  }
  return { dist: Math.sqrt(minSq), t: bestT };
}

/**
 * Master 5000m x 5000m geographical heightfield for VEYRA Island.
 * Produces an irregular ~20 km² island with 5 distinct blended geographical regions,
 * carved river & reservoir systems, terraced quarry, and graded POI foundations.
 */
export class VeyraHeightmap {
  private readonly noise: SeededNoise;
  private readonly warpNoise: SeededNoise;

  // Region anchor centres for smooth spatial blending
  private readonly regionCenters: Record<RegionId, { x: number; z: number; sigma: number }> = {
    frostpeak: { x: -1450, z: -1450, sigma: 1180 },
    glasswater: { x: 1680, z: -1250, sigma: 1080 },
    meridian: { x: -50, z: 50, sigma: 1120 },
    emberline: { x: -1520, z: 1550, sigma: 1160 },
    suncoast: { x: 1560, z: 1520, sigma: 1180 }
  };

  /** Natural ground elevation for each POI (precomputed so POIs sit ON normal ground, never in pits). */
  private readonly poiGroundElevations: number[];

  constructor(seed = 202607) {
    this.noise = new SeededNoise(seed);
    this.warpNoise = new SeededNoise(seed + 7919);
    this.poiGroundElevations = POI_DATA.map((poi) => {
      const natH = this.computeNaturalHeight(poi.x, poi.z);
      return Math.max(WORLD_CONFIG.seaLevel + 4.5, natH);
    });
  }

  /** Smooth normalized biome/region weights at any world coordinate (x, z). */
  public getRegionWeights(x: number, z: number): RegionWeights {
    // Mild organic domain warp so biome borders feel natural, never geometric
    const wx = x + this.warpNoise.noise2D(x * 0.00055, z * 0.00055) * 260;
    const wz = z + this.warpNoise.noise2D(x * 0.00055 + 31.7, z * 0.00055 - 19.3) * 260;

    const raw = (id: RegionId): number => {
      const c = this.regionCenters[id];
      const dx = wx - c.x;
      const dz = wz - c.z;
      const d2 = (dx * dx + dz * dz) / (2 * c.sigma * c.sigma);
      return Math.exp(-d2);
    };

    const wf = raw('frostpeak');
    const wg = raw('glasswater');
    const wm = raw('meridian') * 1.15;
    const we = raw('emberline');
    const ws = raw('suncoast');
    const sum = wf + wg + wm + we + ws + 1e-6;

    return {
      frostpeak: wf / sum,
      glasswater: wg / sum,
      meridian: wm / sum,
      emberline: we / sum,
      suncoast: ws / sum
    };
  }

  /** Returns the dominant geographical region at (x, z). */
  public getDominantRegion(x: number, z: number): RegionId {
    const w = this.getRegionWeights(x, z);
    let best: RegionId = 'meridian';
    let bestVal = w.meridian;
    if (w.frostpeak > bestVal) {
      best = 'frostpeak';
      bestVal = w.frostpeak;
    }
    if (w.glasswater > bestVal) {
      best = 'glasswater';
      bestVal = w.glasswater;
    }
    if (w.emberline > bestVal) {
      best = 'emberline';
      bestVal = w.emberline;
    }
    if (w.suncoast > bestVal) {
      best = 'suncoast';
    }
    return best;
  }

  /**
   * Irregular island land mask in [0, 1].
   * Keeps all 20 POIs safely on land (or coastal harbour/marina) while carving
   * natural bays, headlands, peninsulas, and a deep-water ocean perimeter.
   */
  public getIslandMask(x: number, z: number): number {
    const half = WORLD_CONFIG.halfSizeMeters;
    const nx = x / half; // [-1, 1]
    const nz = z / half; // [-1, 1]

    // Super-ellipse / organic radial distance
    const angle = Math.atan2(nz, nx);
    const angularWarp =
      0.075 * Math.sin(angle * 3 + 0.6) +
      0.048 * Math.cos(angle * 5 - 1.1) +
      0.03 * Math.sin(angle * 7 + 2.3);

    const coastNoise = this.noise.fbm(x * 0.00075, z * 0.00075, 4) * 0.14;
    // Slight Chebyshev-Euclidean blend so corner POIs (Beacon Cape, Airfield, Freight Yard, Observatory) sit on natural headlands
    const rEuclid = Math.hypot(nx, nz);
    const rMax = Math.max(Math.abs(nx), Math.abs(nz));
    let r = rEuclid * 0.62 + rMax * 0.44 + angularWarp + coastNoise;

    // Carve natural harbour bay near Northglass Port (1400, -1900)
    const dPortBay = Math.hypot(x - 1650, z + 2150);
    if (dPortBay < 380) {
      r += (1 - dPortBay / 380) * 0.14;
    }

    // Carve coastal bay near Azure Marina (1100, 900 -> east bay) & Reedwater delta mouth
    const dDeltaMouth = Math.hypot(x - 1240, z - 2450);
    if (dDeltaMouth < 420) {
      r += (1 - dDeltaMouth / 420) * 0.16;
    }

    // Guarantee land presence around all 20 approved POIs
    let poiBoost = 0;
    for (let i = 0; i < POI_DATA.length; i++) {
      const p = POI_DATA[i];
      const d = Math.hypot(x - p.x, z - p.z);
      const safeR = p.flattenRadius + 165;
      if (d < safeR) {
        const b = 1 - smoothstep(p.flattenRadius, safeR, d);
        if (b > poiBoost) poiBoost = b;
      }
    }

    const baseMask = 1.0 - smoothstep(0.84, 1.03, r);
    return clamp(Math.max(baseMask, poiBoost * 0.92), 0, 1);
  }

  /** Returns river channel distance and progress t in [0, 1]. */
  public getRiverInfo(x: number, z: number): { dist: number; t: number; halfWidth: number } {
    const { dist, t } = distanceToPolyline(x, z, RIVER_PATH);
    // Narrow mountain gorge near Silverfall -> wider urban river in Meridian -> broad estuary in Reedwater
    const halfWidth = 22 + t * 54 + smoothstep(0.68, 1.0, t) * 58;
    return { dist, t, halfWidth };
  }

  /**
   * Master continuous elevation function in metres at world coordinate (x, z).
   * Guaranteed C1-smooth across all chunk boundaries.
   */
  /** Raw natural terrain height before POI plateau grading. */
  public computeNaturalHeight(x: number, z: number): number {
    const mask = this.getIslandMask(x, z);
    if (mask <= 0.0001) {
      // Deep ocean floor
      const seabed = -26 + this.noise.fbm(x * 0.0012, z * 0.0012, 3) * 10;
      return seabed;
    }

    const w = this.getRegionWeights(x, z);

    // 1. Frostpeak Highlands (North / NW): 420–680m alpine peaks + steep valleys
    const ridge1 = this.noise.ridged(x * 0.00095, z * 0.00095, 5);
    const alpineDetail = this.noise.fbm(x * 0.0032, z * 0.0032, 3) * 42;
    const hFrost = 285 + ridge1 * 385 + alpineDetail;

    // 2. Glasswater Coast (NE): dramatic coastal bluffs + headlands (20–195m)
    const coastBluff = this.noise.fbm(x * 0.0012, z * 0.0012, 4);
    const hGlass = 62 + (coastBluff * 0.5 + 0.5) * 135;

    // 3. Meridian Basin (Centre): 65–135m rolling plateau
    const basinRoll = this.noise.fbm(x * 0.0011, z * 0.0011, 4);
    const hMeridian = 88 + basinRoll * 38;

    // 4. Emberline District (SW): 150–340m rocky mesas & hills
    const mesaRaw = this.noise.fbm(x * 0.00115, z * 0.00115, 4);
    const terracedMesa = Math.floor((mesaRaw + 1) * 4.5) * 18 + (mesaRaw + 1) * 78;
    const hEmber = 148 + terracedMesa * 0.92;

    // 5. Suncoast Peninsula (SE): 4–48m gentle tropical coast & lowlands
    const sunRoll = this.noise.fbm(x * 0.0013, z * 0.0013, 3);
    const hSun = 18 + (sunRoll * 0.5 + 0.5) * 30;

    // Smooth regional elevation blend
    let h =
      hFrost * w.frostpeak +
      hGlass * w.glasswater +
      hMeridian * w.meridian +
      hEmber * w.emberline +
      hSun * w.suncoast;

    // Fine natural micro-relief everywhere on land
    h += this.noise.fbm(x * 0.0065, z * 0.0065, 3) * 4.2;

    // Blend smoothly down into ocean floor at coastline
    const oceanFloor = -24 + this.noise.noise2D(x * 0.0015, z * 0.0015) * 6;
    const coastBlend = smoothstep(0.0, 0.34, mask);
    h = oceanFloor * (1 - coastBlend) + h * coastBlend;

    // Carve Silverfall Reservoir basin behind the dam (-2150, -1020)
    const dRes = Math.hypot((x + 2140) * 0.85, (z + 1040) * 1.05);
    if (dRes < 260) {
      const resFactor = 1 - smoothstep(130, 260, dRes);
      const resFloor = 228;
      h = h * (1 - resFactor) + Math.min(h, resFloor) * resFactor;
    }

    // Carve continuous river valley from Silverfall Dam through Meridian Basin to Reedwater Reserve
    const river = this.getRiverInfo(x, z);
    const valleyWidth = river.halfWidth * 2.9;
    if (river.dist < valleyWidth && river.t > 0.04) {
      const bankFactor = 1 - smoothstep(river.halfWidth * 0.65, valleyWidth, river.dist);
      // Target river surface profile descending smoothly toward sea level
      const riverBedElevation =
        (1 - smoothstep(0.0, 0.82, river.t)) * 165 - 4.5 + (1 - river.t) * 10;
      const targetBed = Math.max(-5.5, riverBedElevation);
      h = h * (1 - bankFactor * 0.88) + Math.min(h, targetBed) * (bankFactor * 0.88);
    }

    // Carve Redstone Quarry terraced amphitheatre at (-1900, 1000)
    const dQuarry = Math.hypot(x + 1900, z - 1000);
    if (dQuarry < 165 && dQuarry > 58) {
      const qBlend = 1 - smoothstep(115, 165, dQuarry);
      const benchStep = Math.floor((dQuarry - 58) / 18) * 10;
      const quarryH = 165 + benchStep;
      h = h * (1 - qBlend * 0.72) + quarryH * (qBlend * 0.72);
    }

    return clamp(h, -32, WORLD_CONFIG.maxElevation);
  }

  /**
   * Master continuous elevation function in metres at world coordinate (x, z).
   * Guaranteed C1-smooth across all chunk boundaries.
   * V9.3.0: Every POI is graded onto a flat plateau at its TRUE natural ground elevation
   * (never sunk into a pit below surrounding hills!).
   */
  public getHeight(x: number, z: number): number {
    let h = this.computeNaturalHeight(x, z);

    for (let i = 0; i < POI_DATA.length; i++) {
      const poi = POI_DATA[i];
      const d = Math.hypot(x - poi.x, z - poi.z);
      const outerR = poi.flattenRadius * 2.05;
      if (d < outerR) {
        const innerR = poi.flattenRadius * 1.12;
        const blend = 1 - smoothstep(innerR, outerR, d);
        const targetH = this.poiGroundElevations[i];
        h = h * (1 - blend) + targetH * blend;
      }
    }

    return clamp(h, -32, WORLD_CONFIG.maxElevation);
  }

  /**
   * Computes analytical normal vector via central differences.
   * Ensures 100% seamless lighting across adjacent terrain chunk boundaries.
   */
  public getNormal(x: number, z: number, eps = 2.0): { x: number; y: number; z: number } {
    const hL = this.getHeight(x - eps, z);
    const hR = this.getHeight(x + eps, z);
    const hD = this.getHeight(x, z - eps);
    const hU = this.getHeight(x, z + eps);

    const nx = hL - hR;
    const ny = 2.0 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }

  /** Full terrain query including height, normal, slope, region, and water status. */
  public sample(x: number, z: number): TerrainSample {
    const height = this.getHeight(x, z);
    const n = this.getNormal(x, z);
    const weights = this.getRegionWeights(x, z);
    const dominantRegion = this.getDominantRegion(x, z);
    const river = this.getRiverInfo(x, z);
    const isWater = height <= WORLD_CONFIG.seaLevel + 0.15;
    return {
      height,
      normalX: n.x,
      normalY: n.y,
      normalZ: n.z,
      slope: 1 - clamp(n.y, 0, 1),
      dominantRegion,
      weights,
      riverDistance: river.dist,
      isWater
    };
  }
}
