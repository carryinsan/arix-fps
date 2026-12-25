import { getCharacterById } from './CharacterRegistry';
import type { CharacterId } from './CharacterTypes';

export interface WorldLandmark {
  id: string;
  name: string;
  sector: string;
  x: number;
  z: number;
}

export interface AbilityRuntimeState {
  characterId: CharacterId;
  abilityName: string;
  active: boolean;
  activeRemainingSec: number;
  cooldownRemainingSec: number;
  cooldownTotalSec: number;
  speedMultiplier: number;
  hudMessage: string;
}

export class CharacterAbilitySystem {
  private characterId: CharacterId = 'aryan';
  private activeRemaining = 0;
  private cooldownRemaining = 0;
  private hudMessage = '';

  public setCharacter(id: CharacterId): void {
    if (this.characterId === id) return;
    this.characterId = id;
    this.activeRemaining = 0;
    this.cooldownRemaining = 0;
    this.hudMessage = '';
  }

  public activate(
    playerPos: { x: number; y: number; z: number },
    landmarks: WorldLandmark[],
    sampleSlopeDeg: (x: number, z: number) => number,
    targetLandmark?: WorldLandmark
  ): { activated: boolean; reason?: string; state: AbilityRuntimeState } {
    if (this.activeRemaining > 0) {
      return { activated: false, reason: 'Ability already active', state: this.getState() };
    }
    if (this.cooldownRemaining > 0) {
      return { activated: false, reason: 'Ability on cooldown', state: this.getState() };
    }

    const spec = getCharacterById(this.characterId).activeAbility;
    this.activeRemaining = spec.durationSec;
    this.cooldownRemaining = spec.cooldownSec;

    const sorted = [...landmarks]
      .map((lm) => ({
        lm,
        dist: Math.round(Math.hypot(lm.x - playerPos.x, lm.z - playerPos.z)),
        bearing: Math.round(((Math.atan2(lm.x - playerPos.x, lm.z - playerPos.z) * 180) / Math.PI + 360) % 360),
      }))
      .sort((a, b) => a.dist - b.dist);

    const nearest = sorted[0];
    const target = targetLandmark ?? nearest?.lm;

    switch (spec.effectKind) {
      case 'route_awareness':
        this.hudMessage = nearest
          ? `Route Awareness: Nearest landmark ${nearest.lm.name} at ${nearest.dist}m (Bearing ${nearest.bearing}°)`
          : 'Route Awareness active';
        break;
      case 'survey_pulse':
        this.hudMessage = `Survey Pulse: ${sorted.slice(0, 3).map((s) => `${s.lm.name} (${s.dist}m)`).join(' • ')}`;
        break;
      case 'terrain_read': {
        const slope = sampleSlopeDeg(playerPos.x, playerPos.z);
        this.hudMessage = `Terrain Read: Elevation ${playerPos.y.toFixed(1)}m • Local Grade ${slope.toFixed(1)}°`;
        break;
      }
      case 'route_planner': {
        const directDist = target ? Math.round(Math.hypot(target.x - playerPos.x, target.z - playerPos.z)) : 0;
        const estRoadDist = Math.round(directDist * 1.24);
        this.hudMessage = target
          ? `Route Planner → ${target.name}: Direct ${directDist}m (approx) vs Road Network ~${estRoadDist}m`
          : 'Route Planner active';
        break;
      }
      case 'momentum':
        this.hudMessage = 'Momentum Active: +28% Exploration Traversal Speed';
        break;
      case 'field_recovery':
        this.hudMessage = 'Field Recovery Active: Steady Traversal Support (+10% pace stability)';
        break;
      case 'regional_data':
        this.hudMessage = `Regional Data: ${sorted.map((s) => `${s.lm.name} [${s.lm.sector}]`).join(' | ')}`;
        break;
      case 'compass_trace':
        this.hudMessage = target
          ? `Compass Trace Locked → ${target.name} (${Math.round(Math.hypot(target.x - playerPos.x, target.z - playerPos.z))}m)`
          : 'Compass Trace active';
        break;
    }

    return { activated: true, state: this.getState() };
  }

  public update(dt: number): AbilityRuntimeState {
    if (this.activeRemaining > 0) {
      this.activeRemaining = Math.max(0, this.activeRemaining - dt);
      if (this.activeRemaining === 0) {
        this.hudMessage = '';
      }
    }
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
    }
    return this.getState();
  }

  public getState(): AbilityRuntimeState {
    const spec = getCharacterById(this.characterId).activeAbility;
    const active = this.activeRemaining > 0;
    let speedMultiplier = 1.0;
    if (active && spec.effectKind === 'momentum') speedMultiplier = 1.28;
    else if (active && spec.effectKind === 'field_recovery') speedMultiplier = 1.10;

    return {
      characterId: this.characterId,
      abilityName: spec.name,
      active,
      activeRemainingSec: Number(this.activeRemaining.toFixed(1)),
      cooldownRemainingSec: Number(this.cooldownRemaining.toFixed(1)),
      cooldownTotalSec: spec.cooldownSec,
      speedMultiplier,
      hudMessage: this.hudMessage,
    };
  }
}
