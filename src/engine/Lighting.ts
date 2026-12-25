import * as THREE from 'three';
import type { QualitySettings } from '../config/world.config';

/**
 * Physically based lighting & atmospheric sky dome with configurable Time of Day (0..24h),
 * dynamic sun/moon positioning, shadow frustum tracking around camera, and daylight factor.
 */
export class VeyraLighting {
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly skyMesh: THREE.Mesh;
  public readonly sunDirection = new THREE.Vector3(0.45, 0.72, 0.52).normalize();
  public readonly skyColor = new THREE.Color(0x78b2e6);
  public timeOfDayHours = 16.8; // Warm golden-hour sunlight default (V8.0)
  public daylightFactor = 1.0;

  private readonly scene: THREE.Scene;
  private disposed = false;
  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
  };

  constructor(scene: THREE.Scene, quality: QualitySettings) {
    this.scene = scene;
    // Primary directional sunlight with camera-following shadow frustum
    this.sunLight = new THREE.DirectionalLight(0xfff4de, 2.6);
    this.sunLight.castShadow = quality.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 1600;
    const d = 260;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Sky/ground hemisphere ambient fill
    this.hemiLight = new THREE.HemisphereLight(0x9bc7f0, 0x4b5244, 0.85);
    scene.add(this.hemiLight);

    // Atmospheric exponential fog
    scene.fog = new THREE.FogExp2(0xdfc7a9, 0.00030);

    // Procedural atmospheric sky dome shader
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x2c6eb5) },
      uHorizonColor: { value: new THREE.Color(0xc5dcef) },
      uSunDir: { value: this.sunDirection.clone() },
      uSunColor: { value: new THREE.Color(0xfff1cc) }
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 240.0) * 1.4;
          col += uSunColor * pow(sunAmt, 14.0) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(8500, 32, 20), skyMat);
    this.skyMesh.name = 'atmospheric_sky_dome';
    scene.add(this.skyMesh);

    this.setTimeOfDay(this.timeOfDayHours);
  }

  public setQuality(quality: QualitySettings): void {
    this.sunLight.castShadow = quality.shadowsEnabled;
    if (this.sunLight.shadow.mapSize.x !== quality.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public setTimeOfDay(hours: number): void {
    this.timeOfDayHours = ((hours % 24) + 24) % 24;
    // Sun elevation angle: 6:00 sunrise (0 rad), 12:00 zenith (PI/2), 18:00 sunset (PI)
    const sunAngle = ((this.timeOfDayHours - 6) / 12) * Math.PI;
    const elev = Math.sin(sunAngle);
    const horiz = Math.cos(sunAngle);

    this.sunDirection.set(horiz * 0.85, Math.max(0.08, Math.abs(elev)), 0.42).normalize();
    const isDay = elev > -0.05;
    this.daylightFactor = Math.max(0.08, Math.min(1.0, (elev + 0.12) / 0.55));

    // Warm golden hour near sunrise/sunset, crisp white at noon, cool blue at night
    const golden = Math.max(0, 1 - Math.abs(elev) * 2.8) * (isDay ? 1 : 0.25);

    const dayTop = new THREE.Color(0x2867ad);
    const nightTop = new THREE.Color(0x071022);
    const dayHoriz = new THREE.Color(0xc2daed);
    const sunsetHoriz = new THREE.Color(0xe69567);
    const nightHoriz = new THREE.Color(0x13223b);

    this.skyUniforms.uTopColor.value.copy(nightTop).lerp(dayTop, this.daylightFactor);
    this.skyUniforms.uHorizonColor.value
      .copy(nightHoriz)
      .lerp(dayHoriz, this.daylightFactor)
      .lerp(sunsetHoriz, golden * 0.72);

    this.skyColor.copy(this.skyUniforms.uHorizonColor.value);
    this.skyUniforms.uSunDir.value.copy(this.sunDirection);

    const noonSun = new THREE.Color(0xfff8e7);
    const warmSun = new THREE.Color(0xff9f59);
    const moonCol = new THREE.Color(0x7ca2d6);

    if (isDay) {
      this.sunLight.color.copy(noonSun).lerp(warmSun, golden);
      this.sunLight.intensity = 0.6 + this.daylightFactor * 2.2;
    } else {
      this.sunLight.color.copy(moonCol);
      this.sunLight.intensity = 0.42;
    }
    this.skyUniforms.uSunColor.value.copy(this.sunLight.color);
    this.hemiLight.intensity = 0.25 + this.daylightFactor * 0.68;
  }

  /** Keeps sky dome centered on camera and sun shadow frustum locked near the explorer. */
  public update(cameraPosition: THREE.Vector3): void {
    this.skyMesh.position.copy(cameraPosition);
    this.sunLight.target.position.set(cameraPosition.x, cameraPosition.y, cameraPosition.z);
    this.sunLight.position
      .copy(cameraPosition)
      .addScaledVector(this.sunDirection, 650);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.sunLight.dispose();
    this.hemiLight.dispose();
    this.skyMesh.geometry.dispose();
    if (Array.isArray(this.skyMesh.material)) {
      this.skyMesh.material.forEach((m) => m.dispose());
    } else {
      this.skyMesh.material.dispose();
    }

    this.scene.remove(this.sunLight);
    this.scene.remove(this.sunLight.target);
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.skyMesh);
    this.scene.fog = null;
  }
}
