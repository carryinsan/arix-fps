import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { VeyraHeightmap } from '../world/terrain/Heightmap';
import { RegionSystem } from '../world/regions/RegionSystem';
import { WeatherSystem, type WeatherMode } from '../world/atmosphere/WeatherSystem';

describe('VEYRA V2.6 Weather & Regional Fog Convergence', () => {
  it('converges fog density smoothly to baseDensity * weatherMultiplier without exponential blowup or collapse', () => {
    const heightmap = new VeyraHeightmap(202607);
    const regionSystem = new RegionSystem(heightmap);
    const weather = new WeatherSystem();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x9fb8cc, 0.0004);

    // Sample point inside Meridian Basin (-350, -200)
    const x = -350;
    const z = -200;
    const baseDensity = regionSystem.getBaseFogDensityAt(x, z);
    expect(baseDensity).toBeGreaterThan(0);

    const modes: WeatherMode[] = ['regional', 'mist', 'rain', 'clear'];

    for (const mode of modes) {
      weather.setMode(mode);
      const expectedTarget = Math.max(0.00005, baseDensity * weather.getFogMultiplier());

      // Simulate 600 frames (~10 seconds at 60 FPS)
      for (let frame = 0; frame < 600; frame++) {
        regionSystem.updateAtmosphere(
          scene,
          x,
          z,
          1.0,
          1 / 60,
          weather.getFogMultiplier()
        );
      }

      const finalDensity = (scene.fog as THREE.FogExp2).density;
      expect(Number.isFinite(finalDensity)).toBe(true);
      expect(finalDensity).toBeGreaterThan(0.00004);
      expect(finalDensity).toBeLessThan(0.01);
      // Should converge within 1% of exact target density
      expect(Math.abs(finalDensity - expectedTarget)).toBeLessThan(expectedTarget * 0.01);
    }

    weather.dispose();
    regionSystem.dispose();
  });
});
