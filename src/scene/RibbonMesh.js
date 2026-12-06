import * as THREE from 'three';
import { CAKE_TIERS } from './TreeParticles.js';

const RIBBON_VS = /* glsl */ `
uniform float u_time;

attribute float aEdge;
attribute float aProgress;
attribute float aTier;

out float v_edge;
out float v_progress;
out float v_facing;
out float v_tier;

void main() {
  vec3 p = position;
  float a = u_time * 0.065;
  float c = cos(a);
  float s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
  v_facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.05), -1.0, 1.0);
  v_edge = aEdge;
  v_progress = aProgress;
  v_tier = aTier;
}
`;

const RIBBON_FS = /* glsl */ `
uniform float u_time;
uniform float u_scatter;
uniform float u_intro;
uniform vec3 u_ribbonColor;

in float v_edge;
in float v_progress;
in float v_facing;
in float v_tier;

out vec4 fragColor;

void main() {
  float fadeScatter = 1.0 - smoothstep(0.0, 0.45, u_scatter);
  if (fadeScatter <= 0.001) discard;

  float tierH = clamp((v_tier * 0.16) + 0.14, 0.14, 0.78);
  float reveal = smoothstep(tierH - 0.08, tierH + 0.08, smoothstep(0.12, 0.80, u_intro));
  if (reveal <= 0.001) discard;

  float center = pow(max(0.0, 1.0 - abs(v_edge)), 1.15);
  float shimmer = 0.82 + 0.18 * sin(v_progress * 62.8318 - u_time * 1.4 + v_tier * 1.7);
  float depth = 0.52 + 0.48 * smoothstep(-0.65, 0.65, v_facing);

  float c1 = fract(u_time * 0.16 + v_tier * 0.21);
  float d1 = v_progress - c1;
  if (d1 > 0.5) d1 -= 1.0; else if (d1 < -0.5) d1 += 1.0;
  float comet = exp(-pow(d1 * 18.0, 2.0)) * smoothstep(0.85, 1.0, u_intro) * fadeScatter;

  float intensity = 0.036 * center * shimmer * fadeScatter * reveal;
  vec3 col = u_ribbonColor * depth * intensity
           + (u_ribbonColor * 0.18 + vec3(0.08, 0.06, 0.07)) * comet * center * depth;

  fragColor = vec4(col, intensity + comet * center * 0.05);
}
`;

export class RibbonMesh {
  constructor(initialTheme) {
    this.geometry = this._buildGeometry();
    this.uniforms = {
      u_time: { value: 0 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_ribbonColor: { value: new THREE.Vector3(...initialTheme.ribbonColor) },
    };

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: RIBBON_VS,
      fragmentShader: RIBBON_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  _buildGeometry() {
    const segments = 128;
    const positions = [];
    const edges = [];
    const progresses = [];
    const tiers = [];
    const indices = [];

    CAKE_TIERS.forEach((tier, tierIdx) => {
      const offset = positions.length / 3;
      const r = tier.r + 0.05;
      const yMid = tier.y1 - 0.06;
      const halfH = 0.11;

      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const angle = t * Math.PI * 2;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        for (const side of [-1, 1]) {
          positions.push(r * cosA, yMid + side * halfH, r * sinA);
          edges.push(side);
          progresses.push(t);
          tiers.push(tierIdx);
        }
      }

      for (let i = 0; i < segments; i++) {
        const b = offset + i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    });

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
    geom.setAttribute('aProgress', new THREE.Float32BufferAttribute(progresses, 1));
    geom.setAttribute('aTier', new THREE.Float32BufferAttribute(tiers, 1));
    geom.setIndex(indices);
    return geom;
  }

  update(elapsed, scatterFactor, ribbonColor, introProgress = 1) {
    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_scatter.value = scatterFactor;
    this.uniforms.u_intro.value = introProgress;
    this.uniforms.u_ribbonColor.value.copy(ribbonColor);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
