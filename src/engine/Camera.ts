import * as THREE from 'three';

/**
 * Manages the primary PerspectiveCamera for both first-person exploration
 * and high-altitude scenic overview framing.
 */
export class VeyraCamera {
  public readonly camera: THREE.PerspectiveCamera;

  constructor(aspect: number, fov = 74) {
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.25, 11000);
    this.camera.rotation.order = 'YXZ';
    this.setScenicOverview();
  }

  /** High-altitude cinematic angle overlooking Meridian Basin & Frostpeak peaks. */
  public setScenicOverview(): void {
    this.camera.position.set(0, 1450, 2150);
    this.camera.lookAt(0, 80, -150);
  }

  public setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}
