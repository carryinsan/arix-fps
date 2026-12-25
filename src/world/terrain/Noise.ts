/**
 * Deterministic seeded 2D gradient noise, fBm, ridged multifractal,
 * and domain-warped noise utilities for reproducible terrain & biome generation.
 */
export class SeededNoise {
  private readonly perm: Uint8Array;

  constructor(seed = 202607) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      p[i] = i;
    }
    // Mulberry32 PRNG shuffle
    let s = seed >>> 0;
    for (let i = 255; i > 0; i--) {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const rnd = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      const j = Math.floor(rnd * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }

  private static grad(hash: number, x: number, y: number): number {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) !== 0 ? -u : u) + ((h & 2) !== 0 ? -2.0 * v : 2.0 * v);
  }

  /** Returns deterministic smooth 2D gradient noise roughly in [-1, 1]. */
  public noise2D(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const x1 = SeededNoise.lerp(
      SeededNoise.grad(aa, xf, yf),
      SeededNoise.grad(ba, xf - 1, yf),
      u
    );
    const x2 = SeededNoise.lerp(
      SeededNoise.grad(ab, xf, yf - 1),
      SeededNoise.grad(bb, xf - 1, yf - 1),
      u
    );
    return SeededNoise.lerp(x1, x2, v) * 0.55;
  }

  /** Fractal Brownian Motion in [-1, 1]. */
  public fbm(
    x: number,
    y: number,
    octaves = 5,
    lacunarity = 2.02,
    gain = 0.5
  ): number {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / norm;
  }

  /** Ridged multifractal noise in [0, 1] ideal for alpine ridges & cliff faces. */
  public ridged(
    x: number,
    y: number,
    octaves = 4,
    lacunarity = 2.1,
    gain = 0.5
  ): number {
    let sum = 0;
    let amp = 1.0;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1.0 - Math.abs(this.noise2D(x * freq, y * freq));
      sum += n * n * amp;
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / norm;
  }

  /** Deterministic hash in [0, 1) for scattering props & vegetation. */
  public static hash2D(ix: number, iz: number, salt = 0): number {
    let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(salt, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
}
