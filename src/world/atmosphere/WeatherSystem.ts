import * as THREE from 'three';
import type { RegionId } from '../../config/world.config';

export type WeatherMode = 'regional' | 'clear' | 'mist' | 'rain';

/**
 * V2 Configurable Weather & Regional Atmosphere Particle System:
 * - Frostpeak: light alpine snow flurries & morning mist
 * - Glasswater: coastal sea haze
 * - Emberline: warm arid dust motes
 * - Rain mode: angled falling rain streaks around the camera
 */
export class WeatherSystem {
  public readonly group: THREE.Group;
  private readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly material: THREE.PointsMaterial;
  private readonly particleCount = 900;
  private readonly boxSpan = 140;
  private mode: WeatherMode = 'regional';

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'weather_system_group';

    this.positions = new Float32Array(this.particleCount * 3);
    for (let i = 0; i < this.particleCount; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * this.boxSpan;
      this.positions[i * 3 + 1] = Math.random() * 60;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * this.boxSpan;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.PointsMaterial({
      color: 0xd8eaf8,
      size: 0.42,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });

    this.points = new THREE.Points(geom, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);
  }

  public setMode(mode: WeatherMode): void {
    this.mode = mode;
  }

  public getMode(): WeatherMode {
    return this.mode;
  }

  public getFogMultiplier(): number {
    if (this.mode === 'clear') return 0.65;
    if (this.mode === 'mist') return 1.85;
    if (this.mode === 'rain') return 1.55;
    return 1.0;
  }

  public update(camPos: THREE.Vector3, region: RegionId, dt: number): void {
    this.points.position.set(camPos.x, camPos.y - 12, camPos.z);

    let fallSpeed = 0;
    let driftX = 0;
    let targetOpacity = 0;

    if (this.mode === 'rain') {
      fallSpeed = 38;
      driftX = 4.5;
      targetOpacity = 0.58;
      this.material.color.setHex(0xb8d4ec);
      this.material.size = 0.36;
    } else if (this.mode === 'regional') {
      if (region === 'frostpeak') {
        fallSpeed = 4.2;
        driftX = 2.8;
        targetOpacity = 0.48;
        this.material.color.setHex(0xf0f6fc);
        this.material.size = 0.48;
      } else if (region === 'emberline') {
        fallSpeed = 0.8;
        driftX = 5.2;
        targetOpacity = 0.28;
        this.material.color.setHex(0xd9a882);
        this.material.size = 0.34;
      } else if (region === 'glasswater') {
        fallSpeed = 1.2;
        driftX = 3.5;
        targetOpacity = 0.16;
        this.material.color.setHex(0xcbe0ec);
        this.material.size = 0.4;
      }
    } else if (this.mode === 'mist') {
      fallSpeed = 0.6;
      driftX = 1.6;
      targetOpacity = 0.22;
      this.material.color.setHex(0xdbe8f2);
      this.material.size = 0.6;
    }

    this.material.opacity += (targetOpacity - this.material.opacity) * Math.min(1, dt * 3);
    this.points.visible = this.material.opacity > 0.01;
    if (!this.points.visible) return;

    const half = this.boxSpan * 0.5;
    for (let i = 0; i < this.particleCount; i++) {
      const idx = i * 3;
      let px = this.positions[idx] + driftX * dt;
      let py = this.positions[idx + 1] - fallSpeed * dt;
      if (py < 0) py += 60;
      if (px > half) px -= this.boxSpan;
      if (px < -half) px += this.boxSpan;
      this.positions[idx] = px;
      this.positions[idx + 1] = py;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}
