import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  HIGHWAY_LOOPS,
  WORLD_CONFIG,
  type QualitySettings
} from '../../config/world.config';
import { POI_DATA } from '../locations/poi.data';
import { distanceToPolyline, type VeyraHeightmap } from '../terrain/Heightmap';
import { SeededNoise } from '../terrain/Noise';
import { FoliageWind } from './FoliageWind';
import type { ColliderBox } from '../buildings/ModularKits';

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
}

function buildMultiTierPineCanopy(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tiers: [number, number, number][] = [
    [0.0, 3.8, 4.2],
    [2.6, 3.1, 3.8],
    [5.0, 2.3, 3.4],
    [7.2, 1.4, 3.2]
  ];
  for (const [y, r, h] of tiers) {
    const g = new THREE.ConeGeometry(r, h, 8);
    g.translate(0, y + h * 0.5, 0);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.ConeGeometry(3.4, 12.5, 7);
}

function buildClusteredBroadleafCanopy(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lobes: [number, number, number, number][] = [
    [0, 1.2, 0, 3.1],
    [-1.7, 0.2, 1.1, 2.4],
    [1.8, 0.3, 0.9, 2.3],
    [0.2, 0.1, -1.7, 2.5],
    [-0.9, 2.1, -0.6, 2.1]
  ];
  for (const [x, y, z, r] of lobes) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.12, 0.85, 1.12);
    g.translate(x, y, z);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.DodecahedronGeometry(3.8, 1);
}

function buildArchedPalmCanopy(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2;
    const inner = new THREE.BoxGeometry(2.4, 0.14, 0.82);
    inner.rotateZ(0.22);
    inner.translate(1.2, 0.35, 0);
    inner.rotateY(a);
    parts.push(inner);

    const outer = new THREE.BoxGeometry(2.1, 0.12, 0.58);
    outer.rotateZ(-0.34);
    outer.translate(3.0, 0.18, 0);
    outer.rotateY(a);
    parts.push(outer);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged ?? new THREE.ConeGeometry(4.4, 2.2, 7);
}

/**
 * VEYRA V3.7 GPU-Instanced Multi-Tiered Biome Vegetation & Boulder System:
 * - Multi-tiered alpine spruce/pines (Frostpeak & Glasswater highlands)
 * - Clustered multi-lobe broadleaf woodland trees (Meridian & coastal valleys)
 * - Arched 8-frond tropical palm crowns (Suncoast beaches & resorts)
 * - Stratified boulders & red-rock outcrops (Emberline & alpine slopes)
 * Driven by GPU vertex-shader FoliageWind sway.
 */
export class VegetationSystem {
  public readonly group: THREE.Group;
  private readonly heightmap: VeyraHeightmap;
  private meshes: THREE.InstancedMesh[] = [];
  private obstacleBoxes: ColliderBox[] = [];
  private obstacleGrid = new Map<string, ColliderBox[]>();
  private readonly wind = new FoliageWind();

  constructor(heightmap: VeyraHeightmap, quality: QualitySettings) {
    this.heightmap = heightmap;
    this.group = new THREE.Group();
    this.group.name = 'vegetation_system_group';
    this.rebuild(quality);
  }

  public rebuild(quality: QualitySettings): void {
    for (const m of this.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material.dispose();
      }
    }
    this.meshes = [];
    this.obstacleBoxes = [];
    this.obstacleGrid.clear();

    const pines: TreePlacement[] = [];
    const broadleaf: TreePlacement[] = [];
    const palms: TreePlacement[] = [];
    const rocks: TreePlacement[] = [];

    const half = WORLD_CONFIG.halfSizeMeters - 120;
    const step = Math.round(52 / Math.sqrt(Math.max(0.25, quality.vegetationDensity)));

    let idxX = 0;
    for (let gx = -half; gx <= half; gx += step) {
      idxX++;
      let idxZ = 0;
      for (let gz = -half; gz <= half; gz += step) {
        idxZ++;
        const h1 = SeededNoise.hash2D(idxX, idxZ, 11);
        const h2 = SeededNoise.hash2D(idxX, idxZ, 29);
        const h3 = SeededNoise.hash2D(idxX, idxZ, 47);

        const x = gx + (h1 - 0.5) * step * 0.85;
        const z = gz + (h2 - 0.5) * step * 0.85;

        const sample = this.heightmap.sample(x, z);
        if (sample.height < WORLD_CONFIG.seaLevel + 1.8) continue;
        if (sample.height > 495) continue;
        if (sample.riverDistance < 42) continue;

        let insidePOI = false;
        for (let i = 0; i < POI_DATA.length; i++) {
          const p = POI_DATA[i];
          if (Math.hypot(x - p.x, z - p.z) < p.flattenRadius * 0.92) {
            insidePOI = true;
            break;
          }
        }
        if (insidePOI) continue;

        let onRoad = false;
        for (let i = 0; i < HIGHWAY_LOOPS.length; i++) {
          if (distanceToPolyline(x, z, HIGHWAY_LOOPS[i]).dist < 16) {
            onRoad = true;
            break;
          }
        }
        if (onRoad) continue;

        const scale = 0.78 + h3 * 0.75;
        const rotY = h1 * Math.PI * 2;

        if (sample.slope > 0.24) {
          if (h3 > 0.58) {
            rocks.push({ x, y: sample.height - 0.4, z, scale: scale * 1.4, rotY });
          }
          continue;
        }

        if (sample.dominantRegion === 'frostpeak') {
          if (h3 > 0.25) pines.push({ x, y: sample.height, z, scale: scale * 1.15, rotY });
        } else if (sample.dominantRegion === 'glasswater') {
          if (h3 > 0.42) pines.push({ x, y: sample.height, z, scale: scale * 0.95, rotY });
          else if (h3 < 0.14) rocks.push({ x, y: sample.height - 0.3, z, scale, rotY });
        } else if (sample.dominantRegion === 'meridian') {
          if (h3 > 0.48) broadleaf.push({ x, y: sample.height, z, scale, rotY });
        } else if (sample.dominantRegion === 'emberline') {
          if (h3 > 0.62) rocks.push({ x, y: sample.height - 0.35, z, scale: scale * 1.35, rotY });
          else if (h3 < 0.16) broadleaf.push({ x, y: sample.height, z, scale: scale * 0.65, rotY });
        } else if (sample.dominantRegion === 'suncoast') {
          if (sample.height < 26 && h3 > 0.32) {
            palms.push({ x, y: sample.height, z, scale: scale * 1.05, rotY });
          } else if (h3 > 0.55) {
            broadleaf.push({ x, y: sample.height, z, scale: scale * 0.88, rotY });
          }
        }
      }
    }

    this.addInstancedTreeSet(
      pines,
      new THREE.CylinderGeometry(0.28, 0.56, 6.4, 7),
      buildMultiTierPineCanopy(),
      0x4a3423,
      0x1d462b,
      4.2,
      quality.shadowsEnabled
    );

    this.addInstancedTreeSet(
      broadleaf,
      new THREE.CylinderGeometry(0.32, 0.54, 5.2, 7),
      buildClusteredBroadleafCanopy(),
      0x583e2a,
      0x2f682f,
      5.8,
      quality.shadowsEnabled
    );

    this.addInstancedTreeSet(
      palms,
      new THREE.CylinderGeometry(0.22, 0.42, 9.4, 7),
      buildArchedPalmCanopy(),
      0x6b533b,
      0x347d38,
      9.4,
      quality.shadowsEnabled
    );

    // Rocks / boulders
    if (rocks.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(2.1, 1);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x766e66,
        roughness: 0.94,
        metalness: 0.04,
        flatShading: true,
        transparent: false,
        opacity: 1.0,
        depthWrite: true
      });
      const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
      rockMesh.castShadow = quality.shadowsEnabled;
      rockMesh.receiveShadow = true;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(r.rotY * 0.3, r.rotY, r.rotY * 0.2);
        dummy.scale.set(r.scale * 1.2, r.scale * 0.72, r.scale);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        this.registerObstacleBox({
          cx: r.x,
          cy: r.y + 0.9 * r.scale,
          cz: r.z,
          hx: 1.85 * r.scale,
          hy: 1.45 * r.scale,
          hz: 1.65 * r.scale
        });
      }
      rockMesh.instanceMatrix.needsUpdate = true;
      this.group.add(rockMesh);
      this.meshes.push(rockMesh);
    }
  }

  private addInstancedTreeSet(
    items: TreePlacement[],
    trunkGeo: THREE.BufferGeometry,
    canopyGeo: THREE.BufferGeometry,
    trunkColor: number,
    canopyColor: number,
    canopyOffsetY: number,
    castShadows: boolean
  ): void {
    if (items.length === 0) {
      trunkGeo.dispose();
      canopyGeo.dispose();
      return;
    }

    const trunkMat = new THREE.MeshStandardMaterial({
      color: trunkColor,
      roughness: 0.92,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
      depthWrite: true
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: canopyColor,
      roughness: 0.84,
      metalness: 0.03,
      flatShading: true,
      transparent: false,
      opacity: 1.0,
      depthWrite: true
    });
    this.wind.applyToMaterial(canopyMat, 0.28);

    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, items.length);
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, items.length);

    trunkMesh.castShadow = castShadows;
    trunkMesh.receiveShadow = true;
    canopyMesh.castShadow = castShadows;
    canopyMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y + 2.4 * it.scale, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.setScalar(it.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(it.x, it.y + canopyOffsetY * it.scale, it.z);
      dummy.updateMatrix();
      canopyMesh.setMatrixAt(i, dummy.matrix);

      // Subtle per-tree organic color variation
      const shade = 0.84 + ((i * 37) % 100) * 0.0032;
      tint.setHex(canopyColor).multiplyScalar(shade);
      canopyMesh.setColorAt(i, tint);
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      this.registerObstacleBox({
        cx: it.x,
        cy: it.y + 2.8 * it.scale,
        cz: it.z,
        hx: 0.56 * it.scale,
        hy: 2.9 * it.scale,
        hz: 0.56 * it.scale
      });
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

    this.group.add(trunkMesh, canopyMesh);
    this.meshes.push(trunkMesh, canopyMesh);
  }


  private registerObstacleBox(box: ColliderBox): void {
    this.obstacleBoxes.push(box);
    const gx = Math.floor(box.cx / 80);
    const gz = Math.floor(box.cz / 80);
    const key = `${gx},${gz}`;
    let cell = this.obstacleGrid.get(key);
    if (!cell) {
      cell = [];
      this.obstacleGrid.set(key, cell);
    }
    cell.push(box);
  }

  /** Returns solid opaque rock & tree trunk colliders within radius of (x, z) so no one or bullet passes through. */
  public getNearbyObstacleColliders(x: number, z: number, radius = 95): ColliderBox[] {
    const out: ColliderBox[] = [];
    const rCells = Math.ceil(radius / 80);
    const cx = Math.floor(x / 80);
    const cz = Math.floor(z / 80);
    const rSq = radius * radius;
    for (let dx = -rCells; dx <= rCells; dx++) {
      for (let dz = -rCells; dz <= rCells; dz++) {
        const cell = this.obstacleGrid.get(`${cx + dx},${cz + dz}`);
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const b = cell[i];
          const ddx = b.cx - x;
          const ddz = b.cz - z;
          if (ddx * ddx + ddz * ddz <= rSq) out.push(b);
        }
      }
    }
    return out;
  }

  public getAllObstacleColliders(): readonly ColliderBox[] {
    return this.obstacleBoxes;
  }

  public update(elapsedSeconds: number, windStrength = 1.0): void {
    this.wind.update(elapsedSeconds * Math.max(0.2, windStrength));
  }

  public dispose(): void {
    for (const m of this.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material.dispose();
      }
    }
    this.meshes = [];
    this.obstacleBoxes = [];
    this.obstacleGrid.clear();
  }
}
