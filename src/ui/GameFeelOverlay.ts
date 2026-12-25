import {
  SHOP_PRICES,
  type MatchHUDState,
  type PlayerEliminationSummary,
  type ShopItemId
} from '../combat/BattleRoyaleMatchSystem';

/**
 * VEYRA V9.0.0 — Full-Screen Game Feel + 400-Player Squad HUD Layer:
 * 1. Directional curved red hit arrow + Red edge hit-flash + Low-HP Panic Mode (< 50 HP)
 * 2. Blue frosty/electric Storm feedback edges
 * 3. Reactive 4-Prong Crosshair + Hitmarker X + 1.5s Center-Screen Kill Badge
 * 4. Compact Squad Status Panel (3 Teammates HP/Downed/Dead + Tokens + Armor) positioned cleanly below the minimap
 * 5. Knocked Bleed-Out Banner (60s crawl countdown) + 5.0s Revive Progress Bar
 * 6. Quick Small On-Screen Squad Callout Strip
 * 7. Glowing Map Shop Modal ([E] at Shop: Revival Card 500, Gloo Pack 200, Medkit 150, Lv3 Vest 400)
 * 8. Dramatic Elimination Fade + Squad Match Summary Card
 */
export class GameFeelOverlay {
  private readonly hitFlashEl: HTMLDivElement;
  private readonly lowHpEl: HTMLDivElement;
  private readonly stormEdgeEl: HTMLDivElement;
  private readonly dirArcWrap: HTMLDivElement;
  private readonly crosshairWrap: HTMLDivElement;
  private readonly crosshairLines: HTMLDivElement[] = [];
  private readonly hitMarkerEl: HTMLDivElement;
  private readonly killBadgeEl: HTMLDivElement;
  private readonly squadPanelEl: HTMLDivElement;
  private readonly squadAlertEl: HTMLDivElement;
  private readonly knockedBannerEl: HTMLDivElement;
  private readonly reviveBarEl: HTMLDivElement;
  private readonly shopModalEl: HTMLDivElement;
  private readonly deathFadeEl: HTMLDivElement;
  private readonly summaryModalEl: HTMLDivElement;

  private hitFlashTimer = 0;
  private dirArcTimer = 0;
  private dirArcAngleDeg = 0;
  private hitMarkerTimer = 0;
  private killBadgeTimer = 0;
  private squadAlertTimer = 0;
  private fireSpreadBoost = 0;
  private summaryShown = false;
  private shopOpen = false;
  private shopName = 'Map Shop';

  public onPlayAgain?: () => void;
  public onBackToLobby?: () => void;
  public onBuyShopItem?: (itemId: ShopItemId) => { ok: boolean; message: string };
  public onShopClosed?: () => void;

  constructor() {
    // 1. Incoming Bullet Red Edge Flash
    this.hitFlashEl = document.createElement('div');
    this.hitFlashEl.style.cssText =
      'position:fixed;inset:0;z-index:39;pointer-events:none;opacity:0;transition:opacity 0.06s ease-out;' +
      'box-shadow:inset 0 0 95px 28px rgba(220,38,38,0.82);';
    document.body.appendChild(this.hitFlashEl);

    // 2. Low-HP Panic Mode Pulsing Red Veins/Edges (< 50 HP)
    this.lowHpEl = document.createElement('div');
    this.lowHpEl.style.cssText =
      'position:fixed;inset:0;z-index:38;pointer-events:none;opacity:0;' +
      'background:radial-gradient(circle at center, transparent 52%, rgba(153,27,27,0.55) 84%, rgba(220,38,38,0.88) 100%);';
    document.body.appendChild(this.lowHpEl);

    // 3. Blue Frosty/Electric Safe Zone Storm Edges
    this.stormEdgeEl = document.createElement('div');
    this.stormEdgeEl.style.cssText =
      'position:fixed;inset:0;z-index:37;pointer-events:none;opacity:0;' +
      'box-shadow:inset 0 0 110px 30px rgba(14,165,233,0.72), inset 0 0 36px 8px rgba(186,230,253,0.55);';
    document.body.appendChild(this.stormEdgeEl);

    // 4. Directional Curved Red Hit Arrow around Crosshair
    this.dirArcWrap = document.createElement('div');
    this.dirArcWrap.style.cssText =
      'position:fixed;top:50%;left:50%;width:136px;height:136px;margin:-68px 0 0 -68px;' +
      'z-index:43;pointer-events:none;opacity:0;transition:opacity 0.08s linear;';
    this.dirArcWrap.innerHTML = `
      <svg viewBox="0 0 140 140" width="136" height="136">
        <path d="M 38 22 A 58 58 0 0 1 102 22" fill="none" stroke="#ef4444" stroke-width="7" stroke-linecap="round" filter="drop-shadow(0 0 8px rgba(239,68,68,0.95))"/>
        <polygon points="70,4 61,19 79,19" fill="#fca5a5"/>
      </svg>
    `;
    document.body.appendChild(this.dirArcWrap);

    // 5. Reactive 4-Prong Crosshair + Hitmarker X
    this.crosshairWrap = document.createElement('div');
    this.crosshairWrap.style.cssText =
      'position:fixed;top:50%;left:50%;width:0;height:0;z-index:44;pointer-events:none;display:none;';
    const dirs: Array<[string, string]> = [
      ['top', 'width:2px;height:10px;left:-1px;'],
      ['bottom', 'width:2px;height:10px;left:-1px;'],
      ['left', 'width:10px;height:2px;top:-1px;'],
      ['right', 'width:10px;height:2px;top:-1px;']
    ];
    for (const [, baseCss] of dirs) {
      const prong = document.createElement('div');
      prong.style.cssText = `position:absolute;${baseCss}background:#f8fafc;box-shadow:0 0 4px rgba(0,0,0,0.9);border-radius:1px;`;
      this.crosshairWrap.appendChild(prong);
      this.crosshairLines.push(prong);
    }
    const dot = document.createElement('div');
    dot.style.cssText =
      'position:absolute;width:3px;height:3px;left:-1.5px;top:-1.5px;border-radius:50%;background:#fbbf24;box-shadow:0 0 4px #000;';
    this.crosshairWrap.appendChild(dot);

    this.hitMarkerEl = document.createElement('div');
    this.hitMarkerEl.style.cssText =
      'position:absolute;left:-16px;top:-16px;width:32px;height:32px;opacity:0;pointer-events:none;transition:opacity 0.05s linear;';
    this.crosshairWrap.appendChild(this.hitMarkerEl);
    document.body.appendChild(this.crosshairWrap);

    // 6. Dramatic 1.5s Center-Screen Kill Badge
    this.killBadgeEl = document.createElement('div');
    this.killBadgeEl.style.cssText =
      'position:fixed;top:24%;left:50%;transform:translateX(-50%) scale(0.92);z-index:56;pointer-events:none;opacity:0;' +
      'transition:opacity 0.14s ease-out, transform 0.16s cubic-bezier(0.22,1,0.36,1);text-align:center;';
    document.body.appendChild(this.killBadgeEl);

    // 7. Compact Squad Status Panel (left edge, cleanly below the top-left minimap!)
    this.squadPanelEl = document.createElement('div');
    this.squadPanelEl.style.cssText =
      'position:fixed;top:214px;left:16px;width:194px;z-index:46;pointer-events:none;display:none;' +
      'background:rgba(7,12,22,0.82);border:1px solid rgba(56,189,248,0.28);border-radius:10px;padding:7px 9px;' +
      'font-family:system-ui,sans-serif;color:#f8fafc;backdrop-filter:blur(6px);';
    document.body.appendChild(this.squadPanelEl);

    // 8. Quick Small On-Screen Squad Callout Strip
    this.squadAlertEl = document.createElement('div');
    this.squadAlertEl.style.cssText =
      'position:fixed;top:15.5%;left:50%;transform:translateX(-50%);z-index:55;pointer-events:none;opacity:0;' +
      'transition:opacity 0.18s ease-out;font:800 12px/1.25 system-ui,sans-serif;padding:5px 13px;border-radius:999px;' +
      'background:rgba(9,14,24,0.88);border:1px solid rgba(56,189,248,0.45);color:#e0f2fe;box-shadow:0 6px 20px rgba(0,0,0,0.45);';
    document.body.appendChild(this.squadAlertEl);

    // 9. Knocked Down Bleed-Out Banner
    this.knockedBannerEl = document.createElement('div');
    this.knockedBannerEl.style.cssText =
      'position:fixed;bottom:148px;left:50%;transform:translateX(-50%);z-index:54;pointer-events:none;display:none;' +
      'background:rgba(127,29,29,0.92);border:1.5px solid #ef4444;border-radius:10px;padding:8px 18px;text-align:center;' +
      'font-family:system-ui,sans-serif;color:#fef2f2;box-shadow:0 8px 28px rgba(0,0,0,0.55);';
    document.body.appendChild(this.knockedBannerEl);

    // 10. 5.0s Revive Progress Bar
    this.reviveBarEl = document.createElement('div');
    this.reviveBarEl.style.cssText =
      'position:fixed;bottom:150px;left:50%;transform:translateX(-50%);width:260px;z-index:55;pointer-events:none;display:none;' +
      'background:rgba(7,14,24,0.92);border:1.5px solid #22d3ee;border-radius:10px;padding:8px 12px;' +
      'font-family:system-ui,sans-serif;color:#e0f2fe;text-align:center;';
    document.body.appendChild(this.reviveBarEl);

    // 11. Glowing Map Shop Modal
    this.shopModalEl = document.createElement('div');
    this.shopModalEl.style.cssText =
      'position:fixed;inset:0;z-index:62;display:none;align-items:center;justify-content:center;padding:18px;' +
      'background:rgba(4,9,18,0.72);backdrop-filter:blur(6px);';
    document.body.appendChild(this.shopModalEl);

    // 12. Elimination Dark Grey/Red Screen Fade
    this.deathFadeEl = document.createElement('div');
    this.deathFadeEl.style.cssText =
      'position:fixed;inset:0;z-index:63;pointer-events:none;opacity:0;transition:opacity 1.2s ease-out;' +
      'background:radial-gradient(circle at center, rgba(15,23,42,0.55) 0%, rgba(127,29,29,0.72) 100%);backdrop-filter:grayscale(75%);';
    document.body.appendChild(this.deathFadeEl);

    // 13. Clean Match Summary Card (Eliminated / Victory)
    this.summaryModalEl = document.createElement('div');
    this.summaryModalEl.style.cssText =
      'position:fixed;inset:0;z-index:65;display:none;align-items:center;justify-content:center;padding:20px;' +
      'background:rgba(6,10,18,0.78);backdrop-filter:blur(8px);';
    document.body.appendChild(this.summaryModalEl);
  }

  public setGameplayCrosshairVisible(visible: boolean): void {
    this.crosshairWrap.style.display = visible ? 'block' : 'none';
  }

  public isShopOpen(): boolean {
    return this.shopOpen;
  }

  public openShopModal(shopName: string, hud: MatchHUDState): void {
    this.shopName = shopName;
    this.shopOpen = true;
    this.renderShopModal(hud);
    this.shopModalEl.style.display = 'flex';
  }

  public closeShopModal(): void {
    if (!this.shopOpen) return;
    this.shopOpen = false;
    this.shopModalEl.style.display = 'none';
    this.onShopClosed?.();
  }

  private renderShopModal(hud: MatchHUDState): void {
    const deadCount = hud.teammates.filter((t) => t.state === 'dead').length;
    const items: Array<{ id: ShopItemId; title: string; desc: string; price: number; accent: string; disabledReason?: string }> = [
      {
        id: 'revival_card',
        title: 'Revival Card',
        desc: `Redeploys dead teammates at your squad's exact position (${deadCount} dead)`,
        price: SHOP_PRICES.revival_card,
        accent: '#22d3ee',
        disabledReason: deadCount === 0 ? 'All teammates alive' : undefined
      },
      {
        id: 'gloo_pack',
        title: 'Gloo Wall Pack (+3)',
        desc: 'Refills Smart Gloo Walls up to 5/5',
        price: SHOP_PRICES.gloo_pack,
        accent: '#38bdf8'
      },
      {
        id: 'medkit',
        title: 'Medkit (+2)',
        desc: 'Adds 2 full Medkits for [Q] Smart Heal',
        price: SHOP_PRICES.medkit,
        accent: '#4ade80'
      },
      {
        id: 'lv3_vest',
        title: 'Lv3 Tactical Vest',
        desc: 'Adds 100 Armor (absorbs 45% incoming bullet damage)',
        price: SHOP_PRICES.lv3_vest,
        accent: '#fbbf24'
      }
    ];

    const rowsHtml = items
      .map((item) => {
        const canAfford = hud.playerTokens >= item.price && !item.disabledReason;
        return `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(15,23,42,0.85);border:1px solid ${canAfford ? item.accent : 'rgba(148,163,184,0.2)'};border-radius:10px;padding:10px 12px;">
            <div style="text-align:left;">
              <div style="font:800 13px/1.2 system-ui,sans-serif;color:${item.accent};">${item.title}</div>
              <div style="font:500 11px/1.3 system-ui,sans-serif;color:#cbd5e1;margin-top:2px;">${item.desc}</div>
            </div>
            <button data-shop-buy="${item.id}" ${canAfford ? '' : 'disabled'} style="min-width:92px;padding:7px 10px;border:none;border-radius:8px;font:800 12px system-ui,sans-serif;cursor:${canAfford ? 'pointer' : 'not-allowed'};background:${canAfford ? 'linear-gradient(135deg,#f59e0b,#d97706)' : 'rgba(51,65,85,0.7)'};color:${canAfford ? '#0b1120' : '#94a3b8'};">
              🪙 ${item.price}
            </button>
          </div>
        `;
      })
      .join('');

    this.shopModalEl.innerHTML = `
      <div style="width:min(450px,94vw);background:rgba(8,14,26,0.96);border:1.5px solid #fbbf24;border-radius:14px;padding:18px 20px;color:#f8fafc;font-family:system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,0.75);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div style="font:800 10px system-ui,sans-serif;letter-spacing:0.14em;color:#fbbf24;">GLOWING MAP SHOP</div>
            <div style="font:900 18px system-ui,sans-serif;color:#ffffff;">${this.shopName}</div>
          </div>
          <div style="background:rgba(251,191,36,0.16);border:1px solid #fbbf24;border-radius:999px;padding:5px 12px;font:900 13px system-ui,sans-serif;color:#fde047;">
            🪙 ${hud.playerTokens} Tokens
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">${rowsHtml}</div>
        <div id="veyra-shop-feedback" style="min-height:16px;font:700 11px system-ui,sans-serif;color:#38bdf8;text-align:center;margin-bottom:10px;"></div>
        <button id="veyra-shop-close" style="width:100%;padding:9px 14px;border:1px solid rgba(148,163,184,0.35);border-radius:8px;background:rgba(30,41,59,0.8);color:#e2e8f0;font:700 13px system-ui,sans-serif;cursor:pointer;">Close Shop [ESC]</button>
      </div>
    `;

    this.shopModalEl.querySelector('#veyra-shop-close')?.addEventListener('click', () => this.closeShopModal());
    this.shopModalEl.querySelectorAll<HTMLButtonElement>('[data-shop-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.dataset.shopBuy as ShopItemId;
        const res = this.onBuyShopItem?.(itemId);
        const fb = this.shopModalEl.querySelector('#veyra-shop-feedback');
        if (fb && res) {
          fb.textContent = res.message;
          (fb as HTMLElement).style.color = res.ok ? '#4ade80' : '#f87171';
        }
      });
    });
  }

  /** Quick small on-screen squad message (e.g. Teammate Down!, HEADSHOT KILL! +150 Tokens). */
  public triggerSquadAlert(msg: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    this.squadAlertTimer = 2.6;
    const border = tone === 'warn' ? '#ef4444' : tone === 'good' ? '#fbbf24' : '#38bdf8';
    const color = tone === 'warn' ? '#fecaca' : tone === 'good' ? '#fef08a' : '#e0f2fe';
    this.squadAlertEl.style.borderColor = border;
    this.squadAlertEl.style.color = color;
    this.squadAlertEl.textContent = msg;
    this.squadAlertEl.style.opacity = '1';
  }

  public triggerIncomingHit(relativeBearingDeg: number, isStorm = false): void {
    this.hitFlashTimer = isStorm ? 0.18 : 0.30;
    if (!isStorm) {
      this.dirArcTimer = 1.15;
      this.dirArcAngleDeg = relativeBearingDeg;
      this.dirArcWrap.style.transform = `rotate(${Math.round(relativeBearingDeg)}deg)`;
    }
  }

  public triggerFireBloom(amount = 1.0): void {
    this.fireSpreadBoost = Math.min(18, this.fireSpreadBoost + 5.5 * amount);
  }

  public triggerHitMarker(kind: 'body' | 'headshot' | 'kill'): void {
    this.hitMarkerTimer = kind === 'kill' ? 0.34 : 0.20;
    const color = kind === 'kill' ? '#ef4444' : kind === 'headshot' ? '#fbbf24' : '#ffffff';
    const strokeW = kind === 'kill' ? 3.4 : kind === 'headshot' ? 2.8 : 2.1;
    const glow = kind === 'kill' ? 'drop-shadow(0 0 6px #ef4444)' : kind === 'headshot' ? 'drop-shadow(0 0 6px #f59e0b)' : 'drop-shadow(0 0 3px #000)';
    this.hitMarkerEl.innerHTML = `
      <svg viewBox="0 0 32 32" width="32" height="32" style="filter:${glow};">
        <line x1="6" y1="6" x2="12.5" y2="12.5" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round"/>
        <line x1="26" y1="6" x2="19.5" y2="12.5" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round"/>
        <line x1="6" y1="26" x2="12.5" y2="19.5" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round"/>
        <line x1="26" y1="26" x2="19.5" y2="19.5" stroke="${color}" stroke-width="${strokeW}" stroke-linecap="round"/>
      </svg>
    `;
    this.hitMarkerEl.style.opacity = '1';
  }

  public triggerKillBadge(victimName: string, headshot: boolean, streak: number): void {
    this.killBadgeTimer = 1.6;
    const streakLabel =
      streak >= 4
        ? 'UNSTOPPABLE!'
        : streak === 3
        ? 'TRIPLE KILL!'
        : streak === 2
        ? 'DOUBLE KILL!'
        : '';
    const accent = headshot ? '#fbbf24' : '#ef4444';
    const headline = headshot ? 'HEADSHOT ELIMINATION (+150 🪙)' : 'ELIMINATION (+100 🪙)';

    this.killBadgeEl.innerHTML = `
      <div style="display:inline-flex;flex-direction:column;align-items:center;gap:4px;background:rgba(9,13,22,0.88);border:1.5px solid ${accent};border-radius:12px;padding:10px 22px;box-shadow:0 12px 36px rgba(0,0,0,0.65),0 0 22px ${headshot ? 'rgba(251,191,36,0.35)' : 'rgba(239,68,68,0.35)'};">
        <div style="font-size:24px;line-height:1;">☠️</div>
        <div style="font:900 15px/1.15 system-ui,sans-serif;letter-spacing:0.06em;color:${accent};">${headline}</div>
        ${streakLabel ? `<div style="font:900 13px/1 system-ui,sans-serif;color:#f97316;letter-spacing:0.1em;">🔥 ${streakLabel}</div>` : ''}
        <div style="font:700 12px/1.2 system-ui,sans-serif;color:#e2e8f0;">${victimName}</div>
      </div>
    `;
    this.killBadgeEl.style.opacity = '1';
    this.killBadgeEl.style.transform = 'translateX(-50%) scale(1.04)';
  }

  public setDeathFade(active: boolean): void {
    this.deathFadeEl.style.opacity = active ? '1' : '0';
  }

  public showMatchSummary(summary: PlayerEliminationSummary, isVictory: boolean): void {
    if (this.summaryShown) return;
    this.summaryShown = true;
    this.closeShopModal();
    const accent = isVictory ? '#fbbf24' : '#ef4444';
    const title = isVictory ? '🏆 BOOYAH! SQUAD VICTORY' : 'SQUAD ELIMINATED';
    const killerLine = isVictory
      ? 'Your squad outlasted 99 enemy squads (400 players) on VEYRA Island!'
      : summary.isStorm
      ? 'Eliminated by the <strong>Safe Zone Storm</strong>'
      : `Eliminated by <strong style="color:#fca5a5;">${summary.killerName}</strong> with <strong style="color:#fbbf24;">${summary.killerWeapon}</strong> (${summary.distanceMeters}m)`;

    this.summaryModalEl.innerHTML = `
      <div style="width:min(440px,92vw);background:rgba(10,15,26,0.95);border:1.5px solid ${accent};border-radius:16px;padding:24px 26px;color:#f8fafc;font-family:system-ui,sans-serif;text-align:center;box-shadow:0 24px 64px rgba(0,0,0,0.75);">
        <div style="font-size:12px;font-weight:800;letter-spacing:0.14em;color:${accent};text-transform:uppercase;">VEYRA V9.0 · 400-PLAYER SQUAD BR</div>
        <h2 style="margin:6px 0 4px;font-size:28px;font-weight:900;letter-spacing:0.04em;color:${accent};">${title}</h2>
        <div style="font-size:20px;font-weight:900;color:#ffffff;margin-bottom:8px;">RANK #${summary.rank} <span style="color:#94a3b8;font-size:15px;">/ ${summary.totalPlayers}</span></div>
        <div style="font-size:13px;color:#cbd5e1;margin-bottom:18px;padding:8px 12px;background:rgba(30,41,59,0.6);border-radius:8px;">${killerLine}</div>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:22px;">
          <div style="background:rgba(30,41,59,0.7);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:10px;">
            <div style="font-size:10px;color:#94a3b8;font-weight:700;">KILLS</div>
            <div style="font-size:22px;font-weight:900;color:#fbbf24;">${summary.kills}</div>
          </div>
          <div style="background:rgba(30,41,59,0.7);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:10px;">
            <div style="font-size:10px;color:#94a3b8;font-weight:700;">HEADSHOTS</div>
            <div style="font-size:22px;font-weight:900;color:#38bdf8;">${summary.headshots}</div>
          </div>
          <div style="background:rgba(30,41,59,0.7);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:10px;">
            <div style="font-size:10px;color:#94a3b8;font-weight:700;">DAMAGE</div>
            <div style="font-size:22px;font-weight:900;color:#f8fafc;">${summary.damageDealt}</div>
          </div>
        </div>

        <button id="veyra-summary-play-again" style="width:100%;padding:13px 18px;border:none;border-radius:10px;background:linear-gradient(135deg,#f59e0b,#dc2626);color:#ffffff;font:900 15px system-ui,sans-serif;letter-spacing:0.06em;cursor:pointer;box-shadow:0 0 24px rgba(245,158,11,0.45);margin-bottom:10px;">✈ PLAY AGAIN (400P SQUADS)</button>
        <button id="veyra-summary-lobby" style="width:100%;padding:9px 14px;border:1px solid rgba(148,163,184,0.3);border-radius:9px;background:rgba(30,41,59,0.75);color:#cbd5e1;font:700 13px system-ui,sans-serif;cursor:pointer;">Return to 3D Lobby</button>
      </div>
    `;
    this.summaryModalEl.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock();

    this.summaryModalEl.querySelector('#veyra-summary-play-again')?.addEventListener('click', () => {
      this.hideMatchSummary();
      this.onPlayAgain?.();
    });
    this.summaryModalEl.querySelector('#veyra-summary-lobby')?.addEventListener('click', () => {
      this.hideMatchSummary();
      this.onBackToLobby?.();
    });
  }

  public hideMatchSummary(): void {
    this.summaryShown = false;
    this.summaryModalEl.style.display = 'none';
    this.setDeathFade(false);
  }

  public update(dt: number, elapsed: number, hud: MatchHUDState): void {
    // 1. Hit flash decay
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.hitFlashEl.style.opacity = String(Math.min(1, this.hitFlashTimer / 0.22));
    } else {
      this.hitFlashEl.style.opacity = '0';
    }

    // 2. Directional hit arc decay
    if (this.dirArcTimer > 0) {
      this.dirArcTimer = Math.max(0, this.dirArcTimer - dt);
      this.dirArcWrap.style.opacity = String(Math.min(1, this.dirArcTimer / 0.55));
      this.dirArcWrap.style.transform = `rotate(${Math.round(this.dirArcAngleDeg)}deg)`;
    } else {
      this.dirArcWrap.style.opacity = '0';
    }

    // 3. Low-HP Panic Mode (< 50 HP)
    if (hud.phase === 'active' && hud.playerHp > 0 && hud.playerHp < 50) {
      const urgency = (50 - hud.playerHp) / 50;
      const pulseSpeed = 4.5 + urgency * 7.5;
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * pulseSpeed));
      this.lowHpEl.style.opacity = String(Math.min(0.92, (0.35 + urgency * 0.55) * pulse));
    } else {
      this.lowHpEl.style.opacity = '0';
    }

    // 4. Storm frosty/electric blue edges
    if (hud.phase === 'active' && hud.playerOutsideZone) {
      const pulse = 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(elapsed * 5.2));
      this.stormEdgeEl.style.opacity = String(pulse);
    } else {
      this.stormEdgeEl.style.opacity = '0';
    }

    // 5. Reactive crosshair bloom & hitmarker decay
    this.fireSpreadBoost = Math.max(0, this.fireSpreadBoost - dt * 36);
    const gap = 7 + this.fireSpreadBoost;
    this.crosshairLines[0].style.top = `${-gap - 10}px`;
    this.crosshairLines[1].style.top = `${gap}px`;
    this.crosshairLines[2].style.left = `${-gap - 10}px`;
    this.crosshairLines[3].style.left = `${gap}px`;

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
      if (this.hitMarkerTimer <= 0) this.hitMarkerEl.style.opacity = '0';
    }

    // 6. Kill badge & Squad alert decay
    if (this.killBadgeTimer > 0) {
      this.killBadgeTimer = Math.max(0, this.killBadgeTimer - dt);
      if (this.killBadgeTimer <= 0) {
        this.killBadgeEl.style.opacity = '0';
        this.killBadgeEl.style.transform = 'translateX(-50%) scale(0.92)';
      }
    }
    if (this.squadAlertTimer > 0) {
      this.squadAlertTimer = Math.max(0, this.squadAlertTimer - dt);
      if (this.squadAlertTimer <= 0) {
        this.squadAlertEl.style.opacity = '0';
      }
    }

    // 7. Squad Status Panel (shown during active/aerial match)
    const inMatch = hud.phase === 'plane_drop' || hud.phase === 'skydiving' || hud.phase === 'active';
    if (inMatch && hud.teammates.length > 0) {
      this.squadPanelEl.style.display = 'block';
      const rows = hud.teammates
        .map((t) => {
          const pct = Math.max(0, Math.min(100, Math.round((t.hp / Math.max(1, t.maxHp)) * 100)));
          const barColor = t.state === 'dead' ? '#475569' : t.state === 'knocked' ? '#f59e0b' : '#22d3ee';
          const badge =
            t.state === 'dead'
              ? '<span style="color:#f87171;font-weight:800;">DEAD</span>'
              : t.state === 'knocked'
              ? `<span style="color:#fbbf24;font-weight:800;">DOWN ${Math.ceil(t.bleedoutSec)}s</span>`
              : `<span style="color:#94a3b8;">${t.distanceMeters}m</span>`;
          return `
            <div style="margin-bottom:5px;">
              <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px;">
                <span style="font-weight:700;color:${t.state === 'dead' ? '#64748b' : '#e2e8f0'};">${t.name}</span>
                ${badge}
              </div>
              <div style="height:4px;background:rgba(30,41,59,0.9);border-radius:3px;overflow:hidden;">
                <div style="width:${t.state === 'dead' ? 0 : pct}%;height:100%;background:${barColor};"></div>
              </div>
            </div>
          `;
        })
        .join('');

      this.squadPanelEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:800;color:#38bdf8;margin-bottom:6px;letter-spacing:0.06em;">
          <span>SQUAD #1</span>
          <span style="color:#fde047;">🪙 ${hud.playerTokens}</span>
        </div>
        ${rows}
        ${hud.playerArmor > 0 ? `<div style="margin-top:4px;font-size:10px;color:#fbbf24;font-weight:700;">🛡 Lv3 Vest: ${hud.playerArmor}/${hud.playerMaxArmor}</div>` : ''}
      `;
    } else {
      this.squadPanelEl.style.display = 'none';
    }

    // 8. Knocked Bleed-Out Banner
    if (hud.phase === 'active' && hud.playerState === 'knocked') {
      this.knockedBannerEl.style.display = 'block';
      this.knockedBannerEl.innerHTML = `
        <div style="font:900 13px system-ui,sans-serif;letter-spacing:0.08em;color:#fca5a5;">KNOCKED DOWN · CRAWLING</div>
        <div style="font:700 11px system-ui,sans-serif;color:#fef2f2;margin-top:2px;">Bleed-out in <strong>${Math.ceil(hud.playerBleedoutSec)}s</strong> — Teammate coming to revive!</div>
      `;
    } else {
      this.knockedBannerEl.style.display = 'none';
    }

    // 9. 5.0s Revive Progress Bar
    if (hud.phase === 'active' && hud.revivingTeammateName && hud.reviveProgress01 > 0) {
      this.reviveBarEl.style.display = 'block';
      const pct = Math.min(100, Math.round(hud.reviveProgress01 * 100));
      this.reviveBarEl.innerHTML = `
        <div style="font:800 11px system-ui,sans-serif;margin-bottom:5px;">Reviving <strong>${hud.revivingTeammateName}</strong> (${pct}%)</div>
        <div style="height:6px;background:rgba(30,41,59,0.9);border-radius:4px;overflow:hidden;">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#22d3ee,#4ade80);"></div>
        </div>
      `;
    } else {
      this.reviveBarEl.style.display = 'none';
    }

    // Refresh Shop modal tokens if currently open
    if (this.shopOpen) {
      const tokEl = this.shopModalEl.querySelector('[data-shop-buy]');
      if (tokEl) this.renderShopModal(hud);
    }
  }

  public dispose(): void {
    this.hitFlashEl.remove();
    this.lowHpEl.remove();
    this.stormEdgeEl.remove();
    this.dirArcWrap.remove();
    this.crosshairWrap.remove();
    this.killBadgeEl.remove();
    this.squadPanelEl.remove();
    this.squadAlertEl.remove();
    this.knockedBannerEl.remove();
    this.reviveBarEl.remove();
    this.shopModalEl.remove();
    this.deathFadeEl.remove();
    this.summaryModalEl.remove();
  }
}
