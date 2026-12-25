import { getCharacterById } from './CharacterRegistry';
import type {
  CharacterAnimState,
  CharacterCustomizationConfig,
  CharacterId,
} from './CharacterTypes';

export interface SquadMemberSnapshot {
  playerId: string;
  displayName: string;
  isLocal: boolean;
  characterId: CharacterId;
  customization: CharacterCustomizationConfig;
  position: { x: number; y: number; z: number };
  yawRad: number;
  animState: CharacterAnimState;
  lastVoiceLine?: string;
}

export interface SquadSyncPacket {
  protocolVersion: 'arix-squad-v3.6';
  timestampMs: number;
  squadId: string;
  members: SquadMemberSnapshot[];
}

/**
 * V3.6 Client-Side Squad & Multiplayer Synchronization Layer:
 * - Manages up to 4 squadmates (local player + 3 teammates) with synced character IDs,
 *   outfits, positions, animations, contextual squad emotes, and team victory poses.
 * - Serializes/deserializes compact JSON sync packets ready for an authoritative WebSocket server
 *   (Vercel hosts static frontend assets; live internet matches require a separate game server).
 */
export class SquadSyncManager {
  private squadId = 'SQUAD-ALPHA';
  private members = new Map<string, SquadMemberSnapshot>();

  constructor(localCharacterId: CharacterId = 'aryan') {
    const localProfile = getCharacterById(localCharacterId);
    this.members.set('local', {
      playerId: 'local',
      displayName: 'YOU',
      isLocal: true,
      characterId: localCharacterId,
      customization: { ...localProfile.defaultCustomization },
      position: { x: 0, y: 0, z: 0 },
      yawRad: 0,
      animState: 'idle',
    });

    // Default 2 preview squadmates so team visibility & victory poses work out of the box
    this.addSquadmate('mate_1', 'Squad-2 (Nyra)', 'nyra', { x: -3.2, y: 0, z: -2.4 });
    this.addSquadmate('mate_2', 'Squad-3 (Elena)', 'elena', { x: 3.2, y: 0, z: -2.4 });
  }

  public addSquadmate(
    playerId: string,
    displayName: string,
    characterId: CharacterId,
    position: { x: number; y: number; z: number }
  ): boolean {
    if (this.members.size >= 4 && !this.members.has(playerId)) return false;
    const prof = getCharacterById(characterId);
    this.members.set(playerId, {
      playerId,
      displayName,
      isLocal: false,
      characterId,
      customization: { ...prof.defaultCustomization },
      position,
      yawRad: 0,
      animState: 'idle',
    });
    return true;
  }

  public setSquadmateCharacter(playerId: string, characterId: CharacterId): void {
    const m = this.members.get(playerId);
    if (!m) return;
    const prof = getCharacterById(characterId);
    m.characterId = characterId;
    m.customization = { ...prof.defaultCustomization };
  }

  public updateLocalState(
    characterId: CharacterId,
    customization: CharacterCustomizationConfig,
    position: { x: number; y: number; z: number },
    yawRad: number,
    animState: CharacterAnimState
  ): void {
    const local = this.members.get('local');
    if (!local) return;
    local.characterId = characterId;
    local.customization = { ...customization };
    local.position = { ...position };
    local.yawRad = yawRad;
    local.animState = animState;
  }

  public triggerSquadEmote(state: 'victory' | 'emote'): void {
    for (const m of this.members.values()) {
      m.animState = state;
      m.lastVoiceLine = getCharacterById(m.characterId).voiceLineText;
    }
  }

  public getMembers(): SquadMemberSnapshot[] {
    return Array.from(this.members.values());
  }

  public serializePacket(): string {
    const packet: SquadSyncPacket = {
      protocolVersion: 'arix-squad-v3.6',
      timestampMs: Date.now(),
      squadId: this.squadId,
      members: this.getMembers(),
    };
    return JSON.stringify(packet);
  }

  public applyRemotePacket(rawJson: string): boolean {
    try {
      const packet = JSON.parse(rawJson) as SquadSyncPacket;
      if (packet.protocolVersion !== 'arix-squad-v3.6' || !Array.isArray(packet.members)) {
        return false;
      }
      for (const incoming of packet.members) {
        if (incoming.playerId === 'local') continue;
        this.members.set(incoming.playerId, { ...incoming, isLocal: false });
      }
      return true;
    } catch {
      return false;
    }
  }
}
