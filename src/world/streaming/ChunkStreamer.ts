import * as THREE from 'three';
import {
  WORLD_CONFIG,
  type QualitySettings
} from '../../config/world.config';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import { TerrainChunk, type ChunkLOD } from '../terrain/TerrainChunk';
import { computeTerrainVertexColor, createTerrainMaterial } from '../terrain/TerrainMaterial';
import { SeededNoise } from '../terrain/Noise';
import type { AssetManager } from '../../assets/AssetManager';

export interface ChunkLifecycleCallbacks {
  onChunkLoaded?: (cx: number, cz: number) => void;
  onChunkUnloaded?: (cx: number, cz: number) => void;
}

/**
 * Manages the 16 x 16 modular terrain chunk grid (256 chunks @ 312.5m each),
 * streaming nearby chunks around the camera, adjusting LODs by distance,
 * and maintaining a distant low-poly full-island horizon shell.
 */
export class ChunkStreamer {
  public readonly group: THREE.Group;
  private readonly chunks = new Map<string, TerrainChunk>();
  private readonly heightmap: VeyraHeightmap;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly overviewMesh: THREE.Mesh;
  private readonly callbacks: ChunkLifecycleCallbacks;
  private quality: QualitySettings;
  private lastCamChunkX = Number.NaN;
  private lastCamChunkZ = Number.NaN;

  constructor(
    heightmap: VeyraHeightmap,
    quality: QualitySettings,
    callbacks: ChunkLifecycleCallbacks = {},
    assets?: AssetManager
  ) {
    this.heightmap = heightmap;
    this.quality = quality;
    this.callbacks = callbacks;
    this.group = new THREE.Group();
    this.group.name = 'terrain_streamer_group';
    this.material = createTerrainMaterial(assets);

    this.overviewMesh = this.buildOverviewIslandMesh();
    this.group.add(this.overviewMesh);
  }

  private buildOverviewIslandMesh(): THREE.Mesh {
    const segs = 128;
    const size = WORLD_CONFIG.sizeMeters;
    const half = WORLD_CONFIG.halfSizeMeters;
    const step = size / segs;
    const vertsPerRow = segs + 1;
    const count = vertsPerRow * vertsPerRow;

    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const noise = new SeededNoise(4109);
    const rgb: [number, number, number] = [0, 0, 0];

    let idx = 0;
    for (let iz = 0; iz <= segs; iz++) {
      const wz = -half + iz * step;
      for (let ix = 0; ix <= segs; ix++) {
        const wx = -half + ix * step;
        const h = this.heightmap.getHeight(wx, wz);
        const n = this.heightmap.getNormal(wx, wz, 6.0);
        const w = this.heightmap.getRegionWeights(wx, wz);
        const river = this.heightmap.getRiverInfo(wx, wz);
        computeTerrainVertexColor(
          h,
          1 - n.y,
          w,
          river.dist,
          noise.noise2D(wx * 0.012, wz * 0.012),
          rgb
        );

        const p3 = idx * 3;
        positions[p3] = wx;
        positions[p3 + 1] = h - 3.2;
        positions[p3 + 2] = wz;

        normals[p3] = n.x;
        normals[p3 + 1] = n.y;
        normals[p3 + 2] = n.z;

        colors[p3] = rgb[0];
        colors[p3 + 1] = rgb[1];
        colors[p3 + 2] = rgb[2];
        idx++;
      }
    }

    const indices: number[] = [];
    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * vertsPerRow + ix;
        const b = a + 1;
        const c = a + vertsPerRow;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = 'island_horizon_shell';
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    return mesh;
  }

  public setQuality(quality: QualitySettings): void {
    this.quality = quality;
    this.lastCamChunkX = Number.NaN;
    this.lastCamChunkZ = Number.NaN;
  }

  public worldToChunkCoord(wx: number, wz: number): { cx: number; cz: number } {
    const chunkSize = WORLD_CONFIG.chunkSizeMeters;
    const maxIdx = WORLD_CONFIG.chunksPerAxis - 1;
    const cx = Math.max(
      0,
      Math.min(maxIdx, Math.floor((wx + WORLD_CONFIG.halfSizeMeters) / chunkSize))
    );
    const cz = Math.max(
      0,
      Math.min(maxIdx, Math.floor((wz + WORLD_CONFIG.halfSizeMeters) / chunkSize))
    );
    return { cx, cz };
  }

  public update(camX: number, camZ: number, forceImmediate = false): void {
    const { cx: camCX, cz: camCZ } = this.worldToChunkCoord(camX, camZ);
    const radius = this.quality.viewDistanceChunks;
    const maxAxis = WORLD_CONFIG.chunksPerAxis;

    const needed = new Set<string>();
    const toBuild: { cx: number; cz: number; dist: number; lod: ChunkLOD }[] = [];

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const cx = camCX + dx;
        const cz = camCZ + dz;
        if (cx < 0 || cz < 0 || cx >= maxAxis || cz >= maxAxis) continue;
        if (Math.hypot(dx, dz) > radius + 0.5) continue;

        const key = `${cx},${cz}`;
        needed.add(key);

        const chunkCenterX =
          -WORLD_CONFIG.halfSizeMeters + (cx + 0.5) * WORLD_CONFIG.chunkSizeMeters;
        const chunkCenterZ =
          -WORLD_CONFIG.halfSizeMeters + (cz + 0.5) * WORLD_CONFIG.chunkSizeMeters;
        const dist = Math.hypot(chunkCenterX - camX, chunkCenterZ - camZ);

        const lod: ChunkLOD =
          dist <= this.quality.lodHighRadius
            ? 0
            : dist <= this.quality.lodMediumRadius
              ? 1
              : 2;

        const existing = this.chunks.get(key);
        if (existing) {
          if (existing.lod !== lod) {
            existing.setLOD(lod);
          }
        } else {
          toBuild.push({ cx, cz, dist, lod });
        }
      }
    }

    if (camCX !== this.lastCamChunkX || camCZ !== this.lastCamChunkZ || forceImmediate) {
      for (const [key, chunk] of this.chunks.entries()) {
        if (!needed.has(key)) {
          this.group.remove(chunk.mesh);
          chunk.dispose();
          this.chunks.delete(key);
          this.callbacks.onChunkUnloaded?.(chunk.cx, chunk.cz);
        }
      }
      this.lastCamChunkX = camCX;
      this.lastCamChunkZ = camCZ;
    }

    toBuild.sort((a, b) => a.dist - b.dist);
    const budget = forceImmediate ? toBuild.length : 4;
    for (let i = 0; i < Math.min(budget, toBuild.length); i++) {
      const item = toBuild[i];
      const chunk = new TerrainChunk(
        item.cx,
        item.cz,
        item.lod,
        this.heightmap,
        this.material
      );
      this.chunks.set(chunk.key, chunk);
      this.group.add(chunk.mesh);
      this.callbacks.onChunkLoaded?.(item.cx, item.cz);
    }
  }

  public getLoadedChunkCount(): number {
    return this.chunks.size;
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.mesh);
      chunk.dispose();
    }
    this.chunks.clear();
    this.overviewMesh.geometry.dispose();
    (this.overviewMesh.material as THREE.Material).dispose();
    this.material.dispose();
  }
}
