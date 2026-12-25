import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, it, expect } from 'vitest';
import { MODEL_MANIFEST, TEXTURE_MANIFEST } from '../assets/AssetManifest';
import { evaluateAssetBudget, V3_ASSET_BUDGET } from '../quality/AssetBudget';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

interface GLTFJson {
  asset?: { version?: string };
  scenes?: Array<{ nodes?: number[] }>;
  meshes?: Array<{
    primitives?: Array<{
      attributes?: { POSITION?: number; NORMAL?: number };
      indices?: number;
    }>;
  }>;
  accessors?: Array<{
    count?: number;
    min?: number[];
    max?: number[];
  }>;
  bufferViews?: Array<{ byteLength?: number; byteOffset?: number }>;
  buffers?: Array<{ byteLength?: number }>;
}

describe('VEYRA V3.7 Bundled 14-GLB & 28-PNG PBR Asset Pipeline, GLTFLoader Integration & Deployment Budget', () => {
  it('parses all 14 manifest GLB files (JSON + BIN chunks) and enforces V3 triangle & bounds integrity', () => {
    const entries = Object.values(MODEL_MANIFEST);
    expect(entries.length).toBe(V3_ASSET_BUDGET.expectedModelCount);

    for (const entry of entries) {
      const rel = entry.url.replace(/^\.\//, '');
      const fullPath = path.join(PUBLIC_ROOT, rel);
      expect(fs.existsSync(fullPath), `Missing GLB asset: ${fullPath}`).toBe(true);

      const buf = fs.readFileSync(fullPath);
      expect(buf.byteLength).toBeGreaterThan(500);
      expect(buf.toString('ascii', 0, 4)).toBe('glTF');
      expect(buf.readUInt32LE(4)).toBe(2);
      expect(buf.readUInt32LE(8)).toBe(buf.byteLength);

      const jsonLen = buf.readUInt32LE(12);
      expect(buf.readUInt32LE(16)).toBe(0x4e4f534a);
      const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen).trim()) as GLTFJson;

      expect(gltf.asset?.version).toBe('2.0');
      expect(gltf.scenes?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(gltf.meshes?.length ?? 0).toBeGreaterThanOrEqual(1);

      const binChunkOffset = 20 + jsonLen;
      const binLen = buf.readUInt32LE(binChunkOffset);
      expect(buf.readUInt32LE(binChunkOffset + 4)).toBe(0x004e4942);
      expect(binChunkOffset + 8 + binLen).toBe(buf.byteLength);

      let totalTris = 0;
      for (const mesh of gltf.meshes ?? []) {
        for (const prim of mesh.primitives ?? []) {
          const posAcc = gltf.accessors?.[prim.attributes!.POSITION!];
          expect(posAcc?.min?.every((n) => Number.isFinite(n))).toBe(true);
          expect(posAcc?.max?.every((n) => Number.isFinite(n))).toBe(true);
          if (prim.indices !== undefined) {
            totalTris += Math.floor((gltf.accessors?.[prim.indices]?.count ?? 0) / 3);
          } else {
            totalTris += Math.floor((posAcc?.count ?? 0) / 3);
          }
        }
      }
      expect(totalTris, `GLB ${entry.id} triangle count below V3 floor`).toBeGreaterThanOrEqual(
        V3_ASSET_BUDGET.minGlbTriangles
      );
      expect(totalTris).toBeLessThanOrEqual(V3_ASSET_BUDGET.maxHeroGlbTriangles);
    }
  });

  it('loads and parses all 14 bundled GLB files through Three.js GLTFLoader.parse() into valid meshes and PBR materials', async () => {
    if (typeof (globalThis as Record<string, unknown>).self === "undefined") { (globalThis as Record<string, unknown>).self = globalThis; }
    if (typeof (globalThis as Record<string, unknown>).createImageBitmap === "undefined") { (globalThis as Record<string, unknown>).createImageBitmap = async () => ({ width: 256, height: 256, close: () => {} }); }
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
          expect(pos, `${entry.id} missing position`).toBeDefined();
          expect(nor, `${entry.id} missing normal`).toBeDefined();
          vertexCount += pos?.count ?? 0;
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });

      expect(meshCount).toBeGreaterThanOrEqual(1);
      expect(vertexCount).toBeGreaterThanOrEqual(120);
    }
  });

  it('verifies all 28 PBR textures match manifest resolution (2048px hero / 1024px regional) and pass GitHub/Vercel size budgets', () => {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const sets = Object.values(TEXTURE_MANIFEST);
    expect(sets.length).toBe(9);

    const manifestPngs = new Set<string>();
    for (const set of sets) {
      const urls = [set.albedo, set.normal, set.roughness, set.ao, set.metalness, set.emissive].filter(
        (u): u is string => Boolean(u)
      );
      for (const u of urls) {
        const rel = u.replace(/^\.\//, '');
        const fullPath = path.join(PUBLIC_ROOT, rel);
        expect(fs.existsSync(fullPath), `Missing PBR texture: ${fullPath}`).toBe(true);
        const buf = fs.readFileSync(fullPath);
        expect(buf.subarray(0, 8).equals(pngMagic)).toBe(true);

        let offset = 8;
        let sawIHDR = false;
        let sawIDAT = false;
        let sawIEND = false;
        while (offset + 12 <= buf.byteLength) {
          const len = buf.readUInt32BE(offset);
          const type = buf.toString('ascii', offset + 4, offset + 8);
          if (type === 'IHDR') {
            sawIHDR = true;
            expect(buf.readUInt32BE(offset + 8), `${u} width mismatch`).toBe(set.expectedResolution);
            expect(buf.readUInt32BE(offset + 12), `${u} height mismatch`).toBe(set.expectedResolution);
            expect(buf.readUInt8(offset + 16)).toBe(8);
          } else if (type === 'IDAT') {
            sawIDAT = true;
          } else if (type === 'IEND') {
            sawIEND = true;
            break;
          }
          offset += 12 + len;
        }
        expect(sawIHDR).toBe(true);
        expect(sawIDAT).toBe(true);
        expect(sawIEND).toBe(true);
        manifestPngs.add(path.resolve(fullPath));
      }
    }

    const allAssetFiles: Array<{ name: string; bytes: number }> = [];
    const diskPngs: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          const st = fs.statSync(full);
          allAssetFiles.push({ name: path.relative(PUBLIC_ROOT, full), bytes: st.size });
          if (entry.name.endsWith('.png')) diskPngs.push(path.resolve(full));
        }
      }
    };
    walk(path.join(PUBLIC_ROOT, 'assets'));

    expect(manifestPngs.size).toBe(V3_ASSET_BUDGET.expectedTextureCount);
    expect(diskPngs.length).toBe(V3_ASSET_BUDGET.expectedTextureCount);

    const budget = evaluateAssetBudget(allAssetFiles);
    expect(budget.passed, `Asset budget violated: ${budget.violations.join('; ')}`).toBe(true);
  });

  it('verifies every manifest GLB is actively placed in POIGenerator, has UV coordinates, and uses unified CC0-1.0 licensing', () => {
    const poiSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/world/buildings/POIGenerator.ts'),
      'utf8'
    );
    const licenseDoc = fs.readFileSync(
      path.resolve(process.cwd(), 'ASSETS_LICENSE.md'),
      'utf8'
    );
    let embeddedTextureModels = 0;

    for (const entry of Object.values(MODEL_MANIFEST)) {
      expect(entry.license).toBe('CC0-1.0');
      expect(
        poiSrc.includes(`'${entry.id}'`),
        `Registered GLB '${entry.id}' is never referenced in POIGenerator.ts`
      ).toBe(true);

      const rel = entry.url.replace(/^\.\//, '');
      expect(
        licenseDoc.includes(`public/${rel}`),
        `ASSETS_LICENSE.md missing exact path public/${rel}`
      ).toBe(true);

      const buf = fs.readFileSync(path.join(PUBLIC_ROOT, rel));
      const jsonLen = buf.readUInt32LE(12);
      const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen).trim()) as {
        meshes?: Array<{ primitives?: Array<{ attributes?: Record<string, number> }> }>;
        images?: unknown[];
      };
      for (const mesh of gltf.meshes ?? []) {
        for (const prim of mesh.primitives ?? []) {
          expect(prim.attributes?.TEXCOORD_0, `${entry.id} missing TEXCOORD_0 UVs`).toBeDefined();
        }
      }
      if ((gltf.images?.length ?? 0) > 0) embeddedTextureModels++;
    }
    expect(embeddedTextureModels).toBeGreaterThanOrEqual(12);
  });
});
