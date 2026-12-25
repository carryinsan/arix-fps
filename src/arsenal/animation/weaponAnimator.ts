export type WeaponAnimState =
  | 'idle'
  | 'equip'
  | 'unequip'
  | 'fire'
  | 'reload'
  | 'empty'
  | 'inspect';

export interface AnimPose {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export class WeaponAnimator {
  private state: WeaponAnimState = 'idle';
  private elapsed = 0;
  private duration = 0;
  private recoilStrength = 0.55;

  public trigger(state: WeaponAnimState, recoilStrength = 0.55): void {
    this.state = state;
    this.elapsed = 0;
    this.recoilStrength = Math.max(0.15, Math.min(1.2, recoilStrength));
    this.duration =
      state === 'fire' ? 0.22 :
      state === 'empty' ? 0.14 :
      state === 'equip' ? 0.45 :
      state === 'unequip' ? 0.35 :
      state === 'reload' ? 1.45 :
      state === 'inspect' ? 2.2 :
      0;
  }

  public getState(): WeaponAnimState {
    return this.state;
  }

  public update(dt: number, totalTime: number): AnimPose {
    if (this.state !== 'idle') {
      this.elapsed += dt;
      if (this.duration > 0 && this.elapsed >= this.duration) {
        this.state = 'idle';
        this.elapsed = 0;
      }
    }

    // Subtle breathing idle baseline
    const pose: AnimPose = {
      posX: 0,
      posY: Math.sin(totalTime * 1.6) * 0.006,
      posZ: 0,
      rotX: Math.sin(totalTime * 1.1) * 0.01,
      rotY: 0,
      rotZ: Math.cos(totalTime * 0.9) * 0.008,
    };

    const p = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 0;

    switch (this.state) {
      case 'fire': {
        const kick = Math.sin(p * Math.PI) * Math.exp(-p * 3.2) * this.recoilStrength;
        pose.posX -= kick * 0.065;
        pose.posY += kick * 0.018;
        pose.rotZ += kick * 0.14;
        break;
      }
      case 'empty': {
        const jolt = Math.sin(p * Math.PI * 2) * (1 - p) * 0.015;
        pose.posX -= jolt;
        pose.rotZ += jolt * 1.5;
        break;
      }
      case 'equip': {
        const ease = 1 - Math.pow(1 - p, 3);
        pose.posY -= (1 - ease) * 0.18;
        pose.rotZ -= (1 - ease) * 0.42;
        break;
      }
      case 'unequip': {
        const ease = p * p;
        pose.posY -= ease * 0.18;
        pose.rotZ -= ease * 0.42;
        break;
      }
      case 'reload': {
        const arc = Math.sin(p * Math.PI);
        pose.posY -= arc * 0.05;
        pose.rotX += arc * 0.45;
        pose.rotZ += arc * 0.22;
        break;
      }
      case 'inspect': {
        const wave = Math.sin(p * Math.PI * 2);
        pose.rotY += wave * 0.55;
        pose.rotX += Math.sin(p * Math.PI) * 0.25;
        break;
      }
      default:
        break;
    }

    return pose;
  }
}
