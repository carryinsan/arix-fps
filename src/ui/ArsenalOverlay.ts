import type { WorldEngine } from '../engine/WorldEngine';
import { getWeaponById } from '../arsenal/weapons/catalog';
import { RARITY_HEX, summarizeLootDistribution, type WorldLootSpawn } from '../world/loot/LootSystem';
import { CHARACTER_REGISTRY } from '../characters/CharacterRegistry';
import type { CharacterId } from '../characters/CharacterTypes';
import { CATEGORY_BALLISTIC_PROFILES, type WeaponCombatTelemetry } from '../arsenal/weapons/BallisticPhysicsEngine';

/**
 * Unified Tactical Combat, Character & Arsenal HUD Overlay (V5.0.0):
 * - Bottom-center pickup prompt when near any identifiable 3D weapon or gear pickup ([E] to pick up)
 * - Live Ballistic & Ammo Combat Bar (Active Weapon, Mag/Cap, Velocity, Last Hit, Fire/Reload/TPP-FPP/Unstuck)
 * - Toggleable [I] Tactical Arsenal & 8-Character Roster Drawer (switch character, swap weapons, heal, inspect loot)
 * - Touch-friendly buttons for mobile / weak-phone players!
 */
export class ArsenalOverlay {
  private readonly engine: WorldEngine;
  private readonly promptEl: HTMLDivElement;
  private readonly barEl: HTMLDivElement;
  private readonly combatEl: HTMLDivElement;
  private readonly modalEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private drawerOpen = false;
  private toastTimer = 0;
  private lastCombat: WeaponCombatTelemetry | null = null;
  private lastBarHash = '';

  constructor(engine: WorldEngine) {
    this.engine = engine;

    // 1. Nearby Pickup Prompt ([E])
    this.promptEl = document.createElement('div');
    this.promptEl.style.cssText =
      'position:fixed;bottom:148px;left:50%;transform:translateX(-50%);z-index:45;display:none;' +
      'background:rgba(10,15,24,0.92);border:1px solid rgba(148,163,184,0.45);border-radius:10px;' +
      'padding:8px 16px;color:#f8fafc;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,0.45);' +
      'cursor:pointer;backdrop-filter:blur(6px);';
    this.promptEl.addEventListener('click', () => this.tryPickup());
    document.body.appendChild(this.promptEl);

    // 2. Live Ballistic & Combat Action Strip (bottom-left/center above main bar)
    this.combatEl = document.createElement('div');
    this.combatEl.style.cssText =
      'position:fixed;bottom:68px;right:14px;z-index:44;display:flex;gap:8px;align-items:center;' +
      'background:rgba(10,15,24,0.9);border:1px solid rgba(56,189,248,0.35);border-radius:10px;' +
      'padding:7px 12px;color:#e2e8f0;font:600 12px/1.3 system-ui,sans-serif;backdrop-filter:blur(6px);';
    document.body.appendChild(this.combatEl);

    // 3. Equipped Arsenal Compact Strip (bottom-right)
    this.barEl = document.createElement('div');
    this.barEl.style.cssText =
      'position:fixed;bottom:14px;right:14px;z-index:44;display:flex;gap:8px;align-items:center;' +
      'background:rgba(10,15,24,0.88);border:1px solid rgba(148,163,184,0.3);border-radius:10px;' +
      'padding:8px 12px;color:#e2e8f0;font:500 12px/1.3 system-ui,sans-serif;backdrop-filter:blur(6px);';
    document.body.appendChild(this.barEl);

    // 4. Pickup / Action Toast
    this.toastEl = document.createElement('div');
    this.toastEl.style.cssText =
      'position:fixed;top:68px;left:50%;transform:translateX(-50%);z-index:55;display:none;' +
      'background:rgba(15,23,42,0.95);border:1px solid #38bdf8;border-radius:8px;' +
      'padding:7px 14px;color:#f8fafc;font:600 12.5px system-ui,sans-serif;';
    document.body.appendChild(this.toastEl);

    // 5. Full Tactical Inventory, 8-Character Roster & Map Loot Drawer ([I])
    this.modalEl = document.createElement('div');
    this.modalEl.style.cssText =
      'position:fixed;inset:56px 24px 24px 24px;z-index:60;display:none;overflow:auto;' +
      'background:rgba(9,13,22,0.96);border:1px solid rgba(148,163,184,0.35);border-radius:14px;' +
      'padding:18px;color:#f1f5f9;font:13px/1.45 system-ui,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,0.65);';
    document.body.appendChild(this.modalEl);

    window.addEventListener('keydown', this.onKeyDown);
    this.renderCombatBar();
    this.renderBar();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyE' || e.code === 'KeyF') {
      this.tryPickup();
    } else if (e.code === 'KeyI') {
      e.preventDefault();
      this.toggleDrawer();
    } else if (e.code === 'Escape' && this.drawerOpen) {
      this.setDrawerOpen(false);
    }
  };

  public showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.style.display = 'block';
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
    }, 2400);
  }

  public tryPickup(): void {
    const res = this.engine.pickupNearestLoot();
    if (res) {
      this.showToast(res.message);
      this.renderBar();
      if (this.drawerOpen) this.renderDrawer();
    }
  }

  public toggleDrawer(): void {
    this.setDrawerOpen(!this.drawerOpen);
  }

  public setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.modalEl.style.display = open ? 'block' : 'none';
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.renderDrawer();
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

  public updateCombatTelemetry(tel: WeaponCombatTelemetry): void {
    this.lastCombat = tel;
    const hash = `${tel.weaponId}|${tel.magAmmo}/${tel.magCapacity}|${tel.reloading ? 1 : 0}|${tel.activeProjectiles}|${tel.lastImpact?.distanceMeters ?? ''}|${this.engine.controller.getCameraMode()}|${this.engine.avatar.getCharacterId()}`;
    if (hash !== this.lastBarHash) {
      this.lastBarHash = hash;
      this.renderCombatBar();
    }
  }

  public renderCombatBar(): void {
    const t = this.lastCombat ?? this.engine.ballistics.getTelemetry();
    const persp = this.engine.controller.getCameraMode() === 'third-person' ? 'TPP' : 'FPP';
    const charId = this.engine.avatar.getCharacterId();
    const charName = CHARACTER_REGISTRY.find((c) => c.id === charId)?.name ?? charId.toUpperCase();
    const ammoText = t.reloading
      ? '<span style="color:#f59e0b;">RELOADING...</span>'
      : `<span style="color:#38bdf8;font-size:14px;">${t.magAmmo}</span><span style="color:#64748b;">/${t.magCapacity}</span>`;
    const hitBadge = t.lastImpact
      ? `<span style="color:#fbbf24;font-size:11px;">HIT ${t.lastImpact.surface.toUpperCase()} ${t.lastImpact.distanceMeters}m (${t.lastImpact.impactDamage} dmg)</span>`
      : `<span style="color:#94a3b8;font-size:11px;">${t.category ? CATEGORY_BALLISTIC_PROFILES[t.category].muzzleVelocityMps : 0} m/s</span>`;

    this.combatEl.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <div><span style="color:#94a3b8;font-size:10px;">AGENT</span><div style="font-weight:800;color:#e2e8f0;">${charName}</div></div>
        <div style="width:1px;height:22px;background:rgba(148,163,184,0.25)"></div>
        <div><span style="color:#94a3b8;font-size:10px;">AMMO (${t.category ?? 'NONE'})</span><div>${ammoText} ${hitBadge}</div></div>
        <button id="veyra-fire-btn" style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:800;cursor:pointer;">FIRE</button>
        <button id="veyra-reload-btn" style="background:#334155;color:#fff;border:none;border-radius:6px;padding:6px 8px;font-weight:700;cursor:pointer;">Reload [R]</button>
        <button id="veyra-cam-btn" style="background:#0f766e;color:#fff;border:none;border-radius:6px;padding:6px 8px;font-weight:700;cursor:pointer;">${persp} [V]</button>
        <button id="veyra-unstuck-btn" style="background:#475569;color:#fff;border:none;border-radius:6px;padding:6px 8px;font-weight:700;cursor:pointer;" title="Emergency free-space unstuck">Unstuck [U]</button>
      </div>
    `;

    this.combatEl.querySelector('#veyra-fire-btn')?.addEventListener('click', () => {
      this.engine.fireEquippedWeapon();
      this.renderCombatBar();
    });
    this.combatEl.querySelector('#veyra-reload-btn')?.addEventListener('click', () => {
      this.engine.reloadEquippedWeapon();
      this.renderCombatBar();
    });
    this.combatEl.querySelector('#veyra-cam-btn')?.addEventListener('click', () => {
      const next = this.engine.controller.toggleCameraMode();
      this.showToast(next === 'third-person' ? 'Third-Person Character View (TPP)' : 'First-Person Viewmodel (FPP)');
      this.renderCombatBar();
    });
    this.combatEl.querySelector('#veyra-unstuck-btn')?.addEventListener('click', () => {
      this.engine.physics.unstuckPlayer();
      this.showToast('Unstuck: lifted to nearest clear surface');
    });
  }

  public renderBar(): void {
    const st = this.engine.inventory.getState();
    const cap = this.engine.inventory.getCapacityStatus();
    const p1 = st.primary ? getWeaponById(st.primary.weaponId) : null;
    const p2 = st.secondary ? getWeaponById(st.secondary.weaponId) : null;
    const sa = st.sidearm ? getWeaponById(st.sidearm.weaponId) : null;

    this.barEl.innerHTML = `
      <div style="display:flex;gap:10px;align-items:center;">
        <div><span style="color:#94a3b8;font-size:10px;">PRIMARY</span><div style="font-weight:700;color:${p1 ? RARITY_HEX[p1.rarity] : '#64748b'}">${p1 ? p1.name : 'Empty'}</div></div>
        <div style="width:1px;height:24px;background:rgba(148,163,184,0.25)"></div>
        <div><span style="color:#94a3b8;font-size:10px;">SECONDARY</span><div style="font-weight:700;color:${p2 ? RARITY_HEX[p2.rarity] : '#64748b'}">${p2 ? p2.name : 'Empty'}</div></div>
        <div style="width:1px;height:24px;background:rgba(148,163,184,0.25)"></div>
        <div><span style="color:#94a3b8;font-size:10px;">SIDEARM</span><div style="font-weight:700;color:${sa ? RARITY_HEX[sa.rarity] : '#64748b'}">${sa ? sa.name : 'Empty'}</div></div>
        <div style="width:1px;height:24px;background:rgba(148,163,184,0.25)"></div>
        <div><span style="color:#94a3b8;font-size:10px;">PACK</span><div style="font-weight:700;">${cap.usedUnits}/${cap.maxUnits}</div></div>
        <button id="veyra-open-bag" style="background:#2563eb;color:#fff;border:none;border-radius:6px;padding:6px 10px;font-weight:700;cursor:pointer;">Roster &amp; Arsenal [I]</button>
      </div>
    `;
    this.barEl.querySelector('#veyra-open-bag')?.addEventListener('click', () => this.toggleDrawer());
  }

  private renderDrawer(): void {
    const st = this.engine.inventory.getState();
    const cap = this.engine.inventory.getCapacityStatus();
    const summary = summarizeLootDistribution(this.engine.loot.spawns);
    const collectedCount = this.engine.loot.spawns.filter((s) => s.collected).length;
    const activeCharId = this.engine.avatar.getCharacterId();

    const slotCard = (label: string, weaponId: string | null) => {
      const w = weaponId ? getWeaponById(weaponId) : null;
      return `<div style="background:rgba(30,41,59,0.7);border:1px solid ${w ? RARITY_HEX[w.rarity] : 'rgba(148,163,184,0.2)'};border-radius:10px;padding:10px;">
        <div style="font-size:10px;color:#94a3b8;text-transform:uppercase;">${label}</div>
        <div style="font-size:15px;font-weight:800;color:${w ? RARITY_HEX[w.rarity] : '#64748b'};margin-top:2px;">${w ? w.name : 'None Equipped'}</div>
        ${w ? `<div style="font-size:11px;color:#cbd5e1;margin-top:4px;">${w.category} &bull; ${w.rarity} &bull; DMG ${w.gameStats.damage} &bull; RNG ${w.gameStats.effectiveRange}m &bull; MAG ${w.gameStats.magazineCapacity}</div>` : '<div style="font-size:11px;color:#64748b;margin-top:4px;">Explore the 22 buildings or island caches to loot weapons.</div>'}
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
          <h2 style="margin:0;font-size:18px;">VEYRA V5.0 — Unified Character Roster, Arsenal &amp; Ballistics</h2>
          <div style="font-size:12px;color:#94a3b8;">HP ${st.vitals.health}/100 &bull; Pack ${cap.usedUnits}/${cap.maxUnits} units (${cap.totalWeightKg.toFixed(1)} kg) &bull; Collected ${collectedCount}/${summary.totalSpawns} world pickups &bull; Controls: Click/G Fire &bull; R Reload &bull; V TPP/FPP &bull; C Crouch &bull; U Unstuck</div>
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
              ? '<div style="color:#64748b;">Backpack empty. Walk up to loot items and press [E].</div>'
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
          <div style="font-weight:700;margin-bottom:8px;">Island Rarity Distribution (${summary.weaponSpawnsTotal} Weapons / ${summary.totalSpawns} Total)</div>
          <div style="font-size:12px;color:#cbd5e1;margin-bottom:8px;">
            Concentrated in <strong>${summary.buildingsCovered} Main Enterable Buildings</strong>: ${summary.concentratedIn22Buildings} spawns<br/>
            Scattered Map-Wide (5 Regions): ${summary.scatteredMapWide} spawns &bull; Unique Weapons Present: <strong>${summary.uniqueWeaponsSpawned}/40</strong>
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
      this.renderBar();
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
        this.showToast(res.ok ? 'Used medical item' : (res.reason ?? 'Cannot use'));
        this.renderBar();
        this.renderDrawer();
      })
    );
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-drop]').forEach((b) =>
      b.addEventListener('click', () => {
        this.engine.inventory.dropItem(b.dataset.drop!);
        this.renderBar();
        this.renderDrawer();
      })
    );
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.promptEl.remove();
    this.combatEl.remove();
    this.barEl.remove();
    this.modalEl.remove();
    this.toastEl.remove();
  }
}
