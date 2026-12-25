import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/world.config';
import type { VeyraHeightmap } from '../world/terrain/Heightmap';

/**
 * V2 Mode C: 3D World Inspection Orbital Controller.
 * Allows tilting, rotating, panning, and zooming smoothly from a 3200m full-island
 * aerial overview all the way down to a 45m street-level district inspection.
 */
export class OrbitInspector {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly heightmap: VeyraHeightmap;

  private active = false;
  private target = new THREE.Vector3(0, 90, 0);
  private desiredTarget = new THREE.Vector3(0, 90, 0);
  private radius = 1650;
  private desiredRadius = 1650;
  private azimuth = 0.55;
  private desiredAzimuth = 0.55;
  private polar = 0.72; // radians from zenith (0.25 = top-down, 1.38 = low tilt)
  private desiredPolar = 0.72;

  private isDragging = false;
  private dragButton = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    heightmap: VeyraHeightmap
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.heightmap = heightmap;

    this.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.isDragging = false;
    }
  }

  public focusPoint(x: number, z: number, distance = 280): void {
    const y = Math.max(0, this.heightmap.getHeight(x, z)) + 16;
    this.desiredTarget.set(x, y, z);
    this.desiredRadius = Math.max(55, Math.min(3400, distance));
    this.desiredPolar = distance < 450 ? 0.96 : 0.72;
  }

  public resetIslandView(): void {
    this.desiredTarget.set(0, 85, 0);
    this.desiredRadius = 2200;
    this.desiredPolar = 0.72;
  }

  public update(dt: number): void {
    if (!this.active) return;

    const damp = Math.min(1, dt * 7.5);
    this.target.lerp(this.desiredTarget, damp);
    this.radius += (this.desiredRadius - this.radius) * damp;
    this.azimuth += (this.desiredAzimuth - this.azimuth) * damp;
    this.polar += (this.desiredPolar - this.polar) * damp;

    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    const camX = this.target.x + this.radius * sinP * Math.sin(this.azimuth);
    const camZ = this.target.z + this.radius * sinP * Math.cos(this.azimuth);
    const rawY = this.target.y + this.radius * cosP;

    const groundAtCam = this.heightmap.getHeight(camX, camZ);
    const camY = Math.max(rawY, groundAtCam + 12);

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.target);
  }

  public getTarget(): THREE.Vector3 {
    return this.target;
  }

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.active) return;
    this.isDragging = true;
    this.dragButton = e.button;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.active || !this.isDragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (this.dragButton === 0 && !e.shiftKey) {
      // Orbit rotate + tilt
      this.desiredAzimuth -= dx * 0.0055;
      this.desiredPolar = Math.max(0.22, Math.min(1.42, this.desiredPolar - dy * 0.0045));
    } else {
      // Pan across island plane
      const panScale = this.radius * 0.0014;
      const forwardX = -Math.sin(this.azimuth);
      const forwardZ = -Math.cos(this.azimuth);
      const rightX = Math.cos(this.azimuth);
      const rightZ = -Math.sin(this.azimuth);

      this.desiredTarget.x += (-rightX * dx + forwardX * dy) * panScale;
      this.desiredTarget.z += (-rightZ * dx + forwardZ * dy) * panScale;
      const bound = WORLD_CONFIG.halfSizeMeters - 100;
      this.desiredTarget.x = Math.max(-bound, Math.min(bound, this.desiredTarget.x));
      this.desiredTarget.z = Math.max(-bound, Math.min(bound, this.desiredTarget.z));
      this.desiredTarget.y = Math.max(
        5,
        this.heightmap.getHeight(this.desiredTarget.x, this.desiredTarget.z) + 12
      );
    }
  };

  private readonly onMouseUp = (): void => {
    this.isDragging = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.14 : 0.87;
    this.desiredRadius = Math.max(48, Math.min(3400, this.desiredRadius * factor));
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (this.active) e.preventDefault();
  };

  public dispose(): void {
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
  }
}
