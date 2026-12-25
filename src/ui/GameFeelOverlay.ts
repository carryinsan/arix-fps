import type { MatchHUDState, PlayerEliminationSummary } from '../combat/BattleRoyaleMatchSystem';

/**
 * VEYRA V8.0.0 — Full-Screen "Game Feel & Juice" Visual Feedback Layer:
 * 1. Directional curved red hit arrow around crosshair pointing toward the attacker
 * 2. Red edge screen hit-flash on incoming bullets
 * 3. Low-HP "Panic Mode" (< 50 HP): pulsing red veins/vignette around the whole screen
 * 4. Storm feedback: frosty/electric blue pulsing edges when outside Safe Zone
 * 5. Reactive Crosshair: widens while firing, flashes white X (body), gold/red X (headshot), bold red X (kill)
 * 6. Dramatic 1.5s center-screen Kill Badge (Skull + HEADSHOT ELIMINATION + DOUBLE/TRIPLE KILL streaks)
 * 7. Dramatic Elimination Fade + Clean Match Summary Card (Rank, Killer + Gun + Distance, Kills/Damage, glowing PLAY AGAIN)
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
  private readonly deathFadeEl: HTMLDivElement;
  private readonly summaryModalEl: HTMLDivElement;

  private hitFlashTimer = 0;
  private dirArcTimer = 0;
  private dirArcAngleDeg = 0;
  private hitMarkerTimer = 0;
  private killBadgeTimer = 0;
  private fireSpreadBoost = 0;
  private summaryShown = false;

  public onPlayAgain?: () => void;
  public onBackToLobby?: () => void;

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

    // 7. Elimination Dark Grey/Red Screen Fade
    this.deathFadeEl = document.createElement('div');
    this.deathFadeEl.style.cssText =
      'position:fixed;inset:0;z-index:63;pointer-events:none;opacity:0;transition:opacity 1.2s ease-out;' +
      'background:radial-gradient(circle at center, rgba(15,23,42,0.55) 0%, rgba(127,29,29,0.72) 100%);backdrop-filter:grayscale(75%);';
    document.body.appendChild(this.deathFadeEl);

    // 8. Clean Match Summary Card (Eliminated / Victory)
    this.summaryModalEl = document.createElement('div');
    this.summaryModalEl.style.cssText =
      'position:fixed;inset:0;z-index:65;display:none;align-items:center;justify-content:center;padding:20px;' +
      'background:rgba(6,10,18,0.78);backdrop-filter:blur(8px);';
    document.body.appendChild(this.summaryModalEl);
  }

  public setGameplayCrosshairVisible(visible: boolean): void {
    this.crosshairWrap.style.display = visible ? 'block' : 'none';
  }

  /** Trigger red edge flash + curved directional red arc pointing toward attacker. */
  public triggerIncomingHit(relativeBearingDeg: number, isStorm = false): void {
    this.hitFlashTimer = isStorm ? 0.18 : 0.30;
    if (!isStorm) {
      this.dirArcTimer = 1.15;
      this.dirArcAngleDeg = relativeBearingDeg;
      this.dirArcWrap.style.transform = `rotate(${Math.round(relativeBearingDeg)}deg)`;
    }
  }

  /** Trigger crosshair recoil bloom when firing. */
  public triggerFireBloom(amount = 1.0): void {
    this.fireSpreadBoost = Math.min(18, this.fireSpreadBoost + 5.5 * amount);
  }

  /** Flash reactive crosshair X: white (body), gold/red (headshot), bold red (kill). */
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

  /** Flash bold 1.5s center-screen Kill Badge with skull icon + streak label. */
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
    const headline = headshot ? 'HEADSHOT ELIMINATION' : 'ELIMINATION';

    this.killBadgeEl.innerHTML = `
      <div style="display:inline-flex;flex-direction:column;align-items:center;gap:4px;background:rgba(9,13,22,0.88);border:1.5px solid ${accent};border-radius:12px;padding:10px 22px;box-shadow:0 12px 36px rgba(0,0,0,0.65),0 0 22px ${headshot ? 'rgba(251,191,36,0.35)' : 'rgba(239,68,68,0.35)'};">
        <div style="font-size:24px;line-height:1;">☠️</div>
        <div style="font:900 16px/1.15 system-ui,sans-serif;letter-spacing:0.08em;color:${accent};">${headline}</div>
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
    const accent = isVictory ? '#fbbf24' : '#ef4444';
    const title = isVictory ? '🏆 BOOYAH! VICTORY' : 'ELIMINATED';
    const killerLine = isVictory
      ? 'You outlasted all 199 combatants on VEYRA Island!'
      : summary.isStorm
      ? 'Eliminated by the <strong>Safe Zone Storm</strong>'
      : `Eliminated by <strong style="color:#fca5a5;">${summary.killerName}</strong> with <strong style="color:#fbbf24;">${summary.killerWeapon}</strong> (${summary.distanceMeters}m)`;

    this.summaryModalEl.innerHTML = `
      <div style="width:min(440px,92vw);background:rgba(10,15,26,0.95);border:1.5px solid ${accent};border-radius:16px;padding:24px 26px;color:#f8fafc;font-family:system-ui,sans-serif;text-align:center;box-shadow:0 24px 64px rgba(0,0,0,0.75);">
        <div style="font-size:12px;font-weight:800;letter-spacing:0.16em;color:${accent};text-transform:uppercase;">VEYRA BATTLE ROYALE · MATCH SUMMARY</div>
        <h2 style="margin:6px 0 4px;font-size:30px;font-weight:900;letter-spacing:0.04em;color:${accent};">${title}</h2>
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

        <button id="veyra-summary-play-again" style="width:100%;padding:13px 18px;border:none;border-radius:10px;background:linear-gradient(135deg,#f59e0b,#dc2626);color:#ffffff;font:900 15px system-ui,sans-serif;letter-spacing:0.06em;cursor:pointer;box-shadow:0 0 24px rgba(245,158,11,0.45);margin-bottom:10px;">✈ PLAY AGAIN</button>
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

    // 3. Low-HP Panic Mode (< 50 HP): pulsing red veins/vignette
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

    // 6. Kill badge decay
    if (this.killBadgeTimer > 0) {
      this.killBadgeTimer = Math.max(0, this.killBadgeTimer - dt);
      if (this.killBadgeTimer <= 0) {
        this.killBadgeEl.style.opacity = '0';
        this.killBadgeEl.style.transform = 'translateX(-50%) scale(0.92)';
      }
    }
  }

  public dispose(): void {
    this.hitFlashEl.remove();
    this.lowHpEl.remove();
    this.stormEdgeEl.remove();
    this.dirArcWrap.remove();
    this.crosshairWrap.remove();
    this.killBadgeEl.remove();
    this.deathFadeEl.remove();
    this.summaryModalEl.remove();
  }
}
