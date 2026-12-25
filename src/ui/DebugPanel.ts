import type { EngineTelemetry } from '../engine/WorldEngine';

/**
 * V3.9 Toggleable Performance, Streaming, Asset & Physics Telemetry Panel (F3)
 * with built-in 5-Region GPU Benchmark trigger.
 */
export class DebugPanel {
  private readonly panelEl: HTMLElement;
  private readonly onRunBenchmark?: () => void;
  private visible = false;
  private benchmarkStatus = '';

  constructor(panelEl: HTMLElement, onRunBenchmark?: () => void) {
    this.panelEl = panelEl;
    this.onRunBenchmark = onRunBenchmark;
    this.panelEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.id === 'btn-run-gpu-benchmark') {
        this.onRunBenchmark?.();
      }
    });
  }

  public setBenchmarkStatus(status: string): void {
    this.benchmarkStatus = status;
  }

  public toggle(): void {
    this.visible = !this.visible;
    this.panelEl.classList.toggle('hidden', !this.visible);
  }

  public update(t: EngineTelemetry): void {
    if (!this.visible) return;
    this.panelEl.innerHTML = `
      <div class="debug-title">VEYRA V3.9 TELEMETRY (F3)</div>
      <div class="debug-row"><span>FPS (1% Low)</span><strong>${t.fps} (${t.onePercentLowFps})</strong></div>
      <div class="debug-row"><span>Frame (P95)</span><strong>${t.frameTimeMs}ms (${t.p95FrameMs}ms)</strong></div>
      <div class="debug-row"><span>Draw Calls</span><strong>${t.drawCalls}</strong></div>
      <div class="debug-row"><span>Triangles</span><strong>${t.triangles.toLocaleString()}</strong></div>
      <div class="debug-row"><span>Terrain Chunks</span><strong>${t.loadedChunks} / 256</strong></div>
      <div class="debug-row"><span>Districts (Hi/Lo)</span><strong>${t.detailedDistricts} / ${t.simplifiedDistricts}</strong></div>
      <div class="debug-row"><span>GLB / PBR Cache</span><strong>${t.assets.cachedModels}m / ${t.assets.cachedTextures}t</strong></div>
      <div class="debug-row"><span>Disposed Geoms</span><strong>${t.disposedGeometries}</strong></div>
      <div class="debug-row"><span>Rapier Physics</span><strong>${t.physicsReady ? 'ACTIVE (60Hz)' : 'INIT'}</strong></div>
      <div class="debug-row"><span>Heightfields / Boxes</span><strong>${t.terrainColliders} / ${t.staticColliders}</strong></div>
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.12);">
        <button id="btn-run-gpu-benchmark" class="btn-ghost" style="width:100%;font-size:11px;padding:5px 8px;">
          ${this.benchmarkStatus || 'Run 5-Region GPU Benchmark'}
        </button>
      </div>
    `;
  }
}
