import * as THREE from 'three';
import type { POIDefinition } from '../locations/poi.data';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import type { AssetManager } from '../../assets/AssetManager';
import {
  ArchitecturalPalette,
  StructureBuilder,
  type ColliderBox
} from './ModularKits';
import { InteriorBuilder, V3_WALK_IN_INTERIORS } from '../architecture/Interiors';

export interface BuiltDistrict {
  poiId: string;
  group: THREE.Group;
  colliders: ColliderBox[];
  animatedObjects: { obj: THREE.Object3D; speed: number }[];
}

/**
 * V2 District-Scale POI Generator.
 * Supports two LOD tiers per location:
 * - 'detailed': Full 250-400m district with articulated architecture, street grids,
 *   sidewalks, street lamps, benches, GLB assets, and secondary surrounding blocks.
 * - 'simplified': Lightweight skyline silhouette for distant horizon viewing (750-1800m).
 */
export class POIGenerator {
  private readonly palette: ArchitecturalPalette;
  private readonly heightmap: VeyraHeightmap;
  private readonly assets?: AssetManager;

  constructor(heightmap: VeyraHeightmap, assets?: AssetManager) {
    this.heightmap = heightmap;
    this.assets = assets;
    this.palette = new ArchitecturalPalette(assets);
  }

  public buildDistrict(
    poi: POIDefinition,
    level: 'detailed' | 'simplified'
  ): BuiltDistrict {
    const baseY = this.heightmap.getHeight(poi.x, poi.z);
    const colliders: ColliderBox[] = [];
    const animatedObjects: { obj: THREE.Object3D; speed: number }[] = [];
    const b = new StructureBuilder(
      `poi_${poi.id}_${level}`,
      poi.x,
      baseY,
      poi.z,
      colliders,
      this.assets
    );

    if (level === 'simplified') {
      this.buildSimplifiedSilhouette(poi, b);
    } else {
      this.buildDetailedDistrict(poi, b, animatedObjects);
    }

    return {
      poiId: poi.id,
      group: b.group,
      colliders,
      animatedObjects
    };
  }

  /** Lightweight distant landmark silhouette (1-3 meshes, zero heavy props). */
  private buildSimplifiedSilhouette(poi: POIDefinition, b: StructureBuilder): void {
    const p = this.palette;
    switch (poi.id) {
      case 'meridian-city':
        b.addBox(0, 0, 0, 32, 122, 32, p.glassTower, false);
        b.addBox(-46, 0, -34, 26, 88, 26, p.warmTower, false);
        b.addBox(44, 0, 34, 28, 84, 26, p.glassTower, false);
        break;
      case 'clocktower-plaza':
        b.addBox(0, 0, 0, 16, 62, 16, p.whiteStucco, false);
        break;
      case 'cloudrest-observatory':
        b.addCylinder(0, 0, 0, 16, 16, 22, 12, p.whiteStucco, false);
        break;
      case 'silverfall-dam':
        b.addBox(0, -16, 0, 124, 44, 16, p.concrete, false);
        break;
      case 'beacon-cape':
        b.addCylinder(0, 0, 0, 4, 6.5, 42, 10, p.redSteel, false);
        break;
      case 'solstice-energy-park':
        b.addCylinder(0, 0, 0, 6, 8.5, 68, 10, p.whiteStucco, false);
        break;
      case 'northglass-port':
        b.addBox(0, 0, 0, 130, 18, 90, p.redSteel, false);
        break;
      case 'southpoint-airfield':
        b.addBox(0, 0, 0, 210, 4, 34, p.asphalt, false);
        b.addBox(-42, 0, -36, 12, 34, 12, p.concrete, false);
        break;
      default:
        b.addBox(0, 0, 0, 48, 16, 48, p.stoneMasonry, false);
        break;
    }
  }

  /** Full V2 District-Scale architectural & environmental build for all 20 POIs. */
  private buildDetailedDistrict(
    poi: POIDefinition,
    b: StructureBuilder,
    animated: { obj: THREE.Object3D; speed: number }[]
  ): void {
    const p = this.palette;

    switch (poi.id) {
      // =========================================================================
      // V2.1 SHOWCASE DISTRICT: MERIDIAN BASIN
      // =========================================================================

      // 09. Meridian City — 340m Metropolitan District with articulated skyscrapers, street grid, sidewalks & lamps
      case 'meridian-city': {
        // V3.1.0 Meridian City Showcase: walk-in Central Lobby, commercial shopfront avenue & residential towers
        InteriorBuilder.buildWalkInHall(
          b,
          p,
          V3_WALK_IN_INTERIORS[0],
          p.stoneMasonry,
          p.concrete,
          p.darkConcrete,
          'lobby'
        );
        b.addGLBAsset('residential_tower', -58, 0, -48, 0, 1.0, [7, 17, 6]);
        b.addGLBAsset('residential_tower', 58, 0, -48, Math.PI, 1.0, [7, 17, 6]);
        b.addGLBAsset('shopfront_block', -38, 0, 52, 0, 1.0, [8, 5.5, 5.5]);
        b.addGLBAsset('shopfront_block', 38, 0, 52, 0, 1.0, [8, 5.5, 5.5]);
        // Paved downtown street grid & raised pedestrian sidewalks
        b.addBox(0, -1.2, 0, 290, 1.5, 290, p.asphalt, false);
        for (const sx of [-95, -35, 35, 95]) {
          b.addBox(sx, 0.3, 0, 16, 0.35, 270, p.sidewalk, false);
        }
        for (const sz of [-95, -35, 35, 95]) {
          b.addBox(0, 0.3, sz, 270, 0.35, 16, p.sidewalk, false);
        }

        // Articulated high-rise skyline core
        const towers: [number, number, number, number, number, boolean][] = [
          [0, 0, 28, 124, 28, true],
          [-48, -42, 24, 92, 24, true],
          [48, -38, 26, 98, 22, false],
          [-50, 42, 24, 78, 26, false],
          [48, 44, 28, 86, 24, true],
          [0, -64, 30, 68, 20, true],
          [0, 64, 26, 62, 22, false],
          [-92, -6, 22, 56, 26, true],
          [92, 8, 24, 64, 22, false],
          [-88, -78, 20, 46, 20, false],
          [86, -78, 22, 52, 22, true],
          [-86, 82, 24, 48, 20, true],
          [86, 82, 20, 50, 24, false]
        ];
        for (const [tx, tz, w, h, d, isGlass] of towers) {
          b.addArticulatedTower(
            tx,
            0.3,
            tz,
            w,
            h,
            d,
            isGlass ? p.glassTower : p.warmTower,
            p.concrete,
            p.steel,
            p.glowingBeacon
          );
        }

        // Secondary surrounding commercial district blocks (GLB skyscraper modules)
        const outerBlocks: [number, number, number][] = [
          [-132, -45, 0.65],
          [-132, 48, 0.58],
          [132, -48, 0.62],
          [132, 46, 0.55],
          [-45, -132, 0.54],
          [48, -132, 0.6],
          [-48, 132, 0.52],
          [46, 132, 0.58]
        ];
        for (const [ox, oz, sc] of outerBlocks) {
          b.addGLBAsset('skyscraper_module', ox, 0.2, oz, 0, sc, [11 * sc, 30 * sc, 11 * sc]);
        }

        // Street furniture: GLB street lamps & benches lining central boulevards
        for (let i = -110; i <= 110; i += 36) {
          if (Math.abs(i) < 18) continue;
          b.addGLBAsset('street_lamp', i, 0.5, -24, 0, 1.0);
          b.addGLBAsset('street_lamp', i, 0.5, 24, Math.PI, 1.0);
          b.addGLBAsset('park_bench', i + 10, 0.5, -26, 0, 1.0);
          b.addGLBAsset('park_bench', i + 10, 0.5, 26, Math.PI, 1.0);
        }
        break;
      }

      // 10. Clocktower Plaza — Monumental civic square, colonnades, fountain & boulevard
      case 'clocktower-plaza': {
        // V3.1.1 Clocktower Plaza hero GLB monument + shopfront colonnade
        b.addGLBAsset('clocktower_hero', 0, 0, -18, 0, 1.0, [7, 27, 7]);
        b.addGLBAsset('shopfront_block', -34, 0, 26, Math.PI * 0.5, 1.0, [5.5, 5.5, 8]);
        b.addGLBAsset('shopfront_block', 34, 0, 26, -Math.PI * 0.5, 1.0, [5.5, 5.5, 8]);
        b.addBox(0, -1, 0, 132, 1.8, 132, p.sidewalk, true);
        // Stepped limestone plinth
        b.addBox(0, 0.8, 0, 32, 1.2, 32, p.stoneMasonry, true);
        b.addBox(0, 2.0, 0, 24, 1.2, 24, p.stoneMasonry, true);
        // Monumental clocktower
        b.addBox(0, 3.2, 0, 14, 54, 14, p.whiteStucco, true);
        b.addBox(0, 41, 0, 14.8, 9.5, 14.8, p.glowingBeacon, false);
        b.addPitchedRoof(0, 57.2, 0, 10.8, 17, p.darkRoof);
        // Colonnade civic pavilions with cornice & columns
        for (const side of [-1, 1]) {
          b.addBox(side * 42, 0.8, 0, 14, 13, 56, p.stoneMasonry, true);
          b.addBox(side * 42, 13.8, 0, 16, 1.8, 58, p.concrete, false);
          for (let z = -22; z <= 22; z += 11) {
            b.addCylinder(side * 34, 0.8, z, 0.7, 0.85, 12.5, 10, p.whiteStucco, false);
          }
        }
        // Multi-tier grand reflecting fountain
        b.addCylinder(0, 0.8, 32, 14, 14.5, 1.6, 24, p.stoneMasonry, true);
        b.addCylinder(0, 2.2, 32, 12.2, 12.2, 0.5, 24, p.poolWater, false);
        b.addCylinder(0, 2.5, 32, 4.2, 4.6, 3.6, 16, p.whiteStucco, false);
        // Civic benches & lamps
        for (const x of [-24, -12, 12, 24]) {
          b.addGLBAsset('street_lamp', x, 0.8, 48, Math.PI, 1.0);
          b.addGLBAsset('street_lamp', x, 0.8, -48, 0, 1.0);
          b.addGLBAsset('park_bench', x, 0.8, 22, 0, 1.0);
        }
        break;
      }

      // 11. Lantern Market — Dense bazaar district with multi-level shopfronts, awnings & lanterns
      case 'lantern-market': {
        // V3.1.1 Lantern Market accessible covered hall interior
        InteriorBuilder.buildWalkInHall(
          b,
          p,
          V3_WALK_IN_INTERIORS[1],
          p.plaster,
          p.stoneMasonry,
          p.terracotta,
          'market'
        );
        b.addGLBAsset('shopfront_block', -28, 0, -18, 0, 1.0, [8, 5.5, 5.5]);
        b.addGLBAsset('shopfront_block', 28, 0, -18, 0, 1.0, [8, 5.5, 5.5]);
        b.addBox(0, -1, 0, 118, 1.4, 118, p.stoneMasonry, false);
        for (let gx = -2; gx <= 2; gx++) {
          for (let gz = -2; gz <= 2; gz++) {
            if (gx === 0 && gz >= 0) continue;
            const lx = gx * 20;
            const lz = gz * 20;
            const h = 8 + ((Math.abs(gx * 3 + gz * 5)) % 3) * 4;
            b.addBox(lx, 0.4, lz, 12, h, 12, p.warmTower, true);
            b.addBox(lx, h + 0.4, lz, 13.2, 0.8, 13.2, p.darkRoof, false);
            const awningMat = p.containers[(Math.abs(gx + gz * 2)) % p.containers.length];
            b.addBox(lx, 3.8, lz + 6.8, 12, 0.45, 3.2, awningMat, false);
          }
        }
        for (let i = -4; i <= 4; i++) {
          b.addCylinder(i * 10, 9.8, 0, 0.9, 0.9, 1.6, 8, p.lanternGlow, false);
          b.addCylinder(0, 9.8, i * 10, 0.9, 0.9, 1.6, 8, p.lanternGlow, false);
        }
        b.addGLBAsset('park_bench', -7, 0.4, 7, 0.78, 1.0);
        b.addGLBAsset('park_bench', 7, 0.4, -7, -2.35, 1.0);
        break;
      }

      // 12. Greenline Gardens — Grand glass botanical conservatory, reflecting pools & pergolas
      case 'greenline-gardens': {
        // V3.1.1 Greenline Gardens accessible Glass Botanical Conservatory
        InteriorBuilder.buildWalkInHall(
          b,
          p,
          V3_WALK_IN_INTERIORS[2],
          p.stoneMasonry,
          p.sidewalk,
          p.glassDome,
          'conservatory'
        );
        b.addBox(0, -1, 0, 126, 1.4, 126, p.sidewalk, false);
        b.addCylinder(0, 0.4, 0, 26, 27, 9, 24, p.whiteStucco, true);
        b.addDome(0, 9.4, 0, 26.2, p.glassDome);
        b.addBox(-38, 0.4, 0, 26, 11, 16, p.glassDome, true);
        b.addBox(38, 0.4, 0, 26, 11, 16, p.glassDome, true);
        b.addBox(0, 0.5, 40, 42, 0.8, 16, p.poolWater, false);
        b.addBox(0, 0.5, -40, 42, 0.8, 16, p.poolWater, false);
        for (const x of [-28, 0, 28]) {
          b.addGLBAsset('park_bench', x, 0.5, 52, Math.PI, 1.0);
          b.addGLBAsset('street_lamp', x + 8, 0.5, 52, Math.PI, 1.0);
        }
        break;
      }

      // =========================================================================
      // V2.2 REGIONAL TRANSFORMATION: FROSTPEAK, GLASSWATER, EMBERLINE, SUNCOAST
      // =========================================================================

      // 01. Cloudrest Observatory
      case 'cloudrest-observatory': {
        // V3.2.0 Frostpeak Cloudrest Observatory hero dome GLB
        b.addGLBAsset('observatory_dome', 28, 0, -24, 0.4, 1.0, [11, 11, 11]);
        b.addGLBAsset('alpine_pine', -34, 0, -26, 0.5, 1.1);
        b.addGLBAsset('alpine_pine', 38, 0, 22, 1.8, 0.95);
        b.addBox(0, -4, 0, 76, 5.5, 58, p.darkConcrete, true);
        b.addCylinder(0, 1.5, -4, 15, 16, 15, 24, p.whiteStucco, true);
        b.addDome(0, 16.5, -4, 15.2, p.whiteStucco);
        b.addBox(0, 19, 6, 3.4, 8, 10, p.steel, false);
        b.addCylinder(-24, 1.5, 8, 8.5, 9, 10, 20, p.whiteStucco, true);
        b.addDome(-24, 11.5, 8, 8.6, p.concrete);
        b.addBox(22, 1.5, 10, 26, 9, 18, p.glassTower, true);
        b.addCylinder(-22, 1.5, -20, 10, 10.5, 0.8, 16, p.asphalt, true);
        // Observation deck & weather lamps
        b.addBox(0, 1.5, 28, 42, 1.2, 10, p.timber, true);
        b.addGLBAsset('street_lamp', -16, 2.7, 26, 0, 1.0);
        b.addGLBAsset('street_lamp', 16, 2.7, 26, 0, 1.0);
        const dishPivot = new THREE.Group();
        dishPivot.position.set(24, 13, -14);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 10, 10), p.steel);
        dishPivot.add(mast);
        const dish = new THREE.Mesh(
          new THREE.SphereGeometry(7.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4),
          p.whiteStucco
        );
        dish.position.y = 6.0;
        dish.rotation.x = Math.PI * 0.72;
        dishPivot.add(dish);
        b.group.add(dishPivot);
        animated.push({ obj: dishPivot, speed: 0.25 });
        break;
      }

      // 02. Pineglass Village — Articulated GLB Alpine Chalets + Village Square + Bell Tower
      case 'pineglass-village': {
        b.addGLBAsset('alpine_pine', -36, 0, -28, 0.2, 1.15);
        b.addGLBAsset('alpine_pine', 36, 0, -24, 1.4, 1.05);
        b.addGLBAsset('alpine_pine', -32, 0, 30, 2.3, 1.1);
        b.addGLBAsset('alpine_pine', 34, 0, 28, 3.1, 1.0);
        b.addBox(0, -1, 0, 76, 1.6, 76, p.stoneMasonry, false);
        const chalets: [number, number, number, number][] = [
          [-28, -22, 0.3, 1.05],
          [26, -24, -0.4, 1.15],
          [-30, 18, 1.4, 1.0],
          [28, 22, -1.6, 1.1],
          [-4, -34, 0, 1.2],
          [6, 34, Math.PI, 1.05],
          [-48, -4, 1.57, 0.95],
          [48, -2, -1.57, 1.0]
        ];
        for (const [cx, cz, ry, sc] of chalets) {
          b.addGLBAsset('chalet_module', cx, 0.2, cz, ry, sc, [6.2 * sc, 5 * sc, 5.2 * sc]);
        }
        // Central stone alpine bell tower & village benches
        b.addBox(0, 0.4, -2, 8, 24, 8, p.stoneMasonry, true);
        b.addPitchedRoof(0, 24.4, -2, 6.8, 11, p.darkRoof);
        b.addBox(0, 19, -2, 3.4, 3.4, 8.4, p.glowingBeacon, false);
        b.addGLBAsset('street_lamp', -12, 0.6, 12, 0, 1.0);
        b.addGLBAsset('street_lamp', 12, 0.6, -12, Math.PI, 1.0);
        b.addGLBAsset('park_bench', 10, 0.6, 10, -0.8, 1.0);
        break;
      }

      // 03. Silverfall Dam
      case 'silverfall-dam': {
        for (let i = -4; i <= 4; i++) {
          const angle = i * 0.14;
          const x = Math.sin(angle) * 72;
          const z = Math.cos(angle) * 30 - 30;
          b.addBox(x, -18, z, 21, 48, 13, p.concrete, true, -angle);
        }
        b.addBox(0, 29.5, -8, 128, 1.6, 11, p.asphalt, true);
        b.addBox(-16, -8, 12, 10, 28, 16, p.poolWater, false);
        b.addBox(16, -8, 12, 10, 28, 16, p.poolWater, false);
        b.addBox(0, -14, 30, 54, 18, 22, p.darkConcrete, true);
        b.addBox(26, 31, -8, 13, 12, 8, p.redSteel, true);
        for (let x = -48; x <= 48; x += 24) {
          b.addGLBAsset('street_lamp', x, 31.1, -12, 0, 1.0);
        }
        break;
      }

      // 04. Summit Cable Terminal
      case 'summit-cable-terminal': {
        b.addBox(0, -3, 0, 44, 4, 32, p.darkConcrete, true);
        b.addBox(0, 1, -2, 36, 12, 22, p.glassTower, true);
        b.addBox(0, 13, -2, 40, 2.2, 26, p.steel, false);
        b.addBox(0, 1, 18, 30, 1.5, 14, p.timber, true);
        b.addBox(-15, 1, 32, 3.6, 30, 3.6, p.redSteel, true);
        b.addBox(15, 1, 32, 3.6, 30, 3.6, p.redSteel, true);
        b.addBox(0, 28, 32, 34, 2.2, 2.5, p.steel, false);
        b.addBox(0, 19, 24, 5.8, 4.4, 4.4, p.redSteel, false);
        b.addGLBAsset('park_bench', -8, 2.5, 22, 0, 1.0);
        b.addGLBAsset('park_bench', 8, 2.5, 22, 0, 1.0);
        break;
      }

      // 05. Northglass Port — Quay cranes, GLB shipping containers, warehouses & cargo vessel
      case 'northglass-port': {
        // V3.2.0 Glasswater Northglass Port heavy gantry cranes
        b.addGLBAsset('cargo_crane', -26, 0, 28, 0, 1.0, [18, 12, 6]);
        b.addGLBAsset('cargo_crane', 26, 0, 28, 0, 1.0, [18, 12, 6]);
        b.addBox(0, -5, 0, 175, 6.5, 124, p.darkConcrete, true);
        for (const cx of [-48, 0, 48]) {
          b.addBox(cx - 8, 1.5, -40, 2.6, 38, 2.6, p.redSteel, true);
          b.addBox(cx + 8, 1.5, -40, 2.6, 38, 2.6, p.redSteel, true);
          b.addBox(cx, 37, -40, 22, 3.2, 56, p.redSteel, false);
        }
        // Bundled GLB shipping containers + coloured container stacks
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 5; col++) {
            const stackH = 1 + ((row + col) % 3);
            for (let s = 0; s < stackH; s++) {
              if (s === 0 && (row + col) % 2 === 0) {
                b.addGLBAsset('shipping_container', -48 + col * 18, 1.5, 6 + row * 9, 0, 1.0, [6, 1.45, 1.25]);
              } else {
                const mat = p.containers[(row * 5 + col + s) % p.containers.length];
                b.addBox(-48 + col * 18, 1.5 + s * 3.1, 6 + row * 9, 12.2, 2.9, 2.6, mat, s === 0);
              }
            }
          }
        }
        b.addBox(52, 1.5, 34, 42, 13, 26, p.concrete, true);
        b.addBox(-46, 1.5, 42, 38, 11, 20, p.steel, true);
        b.addBox(0, -4, -74, 100, 13, 22, p.redSteel, true);
        b.addBox(34, 9, -74, 15, 17, 17, p.whiteStucco, true);
        for (const lx of [-64, -20, 20, 64]) {
          b.addGLBAsset('street_lamp', lx, 1.5, -18, 0, 1.1);
        }
        break;
      }

      // 06. Beacon Cape
      case 'beacon-cape': {
        b.addGLBAsset('coastal_lighthouse', 24, 0, -18, 0.35, 1.0, [8, 16, 6]);
        b.addGLBAsset('alpine_pine', -28, 0, 24, 0.8, 0.9);
        b.addCylinder(0, -3, 0, 16, 18, 4.5, 20, p.stoneMasonry, true);
        b.addCylinder(0, 1.5, 0, 5.2, 6.4, 10, 20, p.whiteStucco, true);
        b.addCylinder(0, 11.5, 0, 4.4, 5.2, 10, 20, p.redSteel, true);
        b.addCylinder(0, 21.5, 0, 3.8, 4.4, 10, 20, p.whiteStucco, true);
        b.addCylinder(0, 31.5, 0, 3.5, 3.8, 5.5, 20, p.redSteel, true);
        b.addCylinder(0, 36.5, 0, 4.4, 4.4, 0.8, 20, p.steel, false); // Gallery deck
        b.addCylinder(0, 37.3, 0, 3.6, 3.6, 4.8, 16, p.glowingBeacon, false);
        b.addDome(0, 42.1, 0, 3.8, p.darkRoof);
        const beamPivot = new THREE.Group();
        beamPivot.position.set(0, 40, 0);
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xffe9a6,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          side: THREE.DoubleSide
        });
        const beamCone = new THREE.Mesh(new THREE.ConeGeometry(16, 105, 16, 1, true), beamMat);
        beamCone.rotation.z = Math.PI / 2;
        beamCone.position.x = 52;
        beamPivot.add(beamCone);
        b.group.add(beamPivot);
        animated.push({ obj: beamPivot, speed: 0.75 });
        b.addBox(-22, 0, 16, 15, 6.8, 11, p.stoneMasonry, true);
        b.addPitchedRoof(-22, 6.8, 16, 10, 4.4, p.terracotta);
        b.addGLBAsset('park_bench', 14, 1.5, 10, -0.7, 1.0);
        break;
      }

      // 07. Saltwind Old Town
      case 'saltwind-old-town': {
        b.addBox(0, -1, 0, 96, 1.2, 92, p.stoneMasonry, false);
        const houses: [number, number, number, number, number, number][] = [
          [-34, -24, 13, 12, 10, 0.1],
          [-16, -26, 12, 15, 10, -0.05],
          [2, -22, 14, 13, 11, 0.08],
          [20, -24, 12, 11, 10, 0],
          [-30, 2, 13, 14, 12, -0.08],
          [-10, 6, 12, 16, 11, 0.04],
          [14, 4, 14, 12, 10, -0.06],
          [32, 0, 12, 10, 12, 0.12],
          [-22, 26, 14, 11, 10, 0],
          [4, 28, 13, 13, 11, 0.05],
          [26, 24, 12, 10, 10, -0.1]
        ];
        for (const [hx, hz, w, h, d, ry] of houses) {
          b.addBox(hx, -2, hz, w, h + 2, d, p.whiteStucco, true, ry);
          // Coastal balcony ledge
          b.addBox(hx, h * 0.55, hz + d * 0.52, w * 0.6, 0.4, 1.4, p.timber, false, ry);
          b.addPitchedRoof(hx, h, hz, Math.max(w, d) * 0.74, 3.8, p.terracotta, ry + Math.PI / 4);
        }
        b.addCylinder(0, -1, -40, 4.6, 5.4, 26, 12, p.stoneMasonry, true);
        b.addCylinder(0, 25, -40, 5.6, 5.6, 2.2, 12, p.darkConcrete, false);
        b.addGLBAsset('street_lamp', 0, 0.4, 14, 0, 1.0);
        b.addGLBAsset('park_bench', 8, 0.4, 14, 0, 1.0);
        break;
      }

      // 08. Tidemill Works
      case 'tidemill-works': {
        b.addBox(0, -4, 0, 108, 5.5, 72, p.darkConcrete, true);
        b.addBox(-26, 1.5, -10, 34, 19, 26, p.steel, true);
        b.addBox(26, 1.5, -10, 34, 19, 26, p.steel, true);
        b.addCylinder(-32, 20.5, -14, 3.2, 4.2, 24, 14, p.concrete, true);
        b.addCylinder(-20, 20.5, -14, 3.2, 4.2, 24, 14, p.concrete, true);
        for (const sx of [-20, 0, 20]) {
          b.addCylinder(sx, 1.5, 20, 6.8, 6.8, 17, 16, p.whiteStucco, true);
        }
        const rotor = new THREE.Mesh(new THREE.TorusGeometry(8.5, 1.5, 10, 24), p.redSteel);
        rotor.position.set(0, 15, -10);
        b.group.add(rotor);
        animated.push({ obj: rotor, speed: 1.1 });
        break;
      }

      // 13. Redstone Quarry
      case 'redstone-quarry': {
        // V3.3.0 Emberline Redstone Quarry sandstone strata & gantry crane
        b.addBox(-36, 4.0, -32, 34, 8, 22, p.sandstone, true);
        b.addBox(36, 3.0, -28, 28, 6, 20, p.sandstone, true);
        b.addGLBAsset('cargo_crane', 0, 0, -22, Math.PI * 0.5, 0.9, [6, 11, 16]);
        b.addBox(0, -2, 0, 46, 19, 28, p.steel, true);
        b.addCylinder(-28, -2, -16, 7.2, 7.2, 24, 14, p.redSteel, true);
        b.addCylinder(-28, -2, 6, 7.2, 7.2, 24, 14, p.redSteel, true);
        const conv = b.addBox(26, 9, 0, 44, 3.2, 4.2, p.steel, false);
        conv.rotation.z = -0.26;
        const truckMat = p.containers[3];
        b.addBox(34, 0, 30, 13, 6.8, 7.2, truckMat, true, 0.4);
        b.addBox(-16, 0, 38, 13, 6.8, 7.2, truckMat, true, -0.3);
        for (const [fx, fz] of [[-44, -34], [46, -32], [44, 36], [-42, 36]]) {
          b.addCylinder(fx, 0, fz, 0.6, 1.0, 26, 8, p.steel, true);
          b.addBox(fx, 26, fz, 4.2, 1.8, 2.2, p.glowingBeacon, false);
        }
        break;
      }

      // 14. Solstice Energy Park
      case 'solstice-energy-park': {
        for (const sx of [-32, -16, 16, 32]) {
          b.addGLBAsset('solar_array', sx, 0, -34, 0.2, 1.0, [5.3, 2.4, 3.2]);
          b.addGLBAsset('solar_array', sx, 0, 34, 0.2, 1.0, [5.3, 2.4, 3.2]);
        }
        b.addCylinder(0, -2, 0, 5.8, 8.8, 66, 16, p.whiteStucco, true);
        b.addCylinder(0, 64, 0, 6.5, 6.5, 9.5, 16, p.glowingBeacon, false);
        for (let r = -3; r <= 3; r++) {
          for (let c = -3; c <= 3; c++) {
            if (Math.abs(r) <= 1 && Math.abs(c) <= 1) continue;
            const panel = b.addBox(c * 19, 2.4, r * 19, 14, 0.5, 8.5, p.solar, false);
            panel.rotation.x = 0.38;
            b.addBox(c * 19, 0, r * 19, 1.2, 2.6, 1.2, p.steel, true);
          }
        }
        b.addBox(0, 0, 50, 28, 10, 16, p.concrete, true);
        break;
      }

      // 15. Westline Freight Yard
      case 'westline-freight-yard': {
        b.addBox(0, -1, 0, 132, 1.5, 92, p.darkConcrete, false);
        b.addBox(-36, 0.5, -20, 44, 15, 26, p.steel, true);
        for (let track = 0; track < 3; track++) {
          for (let car = 0; car < 4; car++) {
            b.addGLBAsset('shipping_container', -38 + car * 22, 1.0, 10 + track * 10, 0, 1.2, [7.2, 1.7, 1.5]);
          }
        }
        b.addBox(12, 0.5, 20, 4.5, 22, 36, p.redSteel, false);
        for (let s = 0; s < 4; s++) {
          b.addCylinder(38 + s * 10, 0.5, -22, 4.6, 4.6, 24, 14, p.concrete, true);
        }
        break;
      }

      // 16. Drywash Hamlet
      case 'drywash-hamlet': {
        const huts: [number, number, number, number, number][] = [
          [-24, -18, 13, 6.2, 10],
          [18, -20, 15, 7.2, 11],
          [-26, 16, 12, 5.8, 9],
          [22, 18, 14, 6.8, 11],
          [0, 28, 16, 6.2, 10]
        ];
        for (const [hx, hz, w, h, d] of huts) {
          b.addBox(hx, -1, hz, w, h + 1, d, p.adobe, true);
          b.addBox(hx, h, hz, w + 1.4, 0.8, d + 1.4, p.timber, false);
        }
        b.addBox(0, 0, -4, 1.2, 15, 1.2, p.timber, true);
        b.addBox(5, 0, -4, 1.2, 15, 1.2, p.timber, true);
        b.addBox(0, 0, 1, 1.2, 15, 1.2, p.timber, true);
        b.addBox(5, 0, 1, 1.2, 15, 1.2, p.timber, true);
        b.addCylinder(2.5, 15, -1.5, 5.0, 5.2, 6.8, 14, p.timber, true);
        b.addPitchedRoof(2.5, 21.8, -1.5, 5.8, 3.4, p.darkRoof);
        break;
      }

      // 17. Azure Marina
      case 'azure-marina': {
        b.addBox(-26, -1, 0, 38, 2.2, 82, p.timber, true);
        b.addBox(-30, 1.2, -10, 22, 10, 30, p.whiteStucco, true);
        b.addPitchedRoof(-30, 11.2, -10, 16, 4.8, p.terracotta);
        for (const pz of [-24, 0, 24]) {
          b.addBox(16, -0.5, pz, 50, 1.6, 4.8, p.timber, true);
          b.addBox(14, 0.5, pz + 7.5, 14, 3.4, 4.8, p.whiteStucco, true);
          b.addCylinder(14, 3.9, pz + 7.5, 0.25, 0.35, 15, 8, p.steel, false);
          b.addGLBAsset('street_lamp', -10, 1.2, pz, 0, 0.9);
        }
        break;
      }

      // 18. Palmgrove Resort
      case 'palmgrove-resort': {
        // V3.3.0 Suncoast Palmgrove Resort oceanfront tower & palms
        b.addGLBAsset('residential_tower', 0, 0, -32, 0, 0.9, [6.5, 15, 5.5]);
        b.addGLBAsset('tropical_palm', -22, 0, 24, 0.3, 1.15);
        b.addGLBAsset('tropical_palm', 22, 0, 24, 2.1, 1.1);
        b.addBox(0, -1, -20, 72, 24, 22, p.whiteStucco, true);
        b.addBox(-40, -1, 6, 22, 17, 42, p.whiteStucco, true);
        b.addBox(40, -1, 6, 22, 17, 42, p.whiteStucco, true);
        b.addBox(0, -0.5, 18, 48, 1.4, 24, p.sidewalk, true);
        b.addBox(0, 0.7, 18, 40, 0.5, 18, p.poolWater, false);
        for (const cx of [-26, -9, 9, 26]) {
          b.addBox(cx, 0, 42, 6.5, 4.0, 6.5, p.timber, true);
          b.addPitchedRoof(cx, 4.0, 42, 5.2, 2.6, p.adobe);
          b.addGLBAsset('tropical_palm', cx + 4, 0, 34, cx, 1.0);
        }
        break;
      }

      // 19. Reedwater Reserve
      case 'reedwater-reserve': {
        b.addBox(0, 1.8, 0, 84, 0.8, 5.4, p.timber, true);
        b.addBox(0, 1.8, 0, 5.4, 0.8, 84, p.timber, true);
        for (const [sx, sz] of [[-26, -20], [26, -18], [-24, 24], [24, 22]]) {
          b.addBox(sx, -2, sz, 12, 4.2, 12, p.timber, true);
          b.addBox(sx, 2.2, sz, 11, 5.5, 11, p.timber, true);
          b.addPitchedRoof(sx, 7.7, sz, 8.2, 3.6, p.adobe);
        }
        b.addBox(0, -1, 0, 8, 22, 8, p.timber, true);
        b.addBox(0, 21, 0, 11, 1.2, 11, p.timber, false);
        b.addPitchedRoof(0, 25, 0, 8, 3.8, p.darkRoof);
        break;
      }

      // 20. Southpoint Airfield
      case 'southpoint-airfield': {
        b.addBox(0, -0.6, 0, 240, 1.2, 36, p.asphalt, true);
        for (let sx = -105; sx <= 105; sx += 18) {
          b.addBox(sx, 0.65, 0, 9.5, 0.1, 1.6, p.whiteStucco, false);
        }
        b.addBox(-46, 0.5, -38, 10, 30, 10, p.concrete, true);
        b.addCylinder(-46, 30.5, -38, 8.6, 6.6, 6.8, 12, p.glassTower, true);
        b.addCylinder(-46, 37.3, -38, 8.8, 8.8, 1.2, 12, p.darkRoof, false);
        for (const hx of [10, 52]) {
          b.addBox(hx, 0.5, -40, 32, 14, 28, p.steel, true);
          b.addCylinder(hx, 14.5, -40, 13, 13, 28, 12, p.concrete, false);
        }
        b.addBox(-12, 0.5, 38, 68, 12, 24, p.glassTower, true);
        b.addCylinder(48, 3.2, 28, 1.8, 1.8, 24, 12, p.whiteStucco, false);
        b.addBox(48, 3.0, 28, 26, 0.6, 4.8, p.whiteStucco, true);
        for (const lx of [-40, 0, 40]) {
          b.addGLBAsset('street_lamp', lx, 0.5, 22, 0, 1.0);
        }
        break;
      }

      default:
        b.addBox(0, 0, 0, 16, 10, 16, p.concrete, true);
        break;
    }
  }

  public dispose(): void {
    this.palette.dispose();
  }
}
