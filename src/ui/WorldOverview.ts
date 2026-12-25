import {
  HIGHWAY_LOOPS,
  RAILWAY_PATH,
  REGIONS,
  RIVER_PATH,
  WORLD_CONFIG,
  type RegionId
} from '../config/world.config';
import { POI_DATA, type POIDefinition } from '../world/locations/poi.data';
import type { VeyraHeightmap } from '../world/terrain/Heightmap';

/** Pure coordinate projection helpers (verified by coordinates.test.ts). */
export function worldToNormalizedMap(wx: number, wz: number): { u: number; v: number } {
  const u = (wx + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.sizeMeters;
  const v = (wz + WORLD_CONFIG.halfSizeMeters) / WORLD_CONFIG.sizeMeters;
  return { u, v };
}

export function normalizedMapToWorld(u: number, v: number): { x: number; z: number } {
  const x = u * WORLD_CONFIG.sizeMeters - WORLD_CONFIG.halfSizeMeters;
  const z = v * WORLD_CONFIG.sizeMeters - WORLD_CONFIG.halfSizeMeters;
  return { x, z };
}

/**
 * Renders a pre-baked topographic heightmap + contour + region-tinted canvas
 * directly from the live VeyraHeightmap (shared by WorldOverview & MiniMap).
 */
export function renderTopographicBaseCanvas(
  heightmap: VeyraHeightmap,
  resolution = 640
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const img = ctx.createImageData(resolution, resolution);
  const regionRgb: Record<RegionId, [number, number, number]> = {
    frostpeak: [124, 181, 217],
    glasswater: [60, 174, 163],
    meridian: [216, 174, 84],
    emberline: [212, 112, 74],
    suncoast: [84, 184, 134]
  };

  const step = WORLD_CONFIG.sizeMeters / resolution;

  for (let py = 0; py < resolution; py++) {
    const wz = -WORLD_CONFIG.halfSizeMeters + (py + 0.5) * step;
    for (let px = 0; px < resolution; px++) {
      const wx = -WORLD_CONFIG.halfSizeMeters + (px + 0.5) * step;
      const h = heightmap.getHeight(wx, wz);
      const idx = (py * resolution + px) * 4;

      if (h <= WORLD_CONFIG.seaLevel) {
        const depthT = Math.min(1, Math.abs(h) / 28);
        img.data[idx] = Math.round(18 + (1 - depthT) * 26);
        img.data[idx + 1] = Math.round(44 + (1 - depthT) * 58);
        img.data[idx + 2] = Math.round(74 + (1 - depthT) * 66);
        img.data[idx + 3] = 255;
      } else {
        const n = heightmap.getNormal(wx, wz, 8.0);
        const reg = heightmap.getDominantRegion(wx, wz);
        const base = regionRgb[reg];

        const shade = Math.max(0.55, Math.min(1.25, 0.78 + (n.x * -0.55 + n.z * -0.55 + n.y * 0.45) * 0.5));
        const elevLift = Math.min(1, h / 650) * 58;

        const contourMod = h % 50;
        const isContour = contourMod < 2.2 || contourMod > 47.8;
        const contourFactor = isContour ? 0.78 : 1.0;

        const snowMix = h > 440 ? Math.min(0.65, (h - 440) / 180) : 0;

        let r = (base[0] * 0.72 + elevLift) * shade * contourFactor;
        let g = (base[1] * 0.72 + elevLift) * shade * contourFactor;
        let b = (base[2] * 0.72 + elevLift) * shade * contourFactor;

        r = r * (1 - snowMix) + 235 * snowMix;
        g = g * (1 - snowMix) + 242 * snowMix;
        b = b * (1 - snowMix) + 248 * snowMix;

        if (h < 3.2) {
          r = 212;
          g = 198;
          b = 158;
        }

        img.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
        img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        img.data[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export interface WorldOverviewCallbacks {
  onSelectPOI: (poi: POIDefinition) => void;
  onExplorePOI: (poi: POIDefinition) => void;
  onExploreCoordinates: (wx: number, wz: number) => void;
}

/**
 * Interactive Mode A: Full Island Overview Map with pan, zoom, 5 region overlays,
 * roads, railway, rivers, Safe Zone, Map Shops, Launch Pads, Squad Teammates, and 400P enemy dots.
 */
export class WorldOverview {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseMapCanvas: HTMLCanvasElement;
  private readonly heightmap: VeyraHeightmap;
  private readonly callbacks: WorldOverviewCallbacks;
  private readonly cursorReadoutEl: HTMLElement | null;

  private zoom = 1.0;
  private panX = 0;
  private panY = 0;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;

  private selectedPoiId: string | null = 'meridian-city';
  private hoveredPoiId: string | null = null;
  private activeRegionFilter: RegionId | 'all' = 'all';
  private playerPos: { x: number; z: number } = { x: 0, z: 0 };
  private radarCombatants: readonly { x: number; z: number; alive: boolean; isTeammate?: boolean; state?: 'alive' | 'knocked' | 'dead' }[] = [];
  private radarShops: readonly { x: number; z: number }[] = [];
  private radarLaunchPads: readonly { x: number; z: number }[] = [];
  private radarSafeZone: { centerX: number; centerZ: number; radius: number; active: boolean } | null = null;
  private visible = true;

  constructor(
    canvas: HTMLCanvasElement,
    baseMapCanvas: HTMLCanvasElement,
    heightmap: VeyraHeightmap,
    cursorReadoutEl: HTMLElement | null,
    callbacks: WorldOverviewCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize 2D context for WorldOverview');
    this.ctx = ctx;
    this.baseMapCanvas = baseMapCanvas;
    this.heightmap = heightmap;
    this.cursorReadoutEl = cursorReadoutEl;
    this.callbacks = callbacks;

    this.bindEvents();
    this.resize();
    this.render();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.resize();
      this.render();
    }
  }

  public setSelectedPOI(poiId: string | null, centerOnPoi = false): void {
    this.selectedPoiId = poiId;
    if (centerOnPoi && poiId) {
      const poi = POI_DATA.find((p) => p.id === poiId);
      if (poi) {
        const { u, v } = worldToNormalizedMap(poi.x, poi.z);
        const mapSize = this.getMapRenderSize();
        this.panX = -(u - 0.5) * mapSize;
        this.panY = -(v - 0.5) * mapSize;
      }
    }
    this.render();
  }

  public setRegionFilter(region: RegionId | 'all'): void {
    this.activeRegionFilter = region;
    this.render();
  }

  public setPlayerPosition(x: number, z: number): void {
    this.playerPos = { x, z };
    if (this.visible) this.render();
  }

  public setMatchRadar(
    combatants: readonly { x: number; z: number; alive: boolean; isTeammate?: boolean; state?: 'alive' | 'knocked' | 'dead' }[],
    safeZone: { centerX: number; centerZ: number; radius: number; active: boolean } | null,
    shops: readonly { x: number; z: number }[] = [],
    launchPads: readonly { x: number; z: number }[] = []
  ): void {
    this.radarCombatants = combatants;
    this.radarSafeZone = safeZone;
    this.radarShops = shops;
    this.radarLaunchPads = launchPads;
  }

  public resetView(): void {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.render();
  }

  public zoomBy(factor: number): void {
    this.zoom = Math.max(0.8, Math.min(4.5, this.zoom * factor));
    this.render();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private getMapRenderSize(): number {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return Math.min(w, h) * 0.84 * this.zoom;
  }

  private worldToScreen(wx: number, wz: number): { sx: number; sy: number } {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const mapSize = this.getMapRenderSize();
    const { u, v } = worldToNormalizedMap(wx, wz);
    const left = w * 0.5 - mapSize * 0.5 + this.panX;
    const top = h * 0.5 - mapSize * 0.5 + this.panY;
    return { sx: left + u * mapSize, sy: top + v * mapSize };
  }

  private screenToWorld(sx: number, sy: number): { x: number; z: number } {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const mapSize = this.getMapRenderSize();
    const left = w * 0.5 - mapSize * 0.5 + this.panX;
    const top = h * 0.5 - mapSize * 0.5 + this.panY;
    const u = (sx - left) / mapSize;
    const v = (sy - top) / mapSize;
    return normalizedMapToWorld(u, v);
  }

  public render(): void {
    if (!this.visible) return;
    const ctx = this.ctx;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const mapSize = this.getMapRenderSize();
    const left = w * 0.5 - mapSize * 0.5 + this.panX;
    const top = h * 0.5 - mapSize * 0.5 + this.panY;

    ctx.fillStyle = '#091826';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, mapSize, mapSize, 12);
    ctx.clip();

    ctx.drawImage(this.baseMapCanvas, left, top, mapSize, mapSize);

    // Coordinate grid lines every 1000m
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let g = -2000; g <= 2000; g += 1000) {
      const p1 = this.worldToScreen(g, -2500);
      const p2 = this.worldToScreen(g, 2500);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      const p3 = this.worldToScreen(-2500, g);
      const p4 = this.worldToScreen(2500, g);
      ctx.beginPath();
      ctx.moveTo(p3.sx, p3.sy);
      ctx.lineTo(p4.sx, p4.sy);
      ctx.stroke();
    }

    // River System
    ctx.strokeStyle = 'rgba(69, 186, 224, 0.85)';
    ctx.lineWidth = Math.max(2, 3.2 * this.zoom);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    RIVER_PATH.forEach((pt, i) => {
      const s = this.worldToScreen(pt.x, pt.z);
      if (i === 0) ctx.moveTo(s.sx, s.sy);
      else ctx.lineTo(s.sx, s.sy);
    });
    ctx.stroke();

    // Highways
    ctx.strokeStyle = 'rgba(245, 236, 210, 0.72)';
    ctx.lineWidth = Math.max(1.4, 2.0 * this.zoom);
    for (const loop of HIGHWAY_LOOPS) {
      ctx.beginPath();
      loop.forEach((pt, i) => {
        const s = this.worldToScreen(pt.x, pt.z);
        if (i === 0) ctx.moveTo(s.sx, s.sy);
        else ctx.lineTo(s.sx, s.sy);
      });
      ctx.stroke();
    }

    // Railway
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 30, 38, 0.9)';
    ctx.lineWidth = Math.max(1.5, 2.1 * this.zoom);
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    RAILWAY_PATH.forEach((pt, i) => {
      const s = this.worldToScreen(pt.x, pt.z);
      if (i === 0) ctx.moveTo(s.sx, s.sy);
      else ctx.lineTo(s.sx, s.sy);
    });
    ctx.stroke();
    ctx.restore();

    // Region watermarks
    const regionLabels: { id: RegionId; x: number; z: number }[] = [
      { id: 'frostpeak', x: -1480, z: -1350 },
      { id: 'glasswater', x: 1620, z: -1280 },
      { id: 'meridian', x: -80, z: 120 },
      { id: 'emberline', x: -1520, z: 1620 },
      { id: 'suncoast', x: 1580, z: 1560 }
    ];
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(11 * Math.min(1.4, this.zoom))}px Inter, system-ui, sans-serif`;
    for (const rl of regionLabels) {
      const s = this.worldToScreen(rl.x, rl.z);
      const reg = REGIONS[rl.id];
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillText(reg.name.toUpperCase(), s.sx, s.sy);
    }

    // Advancing Safe Zone circle
    if (this.radarSafeZone && this.radarSafeZone.active && this.radarSafeZone.radius > 0) {
      const zc = this.worldToScreen(this.radarSafeZone.centerX, this.radarSafeZone.centerZ);
      const zRadPx = (this.radarSafeZone.radius / WORLD_CONFIG.sizeMeters) * mapSize;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(zc.sx, zc.sy, zRadPx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing Map Shops (gold squares)
    if (this.radarShops.length > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      for (const s of this.radarShops) {
        const pt = this.worldToScreen(s.x, s.z);
        ctx.fillRect(pt.sx - 4, pt.sy - 4, 8, 8);
        ctx.strokeRect(pt.sx - 4, pt.sy - 4, 8, 8);
      }
    }

    // Glowing Launch Pads (cyan rings)
    if (this.radarLaunchPads.length > 0) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.8;
      for (const p of this.radarLaunchPads) {
        const pt = this.worldToScreen(p.x, p.z);
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Enemy red dots + Squad Teammates cyan dots
    if (this.radarCombatants.length > 0) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      const dotR = Math.max(1.5, Math.min(2.4, 1.7 * Math.sqrt(this.zoom)));
      for (let i = 0; i < this.radarCombatants.length; i++) {
        const e = this.radarCombatants[i];
        if (!e.alive || e.isTeammate) continue;
        const es = this.worldToScreen(e.x, e.z);
        ctx.beginPath();
        ctx.arc(es.sx, es.sy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < this.radarCombatants.length; i++) {
        const t = this.radarCombatants[i];
        if (!t.alive || !t.isTeammate) continue;
        const ts = this.worldToScreen(t.x, t.z);
        ctx.beginPath();
        ctx.arc(ts.sx, ts.sy, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = t.state === 'knocked' ? '#f59e0b' : '#22d3ee';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Player Position Marker
    const pScr = this.worldToScreen(this.playerPos.x, this.playerPos.z);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pScr.sx, pScr.sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // All 20 POI markers
    for (const poi of POI_DATA) {
      const dimmed =
        this.activeRegionFilter !== 'all' && poi.region !== this.activeRegionFilter;
      const isSelected = poi.id === this.selectedPoiId;
      const isHovered = poi.id === this.hoveredPoiId;
      const s = this.worldToScreen(poi.x, poi.z);
      const regColor = REGIONS[poi.region].accentColor;

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.25 : 1.0;

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(s.sx, s.sy, 15, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const radius = isSelected ? 10 : isHovered ? 9 : 7.5;
      ctx.beginPath();
      ctx.arc(s.sx, s.sy, radius, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#ffffff' : regColor;
      ctx.fill();
      ctx.strokeStyle = '#0a1420';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#09111a';
      ctx.font = '700 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(poi.number).padStart(2, '0'), s.sx, s.sy + 0.5);

      const label = poi.name;
      ctx.font = `${isSelected ? '700' : '600'} 11px Inter, system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const ly = s.sy - radius - 12;
      ctx.fillStyle = isSelected ? 'rgba(12, 22, 34, 0.94)' : 'rgba(10, 18, 28, 0.78)';
      ctx.beginPath();
      ctx.roundRect(s.sx - tw * 0.5 - 6, ly - 8, tw + 12, 16, 4);
      ctx.fill();

      ctx.fillStyle = isSelected ? '#ffffff' : '#e2e8f0';
      ctx.fillText(label, s.sx, ly);
      ctx.restore();
    }

    ctx.restore();

    ctx.strokeStyle = 'rgba(148, 189, 224, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, top, mapSize, mapSize, 12);
    ctx.stroke();
  }

  private findPoiAt(sx: number, sy: number): POIDefinition | null {
    let closest: POIDefinition | null = null;
    let minD = 20;
    for (const poi of POI_DATA) {
      const s = this.worldToScreen(poi.x, poi.z);
      const d = Math.hypot(sx - s.sx, sy - s.sy);
      if (d < minD) {
        minD = d;
        closest = poi;
      }
    }
    return closest;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      this.zoomBy(factor);
    }, { passive: false });

    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.isDragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
        this.panX += dx;
        this.panY += dy;
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.render();
        return;
      }

      if (!this.visible) return;

      const hovered = this.findPoiAt(sx, sy);
      const nextHover = hovered?.id ?? null;
      if (nextHover !== this.hoveredPoiId) {
        this.hoveredPoiId = nextHover;
        this.canvas.style.cursor = nextHover ? 'pointer' : 'grab';
        this.render();
      }

      if (this.cursorReadoutEl) {
        const world = this.screenToWorld(sx, sy);
        if (
          Math.abs(world.x) <= WORLD_CONFIG.halfSizeMeters &&
          Math.abs(world.z) <= WORLD_CONFIG.halfSizeMeters
        ) {
          const elev = Math.round(this.heightmap.getHeight(world.x, world.z));
          const reg = REGIONS[this.heightmap.getDominantRegion(world.x, world.z)].name;
          this.cursorReadoutEl.textContent = `X: ${Math.round(world.x)}m  Z: ${Math.round(world.z)}m  •  Elev: ${elev}m  •  ${reg}`;
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    this.canvas.addEventListener('click', (e) => {
      if (this.dragMoved) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      const poi = this.findPoiAt(sx, sy);
      if (poi) {
        this.selectedPoiId = poi.id;
        this.callbacks.onSelectPOI(poi);
        this.render();
        return;
      }

      if (e.shiftKey) {
        const world = this.screenToWorld(sx, sy);
        if (
          Math.abs(world.x) <= WORLD_CONFIG.halfSizeMeters &&
          Math.abs(world.z) <= WORLD_CONFIG.halfSizeMeters
        ) {
          this.callbacks.onExploreCoordinates(world.x, world.z);
        }
      }
    });

    this.canvas.addEventListener('dblclick', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const poi = this.findPoiAt(sx, sy);
      if (poi) {
        this.callbacks.onExplorePOI(poi);
      }
    });

    window.addEventListener('resize', () => {
      if (this.visible) {
        this.resize();
        this.render();
      }
    });
  }
}
