import * as THREE from 'three';
import type { QualitySettings } from '../config/world.config';

/**
 * Configures the WebGL2 Three.js renderer with ACES Filmic tone mapping,
 * soft PCF shadows, and dynamic Low/Medium/High quality adjustment.
 */
export class VeyraRenderer {
  public readonly renderer: THREE.WebGLRenderer;

  constructor(container: HTMLElement, quality: QualitySettings) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: quality.antialias,
      powerPreference: 'high-performance',
      stencil: false
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = quality.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = quality.shadowsEnabled;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatioMax));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
  }

  public applyQuality(quality: QualitySettings): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatioMax));
    this.renderer.shadowMap.enabled = quality.shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public setDynamicPixelRatio(ratio: number): void {
    this.renderer.setPixelRatio(Math.max(0.65, Math.min(2.0, ratio)));
  }

  public markShadowMapDirty(): void {
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height, true);
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  public getStats(): { calls: number; triangles: number; geometries: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries
    };
  }

  public dispose(): void {
    this.renderer.dispose();
  }
}
