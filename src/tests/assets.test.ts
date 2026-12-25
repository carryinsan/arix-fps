import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, it, expect } from 'vitest';
import { MODEL_MANIFEST, TEXTURE_MANIFEST } from '../assets/AssetManifest';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

interface GLTFJson {
  asset?: { version?: string };
  scenes?: Array<{ nodes?: number[] }>;
  nodes?: Array<{ mesh?: number }>;
  meshes?: Array<{
    primitives?: Array<{
      attributes?: { POSITION?: number; NORMAL?: number };
      indices?: number;
    }>;
  }>;
  accessors?: Array<{
    count?: number;
    type?: string;
    componentType?: number;
    min?: number[];
    max?: number[];
  }>;
  bufferViews?: Array<{ byteLength?: number; byteOffset?: number }>;
  buffers?: Array<{ byteLength?: number }>;
}

describe('VEYRA V2.8 Bundled GLB & 512px PBR Asset Pipeline Integrity + GLTFLoader Integration', () => {
  it('parses every manifest GLB file (JSON + BIN chunks) and verifies valid meshes, bounds, and triangle detail', () => {
    const entries = Object.values(MODEL_MANIFEST);
    expect(entries.length).toBeGreaterThanOrEqual(7);

    for (const entry of entries) {
      const rel = entry.url.replace(/^\.\//, '');
      const fullPath = path.join(PUBLIC_ROOT, rel);
      expect(fs.existsSync(fullPath), `Missing GLB asset: ${fullPath}`).toBe(true);

      const buf = fs.readFileSync(fullPath);
      expect(buf.byteLength).toBeGreaterThan(500);

      // GLB Header: magic ('glTF'), version (2), total byteLength
      expect(buf.toString('ascii', 0, 4)).toBe('glTF');
      expect(buf.readUInt32LE(4)).toBe(2);
      expect(buf.readUInt32LE(8)).toBe(buf.byteLength);

      // Chunk 0: JSON
      const jsonLen = buf.readUInt32LE(12);
      const jsonType = buf.readUInt32LE(16);
      expect(jsonType).toBe(0x4e4f534a); // 'JSON'
      const jsonStr = buf.toString('utf8', 20, 20 + jsonLen).trim();
      const gltf = JSON.parse(jsonStr) as GLTFJson;

      expect(gltf.asset?.version).toBe('2.0');
      expect(gltf.scenes?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(gltf.meshes?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(gltf.accessors?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(gltf.bufferViews?.length ?? 0).toBeGreaterThanOrEqual(2);

      // Chunk 1: BIN
      const binChunkOffset = 20 + jsonLen;
      const binLen = buf.readUInt32LE(binChunkOffset);
      const binType = buf.readUInt32LE(binChunkOffset + 4);
      expect(binType).toBe(0x004e4942); // 'BIN\0'
      expect(binChunkOffset + 8 + binLen).toBe(buf.byteLength);
      expect(binLen).toBeGreaterThanOrEqual(gltf.buffers?.[0]?.byteLength ?? 0);

      let totalTris = 0;
      for (const mesh of gltf.meshes ?? []) {
        for (const prim of mesh.primitives ?? []) {
          expect(prim.attributes?.POSITION).toBeDefined();
          const posAcc = gltf.accessors?.[prim.attributes!.POSITION!];
          expect(posAcc?.min?.every((n) => Number.isFinite(n))).toBe(true);
          expect(posAcc?.max?.every((n) => Number.isFinite(n))).toBe(true);
          if (prim.indices !== undefined) {
            const idxAcc = gltf.accessors?.[prim.indices];
            totalTris += Math.floor((idxAcc?.count ?? 0) / 3);
          } else {
            totalTris += Math.floor((posAcc?.count ?? 0) / 3);
          }
        }
      }
      expect(totalTris, `GLB ${entry.id} triangle count too low`).toBeGreaterThanOrEqual(80);
    }
  });

  it('loads and parses all 7 bundled GLB files through Three.js GLTFLoader.parse() into valid meshes and PBR materials', async () => {
    const loader = new GLTFLoader();
    const entries = Object.values(MODEL_MANIFEST);

    for (const entry of entries) {
      const rel = entry.url.replace(/^\.\//, '');
      const fullPath = path.join(PUBLIC_ROOT, rel);
      const nodeBuf = fs.readFileSync(fullPath);
      const arrayBuf = nodeBuf.buffer.slice(
        nodeBuf.byteOffset,
        nodeBuf.byteOffset + nodeBuf.byteLength
      );

      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        loader.parse(arrayBuf, '', resolve, reject);
      });

      let meshCount = 0;
      let vertexCount = 0;
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount++;
          const pos = obj.geometry.attributes.position as THREE.BufferAttribute | undefined;
          const nor = obj.geometry.attributes.normal as THREE.BufferAttribute | undefined;
          expect(pos, `${entry.id} missing position attribute`).toBeDefined();
          expect(nor, `${entry.id} missing normal attribute`).toBeDefined();
          vertexCount += pos?.count ?? 0;
          expect(obj.material).toBeDefined();
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });

      expect(meshCount, `${entry.id} produced zero Three.js meshes`).toBeGreaterThanOrEqual(1);
      expect(vertexCount, `${entry.id} produced too few vertices`).toBeGreaterThanOrEqual(100);
    }
  });

  it('verifies every manifest PBR texture is a valid 512×512 PNG with intact IHDR, IDAT, and IEND chunks', () => {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const sets = Object.values(TEXTURE_MANIFEST);
    expect(sets.length).toBe(7);

    const manifestPngs = new Set<string>();
    for (const set of sets) {
      const urls = [set.albedo, set.normal, set.roughness, set.ao, set.emissive].filter(
        (u): u is string => Boolean(u)
      );
      expect(urls.length).toBeGreaterThanOrEqual(2);
      for (const u of urls) {
        const rel = u.replace(/^\.\//, '');
        const fullPath = path.join(PUBLIC_ROOT, rel);
        expect(fs.existsSync(fullPath), `Missing PBR texture: ${fullPath}`).toBe(true);
        const buf = fs.readFileSync(fullPath);
        expect(buf.subarray(0, 8).equals(pngMagic)).toBe(true);

        // Walk PNG chunks to confirm valid IHDR (512x512, 8-bit), >=1 IDAT, and terminating IEND
        let offset = 8;
        let sawIHDR = false;
        let sawIDAT = false;
        let sawIEND = false;
        while (offset + 12 <= buf.byteLength) {
          const len = buf.readUInt32BE(offset);
          const type = buf.toString('ascii', offset + 4, offset + 8);
          if (type === 'IHDR') {
            sawIHDR = true;
            expect(buf.readUInt32BE(offset + 8)).toBe(512);
            expect(buf.readUInt32BE(offset + 12)).toBe(512);
            expect(buf.readUInt8(offset + 16)).toBe(8); // 8-bit channel depth
          } else if (type === 'IDAT') {
            sawIDAT = true;
          } else if (type === 'IEND') {
            sawIEND = true;
            break;
          }
          offset += 12 + len;
        }
        expect(sawIHDR, `${u} missing IHDR`).toBe(true);
        expect(sawIDAT, `${u} missing IDAT`).toBe(true);
        expect(sawIEND, `${u} missing IEND`).toBe(true);
        manifestPngs.add(path.resolve(fullPath));
      }
    }

    // Verify exact 1:1 count between manifest and filesystem (22 PNG files)
    const diskPngs: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.png')) diskPngs.push(path.resolve(full));
      }
    };
    walk(path.join(PUBLIC_ROOT, 'assets', 'textures'));
    expect(manifestPngs.size).toBe(22);
    expect(diskPngs.length).toBe(22);
  });
});
