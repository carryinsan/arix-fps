import fs from 'node:fs';
import path from 'node:path';
import { WORLD_CONFIG } from '../config/world.config';
import { describe, it, expect } from 'vitest';
import {
  BenchmarkRunner,
  DEFAULT_BENCHMARK_WAYPOINTS,
  nearestRankIndex,
  summarizeSamples
} from '../quality/BenchmarkRunner';

describe('VEYRA V3.9 Deterministic 5-Region GPU Benchmark Runner & Percentile Math', () => {
  it('computes exact nearest-rank percentile indices for integer and non-integer positions', () => {
    expect(nearestRankIndex(100, 0.95)).toBe(94); // 95th sorted item (0-indexed)
    expect(nearestRankIndex(100, 0.99)).toBe(98); // 99th sorted item (0-indexed)
    expect(nearestRankIndex(100, 1.0)).toBe(99);
    expect(nearestRankIndex(200, 0.99)).toBe(197); // ceil(198) - 1 = 197
    expect(nearestRankIndex(1, 0.99)).toBe(0);
  });

  it('distinguishes true 1% low FPS (mean of slowest 1% frames) from P99-derived FPS', () => {
    // 200 frames: 198 frames at 10ms, 199th (P99) at 20ms, 200th (worst) at 40ms.
    // Nearest-rank P99 (index 197 -> 198th item) = 10ms? Wait:
    // Let's make 197 frames at 10ms, index 197 (198th, P99) = 20ms, index 198 = 30ms, index 199 = 50ms.
    // Slowest 1% (ceil(200 * 0.01) = 2 frames): [30ms, 50ms] -> mean = 40ms -> 1% low FPS = 25 FPS.
    // Nearest-rank P99 (index 197): 20ms -> P99 FPS = 50 FPS.
    const samples = Array.from({ length: 200 }, (_, i) => ({
      frameMs: i === 199 ? 50 : i === 198 ? 30 : i === 197 ? 20 : 10,
      drawCalls: 120 + (i % 10),
      triangles: 180000 + i * 100,
      loadedChunks: 25
    }));

    const s = summarizeSamples(samples);
    expect(s.p99FrameMs).toBe(20);
    expect(s.p99Fps).toBe(50);
    expect(s.onePercentLowFps).toBe(25);
    expect(s.peakDrawCalls).toBe(129);
    expect(s.peakTriangles).toBe(199900);
  });

  it('steps through all 5 regional waypoints and builds a structured BenchmarkReport with methodology', () => {
    const runner = new BenchmarkRunner(DEFAULT_BENCHMARK_WAYPOINTS);
    const first = runner.start();
    expect(first.poiId).toBe('meridian-city');
    expect(runner.isRunning()).toBe(true);

    let completed = false;
    let visitedWaypoints = 1;

    for (let tick = 0; tick < 1200 && !completed; tick++) {
      const res = runner.recordFrame(1 / 60, {
        frameMs: 16.67,
        drawCalls: 145,
        triangles: 210000,
        loadedChunks: 25
      });
      if (res.nextWaypoint) visitedWaypoints++;
      if (res.completed) completed = true;
    }

    expect(completed).toBe(true);
    expect(visitedWaypoints).toBe(5);
    expect(runner.isRunning()).toBe(false);

    const report = runner.buildReport({
      gpuRenderer: 'Test-GPU',
      qualityPreset: 'medium',
      width: 1920,
      height: 1080,
      dpr: 1
    });

    expect(report.waypoints.length).toBe(5);
    expect(report.overall.totalFrames).toBeGreaterThan(500);
    expect(report.overall.avgFps).toBe(60);
    expect(report.overall.onePercentLowFps).toBe(60);
    expect(report.overall.p99Fps).toBe(60);
    expect(report.methodology.percentileMethod).toBe('nearest-rank (ceil(p * n) - 1)');
    expect(report.version).toContain('9.1.0');
  });

  it('keeps package.json version and WORLD_CONFIG.version synchronized at 8.0.0', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe('9.1.0');
    expect(WORLD_CONFIG.version).toContain(pkg.version);
  });
});
