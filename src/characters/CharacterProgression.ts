import type { CharacterId, CharacterProgressRecord } from './CharacterTypes';

export const XP_PER_LEVEL = 1000;
export const MAX_CHARACTER_LEVEL = 30;

export interface ProgressionMilestone {
  level: number;
  rewardType: 'emote' | 'outfit' | 'victory' | 'skin' | 'mastery_title';
  label: string;
}

export const PROGRESSION_MILESTONES: ProgressionMilestone[] = [
  { level: 5, rewardType: 'emote', label: 'New Character Emote' },
  { level: 10, rewardType: 'outfit', label: 'Night Ops Outfit Unlock' },
  { level: 15, rewardType: 'victory', label: 'Special Victory Animation' },
  { level: 20, rewardType: 'skin', label: 'Exclusive Character Skin' },
  { level: 30, rewardType: 'mastery_title', label: 'Mastery Title' },
];

export class CharacterProgressionManager {
  private records: Partial<Record<CharacterId, CharacterProgressRecord>>;

  constructor(initial: Partial<Record<CharacterId, CharacterProgressRecord>>) {
    this.records = structuredClone(initial);
  }

  public getRecord(id: CharacterId): CharacterProgressRecord {
    if (!this.records[id]) {
      this.records[id] = {
        level: 1,
        xp: 0,
        discoveredLandmarks: [],
        distanceTraveledMeters: 0,
        unlockedMilestones: [],
      };
    }
    return this.records[id]!;
  }

  public getAllRecords(): Partial<Record<CharacterId, CharacterProgressRecord>> {
    return this.records;
  }

  public getProgressPercent(id: CharacterId): number {
    const rec = this.getRecord(id);
    if (rec.level >= MAX_CHARACTER_LEVEL) return 100;
    return Math.min(100, Math.round((rec.xp / XP_PER_LEVEL) * 100));
  }

  public awardExplorationXP(id: CharacterId, amount: number): { leveledUp: boolean; newLevel: number } {
    const rec = this.getRecord(id);
    if (amount <= 0 || rec.level >= MAX_CHARACTER_LEVEL) {
      return { leveledUp: false, newLevel: rec.level };
    }
    const prevLevel = rec.level;
    rec.xp += Math.round(amount);
    while (rec.xp >= XP_PER_LEVEL && rec.level < MAX_CHARACTER_LEVEL) {
      rec.xp -= XP_PER_LEVEL;
      rec.level += 1;
    }
    if (rec.level >= MAX_CHARACTER_LEVEL) {
      rec.xp = XP_PER_LEVEL;
    }
    for (const ms of PROGRESSION_MILESTONES) {
      if (rec.level >= ms.level && !rec.unlockedMilestones.includes(ms.level)) {
        rec.unlockedMilestones.push(ms.level);
      }
    }
    return { leveledUp: rec.level > prevLevel, newLevel: rec.level };
  }

  public recordLandmarkDiscovery(id: CharacterId, landmarkId: string): boolean {
    const rec = this.getRecord(id);
    if (rec.discoveredLandmarks.includes(landmarkId)) return false;
    rec.discoveredLandmarks.push(landmarkId);
    this.awardExplorationXP(id, 250);
    return true;
  }

  public recordTravelDistance(id: CharacterId, meters: number): void {
    const rec = this.getRecord(id);
    const prevBucket = Math.floor(rec.distanceTraveledMeters / 50);
    rec.distanceTraveledMeters += Math.max(0, meters);
    const nextBucket = Math.floor(rec.distanceTraveledMeters / 50);
    if (nextBucket > prevBucket) {
      this.awardExplorationXP(id, (nextBucket - prevBucket) * 35);
    }
  }
}
