import { POI_DATA } from '../world/locations/poi.data';
import { WORLD_CONFIG } from '../config/world.config';

export interface BenchmarkWaypoint {
  poiId: string;
  name: string;
  regionId: string;
  x: number;
  z: number;
  durationSec: number;
}

export interface BenchmarkSample {
  frameMs: number;
  drawCalls: number;
  triangles: number;
  loadedChunks: number;
}

export interface SampleSummary {
  avgFps: number;
  /** True 1% Low FPS: 1000 / mean(slowest 1% of frames). */
  onePercentLowFps: number;
  /** Percentile-derived P99 FPS: 1000 / p99FrameMs (nearest-rank P99). */
  p99Fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  avgDrawCalls: number;
  avgTriangles: number;
  peakDrawCalls: number;
  peakTriangles: number;
}

export interface WaypointBenchmarkResult {
  poiId: string;
  name: string;
  regionId: string;
  samples: number;
  avgFps: number;
  onePercentLowFps: number;
  p99Fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  avgDrawCalls: number;
  avgTriangles: number;
  loadedChunks: number;
}

export interface BenchmarkReport {
  version: string;
  timestampIso: string;
  userAgent: string;
  gpuRenderer: string;
  viewport: { width: number; height: number; dpr: number };
  qualityPreset: string;
  methodology: {
    percentileMethod: 'nearest-rank (ceil(p * n) - 1)';
    onePercentLowMethod: '1000 / mean(slowest ceil(0.01 * n) frames)';
    p99FpsMethod: '1000 / p99FrameMs';
    warmupExcludedSec: number;
  };
  overall: {
    totalFrames: number;
    avgFps: number;
    onePercentLowFps: number;
    p99Fps: number;
    avgFrameMs: number;
    p95FrameMs: number;
    p99FrameMs: number;
    peakDrawCalls: number;
    peakTriangles: number;
  };
  waypoints: WaypointBenchmarkResult[];
}

export const DEFAULT_BENCHMARK_WAYPOINTS: BenchmarkWaypoint[] = [
  { poiId: 'meridian-city', name: 'Meridian City', regionId: 'meridian', x: -350, z: -200, durationSec: 3.0 },
  { poiId: 'cloudrest-observatory', name: 'Cloudrest Observatory', regionId: 'frostpeak', x: -1800, z: -1850, durationSec: 2.5 },
  { poiId: 'northglass-port', name: 'Northglass Port', regionId: 'glasswater', x: 1400, z: -1900, durationSec: 2.5 },
  { poiId: 'redstone-quarry', name: 'Redstone Quarry', regionId: 'emberline', x: -1900, z: 1000, durationSec: 2.5 },
  { poiId: 'palmgrove-resort', name: 'Palmgrove Resort', regionId: 'suncoast', x: 1950, z: 1100, durationSec: 2.5 }
];

/**
 * Nearest-rank percentile index for a sorted ascending array of length `n`.
 * For p in (0, 1], returns clamp(ceil(p * n) - 1, 0, n - 1).
 * Example: for n = 100, P95 -> index 94 (95th value), P99 -> index 98 (99th value).
 */
export function nearestRankIndex(n: number, percentile: number): number {
  if (n <= 1) return 0;
  const idx = Math.ceil(percentile * n) - 1;
  return Math.max(0, Math.min(n - 1, idx));
}

/**
 * Computes statistically consistent frame-time summaries:
 * - `p95FrameMs`, `p99FrameMs`: nearest-rank percentiles on ascending sorted frame times
 * - `p99Fps`: 1000 / p99FrameMs (percentile-derived FPS)
 * - `onePercentLowFps`: 1000 / mean(slowest k frames), where k = max(1, ceil(0.01 * n))
 */
export function summarizeSamples(samples: BenchmarkSample[]): SampleSummary {
  if (samples.length === 0) {
    return {
      avgFps: 0,
      onePercentLowFps: 0,
      p99Fps: 0,
      avgFrameMs: 0,
      p95FrameMs: 0,
      p99FrameMs: 0,
      avgDrawCalls: 0,
      avgTriangles: 0,
      peakDrawCalls: 0,
      peakTriangles: 0
    };
  }

  const n = samples.length;
  const frameTimes = samples.map((s) => Math.max(0.1, s.frameMs)).sort((a, b) => a - b);
  const sumMs = frameTimes.reduce((acc, v) => acc + v, 0);
  const avgFrameMs = sumMs / n;

  const p95FrameMs = frameTimes[nearestRankIndex(n, 0.95)];
  const p99FrameMs = frameTimes[nearestRankIndex(n, 0.99)];

  // Slowest 1% tail average (true 1% low FPS)
  const tailCount = Math.max(1, Math.ceil(n * 0.01));
  let tailSum = 0;
  for (let i = n - tailCount; i < n; i++) {
    tailSum += frameTimes[i];
  }
  const slowest1PctMeanMs = tailSum / tailCount;

  let sumCalls = 0;
  let sumTris = 0;
  let peakDrawCalls = 0;
  let peakTriangles = 0;
  for (const s of samples) {
    sumCalls += s.drawCalls;
    sumTris += s.triangles;
    if (s.drawCalls > peakDrawCalls) peakDrawCalls = s.drawCalls;
    if (s.triangles > peakTriangles) peakTriangles = s.triangles;
  }

  return {
    avgFps: Math.round(1000 / avgFrameMs),
    onePercentLowFps: Math.round(1000 / slowest1PctMeanMs),
    p99Fps: Math.round(1000 / p99FrameMs),
    avgFrameMs: Number(avgFrameMs.toFixed(2)),
    p95FrameMs: Number(p95FrameMs.toFixed(2)),
    p99FrameMs: Number(p99FrameMs.toFixed(2)),
    avgDrawCalls: Math.round(sumCalls / n),
    avgTriangles: Math.round(sumTris / n),
    peakDrawCalls,
    peakTriangles
  };
}

export class BenchmarkRunner {
  private readonly waypoints: BenchmarkWaypoint[];
  private readonly warmupSec = 0.4;
  private running = false;
  private waypointIdx = 0;
  private waypointElapsed = 0;
  private currentSamples: BenchmarkSample[] = [];
  private allSamples: BenchmarkSample[] = [];
  private results: WaypointBenchmarkResult[] = [];

  constructor(waypoints: BenchmarkWaypoint[] = DEFAULT_BENCHMARK_WAYPOINTS) {
    this.waypoints = waypoints;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(): BenchmarkWaypoint {
    this.running = true;
    this.waypointIdx = 0;
    this.waypointElapsed = 0;
    this.currentSamples = [];
    this.allSamples = [];
    this.results = [];
    return this.waypoints[0];
  }

  public recordFrame(
    dtSec: number,
    sample: BenchmarkSample
  ): {
    completed: boolean;
    nextWaypoint?: BenchmarkWaypoint;
  } {
    if (!this.running) return { completed: false };

    this.waypointElapsed += dtSec;
    if (this.waypointElapsed >= this.warmupSec) {
      this.currentSamples.push(sample);
      this.allSamples.push(sample);
    }

    const wp = this.waypoints[this.waypointIdx];
    if (this.waypointElapsed >= wp.durationSec) {
      const summary = summarizeSamples(this.currentSamples);
      this.results.push({
        poiId: wp.poiId,
        name: wp.name,
        regionId: wp.regionId,
        samples: this.currentSamples.length,
        avgFps: summary.avgFps,
        onePercentLowFps: summary.onePercentLowFps,
        p99Fps: summary.p99Fps,
        avgFrameMs: summary.avgFrameMs,
        p95FrameMs: summary.p95FrameMs,
        p99FrameMs: summary.p99FrameMs,
        avgDrawCalls: summary.avgDrawCalls,
        avgTriangles: summary.avgTriangles,
        loadedChunks: sample.loadedChunks
      });

      this.waypointIdx++;
      this.waypointElapsed = 0;
      this.currentSamples = [];

      if (this.waypointIdx >= this.waypoints.length) {
        this.running = false;
        return { completed: true };
      }

      return { completed: false, nextWaypoint: this.waypoints[this.waypointIdx] };
    }

    return { completed: false };
  }

  public buildReport(meta: {
    gpuRenderer: string;
    qualityPreset: string;
    width: number;
    height: number;
    dpr: number;
    userAgent?: string;
  }): BenchmarkReport {
    const overall = summarizeSamples(this.allSamples);
    return {
      version: WORLD_CONFIG.version,
      timestampIso: new Date().toISOString(),
      userAgent: meta.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : 'node'),
      gpuRenderer: meta.gpuRenderer,
      viewport: { width: meta.width, height: meta.height, dpr: meta.dpr },
      qualityPreset: meta.qualityPreset,
      methodology: {
        percentileMethod: 'nearest-rank (ceil(p * n) - 1)',
        onePercentLowMethod: '1000 / mean(slowest ceil(0.01 * n) frames)',
        p99FpsMethod: '1000 / p99FrameMs',
        warmupExcludedSec: this.warmupSec
      },
      overall: {
        totalFrames: this.allSamples.length,
        avgFps: overall.avgFps,
        onePercentLowFps: overall.onePercentLowFps,
        p99Fps: overall.p99Fps,
        avgFrameMs: overall.avgFrameMs,
        p95FrameMs: overall.p95FrameMs,
        p99FrameMs: overall.p99FrameMs,
        peakDrawCalls: overall.peakDrawCalls,
        peakTriangles: overall.peakTriangles
      },
      waypoints: [...this.results]
    };
  }

  public static findPOIForWaypoint(wp: BenchmarkWaypoint) {
    return POI_DATA.find((p) => p.id === wp.poiId) ?? POI_DATA[0];
  }
}
