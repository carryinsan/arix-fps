import * as THREE from 'three';
import type { ArchitecturalPalette, StructureBuilder } from '../buildings/ModularKits';
import {
  ENTERABLE_BUILDINGS,
  type EnterableBuildingSpec,
  type InteriorStyle
} from './BuildingRegistry';

export type WalkInInteriorSpec = EnterableBuildingSpec;

/** Preserved legacy export of the original 3 flagship interiors for backward compatibility. */
export const V3_WALK_IN_INTERIORS: WalkInInteriorSpec[] = ENTERABLE_BUILDINGS.filter((b) =>
  ['meridian-central-lobby', 'lantern-market-hall', 'greenline-conservatory-hall'].includes(b.id)
);

/**
 * VEYRA V3.9 Modular Multi-Room & Multi-Story Enterable Building Interior Kit.
 * Builds 6 distinct architectural interior archetypes across all 20 POIs (22 buildings),
 * featuring open doorways, multi-room interior archways on both 1-story and 2-story layouts,
 * walkable multi-step Rapier staircases to furnished 2nd-floor mezzanines/lofts,
 * glazed clerestory windows, wainscoting, coffered ceilings, and themed furnishings.
 */
export class InteriorBuilder {
  private static resolveMaterials(
    palette: ArchitecturalPalette,
    style: InteriorStyle
  ): { wallMat: THREE.Material; floorMat: THREE.Material; roofMat: THREE.Material } {
    switch (style) {
      case 'civic_lobby':
        return { wallMat: palette.whiteStucco, floorMat: palette.stoneMasonry, roofMat: palette.concrete };
      case 'bazaar_hall':
        return { wallMat: palette.plaster, floorMat: palette.stoneMasonry, roofMat: palette.terracotta };
      case 'botanical_conservatory':
        return { wallMat: palette.stoneMasonry, floorMat: palette.sidewalk, roofMat: palette.glassDome };
      case 'alpine_chalet':
        return { wallMat: palette.timber, floorMat: palette.stoneMasonry, roofMat: palette.darkRoof };
      case 'industrial_warehouse':
        return { wallMat: palette.darkConcrete, floorMat: palette.concrete, roofMat: palette.steel };
      case 'coastal_villa':
        return { wallMat: palette.plaster, floorMat: palette.sandstone, roofMat: palette.terracotta };
    }
  }

  /**
   * Builds a walkable multi-step staircase along the East interior wall rising from
   * y = 0.25 to y = upperFloorY (each step ~0.34m rise, smoothly climbable by Rapier auto-step).
   */
  private static buildWalkableStaircase(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    stairX: number,
    startZ: number,
    upperFloorY: number,
    stairWidth: number
  ): void {
    const steps = 11;
    const stepRise = (upperFloorY - 0.25) / steps;
    const stepRun = 0.68;

    for (let i = 0; i < steps; i++) {
      const topY = 0.25 + (i + 1) * stepRise;
      const sz = startZ - i * stepRun;
      b.addBox(stairX, 0.25, sz, stairWidth, topY - 0.25, stepRun + 0.06, palette.timber, true);
    }

    // Decorative steel handrail along inner stair edge (non-blocking)
    b.addBox(
      stairX - stairWidth * 0.5 - 0.08,
      upperFloorY * 0.5 + 0.6,
      startZ - (steps * stepRun) * 0.5,
      0.12,
      0.9,
      steps * stepRun,
      palette.steel,
      false
    );
  }

  public static buildEnterableBuilding(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    spec: EnterableBuildingSpec
  ): void {
    const { wallMat, floorMat, roofMat } = this.resolveMaterials(palette, spec.style);
    this.buildWalkInHall(b, palette, spec, wallMat, floorMat, roofMat, spec.style);
  }

  public static buildWalkInHall(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    spec: WalkInInteriorSpec,
    wallMat: THREE.Material,
    floorMat: THREE.Material,
    roofMat: THREE.Material,
    theme: InteriorStyle | 'lobby' | 'market' | 'conservatory'
  ): void {
    const { localX: cx, localZ: cz, width: w, depth: d, height: h, doorWidth, floors } = spec;
    const t = 0.65;
    const hw = w * 0.5;
    const hd = d * 0.5;
    const doorH = Math.min(h - 1.2, 4.4);
    const sideSpan = Math.max(1.0, (w - doorWidth) * 0.5);

    // 1. Walkable ground floor slab + entrance walkway runner
    b.addBox(cx, 0, cz, w, 0.25, d, floorMat, true);
    b.addBox(cx, 0.26, cz, doorWidth - 0.6, 0.04, d - 1.2, palette.sidewalk, false);

    // 2. Back wall (North, -Z) + wainscoting
    b.addBox(cx, 0, cz - hd + t * 0.5, w, h, t, wallMat, true);
    b.addBox(cx, 0.25, cz - hd + t + 0.08, w - 1.4, 1.3, 0.14, palette.timber, false);

    // 3. Side walls (West -X, East +X) + wainscoting + glazed clerestory window bands
    b.addBox(cx - hw + t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx + hw - t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx - hw + t + 0.08, 0.25, cz, 0.14, 1.3, d - 1.4, palette.timber, false);
    b.addBox(cx + hw - t - 0.08, 0.25, cz, 0.14, 1.3, d - 1.4, palette.timber, false);
    b.addBox(cx - hw + t + 0.05, h - 2.2, cz, 0.12, 1.2, d - 4.0, palette.glassDome, false);
    b.addBox(cx + hw - t - 0.05, h - 2.2, cz, 0.12, 1.2, d - 4.0, palette.glassDome, false);

    // 4. Front wall (South, +Z) split around open entrance doorway
    const frontZ = cz + hd - t * 0.5;
    b.addBox(cx - hw + sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    b.addBox(cx + hw - sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    const lintelH = Math.max(0.6, h - doorH);
    b.addBox(cx, doorH, frontZ, doorWidth + 0.4, lintelH, t, wallMat, true);

    // Illuminated entrance canopy & steel doorway portal frame
    b.addBox(cx - doorWidth * 0.5 - 0.15, 0, frontZ + 0.12, 0.28, doorH, 0.42, palette.steel, false);
    b.addBox(cx + doorWidth * 0.5 + 0.15, 0, frontZ + 0.12, 0.28, doorH, 0.42, palette.steel, false);
    b.addBox(cx, doorH + 0.12, frontZ + 1.15, doorWidth + 1.8, 0.28, 2.3, palette.steel, false);
    b.addBox(cx, doorH - 0.05, frontZ + 1.0, doorWidth * 0.7, 0.12, 0.35, palette.glowingBeacon, false);

    // 5. Roof slab or glazed skylight with structural beams
    if (theme === 'conservatory' || theme === 'botanical_conservatory') {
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

    // 6. Multi-room interior partition archway (both 1-story AND 2-story West alcove!)
    const dividerZ = cz - 0.8;
    const archW = Math.min(w - 6.0, Math.max(4.6, doorWidth));
    const divSide = Math.max(1.2, (w - archW) * 0.5 - t);
    if (floors === 1 && divSide > 1.4) {
      b.addBox(cx - hw + t + divSide * 0.5, 0.25, dividerZ, divSide, 3.6, 0.42, wallMat, true);
      b.addBox(cx + hw - t - divSide * 0.5, 0.25, dividerZ, divSide, 3.6, 0.42, wallMat, true);
      b.addBox(cx, 3.6, dividerZ, w - 1.2, 0.55, 0.45, palette.timber, false);
    } else if (floors === 2 && divSide > 1.2) {
      // West-side interior room partition wall + overhead arch beam (keeps East staircase corridor wide open!)
      b.addBox(cx - hw + t + divSide * 0.5, 0.25, dividerZ, divSide, 3.5, 0.42, wallMat, true);
      b.addBox(cx - 2.0, 3.4, dividerZ, w - 5.4, 0.45, 0.42, palette.timber, false);
    }

    // 7. Two-story furnished mezzanine loft + walkable Rapier staircase along East wall
    if (floors === 2) {
      const upperY = 3.95;
      const loftDepth = Math.min(5.6, d * 0.34);
      const loftZ = cz - hd + t + loftDepth * 0.5;
      // Walkable 2nd-floor balcony deck
      b.addBox(cx, upperY - 0.35, loftZ, w - 1.4, 0.35, loftDepth, palette.stoneMasonry, true);
      // Balcony safety railing along front edge (open at East stair landing)
      const railLen = w - 4.8;
      b.addBox(cx - 1.7, upperY, loftZ + loftDepth * 0.5 - 0.1, railLen, 1.0, 0.16, palette.glassDome, true);

      // Furnished upstairs loft desk & lounge bench on the West side of the 2nd floor
      b.addBox(cx - hw + 3.4, upperY, loftZ - 0.6, 3.2, 0.9, 1.2, palette.timber, true);
      b.addBox(cx - hw + 3.4, upperY + 0.9, loftZ - 0.6, 0.55, 0.45, 0.35, palette.glowingBeacon, false);

      // Walkable staircase rising from front-east floor up to the 2nd-floor loft landing
      const stairX = cx + hw - 2.3;
      const stairStartZ = loftZ + loftDepth * 0.5 + 7.2;
      this.buildWalkableStaircase(b, palette, stairX, stairStartZ, upperY, 2.3);
    }

    // Warm interior ceiling lighting cove
    b.addBox(cx, h - 0.38, cz, 1.5, 0.2, d - 3.6, palette.glowingBeacon, false);

    // 8. Style-specific ground-floor furnishings (keeping central entrance & East stair approach clear!)
    if (theme === 'lobby' || theme === 'civic_lobby') {
      b.addBox(cx - 2.4, 0.25, cz - hd + 4.2, 4.8, 1.1, 1.35, palette.timber, true);
      b.addBox(cx - 2.4, 1.35, cz - hd + 4.2, 5.0, 0.15, 1.55, palette.whiteStucco, false);
      b.addBox(cx, 1.8, cz - hd + 0.95, 8.0, 3.4, 0.22, palette.glowingBeacon, false);
      b.addBox(cx - hw + 2.1, 0.25, cz + 2.4, 1.1, 0.55, 3.4, palette.timber, true);
    } else if (theme === 'market' || theme === 'bazaar_hall') {
      for (let sz = -hd + 4.2; sz <= hd - 5.2; sz += 5.0) {
        b.addBox(cx - hw + 2.4, 0.25, cz + sz, 2.5, 1.05, 2.1, palette.timber, true);
        b.addBox(cx - hw + 2.4, 2.7, cz + sz, 2.7, 0.18, 2.3, palette.terracotta, false);
        b.addBox(cx + hw - 2.4, 0.25, cz + sz, 2.5, 1.05, 2.1, palette.timber, true);
        b.addBox(cx + hw - 2.4, 2.7, cz + sz, 2.7, 0.18, 2.3, palette.terracotta, false);
        b.addBox(cx, h - 1.5, cz + sz, 0.78, 0.95, 0.78, palette.lanternGlow, false);
      }
    } else if (theme === 'conservatory' || theme === 'botanical_conservatory') {
      b.addBox(cx, 0.25, cz - 1.8, 3.6, 0.5, 5.8, palette.stoneMasonry, true);
      b.addBox(cx, 0.75, cz - 1.8, 2.8, 0.14, 5.0, palette.poolWater, false);
      for (const px of [-hw + 2.2, hw - 2.2]) {
        b.addBox(cx + px, 0.25, cz, 2.0, 0.8, d - 6.8, palette.stoneMasonry, true);
        b.addBox(cx + px, 1.05, cz, 1.5, 0.22, d - 7.4, palette.terracotta, false);
      }
    } else if (theme === 'alpine_chalet') {
      b.addBox(cx - hw + 1.4, 0.25, cz - 2.4, 1.5, 4.2, 3.2, palette.stoneMasonry, true);
      b.addBox(cx - hw + 2.2, 0.55, cz - 2.4, 0.35, 1.2, 1.6, palette.lanternGlow, false);
      b.addBox(cx - 3.0, 0.25, cz + 2.4, 2.2, 0.85, 1.4, palette.timber, true);
    } else if (theme === 'industrial_warehouse') {
      b.addBox(cx - hw + 2.4, 0.25, cz - 2.6, 2.4, 2.0, 2.2, palette.containers[0], true);
      b.addBox(cx - hw + 2.4, 0.25, cz + 2.4, 2.2, 1.5, 2.0, palette.containers[1], true);
      b.addBox(cx - 2.8, 0.25, cz - hd + 3.2, 3.4, 1.1, 1.2, palette.steel, true);
    } else if (theme === 'coastal_villa') {
      b.addBox(cx - hw + 2.0, 0.25, cz + 2.4, 1.3, 0.65, 3.2, palette.whiteStucco, true);
      b.addBox(cx - 2.6, 0.25, cz - hd + 3.4, 3.6, 0.95, 1.2, palette.timber, true);
    }
  }
}
