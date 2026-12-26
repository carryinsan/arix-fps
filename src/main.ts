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
import { GameFeelOverlay } from './ui/GameFeelOverlay';
import { CHARACTER_REGISTRY } from './characters/CharacterRegistry';
import type { CharacterId } from './characters/CharacterTypes';
import { POI_DATA, type POIDefinition } from './world/locations/poi.data';
import type { ExplorerMode } from './config/world.config';

async function bootstrap(): Promise<void> {
  const worldContainer = document.getElementById('world-canvas-container')!;
  const loadingOverlay = document.getElementById('loading-overlay')!;
  const loadingBar = document.getElementById('loading-bar')!;
  const loadingStatus = document.getElementById('loading-status')!;

  const topBar = document.getElementById('top-bar')!;
  const lobbyLayer = document.getElementById('lobby-layer')!;
  const overviewLayer = document.getElementById('overview-layer')!;
  const inspectLayer = document.getElementById('inspect-layer')!;
  const fpHudLayer = document.getElementById('fp-hud')!;
  const btnModeLobby = document.getElementById('btn-mode-lobby')!;
  const btnModeOverview = document.getElementById('btn-mode-overview')!;
  const btnModeInspect = document.getElementById('btn-mode-inspect')!;
  const btnModeFp = document.getElementById('btn-mode-fp')!;
  const inspectCoordsEl = document.getElementById('inspect-coords')!;
  const inspectPoiSelect = document.getElementById('inspect-poi-select') as HTMLSelectElement;

  const setProgress = (pct: number, label: string) => {
    loadingBar.style.width = `${pct}%`;
    loadingStatus.textContent = label;
  };

  setProgress(10, 'Preparing VEYRA V9.3 — Physical Gunfight & Gloo Shield Edition...');

  let hud: ExplorerHUD | null = null;

  const engine = new WorldEngine(worldContainer, undefined, (locked) => {
    hud?.setPointerLocked(locked);
  });

  // Unlock procedural Web Audio smoothly on first user interaction
  const unlockAudioOnce = () => {
    engine.gameAudio.unlock();
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
  window.addEventListener('keydown', unlockAudioOnce, { once: true });

  setProgress(18, 'Baking topographic elevation contours & squad radar...');
  const arsenalOverlay = new ArsenalOverlay(engine);
  const gameFeel = new GameFeelOverlay();

  let lastHudTickMs = performance.now();
  let overlayElapsed = 0;

  engine.onNearbyLootChange = (nearest) => arsenalOverlay.updateNearbyPrompt(nearest);
  engine.onCombatTelemetry = (tel) => arsenalOverlay.updateCombatTelemetry(tel);
  engine.onMatchHUDUpdate = (hudState) => {
    arsenalOverlay.updateMatchHUD(hudState);
    const nowMs = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastHudTickMs) / 1000));
    lastHudTickMs = nowMs;
    overlayElapsed += dt;
    gameFeel.update(dt, overlayElapsed, hudState);
  };
  engine.onSquadAlert = (msg, tone) => {
    gameFeel.triggerSquadAlert(msg, tone);
  };
  engine.onOpenShopRequest = (shop) => {
    gameFeel.openShopModal(shop.name, engine.match.getHUDState());
  };
  gameFeel.onBuyShopItem = (itemId) => {
    const res = engine.buyShopItem(itemId);
    if (res.ok) {
      gameFeel.triggerSquadAlert(res.message, 'good');
    }
    return res;
  };
  engine.onBotHitFeedback = (impact) => {
    arsenalOverlay.showBotHitPopup(impact);
    if (impact.killed) {
      gameFeel.triggerHitMarker('kill');
    } else if (impact.knocked) {
      gameFeel.triggerHitMarker('knock');
    } else if (impact.surface === 'bot_head') {
      gameFeel.triggerHitMarker('headshot');
    } else {
      gameFeel.triggerHitMarker('body');
    }
  };
  engine.onFloatingDamageNumber = (ev) => {
    gameFeel.spawnFloatingDamageNumber(ev.screenX, ev.screenY, ev.damage, ev.headshot, ev.knocked);
  };
  engine.onPlayerHitJuice = (ev) => {
    gameFeel.triggerIncomingHit(ev.relativeBearingDeg, ev.isStorm);
  };
  engine.onPlayerFired = (recoil) => {
    gameFeel.triggerFireBloom(recoil);
  };
  engine.onPlayerKillJuice = (ev) => {
    gameFeel.triggerKillBadge(ev.victimName, ev.headshot, ev.streak);
  };
  engine.onMatchEndSequence = (summary, isVictory, stage) => {
    if (stage === 'start') {
      gameFeel.setDeathFade(true);
    } else {
      gameFeel.showMatchSummary(summary, isVictory);
    }
  };
  engine.onQuickActionToast = (msg) => arsenalOverlay.showToast(msg);

  const baseMapCanvas = renderTopographicBaseCanvas(engine.heightmap, 640);
  let selectedPoi: POIDefinition = POI_DATA[8];

  const switchToMode = (mode: ExplorerMode) => {
    engine.setMode(mode);
    const isLobby = mode === 'lobby';
    lobbyLayer.classList.toggle('hidden', !isLobby);
    topBar.classList.toggle('hidden', isLobby);
    overviewLayer.classList.toggle('hidden', mode !== 'overview');
    inspectLayer.classList.toggle('hidden', mode !== 'inspect-3d');
    fpHudLayer.classList.toggle('hidden', mode !== 'first-person');

    btnModeLobby.classList.toggle('active', isLobby);
    btnModeOverview.classList.toggle('active', mode === 'overview');
    btnModeInspect.classList.toggle('active', mode === 'inspect-3d');
    btnModeFp.classList.toggle('active', mode === 'first-person');

    arsenalOverlay.setGameplayHudVisible(mode === 'first-person');
    gameFeel.setGameplayCrosshairVisible(mode === 'first-person');
    overview.setVisible(mode === 'overview');
    if (mode === 'first-person') {
      hud?.setPointerLocked(engine.controller.isPointerLocked());
    }
  };

  let selectedMatchMode: 'solo_1v100' | 'squad_4v400' = 'squad_4v400';
  let selectedBotDiff: 'basic' | 'normal' | 'hard' = 'normal';

  const syncMatchLobbyButtons = () => {
    const modeLabel = selectedMatchMode === 'solo_1v100' ? '1 v 100 SOLO' : '4 v 400 SQUADS';
    const diffLabel = selectedBotDiff.toUpperCase();
    const playBtn = document.getElementById('btn-lobby-play');
    const playSub = document.getElementById('lobby-play-sub');
    const topPlayBtn = document.getElementById('btn-play-match');
    if (playBtn) playBtn.textContent = `✈ PLAY ${modeLabel} (${diffLabel})`;
    if (topPlayBtn) topPlayBtn.textContent = `✈ PLAY ${selectedMatchMode === 'solo_1v100' ? '1v100' : '4v400'} (${diffLabel})`;
    if (playSub) {
      playSub.textContent = `${modeLabel} · ${diffLabel} Bots · Unlimited Gloo [F] (Max 4 Active, Destructible) · [Q] Heal`;
    }
    document.querySelectorAll<HTMLButtonElement>('[data-match-mode]').forEach((b) => {
      const act = b.dataset.matchMode === selectedMatchMode;
      b.classList.toggle('active', act);
      b.style.background = act ? '#2563eb' : '';
      b.style.color = act ? '#fff' : '';
    });
    document.querySelectorAll<HTMLButtonElement>('[data-bot-diff]').forEach((b) => {
      const act = b.dataset.botDiff === selectedBotDiff;
      b.classList.toggle('active', act);
      b.style.background = act ? '#f59e0b' : '';
      b.style.color = act ? '#0f172a' : '';
      b.style.fontWeight = act ? '800' : '';
    });
  };

  document.querySelectorAll<HTMLButtonElement>('[data-match-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMatchMode = (btn.dataset.matchMode as 'solo_1v100' | 'squad_4v400') || 'squad_4v400';
      engine.setMatchMode(selectedMatchMode);
      syncMatchLobbyButtons();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-bot-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedBotDiff = (btn.dataset.botDiff as 'basic' | 'normal' | 'hard') || 'normal';
      engine.setMatchDifficulty(selectedBotDiff);
      syncMatchLobbyButtons();
    });
  });
  syncMatchLobbyButtons();

  const launchBattleRoyale = () => {
    engine.gameAudio.unlock();
    gameFeel.hideMatchSummary();
    gameFeel.closeShopModal();
    switchToMode('first-person');
    engine.startBattleRoyaleMatch(selectedMatchMode, selectedBotDiff);
    const label = selectedMatchMode === 'solo_1v100' ? '1 v 100 Solo' : '4 v 400 Squads';
    arsenalOverlay.showToast(`${label} (${selectedBotDiff.toUpperCase()}) Launched! Press ANY KEY to drop!`);
  };

  gameFeel.onPlayAgain = launchBattleRoyale;
  gameFeel.onBackToLobby = () => switchToMode('lobby');

  // Populate 3D Lobby Switch Character Strip
  const lobbyCharStrip = document.getElementById('lobby-char-strip')!;
  const renderLobbyCharacters = (activeId: CharacterId) => {
    lobbyCharStrip.innerHTML = CHARACTER_REGISTRY.map((c) => {
      const isAct = c.id === activeId;
      return `<button class="lobby-char-chip ${isAct ? 'active' : ''}" data-lobby-char="${c.id}">
        <span class="lobby-char-name">${c.name}</span>
        <span class="lobby-char-role">${c.gender === 'female' ? 'F' : 'M'} · ${c.role}</span>
      </button>`;
    }).join('');
    lobbyCharStrip.querySelectorAll<HTMLButtonElement>('[data-lobby-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.gameAudio.unlock();
        const cid = btn.dataset.lobbyChar as CharacterId;
        void engine.selectPlayableCharacter(cid).then(() => {
          renderLobbyCharacters(cid);
        });
      });
    });
  };
  renderLobbyCharacters('aryan');

  // Mute Audio toggle synced across Lobby & Top Bar
  const btnLobbyMute = document.getElementById('btn-lobby-mute')!;
  const btnTopMute = document.getElementById('btn-mute-audio')!;
  const syncMuteButtons = () => {
    const m = engine.gameAudio.isMuted();
    btnLobbyMute.textContent = m ? '🔇 Sound OFF' : '🔊 Sound ON';
    btnTopMute.textContent = m ? '🔇' : '🔊';
  };
  const toggleMute = () => {
    engine.gameAudio.toggleMute();
    if (!engine.gameAudio.isMuted()) engine.gameAudio.unlock();
    syncMuteButtons();
  };
  btnLobbyMute.addEventListener('click', toggleMute);
  btnTopMute.addEventListener('click', toggleMute);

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
      a.download = 'veyra-v9.2-gpu-report.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Headless environments may block programmatic downloads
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
    onAutoLockToggle: (enabled) => engine.setAutoLockBody(enabled),
    onToggleDebugPanel: () => debugPanel.toggle()
  });

  // Wire Lobby & Top Bar buttons
  document.getElementById('btn-lobby-play')?.addEventListener('click', launchBattleRoyale);
  document.getElementById('btn-lobby-map')?.addEventListener('click', () => switchToMode('overview'));
  document.getElementById('btn-lobby-settings')?.addEventListener('click', () => settings.toggle());

  btnModeLobby.addEventListener('click', () => switchToMode('lobby'));
  btnModeOverview.addEventListener('click', () => switchToMode('overview'));
  btnModeInspect.addEventListener('click', () => {
    engine.inspectPOIIn3D(selectedPoi);
    switchToMode('inspect-3d');
  });
  document.getElementById('btn-play-match')?.addEventListener('click', launchBattleRoyale);
  btnModeFp.addEventListener('click', () => {
    if (engine.getMode() !== 'first-person') {
      enterPoiIn3D(selectedPoi);
    }
  });

  document.getElementById('btn-zoom-in')?.addEventListener('click', () => overview.zoomBy(1.25));
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => overview.zoomBy(0.8));
  document.getElementById('btn-zoom-reset')?.addEventListener('click', () => overview.resetView());
  document.getElementById('btn-settings')?.addEventListener('click', () => settings.toggle());
  document.getElementById('btn-enter-lock')?.addEventListener('click', () => {
    engine.controller.requestPointerLock();
  });
  document.getElementById('btn-back-overview')?.addEventListener('click', () => {
    switchToMode('lobby');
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
    if (e.code === 'Escape' && gameFeel.isShopOpen()) {
      gameFeel.closeShopModal();
      return;
    }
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
    const shops = engine.match.getShops();
    const pads = engine.match.getLaunchPads();
    overview.setMatchRadar(bots, safeZone, shops, pads);
    overview.setPlayerPosition(t.position.x, t.position.z);
    if (engine.getMode() === 'first-person') {
      hud?.update(t, selectedPoi);
      miniMap.update(t.position.x, t.position.z, t.headingDeg, selectedPoi, safeZone, bots, shops, pads);
    } else if (engine.getMode() === 'inspect-3d') {
      inspectCoordsEl.textContent = `X ${Math.round(t.position.x)}m • Y ${Math.round(t.position.y)}m • Z ${Math.round(t.position.z)}m  •  ${t.context.region.name} (${t.context.nearestPOI.name})`;
    }
  });

  await engine.init(setProgress);
  switchToMode('lobby');

  loadingOverlay.classList.add('fade-out');
  loadingOverlay.classList.add('hidden');
  setTimeout(() => loadingOverlay.remove(), 500);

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
  console.error('VEYRA V9.0 initialization failed:', err);
  const status = document.getElementById('loading-status');
  if (status) {
    status.textContent = `Initialization error: ${err instanceof Error ? err.message : String(err)}`;
  }
});
