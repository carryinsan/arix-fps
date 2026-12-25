import * as THREE from 'three';
import {
  RIVER_PATH,
  WORLD_CONFIG,
  type QualitySettings
} from '../../config/world.config';
import type { VeyraHeightmap } from '../terrain/Heightmap';

/**
 * Renders VEYRA's water bodies:
 * 1. Animated custom-shader ocean surrounding the 5x5 km island with Fresnel reflections & sun specular.
 * 2. Silverfall hydroelectric highland reservoir behind Silverfall Dam.
 * 3. Terrain-following river ribbon flowing from Frostpeak through Meridian Basin into Reedwater Reserve.
 */
export class WaterSystem {
  public readonly group: THREE.Group;
  private readonly oceanUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uReflections: { value: number };
  };
  private readonly riverMaterial: THREE.MeshStandardMaterial;
  private readonly reservoirMesh: THREE.Mesh;
  private disposed = false;

  constructor(heightmap: VeyraHeightmap, quality: QualitySettings) {
    this.group = new THREE.Group();
    this.group.name = 'water_system_group';

    this.oceanUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d8) },
      uSkyColor: { value: new THREE.Color(0x88bce8) },
      uDeepColor: { value: new THREE.Color(0x0b3554) },
      uShallowColor: { value: new THREE.Color(0x1f8a96) },
      uReflections: { value: quality.waterReflections ? 1.0 : 0.35 }
    };

    // 1. Ocean plane extending far beyond the 5km island to horizon
    const oceanGeom = new THREE.PlaneGeometry(18000, 18000, 96, 96);
    oceanGeom.rotateX(-Math.PI / 2);

    const oceanMat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      transparent: true,
      depthWrite: true,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWaveH;

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          float w1 = sin(worldPos.x * 0.018 + uTime * 1.15) * 0.32;
          float w2 = cos(worldPos.z * 0.022 - uTime * 0.95) * 0.28;
          float w3 = sin((worldPos.x + worldPos.z) * 0.011 + uTime * 0.65) * 0.22;
          float h = w1 + w2 + w3;
          worldPos.y += h;
          vWorldPos = worldPos.xyz;
          vWaveH = h;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform float uReflections;

        varying vec3 vWorldPos;
        varying float vWaveH;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);

          // Procedural animated surface normal
          float nx = cos(vWorldPos.x * 0.045 + uTime * 1.4) * 0.08 +
                     sin(vWorldPos.z * 0.075 - uTime * 1.1) * 0.05;
          float nz = sin(vWorldPos.z * 0.048 - uTime * 1.2) * 0.08 +
                     cos(vWorldPos.x * 0.068 + uTime * 0.9) * 0.05;
          vec3 normal = normalize(vec3(nx, 1.0, nz));

          // Distance from island centre for subtle coastal turquoise shift
          float distFromCenter = length(vWorldPos.xz);
          float shallowMask = 1.0 - smoothstep(1400.0, 2900.0, distFromCenter);
          vec3 baseWater = mix(uDeepColor, uShallowColor, shallowMask * 0.65);

          // Fresnel sky reflection
          float ndv = max(dot(normal, viewDir), 0.0);
          float fresnel = pow(1.0 - ndv, 3.6) * uReflections;
          vec3 col = mix(baseWater, uSkyColor, clamp(fresnel, 0.06, 0.72));

          // Sun specular sparkle
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 140.0) * 1.35 * uReflections;
          col += uSunColor * spec;

          // Subtle wave crest foam
          float crest = smoothstep(0.45, 0.78, vWaveH) * 0.16;
          col += vec3(crest);

          // Distance atmospheric horizon fade
          float fogDist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(fogDist * 0.00018, 2.0));
          col = mix(col, uSkyColor * 0.92, clamp(fogFactor, 0.0, 0.92));

          gl_FragColor = vec4(col, 0.93);
        }
      `
    });

    const oceanMesh = new THREE.Mesh(oceanGeom, oceanMat);
    oceanMesh.position.y = WORLD_CONFIG.seaLevel;
    oceanMesh.name = 'veyra_ocean';
    oceanMesh.renderOrder = 1;
    this.group.add(oceanMesh);

    // 2. River surface ribbon following RIVER_PATH elevation
    this.riverMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e6f8c,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86
    });

    const riverMesh = this.buildRiverMesh(heightmap);
    this.group.add(riverMesh);

    // 3. Silverfall Dam alpine reservoir behind (-2140, -1040)
    const resGeom = new THREE.CircleGeometry(215, 40);
    resGeom.rotateX(-Math.PI / 2);
    this.reservoirMesh = new THREE.Mesh(resGeom, this.riverMaterial);
    this.reservoirMesh.position.set(-2140, 246, -1040);
    this.reservoirMesh.name = 'silverfall_reservoir';
    this.group.add(this.reservoirMesh);
  }

  private buildRiverMesh(heightmap: VeyraHeightmap): THREE.Mesh {
    const curvePts = RIVER_PATH.map((p) => new THREE.Vector3(p.x, 0, p.z));
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const samples = 140;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      // Perpendicular vector in XZ plane
      const perpX = -tan.z;
      const perpZ = tan.x;

      const halfWidth = 20 + t * 50 + (t > 0.68 ? ((t - 0.68) / 0.32) * 55 : 0);
      const centerBed = heightmap.getHeight(pt.x, pt.z);
      const waterY = Math.max(WORLD_CONFIG.seaLevel + 0.35, centerBed + 3.2);

      const lx = pt.x - perpX * halfWidth;
      const lz = pt.z - perpZ * halfWidth;
      const rx = pt.x + perpX * halfWidth;
      const rz = pt.z + perpZ * halfWidth;

      positions.push(lx, waterY, lz);
      positions.push(rx, waterY, rz);

      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, t * 40, 1, t * 40);

      if (i < samples) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeBoundingSphere();

    const mesh = new THREE.Mesh(geom, this.riverMaterial);
    mesh.name = 'veyra_river_system';
    mesh.receiveShadow = true;
    return mesh;
  }

  public setQuality(quality: QualitySettings): void {
    this.oceanUniforms.uReflections.value = quality.waterReflections ? 1.0 : 0.35;
  }

  public update(
    elapsedSeconds: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color
  ): void {
    this.oceanUniforms.uTime.value = elapsedSeconds;
    this.oceanUniforms.uSunDir.value.copy(sunDir).normalize();
    this.oceanUniforms.uSunColor.value.copy(sunColor);
    this.oceanUniforms.uSkyColor.value.copy(skyColor);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const disposedGeoms = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeoms.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeoms.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
    this.group.clear();
  }
}
