import './styles/main.css';
import { WorldEngine, type WorldLayerKey } from './engine/WorldEngine';
import {
  renderTopographicBaseCanvas,
  WorldOverview
} from './ui/WorldOverview';
import { LocationPanel } from './ui/LocationPanel';
import { MiniMap } from './ui/MiniMap';
import { SettingsPanel } from './ui/Settings';
import { ExplorerHUD } from './ui/HUD';
import { DebugPanel } from './ui/DebugPanel';
import { ArsenalOverlay } from './ui/ArsenalOverlay';
import { POI_DATA, type POIDefinition } from './world/locations/poi.data';
import type { ExplorerMode } from './config/world.config';

async function bootstrap(): Promise<void> {
  const worldContainer = document.getElementById('world-canvas-container')!;
  const loadingOverlay = document.getElementById('loading-overlay')!;
  const loadingBar = document.getElementById('loading-bar')!;
  const loadingStatus = document.getElementById('loading-status')!;

  const overviewLayer = document.getElementById('overview-layer')!;
  const inspectLayer = document.getElementById('inspect-layer')!;
  const fpHudLayer = document.getElementById('fp-hud')!;
  const btnModeOverview = document.getElementById('btn-mode-overview')!;
  const btnModeInspect = document.getElementById('btn-mode-inspect')!;
  const btnModeFp = document.getElementById('btn-mode-fp')!;
  const inspectCoordsEl = document.getElementById('inspect-coords')!;
  const inspectPoiSelect = document.getElementById('inspect-poi-select') as HTMLSelectElement;

  const setProgress = (pct: number, label: string) => {
    loadingBar.style.width = `${pct}%`;
    loadingStatus.textContent = label;
  };

  setProgress(8, 'Constructing 5 × 5 km VEYRA V7.0 200-Player Battle Royale...');

  let hud: ExplorerHUD | null = null;

  const engine = new WorldEngine(worldContainer, undefined, (locked) => {
    hud?.setPointerLocked(locked);
  });

  setProgress(15, 'Baking topographic elevation contours & region map...');
  const arsenalOverlay = new ArsenalOverlay(engine);
  engine.onNearbyLootChange = (nearest) => arsenalOverlay.updateNearbyPrompt(nearest);
  engine.onCombatTelemetry = (tel) => arsenalOverlay.updateCombatTelemetry(tel);
  engine.onMatchHUDUpdate = (hudState) => arsenalOverlay.updateMatchHUD(hudState);
  engine.onBotHitFeedback = (impact) => arsenalOverlay.showBotHitPopup(impact);
  engine.onQuickActionToast = (msg) => arsenalOverlay.showToast(msg);
  const baseMapCanvas = renderTopographicBaseCanvas(engine.heightmap, 640);

  let selectedPoi: POIDefinition = POI_DATA[8]; // Meridian City showcase default

  const switchToMode = (mode: ExplorerMode) => {
    engine.setMode(mode);
    overviewLayer.classList.toggle('hidden', mode !== 'overview');
    inspectLayer.classList.toggle('hidden', mode !== 'inspect-3d');
    fpHudLayer.classList.toggle('hidden', mode !== 'first-person');

    btnModeOverview.classList.toggle('active', mode === 'overview');
    btnModeInspect.classList.toggle('active', mode === 'inspect-3d');
    btnModeFp.classList.toggle('active', mode === 'first-person');

    overview.setVisible(mode === 'overview');
    if (mode === 'first-person') {
      hud?.setPointerLocked(engine.controller.isPointerLocked());
    }
  };

  const enterPoiIn3D = (poi: POIDefinition) => {
    selectedPoi = poi;
    inspectPoiSelect.value = poi.id;
    engine.explorePOI(poi);
    switchToMode('first-person');
  };

  const enterCoordsIn3D = (wx: number, wz: number) => {
    engine.exploreCoordinates(wx, wz);
    switchToMode('first-person');
  };

  const overview = new WorldOverview(
    document.getElementById('overview-canvas') as HTMLCanvasElement,
    baseMapCanvas,
    engine.heightmap,
    document.getElementById('map-cursor-readout'),
    {
      onSelectPOI: (poi) => {
        selectedPoi = poi;
        inspectPoiSelect.value = poi.id;
        locationPanel.selectPOI(poi);
      },
      onExplorePOI: enterPoiIn3D,
      onExploreCoordinates: enterCoordsIn3D
    }
  );

  const locationPanel = new LocationPanel(
    document.getElementById('poi-list')!,
    document.getElementById('region-filters')!,
    document.getElementById('poi-search') as HTMLInputElement,
    document.getElementById('poi-detail')!,
    engine.heightmap,
    {
      onSelectPOI: (poi) => {
        selectedPoi = poi;
        inspectPoiSelect.value = poi.id;
        overview.setSelectedPOI(poi.id, true);
      },
      onExplorePOI: enterPoiIn3D,
      onFilterRegion: (reg) => overview.setRegionFilter(reg)
    }
  );
  selectedPoi = locationPanel.getSelectedPOI();

  // Populate 3D Inspection POI selector
  for (const poi of POI_DATA) {
    const opt = document.createElement('option');
    opt.value = poi.id;
    opt.textContent = `${String(poi.number).padStart(2, '0')}. ${poi.name}`;
    inspectPoiSelect.appendChild(opt);
  }
  inspectPoiSelect.value = selectedPoi.id;
  inspectPoiSelect.addEventListener('change', () => {
    const found = POI_DATA.find((p) => p.id === inspectPoiSelect.value);
    if (found) {
      selectedPoi = found;
      locationPanel.selectPOI(found);
      engine.inspectPOIIn3D(found);
    }
  });

  // Wire 3D Inspection World Layer Toggles
  inspectLayer.querySelectorAll<HTMLInputElement>('input[data-layer]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const key = chk.dataset.layer as WorldLayerKey;
      engine.setLayerVisible(key, chk.checked);
    });
  });

  document.getElementById('btn-inspect-reset')?.addEventListener('click', () => {
    engine.orbitInspector.resetIslandView();
  });
  document.getElementById('btn-inspect-fp')?.addEventListener('click', () => {
    enterPoiIn3D(selectedPoi);
  });

  const miniMap = new MiniMap(
    document.getElementById('minimap-canvas') as HTMLCanvasElement,
    baseMapCanvas
  );

  hud = new ExplorerHUD(
    document.getElementById('hud-region')!,
    document.getElementById('hud-poi')!,
    document.getElementById('hud-coords')!,
    document.getElementById('hud-compass')!,
    document.getElementById('hud-waypoint')!,
    document.getElementById('pointer-lock-prompt')!
  );

  const triggerBenchmark = async () => {
    if (engine.isBenchmarkRunning()) return null;
    switchToMode('inspect-3d');
    debugPanel.setBenchmarkStatus('Benchmarking 5 regions...');
    const report = await engine.runBenchmark();
    debugPanel.setBenchmarkStatus(`Done: ${report.overall.avgFps} FPS (1% ${report.overall.onePercentLowFps})`);
    try {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'veyra-v7.0-gpu-report.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Headless environments may block programmatic downloads; report is still returned.
    }
    return report;
  };

  const debugPanel = new DebugPanel(document.getElementById('debug-panel')!, () => {
    void triggerBenchmark();
  });

  const settings = new SettingsPanel(document.getElementById('settings-modal')!, {
    onQualityChange: (preset) => engine.setQualityPreset(preset),
    onWeatherChange: (weather) => engine.setWeatherMode(weather),
    onTimeOfDayChange: (hours) => engine.setTimeOfDay(hours),
    onFovChange: (fov) => engine.setFov(fov),
    onSensitivityChange: (mult) => engine.controller.setSensitivity(mult),
    onAudioToggle: (enabled) => engine.setAmbientAudio(enabled),
    onAutoLockToggle: (enabled) => engine.setAutoLockBody(enabled)
  });

  btnModeOverview.addEventListener('click', () => switchToMode('overview'));
  btnModeInspect.addEventListener('click', () => {
    engine.inspectPOIIn3D(selectedPoi);
    switchToMode('inspect-3d');
  });
  document.getElementById('btn-play-match')?.addEventListener('click', () => {
    switchToMode('first-person');
    engine.startBattleRoyaleMatch();
    arsenalOverlay.showToast('200P Offline Match Launched! Press ANY KEY to jump from the plane!');
  });

  btnModeFp.addEventListener('click', () => {
    if (engine.getMode() !== 'first-person') {
      enterPoiIn3D(selectedPoi);
    }
  });

  document.getElementById('btn-zoom-in')?.addEventListener('click', () => overview.zoomBy(1.25));
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => overview.zoomBy(0.8));
  document.getElementById('btn-zoom-reset')?.addEventListener('click', () => overview.resetView());
  document.getElementById('btn-debug')?.addEventListener('click', () => debugPanel.toggle());
  document.getElementById('btn-settings')?.addEventListener('click', () => settings.toggle());
  document.getElementById('btn-enter-lock')?.addEventListener('click', () => {
    engine.controller.requestPointerLock();
  });
  document.getElementById('btn-back-overview')?.addEventListener('click', () => {
    switchToMode('overview');
  });

  document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement instanceof HTMLInputElement) return;
    if (e.code === 'KeyM') {
      if (engine.getMode() === 'first-person') {
        switchToMode('overview');
      } else {
        enterPoiIn3D(selectedPoi);
      }
    } else if (e.code === 'F3') {
      e.preventDefault();
      debugPanel.toggle();
    }
  });

  engine.setTelemetryHandler((t) => {
    debugPanel.update(t);
    const mh = engine.match.getHUDState();
    const safeZone = {
      centerX: mh.safeZoneCenterX,
      centerZ: mh.safeZoneCenterZ,
      radius: mh.safeZoneRadius,
      active: mh.phase === 'active' || mh.phase === 'skydiving' || mh.phase === 'plane_drop'
    };
    const bots = engine.match.getBots();
    overview.setMatchRadar(bots, safeZone);
    overview.setPlayerPosition(t.position.x, t.position.z);
    if (engine.getMode() === 'first-person') {
      hud?.update(t, selectedPoi);
      miniMap.update(t.position.x, t.position.z, t.headingDeg, selectedPoi, safeZone, bots);
    } else if (engine.getMode() === 'inspect-3d') {
      inspectCoordsEl.textContent = `X ${Math.round(t.position.x)}m • Y ${Math.round(t.position.y)}m • Z ${Math.round(t.position.z)}m  •  ${t.context.region.name} (${t.context.nearestPOI.name})`;
    }
  });

  await engine.init(setProgress);

  loadingOverlay.classList.add('fade-out');
  loadingOverlay.classList.add('hidden');
  setTimeout(() => loadingOverlay.remove(), 500);

  // Expose browser QA hook for automated Playwright visual regression & GPU benchmarking
  (window as unknown as { __VEYRA_QA__?: unknown }).__VEYRA_QA__ = {
    inspectPOI: (poiId: string) => {
      const found = POI_DATA.find((p) => p.id === poiId);
      if (found) {
        selectedPoi = found;
        inspectPoiSelect.value = found.id;
        engine.inspectPOIIn3D(found);
        switchToMode('inspect-3d');
      }
    },
    runBenchmark: () => engine.runBenchmark()
  };
}

bootstrap().catch((err) => {
  console.error('VEYRA V7.0 initialization failed:', err);
  const status = document.getElementById('loading-status');
  if (status) {
    status.textContent = `Initialization error: ${err instanceof Error ? err.message : String(err)}`;
  }
});
