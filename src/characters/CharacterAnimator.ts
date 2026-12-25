import * as THREE from 'three';
import type { CharacterAnimState } from './CharacterTypes';

export interface LocomotionInput {
  speedMetersPerSec: number;
  grounded: boolean;
  verticalVelocity: number;
  crouching: boolean;
  turningRate: number;
}

interface RigNodes {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  chest?: THREE.Object3D;
  head?: THREE.Object3D;
  leftUpperArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightUpperArm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  leftThigh?: THREE.Object3D;
  leftShin?: THREE.Object3D;
  rightThigh?: THREE.Object3D;
  rightShin?: THREE.Object3D;
}

/**
 * Centralized character animation controller:
 * - Drives THREE.AnimationMixer with smooth cross-fades when rigged GLB clips are supplied.
 * - Seamlessly drives articulated humanoid bone nodes when clips are absent (never stuck in T-pose).
 * - Emits synchronized footstep triggers for surface-dependent footstep audio.
 */
export class CharacterAnimator {
  private rig: THREE.Object3D | null = null;
  private nodes: RigNodes = {};
  private baseHipsY = 0.94;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentState: CharacterAnimState = 'idle';
  private overrideState: CharacterAnimState | null = null;
  private overrideRemaining = 0;
  private cyclePhase = 0;
  private lastFootstepHalf = 0;
  private wasGrounded = true;
  private landTimer = 0;
  private onFootstep?: () => void;
  private weaponStance: 'none' | 'rifle' | 'pistol' = 'none';
  private fireRecoilKick = 0;
  private reloadAnimTimer = 0;
  private aimingADS = false;

  public bind(rig: THREE.Object3D, clips: THREE.AnimationClip[], onFootstep?: () => void): void {
    this.dispose();
    this.rig = rig;
    this.onFootstep = onFootstep;
    this.nodes = {
      hips: rig.getObjectByName('Hips'),
      spine: rig.getObjectByName('Spine'),
      chest: rig.getObjectByName('Chest'),
      head: rig.getObjectByName('Head'),
      leftUpperArm: rig.getObjectByName('LeftUpperArm'),
      leftForearm: rig.getObjectByName('LeftForearm'),
      rightUpperArm: rig.getObjectByName('RightUpperArm'),
      rightForearm: rig.getObjectByName('RightForearm'),
      leftThigh: rig.getObjectByName('LeftThigh'),
      leftShin: rig.getObjectByName('LeftShin'),
      rightThigh: rig.getObjectByName('RightThigh'),
      rightShin: rig.getObjectByName('RightShin'),
    };
    if (this.nodes.hips) {
      this.baseHipsY = this.nodes.hips.position.y;
    }

    if (clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(rig);
      for (const clip of clips) {
        this.actions.set(clip.name.toLowerCase(), this.mixer.clipAction(clip));
      }
    }
  }

  public getState(): CharacterAnimState {
    return this.currentState;
  }

  public triggerAction(state: 'emote' | 'victory' | 'interact' | 'showcase', durationSec = 2.0): void {
    this.overrideState = state;
    this.overrideRemaining = durationSec;
    this.setState(state);
  }

  public setWeaponStance(stance: 'none' | 'rifle' | 'pistol'): void {
    this.weaponStance = stance;
  }

  public triggerFireRecoil(strength = 0.5): void {
    this.fireRecoilKick = Math.min(1.0, Math.max(this.fireRecoilKick, strength));
  }

  public triggerReload(durationSec = 1.8): void {
    this.reloadAnimTimer = Math.max(0.5, durationSec);
  }

  public setAiming(aiming: boolean): void {
    this.aimingADS = aiming;
  }

  public getWeaponStance(): 'none' | 'rifle' | 'pistol' {
    return this.weaponStance;
  }

  public setState(next: CharacterAnimState): void {
    if (this.currentState === next) return;
    const prevAction = this.actions.get(this.currentState);
    const nextAction = this.actions.get(next);
    if (nextAction) {
      nextAction.reset().fadeIn(0.18).play();
      prevAction?.fadeOut(0.18);
    }
    this.currentState = next;
  }

  public resolveStateFromLocomotion(input: LocomotionInput, dt: number): CharacterAnimState {
    if (this.overrideState) {
      this.overrideRemaining -= dt;
      if (this.overrideRemaining > 0 && input.speedMetersPerSec < 0.4) {
        return this.overrideState;
      }
      this.overrideState = null;
      this.overrideRemaining = 0;
    }

    if (!this.wasGrounded && input.grounded) {
      this.landTimer = 0.22;
    }
    this.wasGrounded = input.grounded;

    if (!input.grounded) {
      return input.verticalVelocity > 0.5 ? 'jump' : 'fall';
    }
    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
      return 'land';
    }
    if (input.crouching) return 'crouch';
    if (input.speedMetersPerSec >= 7.2) return 'sprint';
    if (input.speedMetersPerSec >= 4.2) return 'run';
    if (input.speedMetersPerSec >= 0.35) return 'walk';
    if (Math.abs(input.turningRate) > 1.2) return 'turn';
    return 'idle';
  }

  public update(dt: number, input: LocomotionInput): void {
    const nextState = this.resolveStateFromLocomotion(input, dt);
    this.setState(nextState);

    if (this.mixer && this.actions.size > 0) {
      this.mixer.update(dt);
      return;
    }

    if (!this.rig) return;
    this.updateArticulatedRig(dt, input);
  }

  private updateArticulatedRig(dt: number, input: LocomotionInput): void {
    const lerpAmt = Math.min(1, dt * 12);
    const n = this.nodes;

    const strideFreq =
      this.currentState === 'sprint' ? 11.5 :
      this.currentState === 'run' ? 8.8 :
      this.currentState === 'walk' ? 6.2 :
      this.currentState === 'crouch' && input.speedMetersPerSec > 0.25 ? 5.0 :
      1.6;

    this.cyclePhase += dt * strideFreq;

    // Emit footstep on every half-cycle when moving on ground
    if (
      input.grounded &&
      input.speedMetersPerSec > 0.45 &&
      (this.currentState === 'walk' || this.currentState === 'run' || this.currentState === 'sprint' || this.currentState === 'crouch')
    ) {
      const half = Math.floor(this.cyclePhase / Math.PI);
      if (half !== this.lastFootstepHalf) {
        this.lastFootstepHalf = half;
        this.onFootstep?.();
      }
    }

    const s = Math.sin(this.cyclePhase);
    const c = Math.cos(this.cyclePhase);

    let hipY = this.baseHipsY;
    let spineX = 0;
    let headY = 0;
    let lThighX = 0;
    let rThighX = 0;
    let lShinX = 0;
    let rShinX = 0;
    let lArmX = 0;
    let rArmX = 0;
    let lArmZ = 0.08;
    let rArmZ = -0.08;
    let lForeX = -0.18;
    let rForeX = -0.18;

    switch (this.currentState) {
      case 'idle':
      case 'showcase': {
        hipY = this.baseHipsY + s * 0.008;
        spineX = s * 0.025;
        headY = Math.sin(this.cyclePhase * 0.45) * 0.12;
        break;
      }
      case 'walk':
      case 'run':
      case 'sprint': {
        const amp = this.currentState === 'sprint' ? 0.82 : this.currentState === 'run' ? 0.62 : 0.4;
        hipY = this.baseHipsY + Math.abs(c) * (amp * 0.055);
        spineX = this.currentState === 'sprint' ? 0.18 : 0.08;
        lThighX = s * amp;
        rThighX = -s * amp;
        lShinX = Math.max(0, -c * amp * 1.15);
        rShinX = Math.max(0, c * amp * 1.15);
        lArmX = -s * amp * 0.85;
        rArmX = s * amp * 0.85;
        lForeX = -0.45 - Math.max(0, -s) * 0.4;
        rForeX = -0.45 - Math.max(0, s) * 0.4;
        break;
      }
      case 'crouch': {
        const moving = input.speedMetersPerSec > 0.25 ? 0.35 : 0;
        hipY = this.baseHipsY - 0.24;
        spineX = 0.28;
        lThighX = -0.55 + s * moving;
        rThighX = -0.55 - s * moving;
        lShinX = 0.95;
        rShinX = 0.95;
        lArmX = -0.25 - s * moving * 0.5;
        rArmX = -0.25 + s * moving * 0.5;
        break;
      }
      case 'jump':
      case 'fall': {
        hipY = this.baseHipsY + 0.04;
        lThighX = -0.42;
        rThighX = 0.22;
        lShinX = 0.72;
        rShinX = 0.35;
        lArmZ = 0.45;
        rArmZ = -0.45;
        break;
      }
      case 'land': {
        hipY = this.baseHipsY - 0.16;
        spineX = 0.22;
        lThighX = -0.4;
        rThighX = -0.4;
        lShinX = 0.75;
        rShinX = 0.75;
        break;
      }
      case 'victory': {
        hipY = this.baseHipsY + Math.abs(s) * 0.05;
        lArmX = -2.65;
        rArmX = -2.65;
        lArmZ = 0.35;
        rArmZ = -0.35;
        break;
      }
      case 'emote': {
        rArmX = -1.65;
        rForeX = -1.15;
        headY = 0.16;
        break;
      }
      case 'interact': {
        spineX = 0.24;
        rArmX = -0.95;
        rForeX = -0.45;
        break;
      }
      default:
        break;
    }

    if (n.hips) n.hips.position.y = THREE.MathUtils.lerp(n.hips.position.y, hipY, lerpAmt);
    if (n.spine) n.spine.rotation.x = THREE.MathUtils.lerp(n.spine.rotation.x, spineX, lerpAmt);
    if (n.head) n.head.rotation.y = THREE.MathUtils.lerp(n.head.rotation.y, headY, lerpAmt);
    if (n.leftThigh) n.leftThigh.rotation.x = THREE.MathUtils.lerp(n.leftThigh.rotation.x, lThighX, lerpAmt);
    if (n.rightThigh) n.rightThigh.rotation.x = THREE.MathUtils.lerp(n.rightThigh.rotation.x, rThighX, lerpAmt);
    if (n.leftShin) n.leftShin.rotation.x = THREE.MathUtils.lerp(n.leftShin.rotation.x, lShinX, lerpAmt);
    if (n.rightShin) n.rightShin.rotation.x = THREE.MathUtils.lerp(n.rightShin.rotation.x, rShinX, lerpAmt);
    if (n.leftUpperArm) {
      n.leftUpperArm.rotation.x = THREE.MathUtils.lerp(n.leftUpperArm.rotation.x, lArmX, lerpAmt);
      n.leftUpperArm.rotation.z = THREE.MathUtils.lerp(n.leftUpperArm.rotation.z, lArmZ, lerpAmt);
    }
    if (n.rightUpperArm) {
      n.rightUpperArm.rotation.x = THREE.MathUtils.lerp(n.rightUpperArm.rotation.x, rArmX, lerpAmt);
      n.rightUpperArm.rotation.z = THREE.MathUtils.lerp(n.rightUpperArm.rotation.z, rArmZ, lerpAmt);
    }
    if (n.leftForearm) n.leftForearm.rotation.x = THREE.MathUtils.lerp(n.leftForearm.rotation.x, lForeX, lerpAmt);
    if (n.rightForearm) n.rightForearm.rotation.x = THREE.MathUtils.lerp(n.rightForearm.rotation.x, rForeX, lerpAmt);
    this.applyWeaponCombatOverlay(dt);
  }

  private applyWeaponCombatOverlay(dt: number): void {
    if (this.fireRecoilKick > 0) {
      this.fireRecoilKick = Math.max(0, this.fireRecoilKick - dt * 7.5);
    }
    if (this.reloadAnimTimer > 0) {
      this.reloadAnimTimer = Math.max(0, this.reloadAnimTimer - dt);
    }
    if (this.weaponStance === 'none') return;

    const kick = this.fireRecoilKick;
    const reloading = this.reloadAnimTimer > 0;
    const reloadWave = reloading ? Math.sin(this.reloadAnimTimer * 7.5) * 0.35 : 0;

    const raising = this.aimingADS || kick > 0.02;
    // Proper tactical diagonal hold: from right upper chest down to left lower abdomen in low-ready,
    // raising smoothly to shoulder-aim when firing or Right-Click ADS (never vertical head-to-chest!)
    if (this.nodes.rightUpperArm) {
      this.nodes.rightUpperArm.rotation.x = (reloading ? -0.65 : raising ? -1.18 : -0.82) - kick * 0.32;
      this.nodes.rightUpperArm.rotation.z = raising ? -0.18 : -0.34;
      this.nodes.rightUpperArm.rotation.y = raising ? 0.14 : 0.36;
    }
    if (this.nodes.rightForearm) {
      this.nodes.rightForearm.rotation.x = (reloading ? -0.55 + reloadWave : raising ? -0.38 : -0.62) - kick * 0.22;
      this.nodes.rightForearm.rotation.y = raising ? 0.12 : 0.28;
    }
    if (this.weaponStance === 'rifle') {
      if (this.nodes.leftUpperArm) {
        this.nodes.leftUpperArm.rotation.x = (reloading ? -0.52 + reloadWave : raising ? -1.08 : -0.68) - kick * 0.20;
        this.nodes.leftUpperArm.rotation.z = raising ? 0.32 : 0.44;
        this.nodes.leftUpperArm.rotation.y = raising ? -0.26 : -0.48;
      }
      if (this.nodes.leftForearm) {
        this.nodes.leftForearm.rotation.x = reloading ? -0.85 + reloadWave : raising ? -0.52 : -0.78;
      }
    }
    // Keep torso & spine upright while holding/aiming weapon (zero awkward forward bend!)
    if (this.nodes.spine) this.nodes.spine.rotation.x = 0;
    if (this.nodes.chest) this.nodes.chest.rotation.x = -kick * 0.06;
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.actions.clear();
    this.rig = null;
  }
}
