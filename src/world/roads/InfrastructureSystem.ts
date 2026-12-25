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
    // Base asphalt deck
    ctx.fillStyle = '#2a2e35';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concrete shoulder curbs at outer edges
    ctx.fillStyle = '#8b9096';
    ctx.fillRect(0, 0, 22, 512);
    ctx.fillRect(490, 0, 22, 512);
    ctx.fillStyle = '#6f747a';
    ctx.fillRect(20, 0, 4, 512);
    ctx.fillRect(488, 0, 4, 512);

    // Subtle darkened tire wear paths in each lane
    ctx.fillStyle = 'rgba(20, 23, 28, 0.32)';
    ctx.fillRect(105, 0, 58, 512);
    ctx.fillRect(349, 0, 58, 512);

    // Fine aggregate mineral speckle
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(92,98,108,0.22)' : 'rgba(26,29,34,0.24)';
      ctx.fillRect(24 + ((i * 73) % 464), (i * 131) % 512, 2, 2);
    }

    // Crisp white outer lane lines
    ctx.fillStyle = '#dfe4ea';
    ctx.fillRect(38, 0, 8, 512);
    ctx.fillRect(466, 0, 8, 512);

    // Double dashed amber center line
    ctx.fillStyle = '#e8b948';
    for (let y = 20; y < 512; y += 128) {
      ctx.fillRect(248, y, 6, 78);
      ctx.fillRect(258, y, 6, 78);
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
    // Crushed granite ballast
    ctx.fillStyle = '#5c554e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#6e675e' : '#4a433c';
      ctx.fillRect((i * 47) % 256, (i * 89) % 256, 3, 3);
    }
    // Weathered timber sleepers
    ctx.fillStyle = '#3d2c1e';
    for (let y = 0; y < 256; y += 24) {
      ctx.fillRect(26, y + 4, 204, 11);
    }
    // Twin brushed steel rails + tie plates
    ctx.fillStyle = '#b9c2cc';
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
 * VEYRA V3.7 InfrastructureSystem:
 * Builds solid 3D-extruded terrain-conforming highways with curbs, side skirts,
 * smooth walkable river bridge ramps, continuous Rapier bridge deck colliders,
 * guardrails, railway tracks, and mountain tunnel portals.
 *
 * V3.7 Fix: Corrects ribbon triangle winding to strictly upward (+Y) normals so
 * roads never back-face cull or turn transparent from above, and adds smooth
 * walkable bridge ramps with continuous collision decks.
 */
export class InfrastructureSystem {
  public readonly group: THREE.Group;
  public readonly colliders: ColliderBox[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private disposed = false;

  constructor(heightmap: VeyraHeightmap) {
    this.group = new THREE.Group();
    this.group.name = 'infrastructure_group';

    const roadTex = createRoadTexture();
    if (roadTex) this.ownedTextures.push(roadTex);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.82,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const railTex = createRailTexture();
    if (railTex) this.ownedTextures.push(railTex);
    const railMat = new THREE.MeshStandardMaterial({
      map: railTex,
      roughness: 0.76,
      metalness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const curbSkirtMat = new THREE.MeshStandardMaterial({
      color: 0x6e737a,
      roughness: 0.9,
      metalness: 0.08
    });

    const bridgePillarMat = new THREE.MeshStandardMaterial({
      color: 0x7c828a,
      roughness: 0.86,
      metalness: 0.1
    });

    const bridgeRailMat = new THREE.MeshStandardMaterial({
      color: 0x424d5c,
      roughness: 0.45,
      metalness: 0.68
    });

    this.ownedMaterials.push(roadMat, railMat, curbSkirtMat, bridgePillarMat, bridgeRailMat);

    // Build all highway loops & arterials
    HIGHWAY_LOOPS.forEach((loop, idx) => {
      const ribbon = this.buildConformingRibbon(
        loop,
        idx === 0 ? 12.0 : 9.4,
        idx === 0 ? 280 : 160,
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

    // Build railway line
    const railRibbon = this.buildConformingRibbon(
      RAILWAY_PATH,
      7.4,
      210,
      heightmap,
      railMat,
      curbSkirtMat,
      bridgePillarMat,
      bridgeRailMat,
      false
    );
    railRibbon.name = 'veyra_railway';
    this.group.add(railRibbon);

    // Mountain tunnel portals where highway approaches Frostpeak pass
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

    // Pass 1: Sample curve points and detect raw bridge spans
    interface SampleNode {
      x: number;
      z: number;
      perpX: number;
      perpZ: number;
      groundH: number;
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
      // Right-hand perpendicular in XZ plane so (L -> R) cross forward (+tan) = +Y!
      const perpX = -tan.z;
      const perpZ = tan.x;

      if (i > 0) {
        totalDist += Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z);
        prevPt = pt;
      }

      const groundH = heightmap.getHeight(pt.x, pt.z);
      const river = heightmap.getRiverInfo(pt.x, pt.z);
      const rawBridge =
        river.dist < river.halfWidth * 1.2 || groundH < WORLD_CONFIG.seaLevel + 1.2;

      nodes.push({
        x: pt.x,
        z: pt.z,
        perpX,
        perpZ,
        groundH,
        rawBridge,
        bridgeBlend: rawBridge ? 1 : 0,
        deckY: groundH + 0.14,
        dist: totalDist
      });
    }

    // Pass 2: Smooth bridge approach ramps over 6 samples so players can walk smoothly up/down bridges
    const rampSamples = 6;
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
        nodes[i].bridgeBlend = u * u * (3 - 2 * u); // Smoothstep ramp
      }
    }

    // Compute final smoothed deck elevation for each sample
    for (let i = 0; i <= samples; i++) {
      const n = nodes[i];
      const targetBridgeY = Math.max(n.groundH + 4.2, WORLD_CONFIG.seaLevel + 5.8);
      const roadY = n.groundH + 0.14;
      n.deckY = roadY + (targetBridgeY - roadY) * n.bridgeBlend;
    }

    // Pass 3: Build top road surface with strictly UPWARD (+Y) front-face winding
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    // Side foundation skirts (left & right vertical curbs sinking into terrain so road never floats)
    const skirtPos: number[] = [];
    const skirtIdx: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const n = nodes[i];
      const lx = n.x - n.perpX * halfW;
      const lz = n.z - n.perpZ * halfW;
      const rx = n.x + n.perpX * halfW;
      const rz = n.z + n.perpZ * halfW;

      const isElevated = n.bridgeBlend > 0.05;
      const leftY = isElevated
        ? n.deckY
        : Math.max(n.deckY, heightmap.getHeight(lx, lz) + 0.14);
      const rightY = isElevated
        ? n.deckY
        : Math.max(n.deckY, heightmap.getHeight(rx, rz) + 0.14);

      positions.push(lx, leftY, lz);
      positions.push(rx, rightY, rz);
      const vCoord = n.dist / (isRoad ? 14 : 6);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < samples) {
        const base = i * 2;
        // Verified CCW upward (+Y) winding: (L_i, R_i, L_next) & (R_i, R_next, L_next)
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }

      // Solid curb skirts extending 1.4m down from each edge
      const skirtDepth = isElevated ? 1.1 : 1.4;
      skirtPos.push(lx, leftY, lz, lx, leftY - skirtDepth, lz);
      skirtPos.push(rx, rightY, rz, rx, rightY - skirtDepth, rz);
      if (i < samples) {
        const sb = i * 4;
        // Left outer skirt
        skirtIdx.push(sb, sb + 4, sb + 1, sb + 1, sb + 4, sb + 5);
        // Right outer skirt
        skirtIdx.push(sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6);
      }

      // Continuous walkable bridge deck colliders + guardrails on elevated spans & ramps
      if (isElevated) {
        const segLen = i < samples ? Math.max(2.5, nodes[i + 1].dist - n.dist) : 4.0;
        this.colliders.push({
          cx: n.x,
          cy: n.deckY - 0.45,
          cz: n.z,
          hx: Math.max(halfW + 0.8, segLen * 0.65),
          hy: 0.45,
          hz: Math.max(halfW + 0.8, segLen * 0.65)
        });
      }

      // Bridge piers and guardrail posts
      if (n.rawBridge && i % 3 === 0) {
        const pierH = Math.max(6, n.deckY - n.groundH + 3.5);
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, pierH, 2.2),
          pillarMat
        );
        pier.position.set(n.x, n.deckY - pierH * 0.5 - 0.5, n.z);
        pier.castShadow = true;
        pier.receiveShadow = true;
        subGroup.add(pier);

        const railPostL = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 1.25, 0.35),
          railMat
        );
        railPostL.position.set(lx, n.deckY + 0.62, lz);
        subGroup.add(railPostL);

        const railPostR = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 1.25, 0.35),
          railMat
        );
        railPostR.position.set(rx, n.deckY + 0.62, rz);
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
