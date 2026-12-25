export interface PerformanceSnapshot {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  onePercentLowFps: number;
}

/**
 * Tracks rolling frame timings to report average FPS, P95 frame time,
 * and 1% low FPS for GTX 1650 target benchmarking.
 */
export class PerformanceMonitor {
  private readonly samples: number[] = [];
  private readonly maxSamples = 120;

  public recordFrame(frameMs: number): void {
    const clamped = Math.max(0.5, Math.min(250, frameMs));
    this.samples.push(clamped);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  public getSnapshot(): PerformanceSnapshot {
    if (this.samples.length === 0) {
      return { fps: 60, avgFrameMs: 16.6, p95FrameMs: 16.6, onePercentLowFps: 60 };
    }
    const sorted = [...this.samples].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const avg = sum / sorted.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];

    return {
      fps: Math.round(1000 / Math.max(1, avg)),
      avgFrameMs: Number(avg.toFixed(1)),
      p95FrameMs: Number(p95.toFixed(1)),
      onePercentLowFps: Math.round(1000 / Math.max(1, p99))
    };
  }
}
