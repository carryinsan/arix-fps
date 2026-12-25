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
 * VEYRA V4.0 Solid-Opaque High-Fidelity Multi-Room & Multi-Story Enterable Building Interior Kit.
 * Upgrades all 22 enterable buildings across all 20 POIs:
 * - 100% solid opaque perimeter walls, inner plaster/wood cladding, baseboards, crown molding,
 *   structural wall pilasters, and opaque coffered ceilings (eliminating all translucent/transparent
 *   interior artifacts).
 * - Framed opaque reflective windows with steel mullions (zero WebGL alpha-sorting bleed-through).
 * - Walkable multi-step Rapier staircases with solid steel-and-timber balustrades leading to
 *   furnished 2nd-floor mezzanines/lofts.
 * - Tactical weapon racks, supply tables, crates, and style-specific furnishings.
 */
export class InteriorBuilder {
  private static resolveMaterials(
    palette: ArchitecturalPalette,
    style: InteriorStyle
  ): {
    wallMat: THREE.Material;
    innerWallMat: THREE.Material;
    floorMat: THREE.Material;
    roofMat: THREE.Material;
    trimMat: THREE.Material;
  } {
    switch (style) {
      case 'civic_lobby':
        return {
          wallMat: palette.whiteStucco,
          innerWallMat: palette.interiorWallLight,
          floorMat: palette.interiorFloorTile,
          roofMat: palette.concrete,
          trimMat: palette.interiorTrimDark
        };
      case 'bazaar_hall':
        return {
          wallMat: palette.plaster,
          innerWallMat: palette.interiorWallWarm,
          floorMat: palette.stoneMasonry,
          roofMat: palette.terracotta,
          trimMat: palette.timber
        };
      case 'botanical_conservatory':
        return {
          wallMat: palette.stoneMasonry,
          innerWallMat: palette.interiorWallLight,
          floorMat: palette.interiorFloorTile,
          roofMat: palette.concrete,
          trimMat: palette.steel
        };
      case 'alpine_chalet':
        return {
          wallMat: palette.timber,
          innerWallMat: palette.interiorWallWarm,
          floorMat: palette.interiorWoodFloor,
          roofMat: palette.darkRoof,
          trimMat: palette.interiorTrimDark
        };
      case 'industrial_warehouse':
        return {
          wallMat: palette.darkConcrete,
          innerWallMat: palette.concrete,
          floorMat: palette.interiorFloorTile,
          roofMat: palette.steel,
          trimMat: palette.interiorTrimDark
        };
      case 'coastal_villa':
        return {
          wallMat: palette.plaster,
          innerWallMat: palette.interiorWallLight,
          floorMat: palette.sandstone,
          roofMat: palette.terracotta,
          trimMat: palette.timber
        };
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
      b.addBox(stairX, 0.25, sz, stairWidth, topY - 0.25, stepRun + 0.06, palette.interiorWoodFloor, true);
      // Crisp metallic stair nosing trim
      b.addBox(stairX, topY - 0.04, sz + stepRun * 0.48, stairWidth, 0.04, 0.06, palette.interiorTrimDark, false);
    }

    // Solid steel handrail & lower stringer along inner stair edge (non-blocking)
    b.addBox(
      stairX - stairWidth * 0.5 - 0.08,
      upperFloorY * 0.5 + 0.58,
      startZ - (steps * stepRun) * 0.5,
      0.12,
      0.92,
      steps * stepRun,
      palette.interiorTrimDark,
      false
    );
  }

  public static buildEnterableBuilding(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    spec: EnterableBuildingSpec
  ): void {
    const { wallMat, innerWallMat, floorMat, roofMat, trimMat } = this.resolveMaterials(palette, spec.style);
    this.buildWalkInHall(b, palette, spec, wallMat, floorMat, roofMat, spec.style, innerWallMat, trimMat);
  }

  public static buildWalkInHall(
    b: StructureBuilder,
    palette: ArchitecturalPalette,
    spec: WalkInInteriorSpec,
    wallMat: THREE.Material,
    floorMat: THREE.Material,
    roofMat: THREE.Material,
    theme: InteriorStyle | 'lobby' | 'market' | 'conservatory',
    innerWallMat: THREE.Material = palette.interiorWallLight,
    trimMat: THREE.Material = palette.interiorTrimDark
  ): void {
    const { localX: cx, localZ: cz, width: w, depth: d, height: h, doorWidth, floors } = spec;
    const t = 0.72; // Solid thick structural exterior walls
    const hw = w * 0.5;
    const hd = d * 0.5;
    const doorH = Math.min(h - 1.2, 4.4);
    const sideSpan = Math.max(1.0, (w - doorWidth) * 0.5);

    // 1. Solid ground floor slab + center architectural walkway runner + perimeter floor border
    b.addBox(cx, 0, cz, w, 0.25, d, floorMat, true);
    b.addBox(cx, 0.255, cz, doorWidth - 0.5, 0.03, d - 1.4, palette.sidewalk, false);

    // 2. Back wall (North, -Z): thick solid exterior + opaque inner drywall + baseboard + crown molding
    b.addBox(cx, 0, cz - hd + t * 0.5, w, h, t, wallMat, true);
    b.addBox(cx, 0.25, cz - hd + t + 0.04, w - t * 2, h - 0.65, 0.08, innerWallMat, false);
    b.addBox(cx, 0.25, cz - hd + t + 0.10, w - 1.5, 0.35, 0.12, trimMat, false);
    b.addBox(cx, h - 0.62, cz - hd + t + 0.10, w - 1.5, 0.24, 0.14, trimMat, false);

    // 3. Side walls (West -X, East +X): solid opaque structural walls + inner lining + framed opaque windows + pilasters
    b.addBox(cx - hw + t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx + hw - t * 0.5, 0, cz, t, h, d, wallMat, true);
    b.addBox(cx - hw + t + 0.04, 0.25, cz, 0.08, h - 0.65, d - t * 2, innerWallMat, false);
    b.addBox(cx + hw - t - 0.04, 0.25, cz, 0.08, h - 0.65, d - t * 2, innerWallMat, false);
    // Baseboards & wainscoting
    b.addBox(cx - hw + t + 0.10, 0.25, cz, 0.12, 1.15, d - 1.6, trimMat, false);
    b.addBox(cx + hw - t - 0.10, 0.25, cz, 0.12, 1.15, d - 1.6, trimMat, false);
    // Framed opaque tinted clerestory windows (ZERO translucent see-through!)
    b.addBox(cx - hw + t + 0.11, h - 2.35, cz, 0.08, 1.25, d - 4.2, palette.tintedWindow, false);
    b.addBox(cx + hw - t - 0.11, h - 2.35, cz, 0.08, 1.25, d - 4.2, palette.tintedWindow, false);
    // Structural interior pilasters every 4.5m along side walls
    for (let pz = -hd + 3.0; pz <= hd - 3.0; pz += 4.5) {
      b.addBox(cx - hw + t + 0.18, 0.25, cz + pz, 0.32, h - 0.65, 0.36, trimMat, false);
      b.addBox(cx + hw - t - 0.18, 0.25, cz + pz, 0.32, h - 0.65, 0.36, trimMat, false);
    }

    // 4. Front wall (South, +Z) split around open entrance doorway
    const frontZ = cz + hd - t * 0.5;
    b.addBox(cx - hw + sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    b.addBox(cx + hw - sideSpan * 0.5, 0, frontZ, sideSpan, h, t, wallMat, true);
    const lintelH = Math.max(0.6, h - doorH);
    b.addBox(cx, doorH, frontZ, doorWidth + 0.4, lintelH, t, wallMat, true);

    // Solid illuminated entrance canopy & steel doorway portal frame
    b.addBox(cx - doorWidth * 0.5 - 0.16, 0, frontZ + 0.12, 0.32, doorH, 0.46, palette.steel, false);
    b.addBox(cx + doorWidth * 0.5 + 0.16, 0, frontZ + 0.12, 0.32, doorH, 0.46, palette.steel, false);
    b.addBox(cx, doorH + 0.12, frontZ + 1.15, doorWidth + 1.9, 0.30, 2.35, palette.steel, false);
    b.addBox(cx, doorH - 0.05, frontZ + 1.0, doorWidth * 0.72, 0.12, 0.35, palette.glowingBeacon, false);

    // 5. Solid opaque roof slab + interior ceiling soffit + structural coffered beams
    b.addBox(cx, h, cz, w + 0.9, 0.52, d + 0.9, roofMat, false);
    b.addBox(cx, h - 0.22, cz, w - 0.8, 0.22, d - 0.8, palette.interiorCeiling, false);
    for (let rz = -hd + 3.2; rz <= hd - 3.2; rz += 4.2) {
      b.addBox(cx, h - 0.54, cz + rz, w - 1.2, 0.34, 0.38, trimMat, false);
    }
    if (theme === 'conservatory' || theme === 'botanical_conservatory') {
      // Decorative recessed reflective skylight panels framed cleanly in solid steel
      b.addBox(cx, h - 0.26, cz, w * 0.45, 0.08, d - 5.0, palette.tintedWindow, false);
    }

    // 6. Multi-room interior partition archway (both 1-story AND 2-story West alcove)
    const dividerZ = cz - 0.8;
    const archW = Math.min(w - 6.0, Math.max(4.6, doorWidth));
    const divSide = Math.max(1.2, (w - archW) * 0.5 - t);
    if (floors === 1 && divSide > 1.4) {
      b.addBox(cx - hw + t + divSide * 0.5, 0.25, dividerZ, divSide, 3.6, 0.46, innerWallMat, true);
      b.addBox(cx + hw - t - divSide * 0.5, 0.25, dividerZ, divSide, 3.6, 0.46, innerWallMat, true);
      b.addBox(cx, 3.6, dividerZ, w - 1.2, 0.55, 0.48, trimMat, false);
    } else if (floors === 2 && divSide > 1.2) {
      b.addBox(cx - hw + t + divSide * 0.5, 0.25, dividerZ, divSide, 3.5, 0.46, innerWallMat, true);
      b.addBox(cx - 2.0, 3.4, dividerZ, w - 5.4, 0.46, 0.46, trimMat, false);
    }

    // 7. Two-story furnished mezzanine loft + solid opaque balustrade + walkable Rapier staircase
    if (floors === 2) {
      const upperY = 3.95;
      const loftDepth = Math.min(5.6, d * 0.34);
      const loftZ = cz - hd + t + loftDepth * 0.5;
      // Walkable 2nd-floor balcony deck + solid underside soffit
      b.addBox(cx, upperY - 0.38, loftZ, w - 1.4, 0.38, loftDepth, palette.stoneMasonry, true);
      // Solid opaque architectural safety balustrade (replaces translucent glass railing!)
      const railLen = w - 4.8;
      b.addBox(cx - 1.7, upperY, loftZ + loftDepth * 0.5 - 0.12, railLen, 0.92, 0.22, innerWallMat, true);
      b.addBox(cx - 1.7, upperY + 0.92, loftZ + loftDepth * 0.5 - 0.12, railLen + 0.1, 0.10, 0.28, trimMat, false);

      // Furnished upstairs loft command desk, supply crate & weapon rack
      b.addBox(cx - hw + 3.4, upperY, loftZ - 0.6, 3.2, 0.9, 1.2, palette.timber, true);
      b.addBox(cx - hw + 3.4, upperY + 0.9, loftZ - 0.6, 0.55, 0.45, 0.35, palette.glowingBeacon, false);
      b.addBox(cx - 0.6, upperY, loftZ - loftDepth * 0.35, 2.2, 1.85, 0.45, palette.weaponRackSteel, true);

      // Walkable staircase rising from front-east floor up to the 2nd-floor loft landing
      const stairX = cx + hw - 2.3;
      const stairStartZ = loftZ + loftDepth * 0.5 + 7.2;
      this.buildWalkableStaircase(b, palette, stairX, stairStartZ, upperY, 2.3);
    }

    // Warm recessed interior ceiling lighting strip
    b.addBox(cx, h - 0.42, cz, 1.4, 0.16, d - 3.6, palette.glowingBeacon, false);

    // 8. Tactical interior weapon rack + olive supply crate in rear alcove (all styles)
    b.addBox(cx + 2.2, 0.25, cz - hd + t + 0.55, 2.4, 1.95, 0.48, palette.weaponRackSteel, true);
    b.addBox(cx - hw + 2.1, 0.25, cz - hd + 2.2, 1.4, 0.9, 1.1, palette.crateOlive, true);

    // 9. Style-specific ground-floor furnishings (keeping central entrance & East stair approach clear)
    if (theme === 'lobby' || theme === 'civic_lobby') {
      b.addBox(cx - 2.4, 0.25, cz - hd + 4.2, 4.8, 1.1, 1.35, palette.timber, true);
      b.addBox(cx - 2.4, 1.35, cz - hd + 4.2, 5.0, 0.15, 1.55, palette.whiteStucco, false);
      b.addBox(cx, 1.8, cz - hd + 1.0, 8.0, 3.2, 0.22, palette.glowingBeacon, false);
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
