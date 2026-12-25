import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/world.config';
import type { PhysicsWorld } from '../physics/PhysicsWorld';

/**
 * VEYRA V3.8 First-Person Explorer Controller:
 * Pointer Lock mouse look and WASD/Shift/Space controls backed by Rapier 3D capsule physics,
 * with clean jump cooldown, window-blur key reset, and grounded slope stability (no flying).
 */
export class ExplorerController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly physics: PhysicsWorld;

  private active = false;
  private pointerLocked = false;
  private yaw = 0;
  private pitch = 0;
  private verticalVelocity = 0;
  private grounded = false;
  private jumpCooldown = 0;
  private sensitivity = 0.0021;

  private readonly keys = new Set<string>();
  private readonly onPointerLockChangeCb?: (locked: boolean) => void;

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

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.exitPointerLock();
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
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
    this.jumpCooldown = 0;
    this.syncCamera();
  }

  public getHeadingDeg(): number {
    const deg = ((-this.yaw * 180) / Math.PI) % 360;
    return (deg + 360) % 360;
  }

  /** Fixed-step physics & movement update (called at 60 Hz from WorldEngine). */
  public fixedUpdate(dt: number): void {
    if (!this.active || !this.physics.isReady()) return;

    if (this.jumpCooldown > 0) {
      this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    }

    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const speed =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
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
      // Firm downward gravity bias keeps feet planted on slopes, stairs, and bridges
      this.verticalVelocity = -1.8;
      if (this.keys.has('Space') && this.jumpCooldown <= 0) {
        this.verticalVelocity = WORLD_CONFIG.jumpVelocity;
        this.grounded = false;
        this.jumpCooldown = 0.28;
      }
    } else {
      this.verticalVelocity += WORLD_CONFIG.gravity * dt;
      this.verticalVelocity = Math.max(-36, Math.min(WORLD_CONFIG.jumpVelocity, this.verticalVelocity));
    }

    const prevY = this.physics.getPlayerPosition().y;
    const res = this.physics.movePlayer(moveX, this.verticalVelocity * dt, moveZ);

    // Cancel upward velocity immediately if head hits a ceiling
    if (this.verticalVelocity > 0 && res.y <= prevY + 0.002) {
      this.verticalVelocity = 0;
    }

    this.grounded = res.grounded;
    this.syncCamera();
  }

  private syncCamera(): void {
    const pos = this.physics.getPlayerPosition();
    const eyeOffset =
      WORLD_CONFIG.playerEyeHeight -
      (WORLD_CONFIG.playerHalfHeight + WORLD_CONFIG.playerRadius);
    this.camera.position.set(pos.x, pos.y + eyeOffset, pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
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
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
  };

  private readonly handleMouseMove = (e: MouseEvent): void => {
    if (!this.active || !this.pointerLocked) return;
    this.yaw -= e.movementX * this.sensitivity;
    this.pitch -= e.movementY * this.sensitivity;
    const limit = Math.PI * 0.48;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  };

  private readonly handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
    if (!this.pointerLocked) {
      this.keys.clear();
    }
    this.onPointerLockChangeCb?.(this.pointerLocked);
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }
}
