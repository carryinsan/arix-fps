import { REGIONS, WORLD_CONFIG } from '../config/world.config';
import { POI_DATA, type POIDefinition } from '../world/locations/poi.data';
import { worldToNormalizedMap } from './WorldOverview';

export interface RadarEnemyDot {
  x: number;
  z: number;
  alive: boolean;
  isTeammate?: boolean;
  state?: 'alive' | 'knocked' | 'dead';
}

export interface RadarPoint {
  x: number;
  z: number;
}

export interface RadarSafeZone {
  centerX: number;
  centerZ: number;
  radius: number;
  active: boolean;
}

/**
 * Corner tactical minimap rendered during gameplay (top-left, completely unobstructed),
 * centered on the player with heading cone, nearby POIs, advancing Safe Zone ring,
 * gold Map Shop squares, cyan Launch Pad rings, cyan Squad Teammates, and uncongested red enemy dots.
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
    targetPoi: POIDefinition | null,
    safeZone?: RadarSafeZone,
    combatants?: readonly RadarEnemyDot[],
    shops?: readonly RadarPoint[],
    launchPads?: readonly RadarPoint[]
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.clearRect(0, 0, w, h);

    // Zoomed crop around player (~900m radius visible)
    const viewMeters = 1800;
    const scale = w / viewMeters;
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

    const maxR = cx - 4;

    // Draw nearby POI dots
    for (const poi of POI_DATA) {
      const dx = (poi.x - px) * scale;
      const dz = (poi.z - pz) * scale;
      if (Math.hypot(dx, dz) > cx) continue;

      const isTarget = targetPoi?.id === poi.id;
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dz, isTarget ? 4.0 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle = isTarget ? '#facc15' : REGIONS[poi.region].accentColor;
      ctx.fill();
      ctx.strokeStyle = '#081018';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    // Glowing Map Shops (gold squares)
    if (shops && shops.length > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (let i = 0; i < shops.length; i++) {
        const dx = (shops[i].x - px) * scale;
        const dz = (shops[i].z - pz) * scale;
        if (dx * dx + dz * dz > maxR * maxR) continue;
        ctx.fillRect(cx + dx - 3, cy + dz - 3, 6, 6);
        ctx.strokeRect(cx + dx - 3, cy + dz - 3, 6, 6);
      }
    }

    // Glowing Launch Pads (cyan rings)
    if (launchPads && launchPads.length > 0) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < launchPads.length; i++) {
        const dx = (launchPads[i].x - px) * scale;
        const dz = (launchPads[i].z - pz) * scale;
        if (dx * dx + dz * dz > maxR * maxR) continue;
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dz, 3.3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Waypoint bearing line to selected landmark
    if (targetPoi) {
      const dx = (targetPoi.x - px) * scale;
      const dz = (targetPoi.z - pz) * scale;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx, cy + dz);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Advancing Safe Zone circle on minimap
    if (safeZone && safeZone.active && safeZone.radius > 0) {
      const zdx = (safeZone.centerX - px) * scale;
      const zdz = (safeZone.centerZ - pz) * scale;
      const zRadPx = safeZone.radius * scale;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cx + zdx, cy + zdz, zRadPx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Enemy red dots & Squad Teammate cyan dots
    if (combatants && combatants.length > 0) {
      // Enemies first (small crisp 1.7px red dots so 400P never looks congested)
      ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
      for (let i = 0; i < combatants.length; i++) {
        const e = combatants[i];
        if (!e.alive || e.isTeammate) continue;
        const dx = (e.x - px) * scale;
        const dz = (e.z - pz) * scale;
        if (dx * dx + dz * dz > maxR * maxR) continue;
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dz, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Squad Teammates on top (larger cyan dots, amber if knocked)
      for (let i = 0; i < combatants.length; i++) {
        const t = combatants[i];
        if (!t.alive || !t.isTeammate) continue;
        const dx = (t.x - px) * scale;
        const dz = (t.z - pz) * scale;
        const clampedD = Math.hypot(dx, dz);
        const factor = clampedD > maxR ? maxR / clampedD : 1;
        const tx = cx + dx * factor;
        const ty = cy + dz * factor;
        ctx.beginPath();
        ctx.arc(tx, ty, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = t.state === 'knocked' ? '#f59e0b' : '#22d3ee';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Player heading cone
    const rad = ((headingDeg - 90) * Math.PI) / 180;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 26, rad - 0.42, rad + 0.42);
    ctx.closePath();
    ctx.fill();

    // Player dot
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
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
