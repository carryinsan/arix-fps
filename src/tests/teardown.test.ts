import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import { QUALITY_PRESETS } from '../config/world.config';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { WaterSystem } from '../world/water/WaterSystem';
import { InfrastructureSystem } from '../world/roads/InfrastructureSystem';
import { VegetationSystem } from '../world/vegetation/VegetationSystem';
import { VeyraLighting } from '../engine/Lighting';

describe('VEYRA V2.8 Complete World System GPU Teardown & Idempotency', () => {
  const heightmap = new VeyraHeightmap(202607);

  it('disposes WaterSystem geometries and shared river material exactly once without double-disposal', () => {
    const water = new WaterSystem(heightmap, QUALITY_PRESETS.medium);
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();

    water.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geoms.add(obj.geometry);
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) mats.add(m);
      }
    });

    expect(geoms.size).toBe(3); // ocean, river, reservoir
    expect(mats.size).toBe(2);  // ocean ShaderMaterial + shared riverMaterial

    const geomSpies = [...geoms].map((g) => vi.spyOn(g, 'dispose'));
    const matSpies = [...mats].map((m) => vi.spyOn(m, 'dispose'));

    water.dispose();
    water.dispose(); // idempotent second call must not double-dispose

    for (const spy of geomSpies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of matSpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(water.group.children.length).toBe(0);
  });

  it('disposes InfrastructureSystem geometries, materials, and colliders cleanly and idempotently', () => {
    const infra = new InfrastructureSystem(heightmap);
    const geoms = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();

    infra.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geoms.add(obj.geometry);
        const list = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of list) mats.add(m);
      }
    });

    expect(geoms.size).toBeGreaterThan(5);
    expect(mats.size).toBeGreaterThanOrEqual(3);

    const geomSpies = [...geoms].map((g) => vi.spyOn(g, 'dispose'));
    const matSpies = [...mats].map((m) => vi.spyOn(m, 'dispose'));

    infra.dispose();
    infra.dispose();

    for (const spy of geomSpies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of matSpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(infra.group.children.length).toBe(0);
    expect(infra.colliders.length).toBe(0);
  });

  it('disposes VegetationSystem instanced meshes cleanly and idempotently', () => {
    const veg = new VegetationSystem(heightmap, QUALITY_PRESETS.low);
    const meshes: THREE.InstancedMesh[] = [];
    veg.group.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) meshes.push(obj);
    });
    expect(meshes.length).toBeGreaterThan(0);

    const geomSpies = meshes.map((m) => vi.spyOn(m.geometry, 'dispose'));
    const matSpies = meshes.map((m) =>
      vi.spyOn(m.material as THREE.Material, 'dispose')
    );

    veg.dispose();
    veg.dispose();

    for (const spy of geomSpies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of matSpies) expect(spy).toHaveBeenCalledTimes(1);
    expect(veg.group.children.length).toBe(0);
  });

  it('disposes VeyraLighting sky dome, lights, and detaches them from the scene idempotently', () => {
    const scene = new THREE.Scene();
    const lighting = new VeyraLighting(scene, QUALITY_PRESETS.medium);

    const skyGeomSpy = vi.spyOn(lighting.skyMesh.geometry, 'dispose');
    const skyMatSpy = vi.spyOn(lighting.skyMesh.material as THREE.Material, 'dispose');
    const sunSpy = vi.spyOn(lighting.sunLight, 'dispose');
    const hemiSpy = vi.spyOn(lighting.hemiLight, 'dispose');

    expect(scene.children.length).toBe(4); // sunLight, target, hemiLight, skyMesh
    expect(scene.fog).not.toBeNull();

    lighting.dispose();
    lighting.dispose();

    expect(skyGeomSpy).toHaveBeenCalledTimes(1);
    expect(skyMatSpy).toHaveBeenCalledTimes(1);
    expect(sunSpy).toHaveBeenCalledTimes(1);
    expect(hemiSpy).toHaveBeenCalledTimes(1);
    expect(scene.children.length).toBe(0);
    expect(scene.fog).toBeNull();
  });
});
