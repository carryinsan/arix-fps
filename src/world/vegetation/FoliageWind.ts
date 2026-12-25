import type * as THREE from 'three';

/**
 * VEYRA V3 GPU Vertex-Shader Foliage Wind Sway.
 * Injects subtle, natural canopy oscillation into MeshStandardMaterial via a single
 * shared uniform (`uWindTime`) so thousands of instanced trees sway at zero CPU matrix cost.
 */
export class FoliageWind {
  public readonly uniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.22 }
  };

  public applyToMaterial(material: THREE.MeshStandardMaterial, strength = 0.22): void {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.uniforms.uWindTime;
      shader.uniforms.uWindStrength = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;
           uniform float uWindStrength;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float windHeight = max(0.0, position.y + 1.0);
           float swayPhase = uWindTime * 1.45 + position.x * 0.35 + position.z * 0.35;
           transformed.x += sin(swayPhase) * uWindStrength * windHeight * 0.14;
           transformed.z += cos(swayPhase * 0.82) * uWindStrength * windHeight * 0.10;`
        );
    };
  }

  public update(elapsedSeconds: number): void {
    this.uniforms.uWindTime.value = elapsedSeconds;
  }
}
