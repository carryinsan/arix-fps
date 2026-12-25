import * as THREE from 'three';
import {
  REGIONS,
  type RegionDefinition,
  type RegionId
} from '../../config/world.config';
import type { VeyraHeightmap } from '../terrain/Heightmap';
import { POI_DATA, type POIDefinition } from '../locations/poi.data';

export interface RegionalContext {
  region: RegionDefinition;
  nearestPOI: POIDefinition;
  nearestPOIDistance: number;
}

/**
 * Tracks active geographical region, smoothly blends regional atmospheric fog
 * (with optional weather density multiplier applied strictly to the target),
 * and synthesizes subtle procedural environmental ambience (wind/surf/hum)
 * via Web Audio API without requiring external audio downloads.
 */
export class RegionSystem {
  private readonly heightmap: VeyraHeightmap;
  private readonly tempColor = new THREE.Color();
  private readonly targetFogColor = new THREE.Color();
  private currentRegion: RegionId = 'meridian';

  // Optional Web Audio procedural ambient soundscape
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private audioEnabled = false;

  constructor(heightmap: VeyraHeightmap) {
    this.heightmap = heightmap;
  }

  public getContextAt(x: number, z: number): RegionalContext {
    const regionId = this.heightmap.getDominantRegion(x, z);
    this.currentRegion = regionId;

    let nearest = POI_DATA[0];
    let minDist = Infinity;
    for (let i = 0; i < POI_DATA.length; i++) {
      const p = POI_DATA[i];
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < minDist) {
        minDist = d;
        nearest = p;
      }
    }

    return {
      region: REGIONS[regionId],
      nearestPOI: nearest,
      nearestPOIDistance: minDist
    };
  }

  /**
   * Computes the base regional fog density at (x, z) before weather scaling.
   */
  public getBaseFogDensityAt(x: number, z: number): number {
    const weights = this.heightmap.getRegionWeights(x, z);
    let baseDensity = 0;
    const regionIds: RegionId[] = [
      'frostpeak',
      'glasswater',
      'meridian',
      'emberline',
      'suncoast'
    ];
    for (const id of regionIds) {
      baseDensity += REGIONS[id].fogDensity * weights[id];
    }
    return baseDensity;
  }

  /**
   * Smoothly blends scene FogExp2 color & density toward the active regional atmosphere.
   * Applies `weatherFogMultiplier` strictly to the target density before interpolation
   * so fog converges cleanly instead of compounding exponentially per frame.
   */
  public updateAtmosphere(
    scene: THREE.Scene,
    x: number,
    z: number,
    daylightFactor: number,
    dt: number,
    weatherFogMultiplier = 1.0
  ): void {
    const weights = this.heightmap.getRegionWeights(x, z);
    this.targetFogColor.setRGB(0, 0, 0);

    let baseDensity = 0;
    const regionIds: RegionId[] = [
      'frostpeak',
      'glasswater',
      'meridian',
      'emberline',
      'suncoast'
    ];
    for (const id of regionIds) {
      const w = weights[id];
      const def = REGIONS[id];
      this.tempColor.setHex(def.fogColor);
      this.targetFogColor.r += this.tempColor.r * w;
      this.targetFogColor.g += this.tempColor.g * w;
      this.targetFogColor.b += this.tempColor.b * w;
      baseDensity += def.fogDensity * w;
    }

    const targetDensity = Math.max(0.00005, baseDensity * weatherFogMultiplier);

    // Darken fog smoothly during dusk/night
    const nightTint = new THREE.Color(0x0c1424);
    this.targetFogColor.lerp(nightTint, 1 - daylightFactor);

    if (scene.fog instanceof THREE.FogExp2) {
      const blend = Math.min(1, dt * 1.8);
      scene.fog.color.lerp(this.targetFogColor, blend);
      scene.fog.density += (targetDensity - scene.fog.density) * blend;
    }

    // Modulate ambient filter frequency by biome
    if (this.audioEnabled && this.filterNode && this.audioCtx) {
      const freqMap: Record<RegionId, number> = {
        frostpeak: 520,
        glasswater: 340,
        meridian: 240,
        emberline: 300,
        suncoast: 420
      };
      this.filterNode.frequency.setTargetAtTime(
        freqMap[this.currentRegion],
        this.audioCtx.currentTime,
        0.6
      );
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    if (!enabled) {
      if (this.masterGain && this.audioCtx) {
        this.masterGain.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.25);
      }
      return;
    }

    if (typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.audioCtx = new AudioCtx();
      const bufferSize = this.audioCtx.sampleRate * 3;
      const noiseBuffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      // Pink-ish noise for natural wind/ocean ambience
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.04;
      }

      const source = this.audioCtx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      this.filterNode = this.audioCtx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = 340;
      this.filterNode.Q.value = 1.2;

      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = 0;

      source.connect(this.filterNode);
      this.filterNode.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);
      source.start();
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.32, this.audioCtx.currentTime, 0.4);
    }
  }

  public dispose(): void {
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}
