import type { QualitySettings } from '../config/world.config';

export type ContentLOD = 'detailed' | 'simplified' | 'unloaded';

/**
 * Centralized LOD distance policy with hysteresis to prevent LOD thrashing
 * across terrain chunks, 20 POI districts, and environmental props.
 */
export class LODManager {
  private detailedRadius: number;
  private simplifiedRadius: number;
  private readonly hysteresis = 65;

  constructor(quality: QualitySettings) {
    this.detailedRadius = quality.lodHighRadius + 160;
    this.simplifiedRadius = quality.lodMediumRadius + 650;
  }

  public setQuality(quality: QualitySettings): void {
    this.detailedRadius = quality.lodHighRadius + 160;
    this.simplifiedRadius = quality.lodMediumRadius + 650;
  }

  public evaluateDistrictLOD(
    distanceMeters: number,
    current: ContentLOD
  ): ContentLOD {
    const h = this.hysteresis;

    if (current === 'detailed') {
      if (distanceMeters > this.simplifiedRadius + h) return 'unloaded';
      if (distanceMeters > this.detailedRadius + h) return 'simplified';
      return 'detailed';
    }

    if (current === 'simplified') {
      if (distanceMeters < this.detailedRadius - h) return 'detailed';
      if (distanceMeters > this.simplifiedRadius + h) return 'unloaded';
      return 'simplified';
    }

    // Currently unloaded
    if (distanceMeters < this.detailedRadius) return 'detailed';
    if (distanceMeters < this.simplifiedRadius) return 'simplified';
    return 'unloaded';
  }

  public getRadii(): { detailed: number; simplified: number } {
    return {
      detailed: this.detailedRadius,
      simplified: this.simplifiedRadius
    };
  }
}
