import * as THREE from 'three';
import {
  HIGHWAY_LOOPS,
  RAILWAY_PATH,
  WORLD_CONFIG,
  type Vec2
} from '../../config/world.config';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import type { ColliderBox } from '../buildings/ModularKits';

function createRoadTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Rich dark rigid asphalt deck
    ctx.fillStyle = '#262a31';
    ctx.fillRect(0, 0, 512, 512);

    // Rigid concrete shoulder curbs at outer edges
    ctx.fillStyle = '#9aa0a8';
    ctx.fillRect(0, 0, 26, 512);
    ctx.fillRect(486, 0, 26, 512);
    ctx.fillStyle = '#676c74';
    ctx.fillRect(24, 0, 4, 512);
    ctx.fillRect(484, 0, 4, 512);

    // Subtle darkened tire-wear tracks in both lanes
    ctx.fillStyle = 'rgba(16, 19, 24, 0.36)';
    ctx.fillRect(102, 0, 62, 512);
    ctx.fillRect(348, 0, 62, 512);

    // Fine aggregate mineral grit
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(98,104,114,0.24)' : 'rgba(22,25,30,0.26)';
      ctx.fillRect(28 + ((i * 73) % 456), (i * 131) % 512, 2, 2);
    }

    // Crisp white solid edge lines
    ctx.fillStyle = '#e5eaef';
    ctx.fillRect(42, 0, 9, 512);
    ctx.fillRect(461, 0, 9, 512);

    // Double dashed amber center lane markers
    ctx.fillStyle = '#f0be46';
    for (let y = 20; y < 512; y += 128) {
      ctx.fillRect(247, y, 6, 80);
      ctx.fillRect(259, y, 6, 80);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createRailTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c554e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#6e675e' : '#4a433c';
      ctx.fillRect((i * 47) % 256, (i * 89) % 256, 3, 3);
    }
    ctx.fillStyle = '#3d2c1e';
    for (let y = 0; y < 256; y += 24) {
      ctx.fillRect(26, y + 4, 204, 11);
    }
    ctx.fillStyle = '#c0c8d2';
    ctx.fillRect(68, 0, 10, 256);
    ctx.fillRect(178, 0, 10, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * VEYRA V3.8 Hard-Rigid InfrastructureSystem:
 * - High-density road sampling (360/220 segments) with elevated rigid roadbed (+0.38m
 *   above max cross-section terrain) so roads NEVER get buried under terrain slopes.
 * - Strictly upward (+Y) front-face winding so roads never back-face cull.
 * - Thick 2.2m solid concrete embankment skirts + raised curb rails.
 * - Gentle 8-sample smoothstep bridge ramps with non-trapping thin Rapier deck colliders.
 */
interface RoadDeckSegment {
  x0: number;
  z0: number;
  y0: number;
  x1: number;
  z1: number;
  y1: number;
  halfW: number;
}

export class InfrastructureSystem {
  public readonly group: THREE.Group;
  public readonly colliders: ColliderBox[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private disposed = false;
  private readonly roadGrid = new Map<string, RoadDeckSegment[]>();
  private readonly roadCellSize = 64;

  constructor(heightmap: VeyraHeightmap) {
    this.group = new THREE.Group();
    this.group.name = 'infrastructure_group';

    const roadTex = createRoadTexture();
    if (roadTex) this.ownedTextures.push(roadTex);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const railTex = createRailTexture();
    if (railTex) this.ownedTextures.push(railTex);
    const railMat = new THREE.MeshStandardMaterial({
      map: railTex,
      roughness: 0.74,
      metalness: 0.32,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const curbSkirtMat = new THREE.MeshStandardMaterial({
      color: 0x747a82,
      roughness: 0.88,
      metalness: 0.08
    });

    const bridgePillarMat = new THREE.MeshStandardMaterial({
      color: 0x7c828a,
      roughness: 0.86,
      metalness: 0.1
    });

    const bridgeRailMat = new THREE.MeshStandardMaterial({
      color: 0x3e4958,
      roughness: 0.42,
      metalness: 0.72
    });

    this.ownedMaterials.push(roadMat, railMat, curbSkirtMat, bridgePillarMat, bridgeRailMat);

    // High-density rigid highways so slopes never clip through asphalt
    HIGHWAY_LOOPS.forEach((loop, idx) => {
      const ribbon = this.buildConformingRibbon(
        loop,
        idx === 0 ? 12.2 : 9.6,
        idx === 0 ? 360 : 220,
        heightmap,
        roadMat,
        curbSkirtMat,
        bridgePillarMat,
        bridgeRailMat,
        true
      );
      ribbon.name = `highway_${idx}`;
      this.group.add(ribbon);
    });

    const railRibbon = this.buildConformingRibbon(
      RAILWAY_PATH,
      7.4,
      240,
      heightmap,
      railMat,
      curbSkirtMat,
      bridgePillarMat,
      bridgeRailMat,
      false
    );
    railRibbon.name = 'veyra_railway';
    this.group.add(railRibbon);

    this.addTunnelPortal(-1410, -1625, 0.55, heightmap, bridgePillarMat);
    this.addTunnelPortal(-960, -1255, 0.72, heightmap, bridgePillarMat);
  }

  private buildConformingRibbon(
    points: Vec2[],
    width: number,
    samples: number,
    heightmap: VeyraHeightmap,
    mat: THREE.Material,
    skirtMat: THREE.Material,
    pillarMat: THREE.Material,
    railMat: THREE.Material,
    isRoad: boolean
  ): THREE.Group {
    const subGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p.x, 0, p.z))
    );

    const halfW = width * 0.5;

    interface SampleNode {
      x: number;
      z: number;
      perpX: number;
      perpZ: number;
      groundH: number;
      maxCrossH: number;
      rawBridge: boolean;
      bridgeBlend: number;
      deckY: number;
      dist: number;
    }

    const nodes: SampleNode[] = [];
    let totalDist = 0;
    let prevPt = curve.getPoint(0);

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      const perpX = -tan.z;
      const perpZ = tan.x;

      if (i > 0) {
        totalDist += Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z);
        prevPt = pt;
      }

      const groundH = heightmap.getHeight(pt.x, pt.z);
      const lh = heightmap.getHeight(pt.x - perpX * halfW, pt.z - perpZ * halfW);
      const rh = heightmap.getHeight(pt.x + perpX * halfW, pt.z + perpZ * halfW);
      const maxCrossH = Math.max(groundH, lh, rh);

      const river = heightmap.getRiverInfo(pt.x, pt.z);
      const rawBridge =
        river.dist < river.halfWidth * 1.18 || groundH < WORLD_CONFIG.seaLevel + 1.1;

      nodes.push({
        x: pt.x,
        z: pt.z,
        perpX,
        perpZ,
        groundH,
        maxCrossH,
        rawBridge,
        bridgeBlend: rawBridge ? 1 : 0,
        deckY: maxCrossH + 0.36,
        dist: totalDist
      });
    }

    // Smooth 8-sample bridge approach ramps so slopes remain gentle and 100% walkable
    const rampSamples = 8;
    for (let i = 0; i <= samples; i++) {
      if (nodes[i].rawBridge) {
        nodes[i].bridgeBlend = 1;
        continue;
      }
      let minSteps = rampSamples + 1;
      for (let k = 1; k <= rampSamples; k++) {
        if (i - k >= 0 && nodes[i - k].rawBridge) minSteps = Math.min(minSteps, k);
        if (i + k <= samples && nodes[i + k].rawBridge) minSteps = Math.min(minSteps, k);
      }
      if (minSteps <= rampSamples) {
        const u = 1 - minSteps / (rampSamples + 1);
        nodes[i].bridgeBlend = u * u * (3 - 2 * u);
      }
    }

    // Final rigid deck elevation (always above maxCrossH + 0.36m so terrain NEVER buries the road!)
    for (let i = 0; i <= samples; i++) {
      const n = nodes[i];
      const roadY = n.maxCrossH + 0.36;
      const targetBridgeY = Math.max(n.groundH + 3.4, WORLD_CONFIG.seaLevel + 4.8);
      n.deckY = roadY + Math.max(0, targetBridgeY - roadY) * n.bridgeBlend;
    }

    // V5.0 Hard Solid Road Surface Spatial Index: prevents player from EVER sinking under any road or bridge
    for (let i = 0; i < samples; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const seg: RoadDeckSegment = {
        x0: a.x,
        z0: a.z,
        y0: a.deckY,
        x1: b.x,
        z1: b.z,
        y1: b.deckY,
        halfW: halfW + 0.55
      };
      const minCx = Math.floor((Math.min(a.x, b.x) - seg.halfW) / this.roadCellSize);
      const maxCx = Math.floor((Math.max(a.x, b.x) + seg.halfW) / this.roadCellSize);
      const minCz = Math.floor((Math.min(a.z, b.z) - seg.halfW) / this.roadCellSize);
      const maxCz = Math.floor((Math.max(a.z, b.z) + seg.halfW) / this.roadCellSize);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = `${cx},${cz}`;
          let list = this.roadGrid.get(key);
          if (!list) {
            list = [];
            this.roadGrid.set(key, list);
          }
          list.push(seg);
        }
      }
    }

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const n = nodes[i];
      const lx = n.x - n.perpX * halfW;
      const lz = n.z - n.perpZ * halfW;
      const rx = n.x + n.perpX * halfW;
      const rz = n.z + n.perpZ * halfW;

      // Rigid flat cross-section at deckY so road is crisp, level, and never buried by hillsides
      const y = n.deckY;
      positions.push(lx, y, lz);
      positions.push(rx, y, rz);
      const vCoord = n.dist / (isRoad ? 14 : 6);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < samples) {
        const base = i * 2;
        // Verified CCW upward (+Y) winding
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }

      // Deep rigid concrete embankment skirts (2.2m deep) anchoring road firmly into terrain
      const skirtDepth = 2.2;
      skirtPos.push(lx, y + 0.06, lz, lx, y - skirtDepth, lz);
      skirtPos.push(rx, y + 0.06, rz, rx, y - skirtDepth, rz);
      if (i < samples) {
        const sb = i * 4;
        skirtIdx.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5);
        skirtIdx.push(sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6);
      }

      // Thin, non-trapping walkable deck colliders ONLY where road is elevated above terrain
      if (n.deckY > n.groundH + 0.55) {
        this.colliders.push({
          cx: n.x,
          cy: n.deckY - 0.25,
          cz: n.z,
          hx: halfW,
          hy: 0.25,
          hz: halfW
        });
      }

      if (n.rawBridge && i % 4 === 0) {
        const pierH = Math.max(5.5, n.deckY - n.groundH + 3.0);
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, pierH, 2.2),
          pillarMat
        );
        pier.position.set(n.x, n.deckY - pierH * 0.5 - 0.4, n.z);
        pier.castShadow = true;
        pier.receiveShadow = true;
        subGroup.add(pier);

        const railPostL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), railMat);
        railPostL.position.set(lx, n.deckY + 0.58, lz);
        subGroup.add(railPostL);

        const railPostR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), railMat);
        railPostR.position.set(rx, n.deckY + 0.58, rz);
        subGroup.add(railPostR);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = isRoad ? 'road_surface' : 'rail_surface';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    subGroup.add(mesh);

    const skirtGeom = new THREE.BufferGeometry();
    skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeom.setIndex(skirtIdx);
    skirtGeom.computeVertexNormals();
    const skirtMesh = new THREE.Mesh(skirtGeom, skirtMat);
    skirtMesh.name = isRoad ? 'road_curb_skirt' : 'rail_ballast_skirt';
    skirtMesh.receiveShadow = true;
    subGroup.add(skirtMesh);

    return subGroup;
  }

  private addTunnelPortal(
    x: number,
    z: number,
    rotY: number,
    heightmap: VeyraHeightmap,
    mat: THREE.Material
  ): void {
    const y = heightmap.getHeight(x, z);
    const portal = new THREE.Group();
    portal.position.set(x, y, z);
    portal.rotation.y = rotY;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 9, 6), mat);
    leftWall.position.set(-7.5, 4.5, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    portal.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(2.5, 9, 6), mat);
    rightWall.position.set(7.5, 4.5, 0);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    portal.add(rightWall);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(17.5, 3, 6.2), mat);
    lintel.position.set(0, 9.5, 0);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    portal.add(lintel);

    this.group.add(portal);
  }

  /**
   * Exact O(1) lookup of the hard road/bridge/railway deck surface elevation at (x, z).
   * Returns null when (x, z) is off-road; otherwise returns the solid top deck Y.
   */
  public readonly sampleRoadSurfaceHeight = (x: number, z: number): number | null => {
    const cx = Math.floor(x / this.roadCellSize);
    const cz = Math.floor(z / this.roadCellSize);
    const list = this.roadGrid.get(`${cx},${cz}`);
    if (!list || list.length === 0) return null;

    let bestY: number | null = null;
    for (let i = 0; i < list.length; i++) {
      const seg = list[i];
      const dx = seg.x1 - seg.x0;
      const dz = seg.z1 - seg.z0;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-4) continue;
      const t = Math.max(0, Math.min(1, ((x - seg.x0) * dx + (z - seg.z0) * dz) / lenSq));
      const px = seg.x0 + dx * t;
      const pz = seg.z0 + dz * t;
      const distSq = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (distSq <= seg.halfW * seg.halfW) {
        const y = seg.y0 + (seg.y1 - seg.y0) * t;
        if (bestY === null || y > bestY) {
          bestY = y;
        }
      }
    }
    return bestY;
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
    this.group.clear();
    this.colliders.length = 0;
  }
}
