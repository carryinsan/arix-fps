import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { WORLD_CONFIG } from '../config/world.config';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { TerrainChunk } from '../world/terrain/TerrainChunk';
import { POI_DATA } from '../world/locations/poi.data';

describe('VEYRA V2.7 Terrain, Matching-LOD & Mixed-LOD Chunk Seam Verification', () => {
  const heightmap = new VeyraHeightmap(202607);

  it('enforces exact 5000m x 5000m world and 16x16 (312.5m) chunk dimensions', () => {
    expect(WORLD_CONFIG.sizeMeters).toBe(5000);
    expect(WORLD_CONFIG.chunksPerAxis).toBe(16);
    expect(WORLD_CONFIG.chunkSizeMeters).toBe(312.5);
  });

  it('produces ocean around outer perimeter and realistic elevations across all 5 regions', () => {
    expect(heightmap.getHeight(-2490, -2490)).toBeLessThan(0);
    expect(heightmap.getHeight(2490, 2490)).toBeLessThan(0);

    const peakH = heightmap.getHeight(-1800, -1850);
    expect(peakH).toBeGreaterThan(450);
    expect(peakH).toBeLessThanOrEqual(WORLD_CONFIG.maxElevation);

    const meridianH = heightmap.getHeight(-350, -200);
    expect(meridianH).toBeGreaterThanOrEqual(60);
    expect(meridianH).toBeLessThanOrEqual(140);

    const suncoastH = heightmap.getHeight(1950, 1100);
    expect(suncoastH).toBeGreaterThanOrEqual(0);
    expect(suncoastH).toBeLessThanOrEqual(50);
  });

  it('verifies matching LOD-0 adjacent TerrainChunk BufferGeometry edge vertices & normals match with zero seams', () => {
    const mat = new THREE.MeshStandardMaterial();
    const westChunk = new TerrainChunk(7, 8, 0, heightmap, mat);
    const eastChunk = new TerrainChunk(8, 8, 0, heightmap, mat);

    const segs = 48;
    const row = segs + 1;

    const wPos = westChunk.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const ePos = eastChunk.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const wNor = westChunk.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    const eNor = eastChunk.mesh.geometry.attributes.normal as THREE.BufferAttribute;

    for (let iz = 0; iz <= segs; iz++) {
      const westEastEdgeIdx = iz * row + segs;
      const eastWestEdgeIdx = iz * row + 0;

      expect(Math.abs(wPos.getX(westEastEdgeIdx) - ePos.getX(eastWestEdgeIdx))).toBeLessThan(1e-4);
      expect(Math.abs(wPos.getY(westEastEdgeIdx) - ePos.getY(eastWestEdgeIdx))).toBeLessThan(1e-4);
      expect(Math.abs(wPos.getZ(westEastEdgeIdx) - ePos.getZ(eastWestEdgeIdx))).toBeLessThan(1e-4);

      expect(Math.abs(wNor.getX(westEastEdgeIdx) - eNor.getX(eastWestEdgeIdx))).toBeLessThan(1e-4);
      expect(Math.abs(wNor.getY(westEastEdgeIdx) - eNor.getY(eastWestEdgeIdx))).toBeLessThan(1e-4);
      expect(Math.abs(wNor.getZ(westEastEdgeIdx) - eNor.getZ(eastWestEdgeIdx))).toBeLessThan(1e-4);
    }

    westChunk.dispose();
    eastChunk.dispose();
    mat.dispose();
  });

  it('verifies mixed-LOD transitions (LOD-0 to LOD-1 and LOD-1 to LOD-2) align shared vertices and stay within 12m skirt coverage', () => {
    const mat = new THREE.MeshStandardMaterial();
    const SKIRT_DROP = 12.0;

    const pairs: Array<{ fineLod: 0 | 1; coarseLod: 1 | 2; fineSegs: number; coarseSegs: number }> = [
      { fineLod: 0, coarseLod: 1, fineSegs: 48, coarseSegs: 24 },
      { fineLod: 1, coarseLod: 2, fineSegs: 24, coarseSegs: 12 }
    ];

    for (const { fineLod, coarseLod, fineSegs, coarseSegs } of pairs) {
      const fineChunk = new TerrainChunk(7, 8, fineLod, heightmap, mat);
      const coarseChunk = new TerrainChunk(8, 8, coarseLod, heightmap, mat);

      const fineRow = fineSegs + 1;
      const coarseRow = coarseSegs + 1;
      const fPos = fineChunk.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const cPos = coarseChunk.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const fNor = fineChunk.mesh.geometry.attributes.normal as THREE.BufferAttribute;
      const cNor = coarseChunk.mesh.geometry.attributes.normal as THREE.BufferAttribute;

      // 1. Every shared coarse boundary vertex (izFine = izCoarse * 2) must match exactly
      for (let izc = 0; izc <= coarseSegs; izc++) {
        const izf = izc * 2;
        const fineIdx = izf * fineRow + fineSegs;
        const coarseIdx = izc * coarseRow + 0;

        expect(Math.abs(fPos.getX(fineIdx) - cPos.getX(coarseIdx))).toBeLessThan(1e-4);
        expect(Math.abs(fPos.getY(fineIdx) - cPos.getY(coarseIdx))).toBeLessThan(1e-4);
        expect(Math.abs(fPos.getZ(fineIdx) - cPos.getZ(coarseIdx))).toBeLessThan(1e-4);
        expect(Math.abs(fNor.getY(fineIdx) - cNor.getY(coarseIdx))).toBeLessThan(1e-4);
      }

      // 2. Every midpoint T-junction vertex on the fine edge must stay well inside SKIRT_DROP
      for (let izc = 0; izc < coarseSegs; izc++) {
        const midFineIdx = (izc * 2 + 1) * fineRow + fineSegs;
        const c0Idx = izc * coarseRow + 0;
        const c1Idx = (izc + 1) * coarseRow + 0;
        const coarseInterpY = (cPos.getY(c0Idx) + cPos.getY(c1Idx)) * 0.5;
        const fineY = fPos.getY(midFineIdx);
        expect(Math.abs(fineY - coarseInterpY)).toBeLessThan(SKIRT_DROP);
      }

      // 3. Confirm both chunks include perimeter skirt vertices beyond the main grid
      expect(fPos.count).toBe(fineRow * fineRow + fineRow * 4);
      expect(cPos.count).toBe(coarseRow * coarseRow + coarseRow * 4);

      fineChunk.dispose();
      coarseChunk.dispose();
    }

    mat.dispose();
  });

  it('places all 20 approved POIs on solid dry terrain above sea level', () => {
    for (const poi of POI_DATA) {
      const h = heightmap.getHeight(poi.x, poi.z);
      expect(h, `${poi.name} elevation should be above sea level`).toBeGreaterThan(1.0);
    }
  });
});
