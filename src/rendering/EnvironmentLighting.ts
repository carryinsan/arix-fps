import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * VEYRA V3 Procedural IBL Environment & Reflection Manager.
 * Generates a lightweight PMREM environment map on startup so glass skyscrapers,
 * brushed steel, and coastal water reflect realistic sky/horizon highlights,
 * with clean idempotent GPU disposal.
 */
export class EnvironmentLighting {
  private readonly scene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private disposed = false;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene;
    if (renderer) {
      this.initPMREM(renderer);
    }
  }

  private initPMREM(renderer: THREE.WebGLRenderer): void {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.65;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }
  }

  /** Scales environment reflection intensity smoothly with time of day. */
  public update(daylightFactor: number): void {
    if (this.disposed) return;
    this.scene.environmentIntensity = 0.22 + daylightFactor * 0.55;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    this.scene.environment = null;
  }
}
