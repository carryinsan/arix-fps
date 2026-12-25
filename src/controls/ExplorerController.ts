import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/world.config';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { CameraMode } from '../characters/CharacterTypes';
import type { LocomotionInput } from '../characters/CharacterAnimator';

/**
 * VEYRA V9.0 Unified Third-Person / First-Person Explorer & Squad Combat Controller:
 * - Default Third-Person over-the-shoulder camera with instant [V] toggle to First-Person Viewmodel.
 * - Instant [1] Primary, [2] Secondary, [3] Sidearm weapon switching.
 * - Hold [E] for 5.0s teammate revive / Shop / Launch Pad / Loot interaction.
 * - Knocked crawl mode (1.8 m/s crawl, disables jump/fire/aim while downed).
 * - Full 360° mouse free-look orbit camera while riding the Drop Plane or skydiving.
 * - Backed by ONE authoritative Rapier 3D capsule with hard solid roads, strict anti-flying
 *   downhill stability, radial anti-lock depenetration, and [U] emergency unstuck.
 */
export class ExplorerController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly physics: PhysicsWorld;

  private active = false;
  private pointerLocked = false;
  private cameraMode: CameraMode = 'third-person';
  private yaw = 0;
  private pitch = -0.06;
  private planeOrbitYaw = 0.72;
  private planeOrbitPitch = 0.28;
  private verticalVelocity = 0;
  private horizontalSpeed = 0;
  private grounded = false;
  private crouching = false;
  private knockedMode = false;
  private jumpCooldown = 0;
  private sensitivity = 0.0021;
  private fireHeld = false;
  private aimHeld = false;
  private baseFov = 74;
  private autoLockBody = false;
  private currentScopeZoom = 1;
  private aerialLocked = false;
  private shakeIntensity = 0;
  private punchPitch = 0;

  private readonly keys = new Set<string>();
  private readonly onPointerLockChangeCb?: (locked: boolean) => void;
  public onCameraModeChange?: (mode: CameraMode) => void;
  public onReloadRequest?: () => void;
  public onUnstuck?: () => void;
  public onGlooWallRequest?: () => void;
  public onPlaneJumpRequest?: () => void;
  public onQuickHealRequest?: () => void;
  public onWeaponSlotSelect?: (slot: 'primary' | 'secondary' | 'sidearm') => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    physics: PhysicsWorld,
    onPointerLockChange?: (locked: boolean) => void
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.physics = physics;
    this.onPointerLockChangeCb = onPointerLockChange;

    window.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.fireHeld = false;
      this.aimHeld = false;
      this.exitPointerLock();
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setCameraMode(mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    this.cameraMode = mode;
    this.syncCamera();
    this.onCameraModeChange?.(mode);
  }

  public toggleCameraMode(): CameraMode {
    const next: CameraMode = this.cameraMode === 'third-person' ? 'first-person' : 'third-person';
    this.setCameraMode(next);
    return next;
  }

  public setKnockedMode(knocked: boolean): void {
    this.knockedMode = knocked;
    if (knocked) {
      this.fireHeld = false;
      this.aimHeld = false;
    }
  }

  public isKnockedMode(): boolean {
    return this.knockedMode;
  }

  public isHoldingInteract(): boolean {
    return this.active && !this.knockedMode && this.keys.has('KeyE');
  }

  public isFirePressed(): boolean {
    return this.active && !this.knockedMode && (this.fireHeld || this.keys.has('KeyG'));
  }

  public isAiming(): boolean {
    return this.active && !this.knockedMode && this.aimHeld;
  }

  public setBaseFov(fov: number): void {
    this.baseFov = fov;
  }

  public setAutoLockBody(enabled: boolean): void {
    this.autoLockBody = enabled;
  }

  public isAutoLockBodyEnabled(): boolean {
    return this.autoLockBody;
  }

  /** Locks ground movement while riding the Drop Plane or skydiving/gliding. */
  public setAerialLocked(locked: boolean): void {
    this.aerialLocked = locked;
    if (locked) {
      this.verticalVelocity = 0;
      this.grounded = false;
    }
  }

  /** Full 360° free-look orbit angles for the Drop Plane & Skydiving camera. */
  public getPlaneOrbitAngles(): { yaw: number; pitch: number } {
    return { yaw: this.planeOrbitYaw, pitch: this.planeOrbitPitch };
  }

  public getEffectiveSensitivity(): number {
    if (!this.aimHeld) return this.sensitivity;
    const z = Math.max(1, this.currentScopeZoom);
    // Decrease sensitivity progressively with higher scope zoom (least for 8x Sniper!)
    const mult = z <= 1 ? 0.80 : Math.max(0.14, 1 / Math.pow(z, 0.88));
    return this.sensitivity * mult;
  }

  public isSprinting(): boolean {
    return (
      this.active &&
      !this.knockedMode &&
      !this.crouching &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      this.horizontalSpeed > 4.2
    );
  }

  public triggerCameraPunch(intensity: number): void {
    this.shakeIntensity = Math.min(0.18, this.shakeIntensity + intensity);
    this.punchPitch = Math.min(0.14, this.punchPitch + intensity * 0.55);
  }

  public setDeathPullbackCamera(feetPos: { x: number; y: number; z: number }, progress01: number): void {
    const t = Math.max(0, Math.min(1, progress01));
    const dist = 3.2 + t * 6.5;
    const height = 1.6 + t * 3.8;
    const angle = this.yaw + t * 0.9;
    this.camera.position.set(
      feetPos.x + Math.sin(angle) * dist,
      feetPos.y + height,
      feetPos.z + Math.cos(angle) * dist
    );
    this.camera.lookAt(feetPos.x, feetPos.y + 0.65, feetPos.z);
  }

  public updateScopeZoom(dt: number, scopeZoom: number): void {
    this.currentScopeZoom = Math.max(1, scopeZoom);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.45);
    this.punchPitch = Math.max(0, this.punchPitch - dt * 0.55);
    const sprintFovBonus = !this.aimHeld && this.isSprinting() ? 6.0 : 0;
    const targetFov = this.aimHeld && !this.knockedMode
      ? Math.max(9, scopeZoom <= 1 ? this.baseFov * 0.82 : this.baseFov / scopeZoom)
      : this.baseFov + sprintFovBonus;
    const next = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 14));
    if (Math.abs(next - this.camera.fov) > 0.05) {
      this.camera.fov = next;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Smoothly locks aim onto an enemy bot's BODY center (never head) when Settings -> Auto-Lock is ON. */
  public applyAutoLockAim(bodyWorldPos: THREE.Vector3, dt: number): void {
    if (this.knockedMode) return;
    const dx = bodyWorldPos.x - this.camera.position.x;
    const dy = bodyWorldPos.y - this.camera.position.y;
    const dz = bodyWorldPos.z - this.camera.position.z;
    const horiz = Math.max(0.01, Math.hypot(dx, dz));
    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = Math.atan2(dy, horiz);

    let dYaw = targetYaw - this.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;

    const blend = Math.min(1, dt * 18);
    this.yaw += dYaw * blend;
    this.pitch = THREE.MathUtils.lerp(this.pitch, Math.max(-Math.PI * 0.44, Math.min(Math.PI * 0.44, targetPitch)), blend);
    const sX = (Math.random() - 0.5) * this.shakeIntensity;
    const sZ = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
    this.camera.rotation.set(this.pitch + this.punchPitch + sX, this.yaw, sZ, 'YXZ');
  }

  public getSteerInput(): { forward: number; right: number; yaw: number } {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const right = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    return { forward, right, yaw: this.yaw };
  }

  public setAerialCamera(camPos: THREE.Vector3, lookAtPos: THREE.Vector3): void {
    this.camera.position.copy(camPos);
    this.camera.lookAt(lookAtPos);
  }

  public applyRecoilKick(recoilStrength: number): void {
    this.pitch = Math.min(Math.PI * 0.45, this.pitch + recoilStrength * 0.032);
    this.yaw += (Math.random() - 0.5) * recoilStrength * 0.012;
  }

  public setSensitivity(mult: number): void {
    this.sensitivity = 0.0021 * mult;
  }

  public requestPointerLock(): void {
    if (!this.active) return;
    try {
      this.domElement.requestPointerLock?.();
    } catch {
      // Ignore browser gesture rejections
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  public teleport(x: number, y: number, z: number, yawDeg = 0): void {
    this.physics.teleportPlayer(x, y, z);
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = -0.06;
    this.verticalVelocity = 0;
    this.horizontalSpeed = 0;
    this.jumpCooldown = 0.25;
    this.grounded = true;
    this.syncCamera();
  }

  public getHeadingDeg(): number {
    const deg = ((-this.yaw * 180) / Math.PI) % 360;
    return (deg + 360) % 360;
  }

  public getYawRad(): number {
    return this.yaw;
  }

  public getFeetPosition(): { x: number; y: number; z: number } {
    const pos = this.physics.getPlayerPosition();
    const capsuleBottomOffset = WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius;
    return { x: pos.x, y: pos.y - capsuleBottomOffset, z: pos.z };
  }

  public getLocomotionState(): LocomotionInput {
    return {
      speedMetersPerSec: this.horizontalSpeed,
      grounded: this.grounded,
      verticalVelocity: this.verticalVelocity,
      crouching: this.crouching || this.knockedMode,
      turningRate: 0
    };
  }

  public getAimDirection(): THREE.Vector3 {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.quaternion);
    return dir.normalize();
  }

  /** Fixed-step physics & movement update (called at 60 Hz from WorldEngine). */
  public fixedUpdate(dt: number): void {
    if (!this.active || this.aerialLocked || !this.physics.isReady()) return;

    if (this.jumpCooldown > 0) {
      this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    }

    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    // Knocked down: slow crawl only (1.8 m/s), no sprint or jump!
    const speed = this.knockedMode
      ? 1.8
      : this.crouching
        ? WORLD_CONFIG.walkSpeed * 0.55
        : this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
          ? WORLD_CONFIG.sprintSpeed
          : WORLD_CONFIG.walkSpeed;

    let moveX = 0;
    let moveZ = 0;
    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      const nf = forward / len;
      const ns = strafe / len;
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      moveX = (-sinY * nf + cosY * ns) * speed * dt;
      moveZ = (-cosY * nf - sinY * ns) * speed * dt;
    }

    if (this.grounded) {
      // Strong downward grounding force prevents launching/flying on downhill slopes
      this.verticalVelocity = -3.4;
      if (!this.knockedMode && this.keys.has('Space') && this.jumpCooldown <= 0) {
        this.verticalVelocity = WORLD_CONFIG.jumpVelocity;
        this.grounded = false;
        this.jumpCooldown = 0.30;
      }
    } else {
      this.verticalVelocity += WORLD_CONFIG.gravity * dt;
      this.verticalVelocity = Math.max(-36, Math.min(WORLD_CONFIG.jumpVelocity, this.verticalVelocity));
    }

    const prevPos = this.physics.getPlayerPosition();
    const res = this.physics.movePlayer(moveX, this.verticalVelocity * dt, moveZ);

    this.horizontalSpeed = Math.hypot(res.x - prevPos.x, res.z - prevPos.z) / Math.max(dt, 1e-4);

    // Cancel upward velocity immediately if head hits a ceiling or if grounded
    if (res.grounded && this.verticalVelocity > 0) {
      this.verticalVelocity = 0;
    } else if (this.verticalVelocity > 0 && res.y <= prevPos.y + 0.002) {
      this.verticalVelocity = 0;
    }

    this.grounded = res.grounded;
    this.syncCamera();
  }

  private syncCamera(): void {
    const pos = this.physics.getPlayerPosition();
    const postureDrop = this.knockedMode ? 0.82 : this.crouching ? 0.42 : 0;
    const eyeOffset =
      WORLD_CONFIG.playerEyeHeight -
      (WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius) -
      postureDrop;

    if (this.cameraMode === 'first-person') {
      this.camera.position.set(pos.x, pos.y + eyeOffset, pos.z);
      const sX = (Math.random() - 0.5) * this.shakeIntensity;
      const sZ = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
      this.camera.rotation.set(this.pitch + this.punchPitch + sX, this.yaw, sZ, 'YXZ');
      return;
    }

    // Third-Person over-the-shoulder tactical camera
    const followDist = this.knockedMode ? 2.75 : 3.25;
    const shoulderX = 0.46;
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    const camX = pos.x + sinY * cosP * followDist + cosY * shoulderX;
    const camZ = pos.z + cosY * cosP * followDist - sinY * shoulderX;
    const desiredY = pos.y + eyeOffset + 0.22 - sinP * followDist;
    const floorY = this.physics.sampleHardFloor(camX, camZ);
    const safeCamY = Math.max(desiredY, floorY + 0.42);

    this.camera.position.set(camX, safeCamY, camZ);
    const sX = (Math.random() - 0.5) * this.shakeIntensity;
    const sZ = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
    this.camera.rotation.set(this.pitch + this.punchPitch + sX, this.yaw, sZ, 'YXZ');
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (
      document.activeElement instanceof HTMLInputElement ||
      document.activeElement instanceof HTMLTextAreaElement
    ) {
      return;
    }
    this.keys.add(e.code);

    // In Drop Plane: tapping ANY key (except Escape/F-keys/modifiers) drops immediately!
    if (this.aerialLocked) {
      const ignored =
        e.code === 'Escape' ||
        (e.code.startsWith('F') && e.code.length > 1) ||
        e.code.startsWith('Shift') ||
        e.code.startsWith('Control') ||
        e.code.startsWith('Alt') ||
        e.code.startsWith('Meta');
      if (!ignored && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        this.onPlaneJumpRequest?.();
      }
      return;
    }

    if (e.code === 'Digit1') {
      this.onWeaponSlotSelect?.('primary');
    } else if (e.code === 'Digit2') {
      this.onWeaponSlotSelect?.('secondary');
    } else if (e.code === 'Digit3') {
      this.onWeaponSlotSelect?.('sidearm');
    } else if (e.code === 'KeyV') {
      this.toggleCameraMode();
    } else if (e.code === 'KeyC' && !this.knockedMode) {
      this.crouching = !this.crouching;
    } else if (e.code === 'KeyR' && !this.knockedMode) {
      this.onReloadRequest?.();
    } else if (e.code === 'KeyF' && !this.knockedMode) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) this.onGlooWallRequest?.();
    } else if (e.code === 'KeyQ' && !this.knockedMode) {
      e.preventDefault();
      if (!e.repeat) this.onQuickHealRequest?.();
    } else if (e.code === 'KeyU') {
      this.physics.unstuckPlayer();
      this.verticalVelocity = 0;
      this.onUnstuck?.();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    if (this.active) e.preventDefault();
  };

  private readonly handleMouseDown = (e: MouseEvent): void => {
    if (!this.active || this.knockedMode) return;
    const onCanvas = this.pointerLocked || e.target === this.domElement || this.domElement.contains(e.target as Node);
    if (!onCanvas) return;
    if (e.button === 0) {
      this.fireHeld = true;
    } else if (e.button === 2) {
      e.preventDefault();
      this.aimHeld = true;
    }
  };

  private readonly handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.fireHeld = false;
    } else if (e.button === 2) {
      this.aimHeld = false;
    }
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.fireHeld = false;
    this.aimHeld = false;
  };

  private readonly handleMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    // 360° free-look orbit while riding the Drop Plane or skydiving (works with pointer lock or mouse drag)
    if (this.aerialLocked) {
      if (this.pointerLocked || (e.buttons & 1) !== 0 || (e.buttons & 2) !== 0) {
        this.planeOrbitYaw -= e.movementX * 0.0042;
        this.planeOrbitPitch = Math.max(-0.35, Math.min(1.15, this.planeOrbitPitch + e.movementY * 0.0036));
      }
      return;
    }
    if (!this.pointerLocked) return;
    const effSens = this.getEffectiveSensitivity();
    this.yaw -= e.movementX * effSens;
    this.pitch -= e.movementY * effSens;
    const limit = Math.PI * 0.44;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  };

  private readonly handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
    if (!this.pointerLocked) {
      this.keys.clear();
      this.fireHeld = false;
      this.aimHeld = false;
    }
    this.onPointerLockChangeCb?.(this.pointerLocked);
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
