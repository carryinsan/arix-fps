import { REGIONS, WORLD_CONFIG } from '../config/world.config';
import { POI_DATA, type POIDefinition } from '../world/locations/poi.data';
import { worldToNormalizedMap } from './WorldOverview';

/**
 * Corner tactical minimap rendered during First-Person exploration,
 * centered on the player with heading cone, nearby POIs, and active landmark bearing.
 */
export class MiniMap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseMapCanvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, baseMapCanvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create 2D context for MiniMap');
    this.ctx = ctx;
    this.baseMapCanvas = baseMapCanvas;
  }

  public update(
    px: number,
    pz: number,
    headingDeg: number,
    targetPoi: POIDefinition | null
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.clearRect(0, 0, w, h);

    // Zoomed crop around player (shows ~1200m radius)
    const viewMeters = 1800;
    const scale = w / viewMeters; // pixels per metre
    const { u, v } = worldToNormalizedMap(px, pz);
    const fullMapPx = WORLD_CONFIG.sizeMeters * scale;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#091826';
    ctx.fillRect(0, 0, w, h);

    ctx.drawImage(
      this.baseMapCanvas,
      cx - u * fullMapPx,
      cy - v * fullMapPx,
      fullMapPx,
      fullMapPx
    );

    // Draw nearby POI dots
    for (const poi of POI_DATA) {
      const dx = (poi.x - px) * scale;
      const dz = (poi.z - pz) * scale;
      if (Math.hypot(dx, dz) > cx) continue;

      const isTarget = targetPoi?.id === poi.id;
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dz, isTarget ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isTarget ? '#facc15' : REGIONS[poi.region].accentColor;
      ctx.fill();
      ctx.strokeStyle = '#081018';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Waypoint bearing line to selected landmark
    if (targetPoi) {
      const dx = (targetPoi.x - px) * scale;
      const dz = (targetPoi.z - pz) * scale;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx, cy + dz);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Player heading cone
    const rad = ((headingDeg - 90) * Math.PI) / 180;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 28, rad - 0.42, rad + 0.42);
    ctx.closePath();
    ctx.fill();

    // Player dot
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();

    // Compass ring & N indicator
    ctx.strokeStyle = 'rgba(148, 189, 224, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 13);
  }
}
