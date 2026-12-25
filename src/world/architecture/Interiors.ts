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
 * VEYRA V3 Accessible Walk-In Building Interiors.
 * Constructs real open-doorway architectural interiors with perimeter wall colliders
 * that leave the entrance portal clear so the first-person Rapier explorer can walk inside.
 */
export class InteriorBuilder {
  /**
   * Builds a walk-in hall with 3 solid walls, a split front wall framing an open doorway,
   * floor slab, ceiling/skylight roof, interior columns, and themed interior furnishings.
   * Note: StructureBuilder.addBox and addCylinder accept `baseY` (bottom elevation).
   */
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

    // 1. Floor slab (walkable slightly above terrain)
    b.addBox(cx, 0, cz, w, 0.25, d, floorMat, true);

    // 2. Back wall (North, -Z)
    b.addBox(cx, 0, cz - hd + t * 0.5, w, h, t, wallMat, true);

    // 3. Side walls (West -X, East +X)
    b.addBox(cx - hw + t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx + hw - t * 0.5, 0, cz, t, h, d, wallMat, true);

    // 4. Front wall (South, +Z) split into left pier, right pier, and lintel above doorway (open portal!)
    const frontZ = cz + hd - t * 0.5;
    b.addBox(cx - hw + sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    b.addBox(cx + hw - sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    const lintelH = Math.max(0.6, h - doorH);
    b.addBox(cx, doorH, frontZ, doorWidth + 0.4, lintelH, t, wallMat, true);

    // Entrance threshold frame (decorative, non-blocking)
    b.addBox(cx - doorWidth * 0.5 - 0.15, 0, frontZ + 0.12, 0.25, doorH, 0.35, palette.steel, false);
    b.addBox(cx + doorWidth * 0.5 + 0.15, 0, frontZ + 0.12, 0.25, doorH, 0.35, palette.steel, false);

    // 5. Roof slab or glazed skylight
    if (theme === 'conservatory') {
      b.addBox(cx, h, cz, w + 0.6, 0.35, d + 0.6, palette.glassDome, false);
      for (let rz = -hd + 3; rz <= hd - 3; rz += 5) {
        b.addBox(cx, h - 0.35, cz + rz, w - 0.8, 0.35, 0.35, palette.steel, false);
      }
    } else {
      b.addBox(cx, h, cz, w + 0.8, 0.5, d + 0.8, roofMat, false);
    }

    // 6. Interior columns & themed furnishings (leaving wide central walkway clear)
    for (const colX of [-hw + 3.2, hw - 3.2]) {
      for (const colZ of [-hd + 4.0, 0, hd - 5.0]) {
        b.addCylinder(cx + colX, 0.25, cz + colZ, 0.42, 0.42, h - 0.4, 10, palette.stoneMasonry, true);
      }
    }

    // Warm interior ceiling light strip
    b.addBox(cx, h - 0.35, cz, 1.4, 0.2, d - 4.0, palette.glowingBeacon, false);

    if (theme === 'lobby') {
      b.addBox(cx, 0.25, cz - hd + 4.8, 6.4, 1.1, 1.4, palette.timber, true);
      b.addBox(cx, 1.35, cz - hd + 4.8, 6.6, 0.15, 1.6, palette.whiteStucco, false);
      b.addBox(cx, 1.5, cz - hd + 1.0, 8.0, 4.2, 0.25, palette.glowingBeacon, false);
      b.addBox(cx - hw + 2.0, 0.25, cz + 1.5, 1.1, 0.55, 3.8, palette.timber, true);
      b.addBox(cx + hw - 2.0, 0.25, cz + 1.5, 1.1, 0.55, 3.8, palette.timber, true);
    } else if (theme === 'market') {
      for (let sz = -hd + 4.5; sz <= hd - 5.5; sz += 5.0) {
        b.addBox(cx - hw + 2.6, 0.25, cz + sz, 2.8, 1.1, 2.2, palette.timber, true);
        b.addBox(cx - hw + 2.6, 2.7, cz + sz, 3.0, 0.2, 2.4, palette.terracotta, false);
        b.addBox(cx + hw - 2.6, 0.25, cz + sz, 2.8, 1.1, 2.2, palette.timber, true);
        b.addBox(cx + hw - 2.6, 2.7, cz + sz, 3.0, 0.2, 2.4, palette.terracotta, false);
        b.addBox(cx, h - 1.4, cz + sz, 0.75, 0.9, 0.75, palette.lanternGlow, false);
      }
    } else if (theme === 'conservatory') {
      b.addBox(cx, 0.25, cz - 1.5, 4.6, 0.55, 7.2, palette.stoneMasonry, true);
      b.addBox(cx, 0.8, cz - 1.5, 3.8, 0.15, 6.4, palette.poolWater, false);
      for (const px of [-hw + 2.4, hw - 2.4]) {
        b.addBox(cx + px, 0.25, cz, 2.2, 0.8, d - 7.0, palette.stoneMasonry, true);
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
