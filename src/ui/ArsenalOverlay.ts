import type { WorldEngine } from '../engine/WorldEngine';
import { getWeaponById } from '../arsenal/weapons/catalog';
import { RARITY_HEX, summarizeLootDistribution, type WorldLootSpawn } from '../world/loot/LootSystem';
import { CHARACTER_REGISTRY } from '../characters/CharacterRegistry';
import type { CharacterId } from '../characters/CharacterTypes';
import {
  type ProjectileImpactEvent,
  type WeaponCombatTelemetry
} from '../arsenal/weapons/BallisticPhysicsEngine';
import type { MatchHUDState } from '../combat/BattleRoyaleMatchSystem';

/**
 * VEYRA V8.0.0 — Clean Unobstructed Battle Royale Tactical HUD:
 * - Minimap sits cleanly in top-left with ZERO overlapping bars
 * - Bottom-right Inventory strip (`barEl`) hidden during gameplay (user opens bag with [I])
 * - Compact bottom-right Combat Pill: HP 200/200, Ammo & Scope, Smart Gloo Wall [F] (5/5 G), Smart [Q] Heal (Inhaler/Medkit)
 * - Advancing Safe Zone Storm Damage Warning Banner when outside blue ring
 * - Drop Plane ANY-KEY instant jump prompt & Skydiving altitude banner
 * - Toggleable [Tab] 200-Player Match Leaderboard & [I] 8-Character Roster + Arsenal Drawer
 */
export class ArsenalOverlay {
  private readonly engine: WorldEngine;
  private readonly promptEl: HTMLDivElement;
  private readonly barEl: HTMLDivElement;
  private readonly combatEl: HTMLDivElement;
  private readonly zoneWarningEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly leaderboardEl: HTMLDivElement;
  private readonly topRightEl: HTMLDivElement;
  private readonly planeBannerEl: HTMLDivElement;
  private readonly scopeEl: HTMLDivElement;
  private readonly hitPopupEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;

  private drawerOpen = false;
  private leaderboardOpen = false;
  private toastTimer = 0;
  private hitPopupTimer = 0;
  private lastCombat: WeaponCombatTelemetry | null = null;
  private lastMatch: MatchHUDState | null = null;
  private lastBarHash = '';
  private lastTopRightHash = '';
  private lastScopeHash = '';

  constructor(engine: WorldEngine) {
    this.engine = engine;

    // 1. Compact Top-Right Alive / Kills Counter + Kill Feed
    this.topRightEl = document.createElement('div');
    this.topRightEl.style.cssText =
      'position:fixed;top:62px;right:14px;z-index:48;display:flex;flex-direction:column;align-items:flex-end;gap:5px;pointer-events:auto;';
    document.body.appendChild(this.topRightEl);

    // 2. Advancing Safe Zone Warning Banner (top-center, only when outside blue ring)
    this.zoneWarningEl = document.createElement('div');
    this.zoneWarningEl.style.cssText =
      'position:fixed;top:110px;left:50%;transform:translateX(-50%);z-index:51;display:none;pointer-events:none;' +
      'background:rgba(127,29,29,0.92);border:1px solid #ef4444;border-radius:8px;padding:6px 14px;' +
      'color:#fef2f2;font:800 12px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.45);';
    document.body.appendChild(this.zoneWarningEl);

    // 3. Drop Plane / Skydiving Banner (top-center)
    this.planeBannerEl = document.createElement('div');
    this.planeBannerEl.style.cssText =
      'position:fixed;top:118px;left:50%;transform:translateX(-50%);z-index:52;display:none;' +
      'background:rgba(10,15,24,0.92);border:1px solid #f59e0b;border-radius:10px;padding:10px 18px;' +
      'color:#f8fafc;font:700 13px/1.35 system-ui,sans-serif;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.5);';
    document.body.appendChild(this.planeBannerEl);

    // 4. Right-Click ADS Scope Reticle Overlay (8x / 4x / 2x / 1x)
    this.scopeEl = document.createElement('div');
    this.scopeEl.style.cssText =
      'position:fixed;inset:0;z-index:42;display:none;pointer-events:none;align-items:center;justify-content:center;';
    document.body.appendChild(this.scopeEl);

    // 5. Bot-Only Real Hit Damage Popup (Gold HEADSHOT / White BODY)
    this.hitPopupEl = document.createElement('div');
    this.hitPopupEl.style.cssText =
      'position:fixed;top:43%;left:53%;z-index:54;display:none;pointer-events:none;' +
      'font:900 16px/1.2 system-ui,sans-serif;text-shadow:0 2px 8px rgba(0,0,0,0.95);';
    document.body.appendChild(this.hitPopupEl);

    // 6. Nearby Pickup Prompt ([E])
    this.promptEl = document.createElement('div');
    this.promptEl.style.cssText =
      'position:fixed;bottom:92px;left:50%;transform:translateX(-50%);z-index:45;display:none;' +
      'background:rgba(10,15,24,0.92);border:1px solid rgba(148,163,184,0.45);border-radius:10px;' +
      'padding:8px 16px;color:#f8fafc;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.45);' +
      'cursor:pointer;backdrop-filter:blur(6px);';
    this.promptEl.addEventListener('click', () => this.tryPickup());
    document.body.appendChild(this.promptEl);

    // 7. Compact Bottom-Right Combat Pill (completely clear of top-left minimap)
    this.combatEl = document.createElement('div');
    this.combatEl.style.cssText =
      'position:fixed;bottom:14px;right:14px;z-index:44;display:flex;gap:8px;align-items:center;' +
      'background:rgba(10,15,24,0.9);border:1px solid rgba(245,158,11,0.42);border-radius:10px;' +
      'padding:7px 12px;color:#e2e8f0;font:600 12px/1.3 system-ui,sans-serif;backdrop-filter:blur(6px);';
    document.body.appendChild(this.combatEl);

    // 8. Equipped Arsenal Bar — intentionally HIDDEN during gameplay (user opens inventory with [I])
    this.barEl = document.createElement('div');
    this.barEl.style.cssText = 'display:none;';
    document.body.appendChild(this.barEl);

    // 9. Toast Notification
    this.toastEl = document.createElement('div');
    this.toastEl.style.cssText =
      'position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:58;display:none;' +
      'background:rgba(15,23,42,0.95);border:1px solid #38bdf8;border-radius:8px;' +
      'padding:7px 14px;color:#f8fafc;font:600 12.5px system-ui,sans-serif;';
    document.body.appendChild(this.toastEl);

    // 10. Match Leaderboard Modal ([Tab])
    this.leaderboardEl = document.createElement('div');
    this.leaderboardEl.style.cssText =
      'position:fixed;inset:64px 12% 48px 12%;z-index:62;display:none;overflow:auto;' +
      'background:rgba(9,13,22,0.96);border:1px solid rgba(245,158,11,0.45);border-radius:14px;' +
      'padding:18px;color:#f1f5f9;font:13px/1.45 system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,0.7);';
    document.body.appendChild(this.leaderboardEl);

    // 11. Full Tactical Inventory, 8-Character Roster & Map Loot Drawer ([I])
    this.modalEl = document.createElement('div');
    this.modalEl.style.cssText =
      'position:fixed;inset:56px 24px 24px 24px;z-index:60;display:none;overflow:auto;' +
      'background:rgba(9,13,22,0.96);border:1px solid rgba(148,163,184,0.35);border-radius:14px;' +
      'padding:18px;color:#f1f5f9;font:13px/1.45 system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,0.65);';
    document.body.appendChild(this.modalEl);

    window.addEventListener('keydown', this.onKeyDown);
    this.renderTopRight();
    this.renderCombatBar();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyE') {
      this.tryPickup();
    } else if (e.code === 'KeyI') {
      e.preventDefault();
      this.toggleDrawer();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      this.toggleLeaderboard();
    } else if (e.code === 'Escape') {
      if (this.drawerOpen) this.setDrawerOpen(false);
      if (this.leaderboardOpen) this.setLeaderboardOpen(false);
    }
  };

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'block';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
    }, 2200);
  }

  public showBotHitPopup(impact: ProjectileImpactEvent): void {
    if (impact.surface !== 'bot_head' && impact.surface !== 'bot_body') return;
    const isHead = impact.surface === 'bot_head';
    this.hitPopupEl.style.color = isHead ? '#fbbf24' : '#ffffff';
    this.hitPopupEl.innerHTML = `${isHead ? 'HEADSHOT' : 'BODY'} -${impact.impactDamage}${impact.killed ? ' &bull; ELIMINATED!' : ''}`;
    this.hitPopupEl.style.display = 'block';
    window.clearTimeout(this.hitPopupTimer);
    this.hitPopupTimer = window.setTimeout(() => {
      this.hitPopupEl.style.display = 'none';
    }, 850);
  }

  public tryPickup(): void {
    const res = this.engine.interactContextAction();
    if (res) {
      this.showToast(res.message);
      this.renderCombatBar();
      if (this.drawerOpen) this.renderDrawer();
    }
  }

  public toggleDrawer(): void {
    this.setDrawerOpen(!this.drawerOpen);
  }

  public setGameplayHudVisible(visible: boolean): void {
    this.topRightEl.style.display = visible ? 'flex' : 'none';
    this.combatEl.style.display = visible ? 'flex' : 'none';
    if (!visible) {
      this.zoneWarningEl.style.display = 'none';
      this.planeBannerEl.style.display = 'none';
      this.promptEl.style.display = 'none';
      this.scopeEl.style.display = 'none';
    }
  }

  public setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.modalEl.style.display = open ? 'block' : 'none';
    if (open) {
      this.setLeaderboardOpen(false);
      if (document.pointerLockElement) document.exitPointerLock();
      this.renderDrawer();
    }
  }

  public toggleLeaderboard(): void {
    this.setLeaderboardOpen(!this.leaderboardOpen);
  }

  public setLeaderboardOpen(open: boolean): void {
    this.leaderboardOpen = open;
    this.leaderboardEl.style.display = open ? 'block' : 'none';
    if (open) {
      this.drawerOpen = false;
      this.modalEl.style.display = 'none';
      if (document.pointerLockElement) document.exitPointerLock();
      this.renderLeaderboard();
    }
  }

  public updateNearbyPrompt(nearest: WorldLootSpawn | null): void {
    if (!nearest) {
      this.promptEl.style.display = 'none';
      return;
    }
    const color = RARITY_HEX[nearest.rarity];
    this.promptEl.style.borderColor = color;
    this.promptEl.innerHTML = `<span style="color:${color};font-weight:800;">[E]</span> Pick up <strong>${nearest.displayName}</strong> <span style="color:${color};">(${nearest.categoryLabel} &bull; ${nearest.rarity})</span>`;
    this.promptEl.style.display = 'block';
  }

  public updateMatchHUD(hud: MatchHUDState): void {
    this.lastMatch = hud;

    const topHash = `${hud.phase}|${hud.matchMode}|${hud.difficulty}|${hud.aliveCount}/${hud.totalPlayers}|${hud.aliveSquadsCount}|${hud.playerKills}|${hud.safeZonePhase}|${hud.safeZoneState}|${hud.safeZoneTimerSec}|${hud.killFeed[0]?.text ?? ''}`;
    if (topHash !== this.lastTopRightHash) {
      this.lastTopRightHash = topHash;
      this.renderTopRight();
    }

    // Safe Zone storm damage warning
    if (hud.phase === 'active' && hud.playerOutsideZone) {
      this.zoneWarningEl.style.display = 'block';
      this.zoneWarningEl.textContent = `⚠ OUTSIDE SAFE ZONE (PHASE ${hud.safeZonePhase}) · -${hud.zoneDamagePerSec} HP/s · MOVE INSIDE BLUE RING!`;
    } else {
      this.zoneWarningEl.style.display = 'none';
    }

    // Plane / Skydiving banner
    if (hud.phase === 'plane_drop') {
      this.planeBannerEl.style.display = 'block';
      this.planeBannerEl.innerHTML = `
        <div>✈ TRANSPORT PLANE — ${hud.aliveCount}/${hud.totalPlayers} (${hud.aliveSquadsCount} SQUADS)</div>
        <div style="font-size:11.5px;color:#cbd5e1;margin:4px 0 8px;">Move/drag mouse for <strong>360° Free-Look</strong> · Press <strong>ANY KEY</strong> to drop with your squad!</div>
        <button id="veyra-plane-jump-btn" style="background:#f59e0b;color:#0f172a;border:none;border-radius:6px;padding:6px 14px;font-weight:800;cursor:pointer;">JUMP NOW [ANY KEY]</button>
      `;
      this.planeBannerEl.querySelector('#veyra-plane-jump-btn')?.addEventListener('click', () => {
        this.engine.jumpFromMatchPlane();
      });
    } else if (hud.phase === 'skydiving') {
      this.planeBannerEl.style.display = 'block';
      this.planeBannerEl.innerHTML = `
        <div>${hud.parachuteOpen ? '🪂 PARACHUTE DEPLOYED' : '⬇ SKYDIVING'} — ALT ${hud.altitudeMeters}m</div>
        <div style="font-size:11.5px;color:#cbd5e1;">Use <strong>WASD</strong> to steer toward any POI or open ground!</div>
      `;
    } else {
      this.planeBannerEl.style.display = 'none';
    }

    // Context-aware [E] prompt priority: Revive Teammate > Glowing Map Shop > Launch Pad > Death Crate
    if (hud.phase === 'active' && hud.playerState === 'alive') {
      if (hud.nearbyRevivableName) {
        this.promptEl.style.borderColor = '#22d3ee';
        this.promptEl.innerHTML = `<span style="color:#22d3ee;font-weight:900;">[HOLD E · 5s]</span> Revive <strong>${hud.nearbyRevivableName}</strong>`;
        this.promptEl.style.display = 'block';
      } else if (hud.nearbyShop) {
        this.promptEl.style.borderColor = '#fbbf24';
        this.promptEl.innerHTML = `<span style="color:#fbbf24;font-weight:900;">[E]</span> Open <strong>${hud.nearbyShop.name}</strong> <span style="color:#fde047;">(🪙 ${hud.playerTokens} Tokens)</span>`;
        this.promptEl.style.display = 'block';
      } else if (hud.nearbyLaunchPad) {
        this.promptEl.style.borderColor = '#38bdf8';
        this.promptEl.innerHTML = `<span style="color:#38bdf8;font-weight:900;">[E]</span> Launch from <strong>${hud.nearbyLaunchPad.name}</strong> <span style="color:#bae6fd;">(Fast 5 km Glide)</span>`;
        this.promptEl.style.display = 'block';
      } else if (hud.nearbyCrateCount > 0) {
        this.promptEl.style.borderColor = '#fbbf24';
        this.promptEl.innerHTML = `<span style="color:#fbbf24;font-weight:900;">[E]</span> Open Glowing Death Crate <span style="color:#fde047;">(+100 Tokens)</span>`;
        this.promptEl.style.display = 'block';
      }
    }

    // Match end triggers V9.0.0 slow-mo & Squad Match Summary card (GameFeelOverlay); [Tab] remains available
  }

  public updateCombatTelemetry(tel: WeaponCombatTelemetry): void {
    this.lastCombat = tel;
    const aiming = this.engine.controller.isAiming();
    const scopeHash = `${aiming ? 1 : 0}|${tel.scopeZoom}|${tel.category ?? ''}`;
    if (scopeHash !== this.lastScopeHash) {
      this.lastScopeHash = scopeHash;
      this.renderScopeOverlay(aiming, tel.scopeZoom, tel.category ?? 'AR');
    }

    const m = this.lastMatch ?? this.engine.match.getHUDState();
    const hash = `${tel.weaponId}|${tel.magAmmo}/${tel.magCapacity}|${tel.reloading ? 1 : 0}|${m.playerHp}/${m.playerMaxHp}|${m.playerGlooWalls}/${m.playerGlooMax}|${m.glooRegenRemainingSec}|${m.inhalersLeft}/${m.medkitsLeft}|${this.engine.avatar.getCharacterId()}`;
    if (hash !== this.lastBarHash) {
      this.lastBarHash = hash;
      this.renderCombatBar();
    }
  }

  private renderScopeOverlay(aiming: boolean, zoom: number, category: string): void {
    if (!aiming) {
      this.scopeEl.style.display = 'none';
      return;
    }
    this.scopeEl.style.display = 'flex';
    const isMagnified = zoom >= 4;
    this.scopeEl.style.background = isMagnified
      ? 'radial-gradient(circle, transparent 34%, rgba(2,6,14,0.92) 36%)'
      : 'radial-gradient(circle, transparent 48%, rgba(2,6,14,0.45) 75%)';
    this.scopeEl.innerHTML = `
      <div style="position:relative;width:${isMagnified ? '340px' : '160px'};height:${isMagnified ? '340px' : '160px'};border:${isMagnified ? '2px solid rgba(248,250,252,0.75)' : '1px solid rgba(56,189,248,0.65)'};border-radius:50%;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;width:100%;height:1px;background:rgba(248,250,252,0.55);"></div>
        <div style="position:absolute;height:100%;width:1px;background:rgba(248,250,252,0.55);"></div>
        <div style="width:6px;height:6px;border-radius:50%;background:#ef4444;box-shadow:0 0 6px #ef4444;"></div>
        <div style="position:absolute;bottom:14px;background:rgba(15,23,42,0.85);color:#38bdf8;font:800 11px system-ui,sans-serif;padding:2px 7px;border-radius:4px;">${zoom}x ${category} SCOPE</div>
      </div>
    `;
  }

  private renderTopRight(): void {
    const m = this.lastMatch ?? this.engine.match.getHUDState();
    const feedHtml = m.killFeed
      .slice(0, 3)
      .map(
        (ev) =>
          `<div style="background:rgba(10,15,24,0.78);border-left:2px solid ${ev.headshot ? '#fbbf24' : '#38bdf8'};padding:3px 7px;border-radius:4px;font:600 10.5px system-ui,sans-serif;color:#e2e8f0;">${ev.text}</div>`
      )
      .join('');

    const zoneBadge =
      m.phase === 'active'
        ? `<span style="color:rgba(148,163,184,0.35);">|</span><span style="color:${m.safeZoneState === 'holding' ? '#4ade80' : '#38bdf8'};font-size:11px;">Z${m.safeZonePhase} ${m.safeZoneState === 'holding' ? 'HOLD' : 'SHRINK'} ${m.safeZoneTimerSec}s</span>`
        : '';

    this.topRightEl.innerHTML = `
      <div style="display:flex;gap:6px;align-items:center;background:rgba(10,15,24,0.88);border:1px solid rgba(148,163,184,0.32);border-radius:8px;padding:5px 10px;font:700 11.5px system-ui,sans-serif;color:#f8fafc;">
        <span style="color:#fbbf24;font-size:10.5px;">${m.matchMode === 'solo_1v100' ? '1v100' : '4v400'} · ${m.difficulty.toUpperCase()}</span>
        <span style="color:rgba(148,163,184,0.35);">|</span>
        <span style="color:#94a3b8;">ALIVE</span>
        <span style="color:#38bdf8;font-size:13px;">${m.aliveCount}/${m.totalPlayers}</span>${m.matchMode === 'squad_4v400' ? `<span style="color:#94a3b8;font-size:10.5px;">(${m.aliveSquadsCount} SQ)</span>` : ''}
        <span style="color:rgba(148,163,184,0.35);">|</span>
        <span style="color:#94a3b8;">KILLS</span>
        <span style="color:#f59e0b;font-size:13px;">${m.playerKills}</span>
        ${zoneBadge}
        <button id="veyra-lb-chip" style="margin-left:4px;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);border-radius:5px;padding:2px 6px;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Rank [Tab]</button>
      </div>
      ${feedHtml}
    `;

    this.topRightEl.querySelector('#veyra-lb-chip')?.addEventListener('click', () => this.toggleLeaderboard());
  }

  public renderCombatBar(): void {
    const t = this.lastCombat ?? this.engine.ballistics.getTelemetry();
    const m = this.lastMatch ?? this.engine.match.getHUDState();
    const hpPct = Math.max(0, Math.min(100, Math.round((m.playerHp / m.playerMaxHp) * 100)));
    const hpColor = hpPct > 50 ? '#22c55e' : hpPct > 25 ? '#facc15' : '#ef4444';
    const hpGlow = hpPct > 50 ? '0 0 10px rgba(34,197,94,0.65)' : hpPct > 25 ? '0 0 10px rgba(250,204,21,0.75)' : '0 0 14px rgba(239,68,68,0.95)';
    const hpPulseClass = hpPct <= 25 ? 'veyra-hp-critical' : '';
    const ammoText = t.reloading
      ? '<span style="color:#f59e0b;">RELOADING...</span>'
      : `<span style="color:#38bdf8;font-size:14px;">${t.magAmmo}</span><span style="color:#64748b;">/${t.magCapacity}</span>`;

    this.combatEl.innerHTML = `
      <div style="display:flex;gap:10px;align-items:center;">
        <div style="min-width:90px;">
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;"><span>HP</span><strong style="color:${hpColor};">${m.playerHp}/${m.playerMaxHp}</strong></div>
          <div style="height:6px;background:rgba(148,163,184,0.2);border-radius:4px;overflow:hidden;margin-top:2px;"><div class="${hpPulseClass}" style="width:${hpPct}%;height:100%;background:${hpColor};box-shadow:${hpGlow};transition:width 0.14s ease-out;"></div></div>
        </div>
        <div style="width:1px;height:22px;background:rgba(148,163,184,0.25)"></div>
        <div><span style="color:#94a3b8;font-size:10px;">[${this.engine.getActiveWeaponSlot() === 'primary' ? '1' : this.engine.getActiveWeaponSlot() === 'secondary' ? '2' : '3'}] ${t.category ?? 'NONE'} &bull; ${t.scopeZoom}x</span><div>${ammoText}</div></div>
        <div style="width:1px;height:22px;background:rgba(148,163,184,0.25)"></div>
        <button id="veyra-gloo-btn" style="background:rgba(2,132,199,0.28);border:1px solid #38bdf8;color:#f8fafc;border-radius:7px;padding:5px 10px;font-weight:800;cursor:pointer;" title="Unlimited Smart Gloo Wall (Tap F) — Max 4 Active (5th replaces 1st)">∞ · ${m.playerGlooWalls}/${m.playerGlooMax} <span style="color:#38bdf8;">G</span></button>
        <button id="veyra-heal-btn" style="background:rgba(22,163,74,0.26);border:1px solid #22c55e;color:#f8fafc;border-radius:7px;padding:5px 9px;font-weight:800;cursor:pointer;" title="Tap Q: Inhaler (+35 HP) while moving, Medkit (+90 HP) when stopped">[Q] ${m.inhalersLeft}i/${m.medkitsLeft}m</button>
      </div>
    `;

    this.combatEl.querySelector('#veyra-gloo-btn')?.addEventListener('click', () => {
      const ok = this.engine.deploySmartGlooWall();
      if (ok) this.showToast(`Smart Gloo Wall deployed (${this.engine.glooWalls.getActiveCountForOwner('player')}/4 active)`);
      this.renderCombatBar();
    });
    this.combatEl.querySelector('#veyra-heal-btn')?.addEventListener('click', () => {
      this.engine.useSmartQuickHeal();
      this.renderCombatBar();
    });
  }

  public renderBar(): void {
    // Intentionally kept hidden during gameplay so nothing clutters the screen; [I] opens Inventory.
  }

  private renderLeaderboard(): void {
    const m = this.engine.match.getHUDState();
    const rows = this.engine.match.getLeaderboard(25);
    const title =
      m.phase === 'victory'
        ? '🏆 BOOYAH! 400-PLAYER SQUAD VICTORY — LEADERBOARD'
        : m.phase === 'eliminated'
        ? '☠ SQUAD ELIMINATED — 400P LEADERBOARD'
        : '📊 LIVE 400-PLAYER SQUAD LEADERBOARD';

    this.leaderboardEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <h2 style="margin:0;font-size:18px;color:#fbbf24;">${title}</h2>
          <div style="font-size:12px;color:#94a3b8;">Alive: <strong>${m.aliveCount}/${m.totalPlayers}</strong> &bull; Your Kills: <strong>${m.playerKills}</strong> &bull; Headshots: <strong>${m.playerHeadshots}</strong> &bull; Damage: <strong>${m.playerDamage}</strong> &bull; 100 Squads (400P) · 120 Advanced / 259 Normal-Adv / 20 Noob</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="veyra-new-match-btn" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:7px 12px;cursor:pointer;font-weight:800;">✈ Start New 400P Squad Match</button>
          <button id="veyra-close-lb" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:7px 12px;cursor:pointer;font-weight:700;">Close [Tab]</button>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
        <thead>
          <tr style="text-align:left;color:#94a3b8;border-bottom:1px solid rgba(148,163,184,0.25);">
            <th style="padding:6px;">#</th>
            <th style="padding:6px;">Combatant</th>
            <th style="padding:6px;">Tier</th>
            <th style="padding:6px;">Status</th>
            <th style="padding:6px;text-align:right;">Kills</th>
            <th style="padding:6px;text-align:right;">Headshots</th>
            <th style="padding:6px;text-align:right;">Damage</th>
            <th style="padding:6px;text-align:right;">HP</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `<tr style="background:${r.isPlayer ? 'rgba(37,99,235,0.28)' : 'transparent'};border-bottom:1px solid rgba(148,163,184,0.12);font-weight:${r.isPlayer ? '800' : '500'};">
                <td style="padding:6px;">${r.rank}</td>
                <td style="padding:6px;color:${r.isPlayer ? '#38bdf8' : '#f1f5f9'};">${r.name}</td>
                <td style="padding:6px;color:#94a3b8;font-size:11px;">${r.tierLabel}</td>
                <td style="padding:6px;color:${r.alive ? '#22c55e' : '#ef4444'};">${r.alive ? 'ALIVE' : 'ELIMINATED'}</td>
                <td style="padding:6px;text-align:right;color:#fbbf24;">${r.kills}</td>
                <td style="padding:6px;text-align:right;">${r.headshots}</td>
                <td style="padding:6px;text-align:right;">${r.damageDealt}</td>
                <td style="padding:6px;text-align:right;">${r.hp}/200</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;

    this.leaderboardEl.querySelector('#veyra-close-lb')?.addEventListener('click', () => this.setLeaderboardOpen(false));
    this.leaderboardEl.querySelector('#veyra-new-match-btn')?.addEventListener('click', () => {
      this.setLeaderboardOpen(false);
      this.engine.startBattleRoyaleMatch();
      this.showToast('400-Player Squad Match Started! Press ANY KEY to jump from the plane!');
    });
  }

  private renderDrawer(): void {
    const st = this.engine.inventory.getState();
    const cap = this.engine.inventory.getCapacityStatus();
    const m = this.engine.match.getHUDState();
    const summary = summarizeLootDistribution(this.engine.loot.spawns);
    const collectedCount = this.engine.loot.spawns.filter((s) => s.collected).length;
    const activeCharId = this.engine.avatar.getCharacterId();

    const slotCard = (label: string, weaponId: string | null) => {
      const w = weaponId ? getWeaponById(weaponId) : null;
      return `<div style="background:rgba(30,41,59,0.7);border:1px solid ${w ? RARITY_HEX[w.rarity] : 'rgba(148,163,184,0.2)'};border-radius:10px;padding:10px;">
        <div style="font-size:10px;color:#94a3b8;text-transform:uppercase;">${label}</div>
        <div style="font-size:15px;font-weight:800;color:${w ? RARITY_HEX[w.rarity] : '#64748b'};margin-top:2px;">${w ? w.name : 'None Equipped'}</div>
        ${w ? `<div style="font-size:11px;color:#cbd5e1;margin-top:4px;">${w.category} &bull; ${w.rarity} &bull; DMG ${w.gameStats.damage} &bull; RNG ${w.gameStats.effectiveRange}m &bull; MAG ${w.gameStats.magazineCapacity}</div>` : '<div style="font-size:11px;color:#64748b;margin-top:4px;">Loot weapons on the ground across the map or in the 22 main areas.</div>'}
      </div>`;
    };

    const characterCards = CHARACTER_REGISTRY.map((c) => {
      const active = c.id === activeCharId;
      return `<button data-select-char="${c.id}" style="text-align:left;background:${active ? 'rgba(37,99,235,0.28)' : 'rgba(30,41,59,0.65)'};border:1px solid ${active ? '#38bdf8' : 'rgba(148,163,184,0.22)'};border-radius:8px;padding:8px 10px;color:#f8fafc;cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:13px;">${c.name}</strong>
          <span style="font-size:10px;color:#38bdf8;font-weight:700;">${c.gender === 'female' ? 'F' : 'M'} &bull; ${c.role}</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${c.activeAbility.name}</div>
      </button>`;
    }).join('');

    this.modalEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div>
          <h2 style="margin:0;font-size:18px;">VEYRA V9.0 — 400P Squad Roster, Arsenal &amp; Ground Loot</h2>
          <div style="font-size:12px;color:#94a3b8;">HP ${m.playerHp}/200 &bull; Gloo: ${m.playerGlooWalls}/${m.playerGlooMax} &bull; [Q] Inhalers: ${m.inhalersLeft} / Medkits: ${m.medkitsLeft} &bull; Pack ${cap.usedUnits}/${cap.maxUnits} &bull; Pickups ${collectedCount}/${summary.totalSpawns}</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="veyra-swap-wpn" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:7px 12px;cursor:pointer;">Swap Primary/Secondary</button>
          <button id="veyra-close-bag" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:7px 12px;cursor:pointer;font-weight:700;">Close [Esc]</button>
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-weight:700;margin-bottom:6px;font-size:13px;">Playable Sculpted ARIX Characters (4 Male / 4 Female — Live Swap)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;">
          ${characterCards}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:14px;">
        ${slotCard('Primary Weapon', st.primary?.weaponId ?? null)}
        ${slotCard('Secondary Weapon', st.secondary?.weaponId ?? null)}
        ${slotCard('Sidearm', st.sidearm?.weaponId ?? null)}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:12px;">
          <div style="font-weight:700;margin-bottom:8px;">Backpack Contents (${st.packItems.length} stacks)</div>
          ${
            st.packItems.length === 0
              ? '<div style="color:#64748b;">Backpack empty. Walk up to loot items on the ground or in buildings and press [E].</div>'
              : st.packItems
                  .map(
                    (it) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid rgba(148,163,184,0.12);">
                      <span><strong>${it.name}</strong> &times;${it.quantity} <span style="color:#94a3b8;font-size:11px;">(${it.category})</span></span>
                      <span style="display:flex;gap:6px;">
                        ${it.category === 'medical' ? `<button data-heal="${it.uid}" style="background:#16a34a;color:#fff;border:none;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px;">Use</button>` : ''}
                        <button data-drop="${it.uid}" style="background:#475569;color:#fff;border:none;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px;">Drop</button>
                      </span>
                    </div>`
                  )
                  .join('')
          }
        </div>
        <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:12px;">
          <div style="font-weight:700;margin-bottom:8px;">Island Ground &amp; Building Loot (${summary.weaponSpawnsTotal} Weapons / ${summary.totalSpawns} Total)</div>
          <div style="font-size:12px;color:#cbd5e1;margin-bottom:8px;">
            Concentrated in <strong>${summary.buildingsCovered} Main Buildings</strong>: ${summary.concentratedIn22Buildings} spawns<br/>
            Ground-Level Main Areas &amp; Map-Wide: ${summary.scatteredMapWide} spawns &bull; Unique Weapons: <strong>${summary.uniqueWeaponsSpawned}/40</strong>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${(['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const)
              .map(
                (r) => `<span style="background:rgba(30,41,59,0.9);border:1px solid ${RARITY_HEX[r]};color:${RARITY_HEX[r]};border-radius:6px;padding:4px 8px;font-size:11.5px;font-weight:700;">${r}: ${summary.weaponRarityCounts[r]} wpns</span>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.modalEl.querySelector('#veyra-close-bag')?.addEventListener('click', () => this.setDrawerOpen(false));
    this.modalEl.querySelector('#veyra-swap-wpn')?.addEventListener('click', () => {
      this.engine.inventory.swapPrimarySecondary();
      this.renderCombatBar();
      this.renderDrawer();
    });
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-select-char]').forEach((b) =>
      b.addEventListener('click', () => {
        const cid = b.dataset.selectChar as CharacterId;
        void this.engine.selectPlayableCharacter(cid).then(() => {
          this.showToast(`Switched active character to ${cid.toUpperCase()}`);
          this.renderCombatBar();
          if (this.drawerOpen) this.renderDrawer();
        });
      })
    );
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-heal]').forEach((b) =>
      b.addEventListener('click', () => {
        const res = this.engine.inventory.useMedical(b.dataset.heal!);
        if (res.ok) this.engine.match.healPlayer(55);
        this.showToast(res.ok ? 'Healed (+HP toward 200 Max)' : (res.reason ?? 'Cannot use'));
        this.renderCombatBar();
        this.renderDrawer();
      })
    );
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-drop]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.inventory.dropItem(b.dataset.drop!);
        this.renderDrawer();
      })
    );
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.promptEl.remove();
    this.combatEl.remove();
    this.zoneWarningEl.remove();
    this.barEl.remove();
    this.modalEl.remove();
    this.leaderboardEl.remove();
    this.topRightEl.remove();
    this.planeBannerEl.remove();
    this.scopeEl.remove();
    this.hitPopupEl.remove();
    this.toastEl.remove();
  }
}
