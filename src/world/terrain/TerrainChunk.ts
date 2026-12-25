import * as THREE from 'three';
import { WORLD_CONFIG } from '../../config/world.config';
import type { VeyraHeightmap } from './Heightmap';
import { computeTerrainVertexColor } from './TerrainMaterial';
import { SeededNoise } from './Noise';

export type ChunkLOD = 0 | 1 | 2; // 0 = High, 1 = Medium, 2 = Low

const LOD_SEGMENTS: Record<ChunkLOD, number> = {
  0: 48,
  1: 24,
  2: 12
};

const SKIRT_DROP = 12.0; // Metres of vertical edge skirt to guarantee zero visible cracks between LODs

/**
 * Builds a single 312.5m x 312.5m terrain chunk geometry with:
 * - Analytical world-space normals (zero lighting seams between chunks)
 * - Biome-blended vertex colors
 * - Perimeter edge skirts (zero geometric cracks across LOD transitions)
 */
export class TerrainChunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly key: string;
  public readonly worldMinX: number;
  public readonly worldMinZ: number;
  public readonly centerX: number;
  public readonly centerZ: number;
  public lod: ChunkLOD;
  public mesh: THREE.Mesh;

  private readonly heightmap: VeyraHeightmap;
  private readonly material: THREE.Material;
  private readonly detailNoise: SeededNoise;

  constructor(
    cx: number,
    cz: number,
    lod: ChunkLOD,
    heightmap: VeyraHeightmap,
    material: THREE.Material
  ) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;
    this.lod = lod;
    this.heightmap = heightmap;
    this.material = material;
    this.detailNoise = new SeededNoise(4109);

    const chunkSize = WORLD_CONFIG.chunkSizeMeters;
    this.worldMinX = -WORLD_CONFIG.halfSizeMeters + cx * chunkSize;
    this.worldMinZ = -WORLD_CONFIG.halfSizeMeters + cz * chunkSize;
    this.centerX = this.worldMinX + chunkSize * 0.5;
    this.centerZ = this.worldMinZ + chunkSize * 0.5;

    const geom = this.buildGeometry(lod);
    this.mesh = new THREE.Mesh(geom, this.material);
    this.mesh.name = `terrain_chunk_${cx}_${cz}`;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = lod === 0;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.updateMatrix();
  }

  public setLOD(newLod: ChunkLOD): void {
    if (newLod === this.lod) return;
    this.lod = newLod;
    const oldGeom = this.mesh.geometry;
    this.mesh.geometry = this.buildGeometry(newLod);
    this.mesh.castShadow = newLod === 0;
    oldGeom.dispose();
  }

  private buildGeometry(lod: ChunkLOD): THREE.BufferGeometry {
    const segs = LOD_SEGMENTS[lod];
    const vertsPerRow = segs + 1;
    const gridVertCount = vertsPerRow * vertsPerRow;
    // 4 edge skirts, each with vertsPerRow extra bottom vertices
    const skirtVertCount = vertsPerRow * 4;
    const totalVerts = gridVertCount + skirtVertCount;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);

    const chunkSize = WORLD_CONFIG.chunkSizeMeters;
    const step = chunkSize / segs;
    const rgb: [number, number, number] = [0, 0, 0];

    // 1. Populate main heightfield grid vertices
    let vIdx = 0;
    for (let iz = 0; iz <= segs; iz++) {
      const wz = this.worldMinZ + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const wx = this.worldMinX + ix * step;
        const h = this.heightmap.getHeight(wx, wz);
        const n = this.heightmap.getNormal(wx, wz, 2.0);
        const w = this.heightmap.getRegionWeights(wx, wz);
        const river = this.heightmap.getRiverInfo(wx, wz);
        const dNoise = this.detailNoise.noise2D(wx * 0.015, wz * 0.015);

        computeTerrainVertexColor(h, 1 - n.y, w, river.dist, dNoise, rgb);

        const p3 = vIdx * 3;
        positions[p3] = wx;
        positions[p3 + 1] = h;
        positions[p3 + 2] = wz;

        normals[p3] = n.x;
        normals[p3 + 1] = n.y;
        normals[p3 + 2] = n.z;

        colors[p3] = rgb[0];
        colors[p3 + 1] = rgb[1];
        colors[p3 + 2] = rgb[2];

        const p2 = vIdx * 2;
        uvs[p2] = ix / segs;
        uvs[p2 + 1] = iz / segs;

        vIdx++;
      }
    }

    // 2. Build main grid triangle indices
    const indices: number[] = [];
    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * vertsPerRow + ix;
        const b = a + 1;
        const c = a + vertsPerRow;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    // 3. Helper to append skirt along a border sequence of top grid vertex indices
    const addSkirt = (topIndices: number[], flipWinding: boolean) => {
      const baseSkirtIdx = vIdx;
      for (let i = 0; i < topIndices.length; i++) {
        const src = topIndices[i];
        const s3 = src * 3;
        const d3 = vIdx * 3;
        positions[d3] = positions[s3];
        positions[d3 + 1] = positions[s3 + 1] - SKIRT_DROP;
        positions[d3 + 2] = positions[s3 + 2];

        normals[d3] = normals[s3];
        normals[d3 + 1] = normals[s3 + 1];
        normals[d3 + 2] = normals[s3 + 2];

        colors[d3] = colors[s3] * 0.88;
        colors[d3 + 1] = colors[s3 + 1] * 0.88;
        colors[d3 + 2] = colors[s3 + 2] * 0.88;

        uvs[vIdx * 2] = uvs[src * 2];
        uvs[vIdx * 2 + 1] = uvs[src * 2 + 1];
        vIdx++;
      }
      for (let i = 0; i < topIndices.length - 1; i++) {
        const t0 = topIndices[i];
        const t1 = topIndices[i + 1];
        const b0 = baseSkirtIdx + i;
        const b1 = baseSkirtIdx + i + 1;
        if (flipWinding) {
          indices.push(t0, t1, b0);
          indices.push(t1, b1, b0);
        } else {
          indices.push(t0, b0, t1);
          indices.push(t1, b0, b1);
        }
      }
    };

    const northEdge: number[] = [];
    const southEdge: number[] = [];
    const westEdge: number[] = [];
    const eastEdge: number[] = [];
    for (let i = 0; i <= segs; i++) {
      northEdge.push(i);
      southEdge.push(segs * vertsPerRow + i);
      westEdge.push(i * vertsPerRow);
      eastEdge.push(i * vertsPerRow + segs);
    }

    addSkirt(northEdge, false);
    addSkirt(southEdge, true);
    addSkirt(westEdge, true);
    addSkirt(eastEdge, false);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeBoundingSphere();
    return geom;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
  }
}
