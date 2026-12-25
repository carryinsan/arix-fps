import * as THREE from 'three';
import type { ArchitecturalPalette, StructureBuilder } from '../buildings/ModularKits';

export interface WalkInInteriorSpec {
  id: string;
  label: string;
  localX: number;
  localZ: number;
  width: number;
  depth: number;
  height: number;
  doorWidth: number;
  doorSide: 'south' | 'north' | 'east' | 'west';
}

/**
 * VEYRA V3.7 High-Detail Accessible Walk-In Building Interiors.
 * Constructs real open-doorway architectural interiors with perimeter wall colliders,
 * recessed entrance vestibules, wainscoted walls, coffered ceilings / glazed skylights,
 * architectural columns, and themed interior furnishings so first-person players can
 * walk smoothly through the open doorway and explore inside.
 */
export class InteriorBuilder {
  public static buildWalkInHall(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    spec: WalkInInteriorSpec,
    wallMat: THREE.Material,
    floorMat: THREE.Material,
    roofMat: THREE.Material,
    theme: 'lobby' | 'market' | 'conservatory'
  ): void {
    const { localX: cx, localZ: cz, width: w, depth: d, height: h, doorWidth } = spec;
    const t = 0.65;
    const hw = w * 0.5;
    const hd = d * 0.5;
    const doorH = Math.min(h - 1.2, 4.4);
    const sideSpan = Math.max(1.0, (w - doorWidth) * 0.5);

    // 1. Walkable floor slab + subtle decorative central walkway runner
    b.addBox(cx, 0, cz, w, 0.25, d, floorMat, true);
    b.addBox(cx, 0.26, cz, doorWidth - 0.6, 0.04, d - 1.2, palette.sidewalk, false);

    // 2. Back wall (North, -Z) + wainscoting trim
    b.addBox(cx, 0, cz - hd + t * 0.5, w, h, t, wallMat, true);
    b.addBox(cx, 0.25, cz - hd + t + 0.08, w - 1.4, 1.35, 0.14, palette.timber, false);

    // 3. Side walls (West -X, East +X) + cornice & wainscoting
    b.addBox(cx - hw + t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx + hw - t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx - hw + t + 0.08, 0.25, cz, 0.14, 1.35, d - 1.4, palette.timber, false);
    b.addBox(cx + hw - t - 0.08, 0.25, cz, 0.14, 1.35, d - 1.4, palette.timber, false);

    // 4. Front wall (South, +Z) split into left pier, right pier, and lintel above doorway (open portal!)
    const frontZ = cz + hd - t * 0.5;
    b.addBox(cx - hw + sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    b.addBox(cx + hw - sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    const lintelH = Math.max(0.6, h - doorH);
    b.addBox(cx, doorH, frontZ, doorWidth + 0.4, lintelH, t, wallMat, true);

    // Entrance canopy & steel portal frame (decorative, non-blocking)
    b.addBox(cx - doorWidth * 0.5 - 0.15, 0, frontZ + 0.12, 0.28, doorH, 0.42, palette.steel, false);
    b.addBox(cx + doorWidth * 0.5 + 0.15, 0, frontZ + 0.12, 0.28, doorH, 0.42, palette.steel, false);
    b.addBox(cx, doorH + 0.1, frontZ + 1.1, doorWidth + 1.6, 0.28, 2.2, palette.steel, false);

    // 5. Roof slab or glazed skylight with structural beams
    if (theme === 'conservatory') {
      b.addBox(cx, h, cz, w + 0.6, 0.35, d + 0.6, palette.glassDome, false);
      for (let rz = -hd + 3; rz <= hd - 3; rz += 4.5) {
        b.addBox(cx, h - 0.35, cz + rz, w - 0.8, 0.35, 0.35, palette.steel, false);
      }
    } else {
      b.addBox(cx, h, cz, w + 0.8, 0.5, d + 0.8, roofMat, false);
      for (let rz = -hd + 3.5; rz <= hd - 3.5; rz += 4.5) {
        b.addBox(cx, h - 0.42, cz + rz, w - 1.2, 0.38, 0.42, palette.timber, false);
      }
    }

    // 6. Interior columns with base plinths & capitals (leaving wide central walkway clear)
    for (const colX of [-hw + 3.2, hw - 3.2]) {
      for (const colZ of [-hd + 4.0, 0, hd - 5.0]) {
        b.addBox(cx + colX, 0.25, cz + colZ, 1.15, 0.45, 1.15, palette.stoneMasonry, false);
        b.addCylinder(cx + colX, 0.7, cz + colZ, 0.4, 0.38, h - 1.1, 12, palette.stoneMasonry, true);
      }
    }

    // Warm interior ceiling lighting cove
    b.addBox(cx, h - 0.38, cz, 1.5, 0.2, d - 3.6, palette.glowingBeacon, false);

    if (theme === 'lobby') {
      // Meridian Central Lobby: reception desk, illuminated transit map wall, lounge benches, mezzanine balcony
      b.addBox(cx, 0.25, cz - hd + 4.8, 6.6, 1.15, 1.45, palette.timber, true);
      b.addBox(cx, 1.4, cz - hd + 4.8, 6.8, 0.16, 1.65, palette.whiteStucco, false);
      b.addBox(cx, 1.8, cz - hd + 0.95, 8.6, 4.2, 0.22, palette.glowingBeacon, false);
      b.addBox(cx - hw + 2.1, 0.25, cz + 1.5, 1.1, 0.55, 4.2, palette.timber, true);
      b.addBox(cx + hw - 2.1, 0.25, cz + 1.5, 1.1, 0.55, 4.2, palette.timber, true);
      // Mezzanine gallery overlook along back wall
      b.addBox(cx, 4.4, cz - hd + 2.4, w - 1.4, 0.35, 3.6, palette.stoneMasonry, false);
      b.addBox(cx, 5.2, cz - hd + 4.1, w - 1.4, 0.95, 0.14, palette.glassDome, false);
    } else if (theme === 'market') {
      // Lantern Market Covered Hall: lined bazaar stalls, terracotta canopies, hanging glowing lanterns
      for (let sz = -hd + 4.5; sz <= hd - 5.5; sz += 5.0) {
        b.addBox(cx - hw + 2.6, 0.25, cz + sz, 2.8, 1.1, 2.2, palette.timber, true);
        b.addBox(cx - hw + 2.6, 2.75, cz + sz, 3.0, 0.2, 2.4, palette.terracotta, false);
        b.addBox(cx + hw - 2.6, 0.25, cz + sz, 2.8, 1.1, 2.2, palette.timber, true);
        b.addBox(cx + hw - 2.6, 2.75, cz + sz, 3.0, 0.2, 2.4, palette.terracotta, false);
        b.addBox(cx, h - 1.5, cz + sz, 0.78, 0.95, 0.78, palette.lanternGlow, false);
      }
    } else if (theme === 'conservatory') {
      // Greenline Botanical Conservatory: central reflecting koi pool, raised stone planter beds, botanical pedestals
      b.addBox(cx, 0.25, cz - 1.8, 4.4, 0.55, 6.8, palette.stoneMasonry, true);
      b.addBox(cx, 0.8, cz - 1.8, 3.6, 0.15, 6.0, palette.poolWater, false);
      for (const px of [-hw + 2.4, hw - 2.4]) {
        b.addBox(cx + px, 0.25, cz, 2.2, 0.8, d - 6.8, palette.stoneMasonry, true);
        b.addBox(cx + px, 1.05, cz, 1.7, 0.25, d - 7.4, palette.terracotta, false);
      }
    }
  }
}

export const V3_WALK_IN_INTERIORS: WalkInInteriorSpec[] = [
  {
    id: 'meridian-central-lobby',
    label: 'Meridian Central Lobby',
    localX: 0,
    localZ: 34,
    width: 22,
    depth: 18,
    height: 7.5,
    doorWidth: 5.4,
    doorSide: 'south'
  },
  {
    id: 'lantern-market-hall',
    label: 'Lantern Market Covered Hall',
    localX: 0,
    localZ: 24,
    width: 20,
    depth: 22,
    height: 6.8,
    doorWidth: 5.2,
    doorSide: 'south'
  },
  {
    id: 'greenline-conservatory-hall',
    label: 'Greenline Botanical Conservatory',
    localX: 0,
    localZ: 26,
    width: 20,
    depth: 22,
    height: 8.2,
    doorWidth: 5.2,
    doorSide: 'south'
  }
];
