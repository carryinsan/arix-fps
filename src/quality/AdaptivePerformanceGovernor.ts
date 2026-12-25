import type { QualityPreset } from '../config/world.config';

export interface AdaptivePerformanceTelemetry {
  isMobileOrWeakDevice: boolean;
  dynamicScale: number;
  shadowUpdateInterval: number;
  lootCullMeters: number;
  rollingFps: number;
}

/**
 * V4.0 Weak-Phone & Mobile Precision Performance Governor:
 * - Auto-detects budget/mobile hardware on startup so low-end phones boot straight into
 *   smooth, lag-free rendering without sacrificing solid opaque interiors or identifiable loot.
 * - Continuously monitors rolling frame time and applies gentle Dynamic Resolution Scaling (DRS)
 *   plus shadow-map update throttling so frame pacing stays steady even on entry-level GPUs.
 */
export class AdaptivePerformanceGovernor {
  private readonly isWeak: boolean;
  private dynamicScale = 1.0;
  private shadowUpdateInterval = 2;
  private lootCullMeters = 85;
  private frameCounter = 0;
  private accumDt = 0;
  private rollingFps = 60;

  constructor() {
    this.isWeak = AdaptivePerformanceGovernor.detectWeakDevice();
    if (this.isWeak) {
      this.dynamicScale = 0.85;
      this.shadowUpdateInterval = 4;
      this.lootCullMeters = 62;
    }
  }

  public static detectWeakDevice(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
    const cores = navigator.hardwareConcurrency ?? 8;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    return isMobileUA || cores <= 4 || mem <= 4;
  }

  public getRecommendedPreset(): QualityPreset {
    return this.isWeak ? 'low' : 'medium';
  }

  /**
   * Evaluates rolling frame time every ~0.75s and returns updated dynamic scale if changed.
   */
  public recordFrame(dt: number, maxPixelRatio: number): {
    changed: boolean;
    targetPixelRatio: number;
    shouldUpdateShadows: boolean;
    lootCullMeters: number;
  } {
    this.frameCounter++;
    this.accumDt += Math.min(dt, 0.25);

    const shouldUpdateShadows = this.frameCounter % this.shadowUpdateInterval === 0;
    let changed = false;

    if (this.accumDt >= 0.75) {
      const fps = this.frameCounter / this.accumDt;
      this.rollingFps = Math.round(fps);
      this.frameCounter = 0;
      this.accumDt = 0;

      if (fps < 44 && this.dynamicScale > 0.72) {
        this.dynamicScale = Math.max(0.72, Number((this.dynamicScale - 0.08).toFixed(2)));
        this.shadowUpdateInterval = 4;
        this.lootCullMeters = 58;
        changed = true;
      } else if (fps > 56 && this.dynamicScale < 1.0) {
        this.dynamicScale = Math.min(1.0, Number((this.dynamicScale + 0.05).toFixed(2)));
        this.shadowUpdateInterval = this.isWeak ? 3 : 2;
        this.lootCullMeters = this.isWeak ? 68 : 85;
        changed = true;
      }
    }

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const targetPixelRatio = Math.max(0.65, Math.min(dpr, maxPixelRatio) * this.dynamicScale);

    return {
      changed,
      targetPixelRatio,
      shouldUpdateShadows,
      lootCullMeters: this.lootCullMeters
    };
  }

  public getTelemetry(): AdaptivePerformanceTelemetry {
    return {
      isMobileOrWeakDevice: this.isWeak,
      dynamicScale: this.dynamicScale,
      shadowUpdateInterval: this.shadowUpdateInterval,
      lootCullMeters: this.lootCullMeters,
      rollingFps: this.rollingFps
    };
  }
}
