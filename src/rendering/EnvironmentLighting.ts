import * as THREE from 'three';

/**
 * VEYRA V3.7 Custom Outdoor Sky & Atmospheric IBL Environment Manager.
 * Replaces studio RoomEnvironment with a procedural outdoor hemisphere sky dome,
 * golden solar disc, soft horizon cloud bands, and deep ocean lower hemisphere,
 * baked via PMREMGenerator so glass skyscrapers, brushed steel, and coastal water
 * reflect the actual VEYRA island sky and horizon.
 */
export class EnvironmentLighting {
  private readonly scene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private disposed = false;

  constructor(scene: THREE.Scene, renderer?: THREE.WebGLRenderer) {
    this.scene = scene;
    if (renderer) {
      this.initOutdoorPMREM(renderer);
    }
  }

  private buildOutdoorEnvironmentScene(): THREE.Scene {
    const envScene = new THREE.Scene();

    // Procedural outdoor sky + ocean horizon gradient sphere
    const skyGeo = new THREE.SphereGeometry(50, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(0x1f5ca8) },
        horizonColor: { value: new THREE.Color(0xbcd8f2) },
        groundColor: { value: new THREE.Color(0x1a3f5c) },
        sunDir: { value: new THREE.Vector3(0.55, 0.42, 0.72).normalize() }
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          float h = vWorldPos.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor * 0.72, groundColor, pow(clamp(-h, 0.0, 1.0), 0.45));
          // Warm solar glow & crisp sun disc for specular highlights on glass/water
          float sunDot = max(dot(normalize(vWorldPos), sunDir), 0.0);
          col += vec3(1.0, 0.90, 0.72) * pow(sunDot, 24.0) * 0.85;
          col += vec3(3.2, 2.9, 2.3) * smoothstep(0.996, 0.9995, sunDot);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Soft bright cloud-bank emissive cards near the horizon for richer glass reflections
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xeaf2fb });
    const cloudGeo = new THREE.PlaneGeometry(24, 5);
    const angles = [0.2, 1.1, 2.3, 3.6, 4.9, 5.7];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const card = new THREE.Mesh(cloudGeo, cloudMat);
      card.position.set(Math.cos(a) * 32, 6.5 + (i % 3) * 2.5, Math.sin(a) * 32);
      card.lookAt(0, 5, 0);
      envScene.add(card);
    }

    return envScene;
  }

  private initOutdoorPMREM(renderer: THREE.WebGLRenderer): void {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envScene = this.buildOutdoorEnvironmentScene();
      this.envRT = pmrem.fromScene(envScene, 0.025);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.78;

      // Clean up temporary environment scene GPU resources
      envScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }
  }

  /** Scales outdoor environment reflection intensity smoothly with time of day. */
  public update(daylightFactor: number): void {
    if (this.disposed) return;
    this.scene.environmentIntensity = 0.24 + daylightFactor * 0.62;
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
