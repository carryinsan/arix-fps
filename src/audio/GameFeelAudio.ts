/**
 * VEYRA V8.0.0 — Procedural Web Audio Game-Feel & Atmosphere Engine:
 * - Zero external audio asset dependencies; 100% synthesized via Web Audio API.
 * - Safe in headless/Vitest environments (gracefully no-ops if AudioContext unavailable).
 * - Handles:
 *   - Soft energetic Lobby music (with mute toggle)
 *   - Drop Plane engine roar & Skydiving rushing wind
 *   - Final 10 players heartbeat/tension pulse
 *   - Low-HP Panic Mode heartbeat (speeds up as HP drops below 50)
 *   - Body-hit thud, Kill confirm chime, loud metallic Headshot DING!
 *   - Smart Gloo Wall snappy whoosh/boom & Defeat/Victory stingers
 */
export type AudioMood = 'silent' | 'lobby' | 'plane' | 'skydive' | 'combat' | 'final10' | 'dead';

export class GameFeelAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private mood: AudioMood = 'silent';

  // Timers for procedural loops
  private heartbeatTimer = 0;
  private lobbyBeatTimer = 0;
  private lobbyStep = 0;
  private tensionTimer = 0;

  // Continuous noise/drone nodes for plane & wind
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private planeGain: GainNode | null = null;
  private planeOsc: OscillatorNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.initContinuousLoops(this.ctx);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Call from any user gesture (click/keydown) to unlock browser Web Audio smoothly. */
  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      if (this.windGain) this.windGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.planeGain) this.planeGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMood(mood: AudioMood): void {
    this.mood = mood;
  }

  private initContinuousLoops(ctx: AudioContext): void {
    try {
      // 1. White noise buffer for rushing skydiving wind
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 520;
      windFilter.Q.value = 0.9;

      const windGain = ctx.createGain();
      windGain.gain.value = 0;

      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noiseSrc.start();

      this.windFilter = windFilter;
      this.windGain = windGain;

      // 2. Low twin-propeller/turbine drone for Drop Plane
      const planeOsc = ctx.createOscillator();
      planeOsc.type = 'sawtooth';
      planeOsc.frequency.value = 64;

      const planeFilter = ctx.createBiquadFilter();
      planeFilter.type = 'lowpass';
      planeFilter.frequency.value = 185;

      const planeGain = ctx.createGain();
      planeGain.gain.value = 0;

      planeOsc.connect(planeFilter);
      planeFilter.connect(planeGain);
      planeGain.connect(ctx.destination);
      planeOsc.start();

      this.planeOsc = planeOsc;
      this.planeGain = planeGain;
    } catch {
      // Ignore audio graph errors in restricted environments
    }
  }

  /** Step continuous atmosphere (lobby music, plane roar, skydiving wind, final-10 tension, low-HP heartbeat). */
  public update(dt: number, playerHp: number, matchActive: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Continuous plane engine roar & skydiving wind
    const targetPlane = this.mood === 'plane' ? 0.14 : 0;
    const targetWind = this.mood === 'skydive' ? 0.18 : this.mood === 'plane' ? 0.04 : 0;
    if (this.planeGain) {
      this.planeGain.gain.setTargetAtTime(targetPlane, now, 0.25);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.22);
    }
    if (this.windFilter && this.mood === 'skydive') {
      this.windFilter.frequency.setTargetAtTime(680 + Math.sin(now * 3.1) * 140, now, 0.1);
    }

    // Soft, energetic Lobby synth groove
    if (this.mood === 'lobby') {
      this.lobbyBeatTimer -= dt;
      if (this.lobbyBeatTimer <= 0) {
        this.lobbyBeatTimer = 0.44; // ~136 BPM soft pulse
        this.playLobbyNote(this.lobbyStep++);
      }
    }

    // Final 10 players tension pulse
    if (this.mood === 'final10' && matchActive) {
      this.tensionTimer -= dt;
      if (this.tensionTimer <= 0) {
        this.tensionTimer = 0.82;
        this.playTensionPulse();
      }
    }

    // Low-HP Panic Mode heartbeat (< 50 HP): speeds up as HP drops
    if (matchActive && playerHp > 0 && playerHp < 50) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const urgency = Math.max(0, Math.min(1, (50 - playerHp) / 45));
        this.heartbeatTimer = 0.78 - urgency * 0.40; // 0.78s down to 0.38s
        this.playHeartbeat(0.16 + urgency * 0.18);
      }
    } else {
      this.heartbeatTimer = 0;
    }
  }

  private playLobbyNote(step: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    // Warm, energetic D-minor / F-major heroic progression
    const arp = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 392.0, 440.0];
    const bass = [146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 116.54, 130.81];
    const freq = arp[step % arp.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);

    // Subtle warm bass on every 2nd step
    if (step % 2 === 0) {
      const bOsc = ctx.createOscillator();
      const bGain = ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bass[Math.floor(step / 2) % bass.length], now);
      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
      bGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      bOsc.connect(bGain);
      bGain.connect(ctx.destination);
      bOsc.start(now);
      bOsc.stop(now + 0.75);
    }
  }

  private playTensionPulse(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.25);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  private playHeartbeat(vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    // Double thump: "lub-dub"
    for (const [offset, fStart, fEnd, amp] of [
      [0, 68, 36, vol],
      [0.14, 58, 32, vol * 0.72]
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fStart, now + offset);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + offset + 0.11);
      gain.gain.setValueAtTime(amp, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    }
  }

  /** Clear body-hit thud sound when a bot bullet strikes the player. */
  public playPlayerHitThud(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Crisp hit tick (light) vs loud metallic DING! for headshot kills. */
  public playHitMarker(headshot: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1620 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2150 : 640, now + 0.06);
    gain.gain.setValueAtTime(headshot ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (headshot ? 0.16 : 0.07));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (headshot ? 0.18 : 0.08));
  }

  /** Crisp, satisfying kill sound — with extra loud metallic DING! for headshots. */
  public playKillConfirm(headshot: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = headshot ? [1480, 2217, 2960] : [660, 990];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = headshot ? 'sine' : 'triangle';
      const t0 = now + idx * (headshot ? 0.025 : 0.055);
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(headshot ? 0.28 : 0.18, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + (headshot ? 0.42 : 0.22));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + (headshot ? 0.45 : 0.24));
    });
  }

  /** Snappy "whoosh/boom" when a Smart Gloo Wall pops up. */
  public playGlooWallDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sub-bass boom
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.22);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);

    // 2. Crisp icy whoosh
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(340, now);
    osc2.frequency.exponentialRampToValueAtTime(1250, now + 0.11);
    gain2.gain.setValueAtTime(0.08, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now);
    osc2.stop(now + 0.15);
  }

  /** Heavy defeat stinger when player is eliminated. */
  public playDefeatSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [196, 155.56, 110];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t0 = now + i * 0.22;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, t0 + 0.45);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      gain.gain.setValueAtTime(0.18, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }

  /** Warm victory chord when player wins BOOYAH. */
  public playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.08;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.16, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.78);
    });
  }

  public dispose(): void {
    try {
      this.planeOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
