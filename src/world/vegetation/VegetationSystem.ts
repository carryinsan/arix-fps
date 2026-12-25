import * as THREE from 'three';
import {
  HIGHWAY_LOOPS,
  WORLD_CONFIG,
  type QualitySettings
} from '../../config/world.config';
import { POI_DATA } from '../locations/poi.data';
import { distanceToPolyline, type VeyraHeightmap } from '../terrain/Heightmap';
import { SeededNoise } from '../terrain/Noise';
import { FoliageWind } from './FoliageWind';

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
}

/**
 * GPU-Instanced biome-specific vegetation & boulder system across all 5 regions:
 * - Alpine conifers (Frostpeak & Glasswater highlands)
 * - Broadleaf park/woodland trees (Meridian & coastal valleys)
 * - Tropical palm trees (Suncoast beaches & resorts)
 * - Boulders & red-rock outcrops (Emberline & alpine slopes)
 */
export class VegetationSystem {
  public readonly group: THREE.Group;
  private readonly heightmap: VeyraHeightmap;
  private meshes: THREE.InstancedMesh[] = [];
  private readonly wind = new FoliageWind();

  constructor(heightmap: VeyraHeightmap, quality: QualitySettings) {
    this.heightmap = heightmap;
    this.group = new THREE.Group();
    this.group.name = 'vegetation_system_group';
    this.rebuild(quality);
  }

  public rebuild(quality: QualitySettings): void {
    // Clean up existing instanced meshes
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
        if (sample.height > 495) continue; // Above timberline
        if (sample.riverDistance < 42) continue;

        // Exclude major POI building cores
        let insidePOI = false;
        for (let i = 0; i < POI_DATA.length; i++) {
          const p = POI_DATA[i];
          if (Math.hypot(x - p.x, z - p.z) < p.flattenRadius * 0.92) {
            insidePOI = true;
            break;
          }
        }
        if (insidePOI) continue;

        // Exclude highways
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

        // Steep rocky slopes get boulders instead of trees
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
      new THREE.CylinderGeometry(0.35, 0.55, 5.5, 6),
      new THREE.ConeGeometry(3.4, 12.5, 7),
      0x4e3726,
      0x1d422a,
      8.5,
      quality.shadowsEnabled
    );

    this.addInstancedTreeSet(
      broadleaf,
      new THREE.CylinderGeometry(0.35, 0.55, 4.8, 6),
      new THREE.DodecahedronGeometry(3.8, 1),
      0x5a402c,
      0x2f632e,
      6.8,
      quality.shadowsEnabled
    );

    this.addInstancedTreeSet(
      palms,
      new THREE.CylinderGeometry(0.24, 0.42, 9.2, 6),
      new THREE.ConeGeometry(4.4, 2.2, 7),
      0x6b533b,
      0x347837,
      9.4,
      quality.shadowsEnabled
    );

    // Instanced boulders
    if (rocks.length > 0) {
      const rockGeom = new THREE.DodecahedronGeometry(2.1, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x6b6761,
        roughness: 0.94,
        metalness: 0.04,
        flatShading: true
      });
      const rockMesh = new THREE.InstancedMesh(rockGeom, rockMat, rocks.length);
      rockMesh.castShadow = quality.shadowsEnabled;
      rockMesh.receiveShadow = true;
      const dummy = new THREE.Object3D();
      rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(r.rotY * 0.3, r.rotY, r.rotY * 0.2);
        dummy.scale.set(r.scale * 1.2, r.scale * 0.72, r.scale);
        dummy.updateMatrix();
        rockMesh.setMatrixAt(i, dummy.matrix);
      });
      rockMesh.instanceMatrix.needsUpdate = true;
      this.group.add(rockMesh);
      this.meshes.push(rockMesh);
    }
  }

  private addInstancedTreeSet(
    items: TreePlacement[],
    trunkGeom: THREE.BufferGeometry,
    canopyGeom: THREE.BufferGeometry,
    trunkColor: number,
    canopyColor: number,
    canopyOffsetY: number,
    castShadow: boolean
  ): void {
    if (items.length === 0) {
      trunkGeom.dispose();
      canopyGeom.dispose();
      return;
    }

    const trunkMat = new THREE.MeshStandardMaterial({
      color: trunkColor,
      roughness: 0.95
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: canopyColor,
      roughness: 0.86,
      flatShading: true
    });
    this.wind.applyToMaterial(canopyMat, 0.22);

    const trunkMesh = new THREE.InstancedMesh(trunkGeom, trunkMat, items.length);
    const canopyMesh = new THREE.InstancedMesh(canopyGeom, canopyMat, items.length);
    trunkMesh.castShadow = castShadow;
    trunkMesh.receiveShadow = true;
    canopyMesh.castShadow = castShadow;
    canopyMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      dummy.position.set(t.x, t.y + 2.4 * t.scale, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + canopyOffsetY * t.scale, t.z);
      dummy.updateMatrix();
      canopyMesh.setMatrixAt(i, dummy.matrix);
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    this.group.add(trunkMesh, canopyMesh);
    this.meshes.push(trunkMesh, canopyMesh);
  }

  public update(elapsedSeconds: number): void {
    this.wind.update(elapsedSeconds);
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
    this.group.clear();
  }
}
