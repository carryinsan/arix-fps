import type { EngineTelemetry } from '../engine/WorldEngine';
import type { POIDefinition } from '../world/locations/poi.data';

/**
 * First-Person Exploration HUD: region & nearest location readout, X/Y/Z coordinates,
 * compass heading, distance to selected landmark, and pointer-lock prompt.
 */
export class ExplorerHUD {
  private readonly regionEl: HTMLElement;
  private readonly poiEl: HTMLElement;
  private readonly coordsEl: HTMLElement;
  private readonly compassEl: HTMLElement;
  private readonly waypointEl: HTMLElement;
  private readonly lockPromptEl: HTMLElement;

  constructor(
    regionEl: HTMLElement,
    poiEl: HTMLElement,
    coordsEl: HTMLElement,
    compassEl: HTMLElement,
    waypointEl: HTMLElement,
    lockPromptEl: HTMLElement
  ) {
    this.regionEl = regionEl;
    this.poiEl = poiEl;
    this.coordsEl = coordsEl;
    this.compassEl = compassEl;
    this.waypointEl = waypointEl;
    this.lockPromptEl = lockPromptEl;
  }

  public setPointerLocked(locked: boolean): void {
    this.lockPromptEl.classList.toggle('hidden', locked);
  }

  public update(telemetry: EngineTelemetry, selectedPoi: POIDefinition | null): void {
    const { region, nearestPOI, nearestPOIDistance } = telemetry.context;
    this.regionEl.textContent = `${region.name} · ${region.subtitle}`;
    this.regionEl.style.color = region.accentColor;

    this.poiEl.textContent =
      nearestPOIDistance < 220
        ? nearestPOI.name
        : `Near ${nearestPOI.name} (${Math.round(nearestPOIDistance)}m)`;

    const { x, y, z } = telemetry.position;
    this.coordsEl.textContent = `X ${Math.round(x)}m  •  Y ${Math.round(y)}m  •  Z ${Math.round(z)}m`;

    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const cardinal = dirs[Math.round(telemetry.headingDeg / 45) % 8];
    this.compassEl.textContent = `${cardinal}  ${String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°`;

    if (selectedPoi) {
      const dist = Math.round(Math.hypot(selectedPoi.x - x, selectedPoi.z - z));
      this.waypointEl.textContent = `Target: ${selectedPoi.name} (${dist}m)`;
    }
  }
}
