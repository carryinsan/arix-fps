import { getCharacterById } from './CharacterRegistry';
import type { CharacterId, SurfaceType } from './CharacterTypes';

export class CharacterAudioSystem {
  private ctx: AudioContext | null = null;
  private cache = new Map<string, AudioBuffer>();
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private async playPath(relPath: string, gainVal = 0.55): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    let buf = this.cache.get(relPath);
    if (!buf) {
      try {
        const res = await fetch(`./${relPath}`);
        if (!res.ok) return;
        buf = await ctx.decodeAudioData(await res.arrayBuffer());
        this.cache.set(relPath, buf);
      } catch {
        return;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = gainVal;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public playVoicePreview(id: CharacterId): void {
    const ch = getCharacterById(id);
    void this.playPath(ch.voicePreviewPath, 0.65);
  }

  public playFootstep(surface: SurfaceType): void {
    void this.playPath(`assets/audio/footsteps/${surface}.wav`, 0.35);
  }
}
