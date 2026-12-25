import { WEAPON_CATALOG } from '../weapons/catalog';
import type { WeaponCategory, WeaponDefinition } from '../weapons/types';

export type WeaponAudioEvent =
  | 'equip'
  | 'unequip'
  | 'idle'
  | 'fire'
  | 'reload'
  | 'empty'
  | 'inspect'
  | 'switch'
  | 'suppressed_fire';

export type AcousticEnvironment = 'outdoor' | 'indoor';
export type SurfaceMaterial = 'concrete' | 'metal' | 'dirt' | 'wood';

export interface WeaponAudioProfile {
  profileId: string;
  weaponId: string;
  samplePath: string;
  basePitchHz: number;
  transientSharpness: number;
  tailDurationSec: number;
  suppressorAttenuationDb: number;
}

export interface AcousticContext {
  environment: AcousticEnvironment;
  distanceMeters: number;
  occluded: boolean;
  suppressed: boolean;
  material: SurfaceMaterial;
}

export interface ComputedAcousticMix {
  gain: number;
  lowPassHz: number;
  reverbWet: number;
  playbackRate: number;
  effectiveAudibleRangeMeters: number;
}

const CATEGORY_BASE_HZ: Record<WeaponCategory, number> = {
  Sniper: 72,
  Shotgun: 84,
  LMG: 94,
  DMR: 96,
  AR: 112,
  Pistol: 138,
  SMG: 152,
  Special: 220,
};

export const WEAPON_AUDIO_PROFILES: WeaponAudioProfile[] = WEAPON_CATALOG.map((w, idx) => ({
  profileId: w.audioProfile,
  weaponId: w.id,
  samplePath: w.audioSample,
  basePitchHz: CATEGORY_BASE_HZ[w.category] + ((idx * 7) % 23),
  transientSharpness: Number((0.6 + (w.gameStats.penetrationLevel * 0.08)).toFixed(2)),
  tailDurationSec: Number((0.35 + (w.gameStats.damage / 180) * 0.55).toFixed(2)),
  suppressorAttenuationDb: w.category === 'Sniper' ? 12 : 16,
}));

export function getAudioProfileForWeapon(weaponId: string): WeaponAudioProfile | undefined {
  return WEAPON_AUDIO_PROFILES.find((p) => p.weaponId === weaponId);
}

/**
 * Deterministic spatial/environmental acoustic mix calculator.
 */
export function computeAcousticMix(
  weapon: WeaponDefinition,
  event: WeaponAudioEvent,
  ctx: AcousticContext
): ComputedAcousticMix {
  const isSuppressed = ctx.suppressed || event === 'suppressed_fire';
  const baseRange = event === 'fire' || event === 'suppressed_fire'
    ? (isSuppressed ? 95 : 220 + weapon.gameStats.damage * 1.4)
    : 24;

  const d = Math.max(0, ctx.distanceMeters);
  // Inverse-distance roll-off with gentle near-field floor
  let gain = 1 / (1 + Math.pow(d / (isSuppressed ? 18 : 42), 1.35));
  if (isSuppressed && (event === 'fire' || event === 'suppressed_fire')) {
    gain *= 0.44;
  }
  if (ctx.occluded) {
    gain *= 0.52;
  }
  if (event === 'idle' || event === 'inspect') {
    gain *= 0.45;
  }

  let lowPassHz = Math.max(480, 14500 - d * 36);
  if (isSuppressed) lowPassHz = Math.min(lowPassHz, 2600);
  if (ctx.occluded) lowPassHz = Math.min(lowPassHz, 1150);

  let reverbWet = ctx.environment === 'indoor' ? 0.48 : 0.14;
  if (ctx.material === 'metal' || ctx.material === 'concrete') reverbWet += 0.08;
  if (ctx.material === 'dirt') reverbWet = Math.max(0.06, reverbWet - 0.05);

  const playbackRate = isSuppressed ? 1.14 : 1.0;

  return {
    gain: Number(Math.max(0.01, Math.min(1, gain)).toFixed(3)),
    lowPassHz: Math.round(lowPassHz),
    reverbWet: Number(Math.min(0.75, reverbWet).toFixed(2)),
    playbackRate,
    effectiveAudibleRangeMeters: Math.round(baseRange),
  };
}

export class ArsenalSoundEngine {
  private ctx: AudioContext | null = null;
  private sampleCache = new Map<string, AudioBuffer>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async loadSample(path: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (this.sampleCache.has(path)) return this.sampleCache.get(path)!;
    try {
      const resp = await fetch(`./${path}`);
      if (!resp.ok) return null;
      const buf = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      this.sampleCache.set(path, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public async playEvent(
    weapon: WeaponDefinition,
    event: WeaponAudioEvent,
    acoustic: AcousticContext
  ): Promise<ComputedAcousticMix> {
    const mix = computeAcousticMix(weapon, event, acoustic);
    const ctx = this.ensureContext();
    if (!ctx) return mix;

    const samplePath =
      event === 'fire' || event === 'suppressed_fire'
        ? weapon.audioSample
        : event === 'reload'
        ? 'audio/equipment/reload_standard.wav'
        : event === 'empty'
        ? 'audio/equipment/empty_click.wav'
        : event === 'switch'
        ? 'audio/equipment/switch_weapon.wav'
        : event === 'inspect' || event === 'idle'
        ? 'audio/equipment/inspect_handle.wav'
        : 'audio/equipment/equip_rifle.wav';

    const buffer = await this.loadSample(samplePath);
    if (!buffer) return mix;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = mix.playbackRate;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mix.lowPassHz;

    const dryGain = ctx.createGain();
    dryGain.gain.value = mix.gain;

    // Lightweight indoor/outdoor reflection delay
    const delay = ctx.createDelay(0.4);
    delay.delayTime.value = acoustic.environment === 'indoor' ? 0.038 : 0.115;
    const wetGain = ctx.createGain();
    wetGain.gain.value = mix.gain * mix.reverbWet;

    src.connect(filter);
    filter.connect(dryGain);
    dryGain.connect(ctx.destination);

    filter.connect(delay);
    delay.connect(wetGain);
    wetGain.connect(ctx.destination);

    src.start();
    return mix;
  }
}
