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
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, 128, 256);
    // Subtle asphalt speckle
    ctx.fillStyle = '#363b44';
    for (let i = 0; i < 400; i++) {
      ctx.fillRect((i * 37) % 128, (i * 53) % 256, 2, 2);
    }
    // White edge lines
    ctx.fillStyle = '#d4d8de';
    ctx.fillRect(8, 0, 4, 256);
    ctx.fillRect(116, 0, 4, 256);
    // Dashed yellow center line
    ctx.fillStyle = '#e5b84b';
    ctx.fillRect(62, 16, 4, 96);
    ctx.fillRect(62, 144, 4, 96);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createRailTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Crushed gravel ballast
    ctx.fillStyle = '#5a534c';
    ctx.fillRect(0, 0, 128, 128);
    // Wooden sleepers
    ctx.fillStyle = '#3d2c1e';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(14, y + 3, 100, 7);
    }
    // Twin steel rails
    ctx.fillStyle = '#aeb6bf';
    ctx.fillRect(34, 0, 6, 128);
    ctx.fillRect(88, 0, 6, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the continuous coastal & inland highway network, railway from Northglass Port
 * to Meridian and Westline Freight Yard, river bridges, and mountain tunnel portals.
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
      roughness: 0.85,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const railTex = createRailTexture();
    if (railTex) this.ownedTextures.push(railTex);
    const railMat = new THREE.MeshStandardMaterial({
      map: railTex,
      roughness: 0.78,
      metalness: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const bridgePillarMat = new THREE.MeshStandardMaterial({
      color: 0x7c828a,
      roughness: 0.88,
      metalness: 0.1
    });

    const bridgeRailMat = new THREE.MeshStandardMaterial({
      color: 0x45505e,
      roughness: 0.5,
      metalness: 0.65
    });

    this.ownedMaterials.push(roadMat, railMat, bridgePillarMat, bridgeRailMat);

    // Build all highway loops & arterials
    HIGHWAY_LOOPS.forEach((loop, idx) => {
      const ribbon = this.buildConformingRibbon(
        loop,
        idx === 0 ? 11.5 : 9.0,
        idx === 0 ? 220 : 120,
        heightmap,
        roadMat,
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
      7.2,
      180,
      heightmap,
      railMat,
      bridgePillarMat,
      bridgeRailMat,
      false
    );
    railRibbon.name = 'veyra_railway';
    this.group.add(railRibbon);

    // Add mountain tunnel portal landmark where road approaches Frostpeak pass
    this.addTunnelPortal(-1410, -1625, 0.55, heightmap, bridgePillarMat);
    this.addTunnelPortal(-960, -1255, 0.72, heightmap, bridgePillarMat);
  }

  private buildConformingRibbon(
    points: Vec2[],
    width: number,
    samples: number,
    heightmap: VeyraHeightmap,
    mat: THREE.Material,
    pillarMat: THREE.Material,
    railMat: THREE.Material,
    isRoad: boolean
  ): THREE.Group {
    const subGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p.x, 0, p.z))
    );

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const halfW = width * 0.5;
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
      const river = heightmap.getRiverInfo(pt.x, pt.z);
      const isBridge = river.dist < river.halfWidth * 1.25 || groundH < WORLD_CONFIG.seaLevel + 1.5;

      // Elevate smoothly over river crossings & low inlets
      const deckY = isBridge
        ? Math.max(groundH + 7.5, WORLD_CONFIG.seaLevel + 8.5)
        : groundH + 0.35;

      const lx = pt.x - perpX * halfW;
      const lz = pt.z - perpZ * halfW;
      const rx = pt.x + perpX * halfW;
      const rz = pt.z + perpZ * halfW;

      const leftY = isBridge ? deckY : Math.max(deckY, heightmap.getHeight(lx, lz) + 0.32);
      const rightY = isBridge ? deckY : Math.max(deckY, heightmap.getHeight(rx, rz) + 0.32);

      positions.push(lx, leftY, lz);
      positions.push(rx, rightY, rz);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, totalDist / (isRoad ? 14 : 6), 1, totalDist / (isRoad ? 14 : 6));

      if (i < samples) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }

      // Place bridge piers and side guardrails at river crossings
      if (isBridge && i % 3 === 0) {
        const pierH = Math.max(8, deckY - groundH + 4);
        const pier = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, pierH, 2.2),
          pillarMat
        );
        pier.position.set(pt.x, deckY - pierH * 0.5 - 0.5, pt.z);
        pier.castShadow = true;
        pier.receiveShadow = true;
        subGroup.add(pier);

        const railPostL = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 1.8, 0.4),
          railMat
        );
        railPostL.position.set(lx, deckY + 0.9, lz);
        subGroup.add(railPostL);

        const railPostR = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 1.8, 0.4),
          railMat
        );
        railPostR.position.set(rx, deckY + 0.9, rz);
        subGroup.add(railPostR);

        // Physics deck collider so player can walk cleanly across river bridges
        this.colliders.push({
          cx: pt.x,
          cy: deckY - 0.5,
          cz: pt.z,
          hx: halfW + 1.5,
          hy: 0.5,
          hz: halfW + 1.5
        });
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeBoundingSphere();

    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    subGroup.add(mesh);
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

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 10, 14), mat);
    leftWall.position.set(-7.5, 5, 0);
    portal.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 10, 14), mat);
    rightWall.position.set(7.5, 5, 0);
    portal.add(rightWall);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(18.2, 3.6, 14), mat);
    lintel.position.set(0, 11.2, 0);
    portal.add(lintel);

    this.group.add(portal);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const disposedGeoms = new Set<THREE.BufferGeometry>();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && !disposedGeoms.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeoms.add(obj.geometry);
      }
    });
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedTextures.length = 0;
    this.ownedMaterials.length = 0;
    this.colliders.length = 0;
    this.group.clear();
  }
}
