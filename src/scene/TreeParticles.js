import * as THREE from 'three';

const TAU = Math.PI * 2;
const HEIGHT = 9.5;
const BOTTOM = 0.88;
const TURNS = 4.85;
const BASE_R = 3.72;
const DIGIT_SAMPLES = 512;
const DIGIT_PATHS = [
  'M -30 -42 C -13 -62 31 -57 28 -31 C 27 -15 12 -7 -7 -5 C 15 -8 37 1 35 24 C 32 53 -9 60 -33 41',
  'M -34 -32 C -26 -58 27 -62 33 -33 C 39 -10 -3 9 -31 48 Q -2 43 34 48',
  'M -21 -25 Q -4 -34 8 -52 Q 3 -3 4 47',
];

export const CAKE_TIERS = [
  { y0: 0.36, y1: 2.34, r: 4.50, role: 0, pearls: 44, swags: 10, florets: 12 },
  { y0: 2.34, y1: 4.18, r: 3.36, role: 1, pearls: 34, swags: 8, florets: 9 },
  { y0: 4.18, y1: 5.92, r: 2.24, role: 3, pearls: 24, swags: 6, florets: 7 },
];

// 蛋糕顶部年龄数字的矢量化描边（支持 0-9 任意组合，坐标归一化到 [-0.5, 0.5]）
const AGE_GLYPHS = {
  0: [[[0, 0.5], [0.28, 0.42], [0.36, 0], [0.28, -0.42], [0, -0.5], [-0.28, -0.42], [-0.36, 0], [-0.28, 0.42], [0, 0.5]]],
  1: [[[-0.26, 0.25], [0.05, 0.5], [0.05, -0.5]], [[-0.22, -0.5], [0.28, -0.5]]],
  2: [[[-0.3, 0.28], [-0.15, 0.48], [0.15, 0.5], [0.32, 0.3], [0.26, 0.05], [-0.32, -0.5], [0.34, -0.5]]],
  3: [[[-0.28, 0.34], [-0.05, 0.5], [0.22, 0.44], [0.32, 0.22], [0.16, 0.02], [-0.08, 0.02], [0.2, -0.04], [0.34, -0.26], [0.2, -0.48], [-0.08, -0.5], [-0.32, -0.34]]],
  4: [[[0.18, -0.5], [0.18, 0.5], [-0.34, -0.14], [0.36, -0.14]]],
  5: [[[0.3, 0.5], [-0.24, 0.5], [-0.28, 0.06], [0.08, 0.1], [0.32, -0.08], [0.3, -0.34], [0.08, -0.5], [-0.26, -0.44]]],
  6: [[[0.24, 0.42], [0.02, 0.5], [-0.24, 0.32], [-0.34, -0.06], [-0.24, -0.42], [0.02, -0.5], [0.28, -0.38], [0.32, -0.1], [0.1, 0.08], [-0.22, 0.04], [-0.33, -0.1]]],
  7: [[[-0.32, 0.5], [0.34, 0.5], [0.02, -0.05], [-0.12, -0.5]]],
  8: [
    [[0, 0.03], [0.24, 0.14], [0.28, 0.34], [0.14, 0.49], [-0.14, 0.49], [-0.28, 0.34], [-0.24, 0.14], [0, 0.03]],
    [[0, 0.03], [0.28, -0.1], [0.34, -0.32], [0.18, -0.5], [-0.18, -0.5], [-0.34, -0.32], [-0.28, -0.1], [0, 0.03]],
  ],
  9: [[[0.33, 0.1], [0.22, -0.04], [-0.1, -0.08], [-0.32, 0.1], [-0.28, 0.38], [-0.02, 0.5], [0.24, 0.42], [0.34, 0.06], [0.24, -0.32], [-0.02, -0.5], [-0.24, -0.42]]],
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function sanitizeAgeText(age) {
  return String(age ?? '').replace(/\D+/g, '').slice(0, 3);
}

function createDigitTexture() {
  const data = new Float32Array(DIGIT_SAMPLES * DIGIT_PATHS.length * 4);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  DIGIT_PATHS.forEach((digit, row) => {
    path.setAttribute('d', digit);
    const length = path.getTotalLength();
    for (let i = 0; i < DIGIT_SAMPLES; i++) {
      const point = path.getPointAtLength(length * i / (DIGIT_SAMPLES - 1));
      const offset = (row * DIGIT_SAMPLES + i) * 4;
      data[offset] = point.x * 0.01;
      data[offset + 1] = -point.y * 0.01;
    }
  });
  const texture = new THREE.DataTexture(data, DIGIT_SAMPLES, DIGIT_PATHS.length, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** 确定性伪随机数生成器（xorshift32 + Box-Muller 正态分布） */
class RNG {
  constructor(seed = 2026) {
    this.s = seed | 0 || 1;
  }
  rand() {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x;
    return (x >>> 0) / 4294967296;
  }
  between(a, b) {
    return a + (b - a) * this.rand();
  }
  int(n) {
    return Math.floor(this.rand() * n);
  }
  normal(mean = 0, std = 1) {
    const u1 = Math.max(1e-7, this.rand());
    const u2 = this.rand();
    return mean + std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(TAU * u2);
  }
  pick(arr, weights) {
    if (!weights) return arr[this.int(arr.length)];
    let r = this.rand();
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  }
}

export function helixPoint(t, shift = 0) {
  const rem = Math.max(0, 1 - t);
  const r = BASE_R * Math.pow(rem, 0.90);
  const angle = TAU * TURNS * t + 0.35 + shift;
  const y = BOTTOM + (HEIGHT - BOTTOM) * t;
  return [r, angle, y];
}

export function ribbonWidth(t) {
  const rem = Math.max(0, 1 - t);
  const wave = 0.32 + 0.095 * Math.pow(Math.sin(t * TAU * 2.4 + 0.6), 2);
  return Math.min(wave * Math.sqrt(rem), (0.72 * (HEIGHT - BOTTOM) / 0.90) * rem);
}

function buildAgeSegments(ageText) {
  const digits = Array.from(ageText).filter((ch) => AGE_GLYPHS[ch]);
  if (!digits.length) return { segments: [], totalLen: 0, centers: [{ x: 0, topY: 8.10 }] };

  const count = digits.length;
  const digitH = count === 1 ? 2.16 : count === 2 ? 2.08 : 1.78;
  const digitW = count === 1 ? 1.24 : count === 2 ? 1.12 : 0.84;
  const gap = count === 2 ? 0.30 : 0.20;
  const totalW = count * digitW + (count - 1) * gap;
  const baseY = 7.12;

  const segments = [];
  const centers = [];
  let totalLen = 0;
  digits.forEach((ch, idx) => {
    const cx = -totalW / 2 + digitW / 2 + idx * (digitW + gap);
    centers.push({ x: -cx, topY: baseY + digitH * 0.52 });
    for (const stroke of AGE_GLYPHS[ch]) {
      for (let i = 0; i < stroke.length - 1; i++) {
        const [x0, y0] = stroke[i];
        const [x1, y1] = stroke[i + 1];
        // 相机默认从 -Z 看向 +Z，-X 对应屏幕右侧，确保年龄数字从左到右正序阅读
        const wx0 = -(cx + x0 * digitW);
        const wy0 = baseY + y0 * digitH;
        const wx1 = -(cx + x1 * digitW);
        const wy1 = baseY + y1 * digitH;
        const len = Math.hypot(wx1 - wx0, wy1 - wy0);
        if (len > 1e-4) {
          totalLen += len;
          segments.push({ x0: wx0, y0: wy0, x1: wx1, y1: wy1, acc: totalLen });
        }
      }
    }
  });
  return { segments, totalLen, centers };
}

const VERTEX_SHADER = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_sizeBoost;
uniform float u_scatter;
uniform float u_scatterTwist;
uniform float u_countdown;
uniform float u_countdownRestore;
uniform bool u_treeVisible;
uniform highp sampler2D u_digits;
uniform float u_intro;
uniform vec3 u_palette[5];
uniform vec3 u_ageColor;
uniform vec3 u_starBody;
uniform vec3 u_starCore;
uniform vec3 u_skyAtmo;
uniform vec3 u_pulseOrigin;
uniform float u_pulseAge;
uniform float u_pulseStrength;

attribute vec3 aScatterPos;
attribute vec3 aColorSpec; // x: 主色调索引(0..4), y: 亮度增益, z: 辅助色混合权重
attribute float aSize;
attribute float aPhase;
attribute float aKind;
attribute float aSpeed;

out vec3 v_color;
out float v_phase;
out float v_speed;
out float v_rippleBoost;
flat out int v_kind;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

vec3 resolveRoleColor(float role, float secondaryBlend) {
  int idx = int(clamp(floor(role + 0.5), 0.0, 4.0));
  vec3 c0 = u_palette[0];
  vec3 base = c0;
  if (idx == 1) base = u_palette[1];
  else if (idx == 2) base = u_palette[2];
  else if (idx == 3) base = u_palette[3];
  else if (idx == 4) base = u_palette[4];

  vec3 highlight = mix(u_palette[4], vec3(1.0, 0.96, 0.98), 0.42);
  return mix(base, highlight, secondaryBlend * 0.48);
}

void main() {
  int kind = int(aKind + 0.5);
  bool treeBody = kind == 1 || kind == 2 || kind == 3 || kind == 8 || kind == 11
    || kind == 15 || kind == 16 || kind == 17 || kind == 18 || kind == 19
    || (kind == 10 && position.y >= 0.35);
  if (!u_treeVisible && (treeBody || kind == 6)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec3 pTree = position;

  // 1. 蛋糕体与底座旋转动态（Y-up）
  if (kind == 5 || kind == 12) {
    pTree.y = mod(position.y - u_time * aSpeed + 38.0, 29.0) - 4.0;
    pTree.x += sin(u_time * 0.39 + aPhase) * 0.85;
    pTree.z += cos(u_time * 0.28 + aPhase * 0.81) * 0.48;
  } else if (kind == 1 || kind == 2 || kind == 3 || kind == 7 || kind == 8 || kind == 10 || kind == 11 || kind == 15 || kind == 16 || kind == 17 || kind == 18 || kind == 19) {
    float spin = u_time * ((pTree.y < 0.35) ? 0.012 : 0.028);
    pTree.xz = rot2(pTree.xz, spin);
    if (kind == 16) {
      float flameH = clamp((position.y - 8.20) / 0.90, 0.0, 1.0);
      float bend = flameH * flameH;
      pTree.x += (sin(u_time * 6.5 + flameH * 3.0) * 0.042 + sin(u_time * 13.7 + aPhase) * 0.013) * bend;
      pTree.z += (cos(u_time * 5.2 + flameH * 2.5) * 0.032 + cos(u_time * 11.3 + aPhase) * 0.011) * bend;
      pTree.y += sin(u_time * 9.8 + aPhase * 1.4) * 0.026 * flameH;
    } else if (kind != 17) {
      float taper = clamp((9.20 - pTree.y) / 2.8, 0.0, 1.0);
      pTree.xz += 0.007 * taper * vec2(sin(u_time * 1.2 + aPhase), cos(u_time * 1.1 + aPhase));
    }
  } else if (kind == 0 || kind == 13 || kind == 14) {
    pTree.xz = rot2(pTree.xz, u_time * 0.008);
    if (kind == 14) {
      pTree.y += 0.13 * sin(u_time * aSpeed + aPhase);
      pTree.xz += 0.18 * vec2(sin(u_time * 0.19 + aPhase), cos(u_time * 0.17 + aPhase));
    }
  }

  // 2. 开场自底向上螺旋生长动画
  float introFade = 1.0;
  float introLead = 0.0;
  float introScale = 1.0;

  if (u_intro < 0.999) {
    if (kind == 4 || kind == 5 || kind == 12) {
      introFade = smoothstep(0.0, 0.22, u_intro);
    } else if (kind == 0 || kind == 6 || kind == 7 || kind == 13 || kind == 14 || kind == 17) {
      float floorP = smoothstep(0.0, 0.38, u_intro);
      if (floorP <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      pTree.xz = rot2(pTree.xz * mix(0.06, 1.0, floorP), (1.0 - floorP) * 2.1);
      introFade = floorP;
      introScale = mix(0.45, 1.0, floorP);
    } else {
      float h = clamp((position.y - 0.35) / 8.8, 0.0, 1.0);
      float front = smoothstep(0.14, 0.78, u_intro);
      float appear = smoothstep(h - 0.07, h + 0.06, front * 1.07);
      if (appear <= 0.001) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        return;
      }
      pTree.xz = rot2(pTree.xz * mix(1.42, 1.0, appear), (1.0 - appear) * 1.9);
      pTree.y -= (1.0 - appear) * 0.35;
      introFade = appear;
      introScale = mix(0.35, 1.0, appear);
      introLead = sin(appear * 3.14159265) * 1.35 * (1.0 - smoothstep(0.76, 0.92, u_intro));
    }
  }

  // 仅蛋糕体粒子重组。倒计时数字随相机朝向排列，保留薄薄一层景深。
  float digitAmount = 0.0;
  float sparkle = 0.0;
  if (u_countdown >= 0.0 && treeBody) {
    float phase = min(u_countdown, 2.999);
    int digit = int(phase);
    float seed = fract(aPhase * 19.431 + aSpeed * 0.391);
    int sampleId = int(seed * ${DIGIT_SAMPLES}.0);
    sparkle = fract(aPhase * 37.127 + aSpeed * 5.391);
    float delay = 0.12 * sparkle;
    float fly = smoothstep(delay, delay + 0.56, fract(phase));
    vec2 stroke = texelFetch(u_digits, ivec2(sampleId, digit), 0).rg;
    if (digit > 0) {
      vec2 previous = texelFetch(u_digits, ivec2(sampleId, digit - 1), 0).rg;
      stroke = mix(previous, stroke, fly);
    }

    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    float scale = mix(5.55, 6.9, smoothstep(0.5, 1.3, aspect));
    float spreadRadius = 0.069 * sqrt(fract(aPhase * 77.75 + aSpeed * 56.33));
    vec2 spread = vec2(cos(aPhase * 12.4), sin(aPhase * 12.4)) * spreadRadius;
    vec3 target = vec3((stroke + spread) * scale, (seed - 0.5) * 0.7);
    target += vec3(cos(aPhase), sin(aPhase * 2.7), sin(aPhase * 1.8)) * sin(fly * 3.14159265) * 0.48;
    vec3 digitPos = vec3(0.0, 5.43, 0.0) + transpose(mat3(modelViewMatrix)) * target;
    digitAmount = (digit == 0 ? fly : 1.0) * (1.0 - u_countdownRestore);
    pTree = mix(pTree, digitPos, digitAmount);
  }

  // 3. 蛋糕 <-> 星云 平滑变形
  vec3 p = pTree;
  float morph = 0.0;
  if (u_scatter > 0.001) {
    morph = smoothstep(0.0, 1.0, u_scatter);
    if (kind != 4 && kind != 5 && kind != 12) {
      float scatterHash = fract(aPhase * 13.719 + float(kind) * 0.173);
      if (scatterHash > 0.72) {
        float keepFade = 1.0 - smoothstep(0.08, 0.55, morph);
        if (keepFade <= 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          return;
        }
        introFade *= keepFade;
        introScale *= mix(0.3, 1.0, keepFade);
      }
    }
    vec3 pScatter = aScatterPos;
    if (kind != 4 && kind != 5 && kind != 12) {
      float sSpin = u_time * 0.025 + aSpeed * 0.02;
      pScatter.xz = rot2(pScatter.xz, sSpin);
      pScatter.y += 0.18 * sin(u_time * 0.7 + aPhase);
    } else if (kind == 5 || kind == 12) {
      pScatter.y = pTree.y;
      pScatter.xz = pTree.xz;
    }
    p = mix(pTree, pScatter, morph);
    if (kind != 4 && kind != 5 && kind != 12) {
      float swirl = sin(morph * 3.14159265) * u_scatterTwist;
      float radialAtten = clamp(length(p.xz) * 0.16, 0.15, 1.45);
      p.xz = rot2(p.xz, swirl * radialAtten);
    }
  }

  // 4. 点击 / 捏合触发的 3D 星光脉冲波纹
  v_rippleBoost = introLead;
  if (u_pulseStrength > 0.001 && kind != 4 && kind != 5 && kind != 12) {
    vec3 diff = p - u_pulseOrigin;
    float dist = length(diff);
    float waveRadius = u_pulseAge * 13.0;
    float band = exp(-pow((dist - waveRadius) * 0.72, 2.0));
    float env = exp(-u_pulseAge * 1.45) * u_pulseStrength;
    float wave = band * env;
    vec3 pushDir = dist > 0.001 ? diff / dist : vec3(0.0, 1.0, 0.0);
    p += pushDir * wave * 0.36;
    v_rippleBoost += wave * 1.55;
  }

  // 4b. 蛋糕边缘流光脉冲
  if ((kind == 1 || kind == 2) && u_intro > 0.85 && morph < 0.85) {
    float hNorm = clamp((pTree.y - 0.36) / 5.7, 0.0, 1.0);
    float c1 = fract(u_time * 0.16);
    float d1 = hNorm - c1;
    if (d1 > 0.5) d1 -= 1.0; else if (d1 < -0.5) d1 += 1.0;
    float w1 = exp(-pow(d1 * (d1 > 0.0 ? 22.0 : 10.0), 2.0));
    float cometBoost = w1 * smoothstep(0.85, 1.0, u_intro) * (1.0 - smoothstep(0.15, 0.85, morph));
    v_rippleBoost += cometBoost * (kind == 2 ? 0.72 : 0.42);
  }

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;

  float sz = aSize * u_pixelScale * u_sizeBoost * introScale / max(clip.w, 0.1);
  if (kind == 6) sz *= 1.0 + 0.11 * sin(u_time * 3.4 + aPhase);
  else if (kind == 0) sz *= 1.22;
  else if (kind == 13) sz *= 1.12;
  else if (kind == 1) sz *= 1.10;
  else if (kind == 5) sz *= 1.25;
  else if (kind == 15) sz *= 1.15;
  else if (kind == 16) sz *= 1.05 + 0.14 * sin(u_time * 10.0 + aPhase);
  else if (kind == 17) sz *= 1.08;
  else if (kind == 18) sz *= 1.12;
  else if (kind == 19) sz *= 1.18;

  if (v_rippleBoost > 0.01) sz *= 1.0 + min(0.55, v_rippleBoost * 0.30);

  float maxSize = (kind == 6) ? 96.0
    : ((kind == 12) ? 52.0
    : ((kind == 5) ? 16.0
    : ((kind == 13) ? 10.0
    : ((kind == 11 || kind == 10) ? 26.0
    : ((kind == 4 || kind == 7) ? 9.0 : 12.0)))));
  gl_PointSize = clamp(sz, 1.5, maxSize);

  vec3 col;
  if (kind == 15) {
    col = mix(u_ageColor, vec3(3.8, 2.2, 2.5), aColorSpec.z * 0.35) * aColorSpec.y * introFade;
  } else if (kind == 16) {
    float fh = clamp(aColorSpec.x, 0.0, 1.0);
    float coreness = clamp(aColorSpec.z, 0.0, 1.0);
    vec3 baseBlue = vec3(0.42, 0.60, 1.35);
    vec3 midGold = vec3(4.20, 2.85, 0.52);
    vec3 outerOrange = vec3(4.40, 1.15, 0.14);
    vec3 tipRed = vec3(3.60, 0.55, 0.06);
    vec3 shellCol = mix(outerOrange, tipRed, smoothstep(0.45, 0.95, fh));
    vec3 flameCol = mix(shellCol, midGold, coreness * smoothstep(0.08, 0.28, fh) * (1.0 - smoothstep(0.50, 0.85, fh)));
    flameCol = mix(baseBlue, flameCol, smoothstep(0.0, 0.22, fh));
    col = flameCol * aColorSpec.y * introFade;
  } else if (kind == 17) {
    vec3 platterBase = vec3(0.32, 0.30, 0.40);
    vec3 platterLace = mix(u_palette[0] * 0.45 + vec3(0.85, 0.82, 0.94), vec3(2.2, 2.1, 2.4), aColorSpec.z);
    col = mix(platterBase, platterLace, aColorSpec.z) * aColorSpec.y * introFade;
  } else if (kind == 18) {
    int fRole = int(clamp(floor(aColorSpec.x + 0.5), 0.0, 5.0));
    vec3 fruitCol = vec3(3.05, 0.42, 0.58); // 0: 红草莓/樱桃
    if (fRole == 1) fruitCol = vec3(0.68, 2.55, 0.95); // 1: 猕猴桃绿/草莓叶
    else if (fRole == 2) fruitCol = vec3(0.62, 0.85, 2.95); // 2: 蓝莓靛蓝
    else if (fRole == 3) fruitCol = vec3(3.45, 1.92, 0.35); // 3: 鲜切芒果/香橙金
    else if (fRole == 4) fruitCol = vec3(2.95, 3.15, 1.85); // 4: 猕猴桃果心浅黄
    else if (fRole == 5) fruitCol = vec3(2.45, 1.75, 0.65); // 5: 樱桃果梗/果籽金
    col = mix(fruitCol, vec3(3.6, 3.5, 3.4), aColorSpec.z * 0.28) * aColorSpec.y * introFade;
  } else if (kind == 19) {
    int fIdx = int(clamp(floor(aColorSpec.x + 0.5), 0.0, 4.0));
    vec3 figCol = vec3(2.45, 1.48, 0.68); // 0: 焦糖蜂蜜泰迪熊棕
    if (fIdx == 1) figCol = vec3(3.15, 3.00, 3.12); // 1: 奶油雪兔白
    else if (fIdx == 2) figCol = vec3(3.25, 1.35, 2.05); // 2: 樱花粉（内耳/蝴蝶结/腮红/马卡龙）
    else if (fIdx == 3) figCol = vec3(1.55, 2.75, 2.05); // 3: 薄荷马卡龙绿
    else if (fIdx == 4) figCol = vec3(3.25, 2.55, 1.05); // 4: 奶黄马卡龙/小皇冠
    col = mix(figCol, vec3(3.6, 3.4, 3.5), aColorSpec.z * 0.22) * aColorSpec.y * introFade;
  } else if (kind == 11) {
    vec3 tierCol = resolveRoleColor(aColorSpec.x, 0.0);
    vec3 pearlCol = mix(vec3(2.95, 2.78, 2.88), tierCol * 1.15, 0.32);
    col = pearlCol * aColorSpec.y * introFade;
  } else {
    col = resolveRoleColor(aColorSpec.x, aColorSpec.z) * aColorSpec.y * introFade;
  }

  // 利用 modelViewMatrix 第 2 列 + 第 4 列直接求轴心 clip.w，避免额外矩阵乘法
  vec4 axisClip = projectionMatrix * vec4(modelViewMatrix[3].xyz + modelViewMatrix[1].xyz * p.y, 1.0);
  float facing = clamp((axisClip.w - clip.w) / max(length(p.xz), 0.05), -1.0, 1.0);

  if (kind == 1 || kind == 2 || kind == 8) {
    col *= mix(0.54 + 0.46 * smoothstep(-0.65, 0.65, facing), 1.0, morph * 0.65);
  } else if (kind == 3 || kind == 11 || kind == 18 || kind == 19) {
    col *= mix(0.76 + 0.24 * smoothstep(-0.65, 0.65, facing), 1.0, morph * 0.65);
  }

  // 大气透视：远端粒子略暗并向主题夜空色调融合
  if (kind != 4 && kind != 6 && kind != 16) {
    float depthNorm = clamp((clip.w - 8.0) / 28.0, 0.0, 1.0);
    float depthAtten = mix(1.12, 0.72, depthNorm);
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 atmoTint = vec3(luma) * 0.82 + u_skyAtmo * 14.0;
    col = mix(col, atmoTint, depthNorm * 0.22) * depthAtten;
  }

  // 外盘星尘柔和渐暗
  if (kind == 0 || kind == 13 || kind == 14 || kind == 7 || (kind == 10 && position.y < 0.35)) {
    float outer = smoothstep(6.2, 13.5, length(position.xz));
    float foreground = smoothstep(0.35, 1.0, -clip.y / max(clip.w, 0.1));
    col *= 1.0 - outer * (0.36 + 0.14 * foreground) * (1.0 - morph);
  }
  float digitLight = digitAmount * (1.0 - morph);
  if (digitLight > 0.0) {
    float glint = pow(sparkle, 8.0);
    vec3 ageNorm = u_ageColor / max(max(u_ageColor.r, max(u_ageColor.g, u_ageColor.b)), 0.001);
    vec3 topNorm = u_palette[4] / max(max(u_palette[4].r, max(u_palette[4].g, u_palette[4].b)), 0.001);
    vec3 roleRaw = resolveRoleColor(aColorSpec.x, 0.0);
    vec3 roleNorm = roleRaw / max(max(roleRaw.r, max(roleRaw.g, roleRaw.b)), 0.001);
    vec3 digitTint = mix(mix(ageNorm, roleNorm, 0.38), mix(topNorm, vec3(1.0), 0.25), 0.26 + 0.48 * glint);
    col = mix(col, digitTint * (0.22 + 3.1 * glint), digitLight);
    float digitSize = mix(2.25, 6.7, glint) * clamp(u_pixelScale / 850.0, 0.92, 1.40);
    gl_PointSize = mix(gl_PointSize, digitSize, digitLight);
    v_rippleBoost *= 1.0 - digitLight;
  }
  v_color = col;
  v_phase = aPhase;
  v_speed = aSpeed;
  v_kind = digitLight > 0.5 ? 1 : kind;
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform float u_time;
uniform float u_densityNormalizer;
uniform vec3 u_starCore;

in vec3 v_color;
in float v_phase;
in float v_speed;
in float v_rippleBoost;
flat in int v_kind;

out vec4 fragColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  float glow = 0.0;
  float gain = 0.46;
  float pulse = 0.86 + 0.14 * sin(u_time * (1.5 + v_speed) + v_phase * 7.2);

  // 高占比圆点粒子的快速合并路径
  if (v_kind <= 3 || v_kind == 8 || v_kind == 13 || v_kind == 14 || v_kind == 15 || v_kind == 17 || v_kind == 18 || v_kind == 19) {
    float expK = (v_kind == 2 || v_kind == 15 || v_kind == 18 || v_kind == 19) ? 15.0 : ((v_kind == 0) ? 15.0 : 13.0);
    float haloK = (v_kind == 15) ? 0.055 : ((v_kind == 8) ? 0.045 : ((v_kind == 1) ? 0.032 : 0.018));
    glow = 0.92 * exp(-rr * expK) + haloK * exp(-rr * 2.8);
    if (v_kind == 1) gain = 0.36;
    else if (v_kind == 2) gain = 0.44;
    else if (v_kind == 3) gain = 0.38;
    else if (v_kind == 8) gain = 0.33;
    else if (v_kind == 13) gain = 0.62;
    else if (v_kind == 14) gain = 0.68;
    else if (v_kind == 15) gain = 0.48;
    else if (v_kind == 17) gain = 0.45;
    else if (v_kind == 18) gain = 0.62;
    else if (v_kind == 19) gain = 0.66;
  } else if (v_kind == 4) {
    glow = 0.90 * exp(-rr * 12.0) + 0.018 * exp(-rr * 3.0);
    pulse = 0.70 + 0.30 * pow(0.5 + 0.5 * sin(u_time * 2.3 + v_phase * 6.8), 3.0);
    gain = 1.05;
  } else if (v_kind == 5) {
    float a = v_phase * 1.9;
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    float diamond = 1.0 - smoothstep(0.32, 0.63, abs(q.x) + 0.80 * abs(q.y));
    float shape = fract(v_phase * 3.34) > 0.82 ? diamond : exp(-rr * 9.0);
    glow = 0.60 * exp(-rr * 10.0) + 0.18 * shape;
    gain = 0.58;
  } else if (v_kind == 7 || v_kind == 10) {
    float sharp = (v_kind == 10) ? 30.0 : 24.0;
    float crossRay = exp(-abs(p.x) * sharp) * exp(-abs(p.y) * 2.6)
                   + exp(-abs(p.y) * sharp) * exp(-abs(p.x) * 2.6);
    glow = 1.05 * exp(-rr * (v_kind == 10 ? 35.0 : 25.0)) + (v_kind == 10 ? 0.20 : 0.075) * crossRay;
    if (v_kind == 10) {
      pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(u_time * (1.4 + v_speed) + v_phase), 5.0);
      gain = 1.12;
    } else {
      gain = 0.88;
    }
  } else if (v_kind == 11) {
    // 奶油珍珠球装饰：柔和球面 + 中心高亮珠光
    glow = 0.78 * exp(-rr * 5.8) + 0.22 * exp(-rr * 18.0);
    pulse = 0.88 + 0.12 * sin(u_time * (1.1 + v_speed) + v_phase);
    gain = 0.76;
  } else if (v_kind == 12) {
    glow = 0.25 * (1.0 - smoothstep(0.55, 1.0, sqrt(rr))) + 0.18 * exp(-rr * 3.0);
    pulse = 0.95 + 0.05 * sin(u_time * 1.3 + v_phase);
    gain = 0.45;
  } else if (v_kind == 16) {
    glow = 0.88 * exp(-rr * 9.5) + 0.08 * exp(-rr * 2.8);
    pulse = 0.84 + 0.16 * sin(u_time * 11.0 + v_phase * 5.1);
    gain = 0.68;
  } else {
    glow = 0.95 * exp(-rr * 7.0) + 0.025 * exp(-rr * 2.0);
    pulse = 0.95 + 0.05 * sin(u_time * 1.3 + v_phase);
    gain = 0.75;
  }

  vec3 emission = v_color * glow;
  if (v_kind == 11) {
    emission += vec3(1.0, 0.96, 0.98) * 0.58 * exp(-rr * 34.0);
  }
  if (v_rippleBoost > 0.01) {
    emission += (u_starCore * 0.12 + v_color * 0.72) * glow * v_rippleBoost;
  }

  float normalization = (v_kind == 6) ? 1.0 : u_densityNormalizer;
  fragColor = vec4(emission * pulse * gain * normalization, 1.0);
}
`;

// 独立的烛火/许愿星 SDF 着色器（仅 1 个顶点）
const STAR_OUTLINE = [
  [0, 1], [0.27038122, 0.37214782], [0.95105652, 0.30901699], [0.43748599, -0.14214782],
  [0.58778525, -0.80901699], [0, -0.46], [-0.58778525, -0.80901699], [-0.43748599, -0.14214782],
  [-0.95105652, 0.30901699], [-0.27038122, 0.37214782],
];
const STAR_SCATTER_HEIGHT = 5.1;
const STAR_UV_SCALE = 2.15;
const STAR_OUTLINE_SCALE = 0.83;
const STAR_PIXEL_LIMIT = 224;

const STAR_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_scatter;
uniform float u_intro;
uniform float u_countdownVisibility;

out float v_flash;
out float v_morph;

void main() {
  float morph = smoothstep(0.0, 1.0, u_scatter);
  vec3 p = mix(position, vec3(0.0, ${STAR_SCATTER_HEIGHT}, 0.0), morph);

  float starP = smoothstep(0.70, 0.92, u_intro) * u_countdownVisibility;
  v_flash = starP;
  v_morph = morph;
  if (starP <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  float pop = starP * (1.0 + 0.34 * sin(starP * 3.14159265));
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float szScale = mix(1.18, 1.62, morph);
  float sz = szScale * ${STAR_UV_SCALE} * u_pixelScale * pop / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 2.0, ${STAR_PIXEL_LIMIT}.0);
}
`;

const STAR_FS = /* glsl */ `
uniform float u_time;
uniform vec3 u_starBody;
uniform vec3 u_starCore;
uniform bool u_depthOnly;

in float v_flash;
in float v_morph;
out vec4 fragColor;

float star5_sdf(vec2 p) {
  const vec2 v[10] = vec2[10](
    ${STAR_OUTLINE.map(([x, y]) => `vec2(${x.toFixed(8)}, ${y.toFixed(8)})`).join(',\n    ')}
  );
  p /= ${STAR_OUTLINE_SCALE};
  float d2 = 100.0;
  bool inside = false;
  for (int i = 0; i < 10; ++i) {
    vec2 a = v[i];
    vec2 b = v[(i + 1) % 10];
    vec2 e = b - a;
    vec2 w = p - a;
    vec2 nearest = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d2 = min(d2, dot(nearest, nearest));
    if ((a.y > p.y) != (b.y > p.y)) {
      float crossingX = a.x + (p.y - a.y) * (b.x - a.x) / (b.y - a.y);
      if (p.x < crossingX) inside = !inside;
    }
  }
  return ${STAR_OUTLINE_SCALE} * sqrt(d2) * (inside ? -1.0 : 1.0);
}

void main() {
  if (v_flash <= 0.001) discard;
  vec2 pointCoord = gl_PointCoord * 2.0 - 1.0;
  vec2 p = vec2(pointCoord.x, -pointCoord.y) * ${STAR_UV_SCALE};
  float sd = star5_sdf(p) - 0.006;
  if (u_depthOnly) {
    if (sd > 0.0) discard;
    fragColor = vec4(0.0);
    return;
  }

  float r = length(p);
  float ang = atan(p.y, p.x);
  float raysPrimary = pow(abs(cos((ang - u_time * 0.12) * 2.0)), 18.0) * exp(-r * 1.45);
  float raysSecondary = pow(abs(cos((ang + u_time * 0.08 + 0.785398) * 2.0)), 26.0) * exp(-r * 1.95) * 0.58;
  float flare = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 1.35) * (0.28 + 0.06 * sin(u_time * 2.3));
  float edgeFade = (1.0 - smoothstep(1.60, 2.10, r)) * (1.0 - smoothstep(1.70, 2.10, abs(p.x)));

  float aa = max(fwidth(sd), 0.006);
  float coverage = 1.0 - smoothstep(-aa, aa, sd);
  float center = exp(-dot(p, p) * 6.0);
  vec3 starBodyCol = mix(u_starBody, u_starCore, center) * coverage * v_morph;
  vec3 cakeHaloCol = vec3(1.85, 0.72, 0.14) * exp(-dot(p, p) * 1.4) * 0.16 * edgeFade * (1.0 - v_morph);
  vec3 body = starBodyCol + cakeHaloCol;

  float halo = exp(-max(sd, 0.0) * 7.0) * (1.0 - coverage) * 0.28;
  vec3 glow = (u_starBody * 0.30 + vec3(0.10)) * halo;
  glow += (u_starCore * 0.09) * exp(-dot(p, p) * 2.6);
  glow += (u_starBody * 0.22 + u_starCore * 0.07) * (raysPrimary + raysSecondary);
  glow += (u_starCore * 0.12 + u_starBody * 0.18) * flare;
  glow *= edgeFade * v_morph;
  float flicker = mix(0.88 + 0.12 * sin(u_time * 9.3), 0.96 + 0.04 * sin(u_time * 1.7), v_morph);
  fragColor = vec4((body + glow) * flicker * v_flash, 1.0);
}
`;

// 夜空中缓缓飘落的彩色派对彩带与星光亮片（独立点精灵）
const CONFETTI_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_intro;

attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute float aSpin;

uniform float u_scatter;
out float v_rot;
out float v_alpha;
out float v_phase;

void main() {
  vec3 p = position;
  float drift = u_time * 0.20 + sin(u_time * 0.19) * 0.6;
  p.y = mod(position.y - u_time * aSpeed + 30.0, 24.0) - 2.5;
  p.x = mod(position.x + drift * (0.5 + aSpeed * 0.25) + sin(u_time * 0.48 + aPhase) * 1.15 + 14.0, 28.0) - 14.0;
  p.z = position.z + cos(u_time * 0.36 + aPhase * 0.7) * 0.85;

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;

  float wrapFade = smoothstep(-2.3, 0.4, p.y)
    * (1.0 - smoothstep(18.5, 21.3, p.y))
    * smoothstep(3.5, 7.5, clip.w);
  float introFade = smoothstep(0.18, 0.55, u_intro);
  v_alpha = wrapFade * introFade * (1.0 - smoothstep(12.5, 14.0, abs(p.x)));
  v_rot = aPhase + u_time * aSpin;
  v_phase = aPhase;

  gl_PointSize = clamp(aSize / max(clip.w, 0.1), 0.020, 0.088) * u_pixelScale;
}
`;

const CONFETTI_FS = /* glsl */ `
uniform float u_time;
uniform vec3 u_tint;

in float v_rot;
in float v_alpha;
in float v_phase;
out vec4 fragColor;

vec3 confettiHue(float seed) {
  float h = fract(seed * 0.6180339) * 6.0;
  if (h < 1.0) return vec3(1.15, 0.38, 0.42);
  if (h < 2.0) return vec3(0.32, 0.66, 1.25);
  if (h < 3.0) return vec3(1.12, 0.92, 0.28);
  if (h < 4.0) return vec3(0.40, 1.05, 0.72);
  if (h < 5.0) return vec3(0.88, 0.44, 1.18);
  return vec3(1.20, 0.58, 0.24);
}

void main() {
  if (v_alpha <= 0.005) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = length(uv);
  if (r > 1.0) discard;

  float c = cos(v_rot);
  float s = sin(v_rot);
  vec2 q = mat2(c, -s, s, c) * uv;

  float wave = 0.22 * sin(q.x * 5.0 + v_phase * 2.4 + u_time * 2.2);
  float twist = 0.065 + 0.085 * abs(cos(q.x * 3.4 + u_time * 2.6 + v_phase));
  float dRibbon = max(abs(q.y - wave) - twist, abs(q.x) - 0.74);
  float ribbon = 1.0 - smoothstep(-0.04, 0.06, dRibbon);
  float halo = exp(-max(dRibbon, 0.0) * 14.0) * 0.16;

  vec3 hue = mix(confettiHue(v_phase), u_tint, 0.12);
  float mask = 1.0 - smoothstep(0.88, 1.0, r);
  float shimmer = 0.75 + 0.25 * sin(u_time * 3.2 + v_phase * 4.0);
  fragColor = vec4(hue * (ribbon * 0.92 + halo) * shimmer * mask * v_alpha, 1.0);
}
`;

// 星云散开时浮现的生日元素：气球、爱心、金属派对彩球、礼物盒
const ORNAMENT_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_scatter;
uniform float u_intro;
uniform bool u_treeVisible;

attribute float aShape;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;

out vec3 v_color;
out float v_alpha;
out float v_phase;
flat out int v_shape;

vec2 rot2(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c) * v;
}

void main() {
  float reveal = smoothstep(0.10, 0.88, u_scatter) * smoothstep(0.70, 1.0, u_intro);
  if (!u_treeVisible || reveal <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  vec3 p = position;
  p.xz = rot2(p.xz, u_time * 0.025 + aSpeed * 0.015);
  p.y += 0.34 * sin(u_time * (0.65 + aSpeed * 0.35) + aPhase);
  p.x += 0.18 * cos(u_time * 0.42 + aPhase * 1.3);

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;

  float depthFade = 1.0 - smoothstep(26.0, 44.0, clip.w);
  v_color = aColor;
  v_alpha = reveal * depthFade;
  v_phase = aPhase;
  v_shape = int(aShape + 0.5);

  float sz = aSize * u_pixelScale * reveal / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 3.0, 58.0);
}
`;

const ORNAMENT_FS = /* glsl */ `
uniform float u_time;

in vec3 v_color;
in float v_alpha;
in float v_phase;
flat in int v_shape;

out vec4 fragColor;

void main() {
  if (v_alpha <= 0.01) discard;
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  vec2 q = vec2(uv.x, -uv.y);

  // 轻微摇摆旋转（球体除外）
  if (v_shape != 2) {
    float sway = 0.14 * sin(u_time * 1.6 + v_phase);
    float c = cos(sway);
    float s = sin(sway);
    q = mat2(c, -s, s, c) * q;
  }

  float mask = 0.0;
  vec3 col = v_color;

  if (v_shape == 0) {
    // 1. 漂浮气球 + 绳结 + 波浪飘绳
    float bx = q.x / (0.44 * (0.88 + 0.24 * q.y));
    float by = (q.y - 0.24) / 0.56;
    float dBall = length(vec2(bx, by)) - 1.0;
    float dKnot = max(abs(q.x) - 0.10 * max(0.0, 1.0 - (q.y + 0.40) * 5.0), abs(q.y + 0.35) - 0.07);
    float strWave = 0.055 * sin(q.y * 13.0 + v_phase + u_time * 2.2);
    float dStr = max(abs(q.x - strWave) - 0.022, max(-0.92 - q.y, q.y + 0.36));

    float bodyMask = 1.0 - smoothstep(-0.04, 0.05, min(dBall, dKnot));
    float strMask = (1.0 - smoothstep(-0.01, 0.03, dStr)) * 0.72;
    mask = max(bodyMask, strMask);

    float spec = exp(-length(q - vec2(-0.15, 0.42)) * 6.5) * 0.85;
    float shade = 0.72 + 0.28 * clamp(0.5 - bx * 0.4 + by * 0.4, 0.0, 1.0);
    col = mix(vec3(0.95, 0.90, 0.82), v_color * shade + vec3(spec), step(0.5, bodyMask));
    if (bodyMask < 0.1) col = vec3(0.98, 0.90, 0.75);
  } else if (v_shape == 1) {
    // 2. 立体质感爱心
    vec2 hp = q * 1.24;
    float yy = hp.y - 0.50 * sqrt(abs(hp.x)) + 0.10;
    float dHeart = length(vec2(hp.x * 1.05, yy * 1.18)) - 0.68;
    mask = 1.0 - smoothstep(-0.05, 0.05, dHeart);
    float spec = exp(-length(q - vec2(-0.18, 0.26)) * 6.0) * 0.78;
    float rim = smoothstep(-0.22, 0.0, dHeart) * 0.30;
    col = v_color * (0.85 + rim) + vec3(spec);
  } else if (v_shape == 2) {
    // 3. 金属光泽派对彩球
    float r = length(q) / 0.76;
    if (r > 1.08) discard;
    mask = 1.0 - smoothstep(0.92, 1.02, r);
    float nz = sqrt(max(0.0, 1.0 - min(1.0, r * r)));
    vec3 nrm = normalize(vec3(q / 0.76, nz));
    float diff = max(0.25, dot(nrm, normalize(vec3(-0.4, 0.5, 0.76))));
    float spec = pow(max(0.0, dot(nrm, normalize(vec3(-0.32, 0.42, 0.85)))), 18.0);
    col = v_color * diff + vec3(1.0, 0.96, 0.92) * spec * 0.90;
  } else {
    // 4. 丝带生日礼盒
    vec2 bp = q - vec2(0.0, -0.06);
    float dBox = max(abs(bp.x), abs(bp.y)) - 0.54;
    float dLid = max(abs(q.x) - 0.60, abs(q.y - 0.42) - 0.11);
    float dBowL = length(vec2((q.x + 0.18) / 0.18, (q.y - 0.62) / 0.12)) - 1.0;
    float dBowR = length(vec2((q.x - 0.18) / 0.18, (q.y - 0.62) / 0.12)) - 1.0;
    float boxMask = 1.0 - smoothstep(-0.04, 0.04, min(dBox, dLid));
    float bowMask = 1.0 - smoothstep(-0.08, 0.08, min(dBowL, dBowR));
    mask = max(boxMask, bowMask);
    float ribbon = max(
      1.0 - smoothstep(0.08, 0.13, abs(bp.x)),
      1.0 - smoothstep(0.08, 0.13, abs(bp.y))
    );
    vec3 ribbonCol = vec3(1.15, 0.94, 0.52);
    col = mix(v_color * (0.85 + 0.25 * q.y), ribbonCol, clamp(max(ribbon, bowMask), 0.0, 1.0));
  }

  float alpha = mask * v_alpha;
  if (alpha <= 0.01) discard;
  fragColor = vec4(col, alpha);
}
`;

export class TreeParticles {
  constructor(initialTheme) {
    this.particleCount = 0;
    this.ageText = '18';
    this._lastQualityScale = 0.30;
    this._lastSizeBoost = 1.14;
    this.group = new THREE.Group();
    this.geometry = new THREE.BufferGeometry();

    this.uniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_sizeBoost: { value: 1.14 },
      u_densityNormalizer: { value: 1.45 },
      u_scatter: { value: 0 },
      u_scatterTwist: { value: 1.35 },
      u_countdown: { value: -1 },
      u_countdownRestore: { value: 0 },
      u_treeVisible: { value: true },
      u_digits: { value: null },
      u_intro: { value: 0 },
      u_palette: {
        value: initialTheme.palette.map((c) => new THREE.Vector3(c[0], c[1], c[2])),
      },
      u_ageColor: { value: new THREE.Vector3(...(initialTheme.ageColor || [3.45, 0.92, 1.32])) },
      u_starBody: { value: new THREE.Vector3(...initialTheme.starBody) },
      u_skyAtmo: { value: new THREE.Vector3(...initialTheme.skyGlow) },
      u_starCore: { value: new THREE.Vector3(...initialTheme.starCore) },
      u_pulseOrigin: { value: new THREE.Vector3(0, 4.6, 0) },
      u_pulseAge: { value: 10 },
      u_pulseStrength: { value: 0 },
    };

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;

    // 独立烛火/许愿星网格
    this.starGeometry = new THREE.BufferGeometry();
    this.starGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 8.68, 0], 3));
    this.starUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_countdownVisibility: { value: 1 },
      u_starBody: { value: new THREE.Vector3(...initialTheme.starBody) },
      u_starCore: { value: new THREE.Vector3(...initialTheme.starCore) },
      u_depthOnly: { value: false },
    };
    this.starMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.starUniforms,
      vertexShader: STAR_VS,
      fragmentShader: STAR_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.starPoints = new THREE.Points(this.starGeometry, this.starMaterial);
    this.starPoints.frustumCulled = false;
    this._starHitPoint = new THREE.Vector3();
    // 照片场景先写入星体轮廓的深度，沿用主场景合成好的星光颜色。
    this.starDepthPoints = new THREE.Points(this.starGeometry, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...this.starUniforms, u_depthOnly: { value: true } },
      vertexShader: STAR_VS,
      fragmentShader: STAR_FS,
      colorWrite: false,
      depthWrite: true,
    }));
    this.starDepthPoints.frustumCulled = false;

    // 点缀夜空的彩色飘舞彩带
    const confettiRng = new RNG(992026);
    const confettiCount = 28;
    const confettiPos = new Float32Array(confettiCount * 3);
    const confettiSize = new Float32Array(confettiCount);
    const confettiPhase = new Float32Array(confettiCount);
    const confettiSpeed = new Float32Array(confettiCount);
    const confettiSpin = new Float32Array(confettiCount);
    for (let i = 0; i < confettiCount; i++) {
      confettiPos[i * 3] = confettiRng.between(-13.5, 13.5);
      confettiPos[i * 3 + 1] = confettiRng.between(-2.0, 21.5);
      confettiPos[i * 3 + 2] = confettiRng.between(-7.0, 10.5);
      confettiSize[i] = confettiRng.between(0.88, 1.48);
      confettiPhase[i] = confettiRng.between(0, TAU);
      confettiSpeed[i] = confettiRng.between(0.45, 0.88);
      confettiSpin[i] = (confettiRng.rand() < 0.5 ? -1 : 1) * confettiRng.between(0.22, 0.55);
    }
    this.bigSnowGeometry = new THREE.BufferGeometry();
    this.bigSnowGeometry.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
    this.bigSnowGeometry.setAttribute('aSize', new THREE.BufferAttribute(confettiSize, 1));
    this.bigSnowGeometry.setAttribute('aPhase', new THREE.BufferAttribute(confettiPhase, 1));
    this.bigSnowGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(confettiSpeed, 1));
    this.bigSnowGeometry.setAttribute('aSpin', new THREE.BufferAttribute(confettiSpin, 1));

    const p2 = initialTheme.palette[2];
    const tintMax = Math.max(1, p2[0], p2[1], p2[2]);
    this.bigSnowUniforms = {
      u_scatter: this.uniforms.u_scatter,
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_intro: { value: 0 },
      u_tint: { value: new THREE.Vector3(p2[0] / tintMax, p2[1] / tintMax, p2[2] / tintMax) },
    };
    this.bigSnowMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.bigSnowUniforms,
      vertexShader: CONFETTI_VS,
      fragmentShader: CONFETTI_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.bigSnowPoints = new THREE.Points(this.bigSnowGeometry, this.bigSnowMaterial);
    this.bigSnowPoints.frustumCulled = false;

    // 星云散开态的生日派对装饰（气球、爱心、派对彩球、礼物盒）
    const ornRng = new RNG(5202026);
    const ornCount = 160;
    const ornPos = new Float32Array(ornCount * 3);
    const ornShape = new Float32Array(ornCount);
    const ornColor = new Float32Array(ornCount * 3);
    const ornSize = new Float32Array(ornCount);
    const ornPhase = new Float32Array(ornCount);
    const ornSpeed = new Float32Array(ornCount);
    const ornPalette = [
      [1.08, 0.82, 0.34], // 香槟金
      [1.06, 0.44, 0.72], // 玫瑰粉
      [1.05, 0.32, 0.46], // 草莓红
      [1.02, 0.96, 0.92], // 珍珠白
      [0.45, 0.82, 1.12], // 晴空蓝
      [0.84, 0.56, 1.08], // 梦幻紫
    ];
    for (let i = 0; i < ornCount; i++) {
      const r = ornRng.between(4.5, 16.5);
      const a = ornRng.between(0, TAU);
      const phi = ornRng.between(-0.55, 0.65);
      const horiz = Math.cos(phi) * r;
      ornPos[i * 3] = horiz * Math.cos(a);
      ornPos[i * 3 + 1] = 4.6 + Math.sin(phi) * r * 0.68 + ornRng.normal(0, 0.6);
      ornPos[i * 3 + 2] = horiz * Math.sin(a);
      ornShape[i] = ornRng.pick([0, 1, 2, 3], [0.28, 0.28, 0.28, 0.16]);
      const c = ornPalette[ornRng.int(ornPalette.length)];
      ornColor[i * 3] = c[0];
      ornColor[i * 3 + 1] = c[1];
      ornColor[i * 3 + 2] = c[2];
      ornSize[i] = ornRng.between(0.42, 0.86);
      ornPhase[i] = ornRng.between(0, TAU);
      ornSpeed[i] = ornRng.between(0.35, 0.95);
    }
    this.scatterOrnamentsGeometry = new THREE.BufferGeometry();
    this.scatterOrnamentsGeometry.setAttribute('position', new THREE.BufferAttribute(ornPos, 3));
    this.scatterOrnamentsGeometry.setAttribute('aShape', new THREE.BufferAttribute(ornShape, 1));
    this.scatterOrnamentsGeometry.setAttribute('aColor', new THREE.BufferAttribute(ornColor, 3));
    this.scatterOrnamentsGeometry.setAttribute('aSize', new THREE.BufferAttribute(ornSize, 1));
    this.scatterOrnamentsGeometry.setAttribute('aPhase', new THREE.BufferAttribute(ornPhase, 1));
    this.scatterOrnamentsGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(ornSpeed, 1));

    this.scatterOrnamentsUniforms = {
      u_time: { value: 0 },
      u_pixelScale: { value: 500 },
      u_scatter: { value: 0 },
      u_intro: { value: 0 },
      u_treeVisible: { value: true },
    };
    this.scatterOrnamentsMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.scatterOrnamentsUniforms,
      vertexShader: ORNAMENT_VS,
      fragmentShader: ORNAMENT_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
    });
    this.scatterOrnamentsPoints = new THREE.Points(this.scatterOrnamentsGeometry, this.scatterOrnamentsMaterial);
    this.scatterOrnamentsPoints.frustumCulled = false;

    this.group.add(this.points);
    this.group.add(this.starPoints);
    this.group.add(this.bigSnowPoints);
    this.group.add(this.scatterOrnamentsPoints);
  }

  setAge(age) {
    const cleanAge = sanitizeAgeText(age);
    if (cleanAge === this.ageText) return;
    this.ageText = cleanAge;
    if (this.geometry.getAttribute('position')) {
      this.rebuild(this._lastQualityScale, this._lastSizeBoost);
    }
  }

  rebuild(qualityScale, sizeBoost = 1.14) {
    this._lastQualityScale = qualityScale;
    this._lastSizeBoost = sizeBoost;
    const rng = new RNG(2026);
    const extra = new RNG(8202026);
    const positions = [];
    const scatterPositions = [];
    const colorSpecs = [];
    const sizes = [];
    const phases = [];
    const kinds = [];
    const speeds = [];

    const n = (base) => Math.max(1, Math.round(base * qualityScale));

    const makeScatter = (tx, ty, tz, kind, rGen) => {
      if (kind === 4 || kind === 5 || kind === 12) {
        return [tx, ty, tz];
      }
      const angle = Math.atan2(tz, tx) + rGen.normal(0, 0.65) + ty * 0.22;
      const baseR =
        kind === 0 || kind === 13 || kind === 14
          ? rGen.between(6.5, 19.5)
          : rGen.between(3.2, 13.8);
      const phi = rGen.between(-0.68, 0.78);
      const sy = 4.6 + Math.sin(phi) * baseR * 0.68 + rGen.normal(0, 0.45);
      const horiz = Math.cos(phi) * baseR;
      return [horiz * Math.cos(angle), sy, horiz * Math.sin(angle)];
    };

    const add = (x, y, z, role, gain, blend, size, kind, speed = 0, rGen = rng) => {
      positions.push(x, y, z);
      const [sx, sy, sz] = makeScatter(x, y, z, kind, rGen);
      scatterPositions.push(sx, sy, sz);
      colorSpecs.push(role, gain, blend);
      sizes.push(size);
      phases.push(rGen.between(0, TAU));
      kinds.push(kind);
      speeds.push(speed);
    };

    // 1. 蕾丝花边闪耀金属圆形蛋糕底托盘 (kind 17)
    for (let i = 0; i < n(18000); i++) {
      const r = 5.18 * Math.sqrt(rng.rand());
      const a = rng.between(0, TAU);
      const y = rng.between(0.16, 0.34);
      const rimGlow = smooth((r - 4.25) / 0.95);
      const gain = rng.between(0.36, 0.84) * (0.60 + 0.58 * rimGlow);
      add(r * Math.cos(a), y, r * Math.sin(a), 0, gain, rimGlow * 0.85, rng.between(0.048, 0.095), 17);
    }
    // 蕾丝花边波浪外缘 + 细纹双圈
    for (let i = 0; i < n(8000); i++) {
      const a = rng.between(0, TAU);
      const lace = Math.abs(Math.sin(a * 16.0));
      const r = 5.14 + 0.24 * lace + rng.normal(0, 0.028);
      const y = rng.between(0.19, 0.33);
      add(r * Math.cos(a), y, r * Math.sin(a), 0, rng.between(0.72, 1.18), 0.92, rng.between(0.046, 0.088), 17);
    }
    for (const ringR of [4.80, 5.04]) {
      for (let i = 0; i < n(1800); i++) {
        const a = rng.between(0, TAU);
        const r = ringR + rng.normal(0, 0.018);
        add(r * Math.cos(a), rng.between(0.20, 0.32), r * Math.sin(a), 0, rng.between(0.65, 1.02), 0.85, rng.between(0.042, 0.080), 17);
      }
    }

    // 2. 外围星河地面微光反射 (kind 0 / 13 / 14 / 7)
    const rings = [6.0, 7.2, 8.6, 10.2, 12.0, 14.0];
    const ringWeight = rings.map((r) => Math.pow(r, 0.7));
    const ringSum = ringWeight.reduce((a, b) => a + b, 0);
    const pickRing = () => {
      let r = rng.rand() * ringSum;
      for (let i = 0; i < rings.length; i++) {
        r -= ringWeight[i];
        if (r <= 0) return i;
      }
      return rings.length - 1;
    };

    for (let i = 0; i < n(15000); i++) {
      const base = rings[pickRing()];
      const a = rng.between(0, TAU);
      const r = base + rng.normal(0, 0.18 + base * 0.02);
      const edge = smooth((r - 9.5) / 5.5);
      const role = rng.pick([0, 1, 2, 3, 4]);
      const gain = rng.between(0.24, 0.58) * (1 - edge);
      add(r * Math.cos(a), rng.normal(0.02, 0.04), r * Math.sin(a), role, gain, 0.25, rng.between(0.042, 0.086), 0);
    }

    for (let i = 0; i < n(1800); i++) {
      const r = Math.sqrt(rng.between(5.5 * 5.5, 15.5 * 15.5));
      const a = rng.between(0, TAU);
      const fade = 1 - smooth((r - 9.5) / 6.0);
      const role = rng.pick([4, 0, 1, 3]);
      add(r * Math.cos(a), rng.between(0.03, 0.12), r * Math.sin(a), role, 0.90 * fade, 0.2, rng.between(0.09, 0.19), 7);
    }

    for (let i = 0; i < n(3800); i++) {
      const r = Math.sqrt(extra.between(5.6 * 5.6, 16.0 * 16.0));
      const a = extra.between(0, TAU);
      const gain = extra.between(0.32, 0.78) * (1 - smooth((r - 9.8) / 6.2));
      const role = extra.pick([4, 2, 1, 3]);
      add(r * Math.cos(a), extra.between(0.025, 0.10), r * Math.sin(a), role, gain, 0.2, extra.between(0.09, 0.18), 13, 0, extra);
    }

    for (let i = 0; i < n(2200); i++) {
      const r = Math.sqrt(extra.between(7.0 * 7.0, 21.5 * 21.5));
      const a = extra.between(0, TAU);
      const y = -Math.log(Math.max(1e-7, extra.rand())) + 0.08;
      const fade = (1 - smooth((r - 10) / 12)) * Math.exp(-y * 0.15);
      const role = extra.pick([0, 2, 1, 3]);
      add(r * Math.cos(a), y, r * Math.sin(a), role, fade * extra.between(0.28, 0.65), 0.15, extra.between(0.08, 0.18), 14, extra.between(0.2, 0.65), extra);
    }

    // 3. 三层大型华丽生日蛋糕主体
    const tierAreaSum = CAKE_TIERS.reduce((sum, t) => sum + t.r * (t.y1 - t.y0), 0);
    const tierVolSum = CAKE_TIERS.reduce((sum, t) => sum + t.r * t.r * (t.y1 - t.y0), 0);

    CAKE_TIERS.forEach((tier, ti) => {
      const tierH = tier.y1 - tier.y0;
      const areaShare = (tier.r * tierH) / tierAreaSum;
      const volShare = (tier.r * tier.r * tierH) / tierVolSum;
      const nextTier = CAKE_TIERS[ti + 1];
      const innerShelfR = nextTier ? nextTier.r * 0.90 : 0.0;

      // 3a. 蛋糕外柱面糖霜粒子 (kind 1)
      const wallCount = n(Math.round(86000 * areaShare));
      for (let i = 0; i < wallCount; i++) {
        const a = rng.between(0, TAU);
        const hLocal = rng.rand();
        const y = tier.y0 + hLocal * tierH;
        const ripple = 0.032 * Math.sin(a * 16.0 + hLocal * 6.0);
        const r = tier.r + ripple + rng.normal(0, 0.048);
        const topFrost = smooth((hLocal - 0.72) / 0.28);
        const gain = rng.between(0.46, 0.94) * (0.56 + 0.52 * hLocal);
        add(r * Math.cos(a), y, r * Math.sin(a), tier.role, gain, topFrost * 0.64, rng.between(0.044, 0.095), 1);
      }

      // 3b. 蛋糕顶面台肩霜雪层 + 顶部边缘奶油滴落边 (kind 2)
      const topCount = n(Math.round(30000 * (tier.r / 10.10)));
      for (let i = 0; i < topCount; i++) {
        const a = rng.between(0, TAU);
        const u = rng.rand();
        const r = Math.sqrt(innerShelfR * innerShelfR + u * (tier.r * tier.r - innerShelfR * innerShelfR));
        const y = tier.y1 + rng.normal(0, 0.032);
        const gain = rng.between(0.68, 1.12);
        add(r * Math.cos(a), y, r * Math.sin(a), tier.role, gain, rng.between(0.48, 0.90), rng.between(0.046, 0.092), 2);
      }

      // 奶油淋面波浪滴落
      const dripCount = n(Math.round(8500 * areaShare));
      for (let i = 0; i < dripCount; i++) {
        const a = rng.between(0, TAU);
        const dripWave = 0.14 + 0.26 * Math.pow(0.5 + 0.5 * Math.sin(a * tier.swags * 1.5 + ti), 2.0);
        const d = rng.rand() * dripWave;
        const y = tier.y1 - d;
        const r = tier.r + 0.055 + rng.normal(0, 0.018);
        add(r * Math.cos(a), y, r * Math.sin(a), tier.role, rng.between(0.75, 1.15), 0.78, rng.between(0.048, 0.088), 2);
      }

      // 3c. 蛋糕内部体积填充 (kind 3)
      const fillCount = n(Math.round(24000 * volShare));
      for (let i = 0; i < fillCount; i++) {
        const a = rng.between(0, TAU);
        const r = tier.r * Math.sqrt(rng.between(0.04, 0.94));
        const hLocal = rng.rand();
        const y = tier.y0 + hLocal * tierH;
        const gain = rng.between(0.28, 0.68) * (0.65 + 0.35 * hLocal);
        add(r * Math.cos(a), y, r * Math.sin(a), tier.role, gain, 0.20, rng.between(0.042, 0.094), 3);
      }

      // 3d. 蛋糕侧面波浪形珍珠花环 (Swag Garlands)
      const swagPoints = n(Math.round(5600 * (tier.r / 4.50)));
      const swagTopY = tier.y1 - 0.18;
      const swagAmp = tierH * 0.42;
      for (let i = 0; i < swagPoints; i++) {
        const a = rng.between(0, TAU);
        const arc = Math.abs(Math.sin(a * tier.swags * 0.5));
        const y = swagTopY - swagAmp * (1 - arc * arc) + rng.normal(0, 0.018);
        const r = tier.r + 0.06 + rng.normal(0, 0.018);
        add(r * Math.cos(a), y, r * Math.sin(a), tier.role, rng.between(0.82, 1.25), 0.85, rng.between(0.046, 0.086), 2);
      }
      // 每个花环谷底悬挂一颗亮珍珠坠饰
      for (let s = 0; s < tier.swags; s++) {
        const a = ((s + 0.5) / tier.swags) * TAU;
        const px = (tier.r + 0.08) * Math.cos(a);
        const py = swagTopY - swagAmp - 0.05;
        const pz = (tier.r + 0.08) * Math.sin(a);
        add(px, py, pz, tier.role, 1.25, 0.65, rng.between(0.26, 0.34), 11, rng.between(0.2, 0.7));
      }

      // 3e. 每层顶部边缘的一圈立体糖珠裱花 (kind 11 + kind 2)
      const beadCluster = Math.max(8, n(30));
      for (let p = 0; p < tier.pearls; p++) {
        const a = (p / tier.pearls) * TAU + (ti % 2) * (Math.PI / tier.pearls);
        const bx = (tier.r + 0.05) * Math.cos(a);
        const by = tier.y1 - 0.02;
        const bz = (tier.r + 0.05) * Math.sin(a);
        add(bx, by, bz, tier.role, 1.22, 0.55, rng.between(0.28, 0.36), 11, rng.between(0.18, 0.65));

        for (let k = 0; k < beadCluster; k++) {
          const theta = rng.between(0, TAU);
          const phi = Math.acos(rng.between(-1, 1));
          const rad = rng.between(0.07, 0.135);
          add(
            bx + rad * Math.sin(phi) * Math.cos(theta),
            by + rad * Math.cos(phi),
            bz + rad * Math.sin(phi) * Math.sin(theta),
            tier.role, rng.between(0.75, 1.15), 0.76, rng.between(0.046, 0.086), 2
          );
        }
      }

      // 3f. 台肩上的立体奶油旋转裱花塔 + 鲜红草莓交替排列 (Florette Swirls & Strawberries)
      const shelfR = nextTier ? (tier.r + nextTier.r) * 0.50 + 0.04 : tier.r * 0.74;
      const swirlPts = Math.max(24, n(125));
      const berryPts = Math.max(24, n(115));
      for (let f = 0; f < tier.florets; f++) {
        // 奶油旋转裱花塔
        const af = (f / tier.florets) * TAU;
        const fx = shelfR * Math.cos(af);
        const fz = shelfR * Math.sin(af);
        for (let j = 0; j < swirlPts; j++) {
          const t = Math.sqrt(rng.rand());
          const ang = t * 2.0 * TAU;
          const rr = 0.24 * Math.pow(1 - t, 0.65);
          const tube = (0.065 * (1 - 0.68 * t) + 0.04) * 0.5;
          const phi = rng.between(0, TAU);
          const ridge = 0.78 + 0.22 * Math.cos(phi * 5.0);
          const sx = fx + Math.cos(ang) * (rr + Math.cos(phi) * tube);
          const sy = tier.y1 + t * 0.44 + Math.sin(phi) * tube * 0.8;
          const sz = fz + Math.sin(ang) * (rr + Math.cos(phi) * tube);
          add(sx, sy, sz, 4, rng.between(0.72, 1.15) * ridge, 0.82, rng.between(0.044, 0.082), 2);
        }

        // 草莓 / 红樱桃甜点（角度交错半格）
        const ab = ((f + 0.5) / tier.florets) * TAU;
        const bx = shelfR * Math.cos(ab);
        const bz = shelfR * Math.sin(ab);
        for (let j = 0; j < berryPts; j++) {
          const t = rng.rand();
          const a = rng.between(0, TAU);
          if (t < 0.82) {
            const bt = t / 0.82;
            const profile = Math.sin(Math.pow(bt, 0.58) * Math.PI * 0.85);
            const br = 0.18 * profile * Math.sqrt(rng.between(0.25, 1.0));
            const by = tier.y1 + 0.04 + bt * 0.34;
            add(bx + br * Math.cos(a), by, bz + br * Math.sin(a), 0, rng.between(0.72, 1.16), bt, rng.between(0.045, 0.084), 18);
          } else {
            // 顶部小绿叶点缀
            const lr = rng.between(0.03, 0.14);
            const ly = tier.y1 + 0.36 + rng.between(0.0, 0.06);
            add(bx + lr * Math.cos(a), ly, bz + lr * Math.sin(a), 1, rng.between(0.75, 1.10), 0.2, rng.between(0.044, 0.078), 18);
          }
        }
      }
    });

    // 底层蛋糕脚边一圈小珍珠裱花
    const baseBeadCount = 46;
    const baseCluster = Math.max(6, n(20));
    for (let p = 0; p < baseBeadCount; p++) {
      const a = (p / baseBeadCount) * TAU;
      const bx = 4.54 * Math.cos(a);
      const by = 0.44;
      const bz = 4.54 * Math.sin(a);
      add(bx, by, bz, 0, 1.08, 0.45, rng.between(0.24, 0.31), 11, rng.between(0.18, 0.65));
      for (let k = 0; k < baseCluster; k++) {
        const theta = rng.between(0, TAU);
        const phi = Math.acos(rng.between(-1, 1));
        const rad = rng.between(0.05, 0.11);
        add(
          bx + rad * Math.sin(phi) * Math.cos(theta),
          by + rad * Math.cos(phi),
          bz + rad * Math.sin(phi) * Math.sin(theta),
          0, rng.between(0.65, 1.02), 0.68, rng.between(0.044, 0.080), 2
        );
      }
    }

    // 3g. 蛋糕上的可爱 3D 粒子小熊、小兔与马卡龙甜点 (kind 19)
    const addEllipsoid = (cx, cy, cz, ang, scale, lx, ly, lz, rx, ry, rz, role, count, tiltZ = 0) => {
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const sinT = Math.sin(tiltZ);
      const cosT = Math.cos(tiltZ);
      const pts = Math.max(6, n(count));
      for (let i = 0; i < pts; i++) {
        const theta = rng.between(0, TAU);
        const phi = Math.acos(rng.between(-1, 1));
        const shell = rng.rand() < 0.82 ? rng.between(0.76, 1.0) : Math.cbrt(rng.rand()) * 0.76;
        let px = rx * shell * Math.sin(phi) * Math.cos(theta);
        let py = ry * shell * Math.cos(phi);
        const pz = rz * shell * Math.sin(phi) * Math.sin(theta);
        if (tiltZ !== 0) {
          const tx = px * cosT - py * sinT;
          const ty = px * sinT + py * cosT;
          px = tx;
          py = ty;
        }
        const xLocal = (lx + px) * scale;
        const yLocal = (ly + py) * scale;
        const zLocal = (lz + pz) * scale;
        const wx = cx - xLocal * sinA + zLocal * cosA;
        const wz = cz + xLocal * cosA + zLocal * sinA;
        add(wx, cy + yLocal, wz, role, rng.between(0.80, 1.22), shell, rng.between(0.046, 0.085), 19);
      }
    };

    const addTeddyBear = (cx, cy, cz, ang, scale = 0.58) => {
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.42, 0, 0.42, 0.46, 0.38, 0, 260);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.40, 0.25, 0.24, 0.28, 0.16, 1, 80);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 1.06, 0.02, 0.38, 0.34, 0.34, 0, 230);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.98, 0.32, 0.17, 0.13, 0.13, 1, 55);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 1.02, 0.44, 0.055, 0.042, 0.042, 2, 16);
      for (const side of [-1, 1]) {
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.29, 1.35, 0, 0.145, 0.145, 0.08, 0, 50);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.29, 1.35, 0.06, 0.075, 0.075, 0.04, 2, 20);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.40, 0.52, 0.16, 0.13, 0.19, 0.14, 0, 45, side * -0.35);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.24, 0.14, 0.34, 0.15, 0.13, 0.19, 0, 50);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.24, 0.14, 0.50, 0.08, 0.075, 0.04, 2, 16);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.11, 0.76, 0.31, 0.10, 0.065, 0.05, 2, 22, side * 0.25);
      }
    };

    const addBunny = (cx, cy, cz, ang, scale = 0.58) => {
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.40, 0, 0.38, 0.44, 0.36, 1, 240);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.24, -0.36, 0.14, 0.14, 0.14, 1, 40);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 1.02, 0.03, 0.35, 0.32, 0.32, 1, 220);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.99, 0.35, 0.048, 0.036, 0.036, 2, 16);
      for (const side of [-1, 1]) {
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.17, 1.64, -0.02, 0.115, 0.42, 0.08, 1, 90, side * -0.14);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.17, 1.62, 0.04, 0.065, 0.31, 0.04, 2, 45, side * -0.14);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.22, 0.96, 0.27, 0.08, 0.055, 0.05, 2, 18);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.34, 0.50, 0.16, 0.12, 0.17, 0.13, 1, 40, side * -0.30);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.22, 0.13, 0.30, 0.14, 0.12, 0.18, 1, 45);
        addEllipsoid(cx, cy, cz, ang, scale, side * 0.10, 0.73, 0.29, 0.095, 0.06, 0.045, 2, 20, side * 0.22);
      }
    };

    const addMacaron = (cx, cy, cz, ang, colorRole, scale = 0.92) => {
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.09, 0, 0.24, 0.09, 0.24, colorRole, 75);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.19, 0, 0.22, 0.06, 0.22, 1, 55);
      addEllipsoid(cx, cy, cz, ang, scale, 0, 0.29, 0, 0.24, 0.09, 0.24, colorRole, 75);
    };

    const macaronRoles = [2, 3, 4];
    const fillRingDecorations = (count, y, figR, macR, figScale, macScale, phaseOffset = 0) => {
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + phaseOffset;
        const fx = figR * Math.cos(ang);
        const fz = figR * Math.sin(ang);
        if (i % 2 === 0) addTeddyBear(fx, y, fz, ang, figScale);
        else addBunny(fx, y, fz, ang, figScale);

        const mAng = ((i + 0.5) / count) * TAU + phaseOffset;
        addMacaron(macR * Math.cos(mAng), y, macR * Math.sin(mAng), mAng, macaronRoles[i % macaronRoles.length], macScale);
      }
    };

    // 底层、中层、顶层台肩全周填满小熊、小兔与彩色马卡龙
    fillRingDecorations(12, 2.34, 3.92, 4.10, 0.62, 0.96, -Math.PI * 0.50);
    fillRingDecorations(8, 4.18, 2.86, 2.98, 0.58, 0.86, -Math.PI * 0.62);
    fillRingDecorations(6, 5.92, 1.72, 1.88, 0.44, 0.72, -Math.PI * 0.35);

    // 蕾丝底盘外围一圈再点缀 4 只小熊/小兔与 12 枚马卡龙
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * TAU - Math.PI * 0.25;
      const fx = 4.86 * Math.cos(ang);
      const fz = 4.86 * Math.sin(ang);
      if (i % 2 === 0) addBunny(fx, 0.34, fz, ang, 0.52);
      else addTeddyBear(fx, 0.34, fz, ang, 0.52);
    }
    for (let i = 0; i < 12; i++) {
      const mAng = (i / 12) * TAU;
      addMacaron(4.92 * Math.cos(mAng), 0.34, 4.92 * Math.sin(mAng), mAng, macaronRoles[i % macaronRoles.length], 0.88);
    }

    // 3h. 逼真新鲜水果点缀：蓝莓串、奇异果片、芒果/甜橙块、带梗红樱桃 (kind 18)
    const addFruitPt = (x, y, z, fRole, gain, glint = 0.4) => {
      add(x, y, z, fRole, gain, glint, rng.between(0.045, 0.084), 18);
    };

    const addBlueberryCluster = (cx, cy, cz, ang, scale = 1.0) => {
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const offsets = [[0, 0.11, 0], [-0.11, 0.09, 0.08], [0.11, 0.09, -0.06]];
      for (const [ox, oy, oz] of offsets) {
        const bx = cx + (ox * cosA - oz * sinA) * scale;
        const bz = cz + (ox * sinA + oz * cosA) * scale;
        const by = cy + oy * scale;
        const pts = Math.max(8, n(34));
        for (let i = 0; i < pts; i++) {
          const theta = rng.between(0, TAU);
          const phi = Math.acos(rng.between(-1, 1));
          const rad = 0.105 * scale * (rng.rand() < 0.8 ? rng.between(0.78, 1.0) : Math.cbrt(rng.rand()) * 0.78);
          addFruitPt(
            bx + rad * Math.sin(phi) * Math.cos(theta),
            by + rad * Math.cos(phi),
            bz + rad * Math.sin(phi) * Math.sin(theta),
            2, rng.between(0.85, 1.25), Math.max(0, Math.cos(phi))
          );
        }
      }
    };

    const addKiwiSlice = (cx, cy, cz, ang, scale = 1.0) => {
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const pts = Math.max(12, n(78));
      for (let i = 0; i < pts; i++) {
        const u = Math.sqrt(rng.rand());
        const a = rng.between(0, Math.PI);
        const lx = u * 0.25 * Math.cos(a) * scale;
        const ly = (0.04 + u * 0.25 * Math.sin(a)) * scale;
        const lz = rng.between(-0.04, 0.04) * scale;
        const wx = cx - lx * sinA + lz * cosA;
        const wz = cz + lx * cosA + lz * sinA;
        const role = u < 0.36 ? 4 : (u < 0.48 && rng.rand() < 0.35 ? 5 : 1);
        addFruitPt(wx, cy + ly, wz, role, rng.between(0.82, 1.20), u * 0.4);
      }
    };

    const addMangoWedge = (cx, cy, cz, ang, scale = 1.0) => {
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const pts = Math.max(10, n(68));
      for (let i = 0; i < pts; i++) {
        const t = rng.between(-1, 1);
        const thick = (1 - t * t * 0.65) * 0.12 * scale;
        const lx = t * 0.24 * scale;
        const ly = (0.14 - t * t * 0.08 + rng.between(-thick, thick) * 0.65) * scale;
        const lz = rng.between(-thick, thick);
        const wx = cx - lx * sinA + lz * cosA;
        const wz = cz + lx * cosA + lz * sinA;
        addFruitPt(wx, cy + ly, wz, 3, rng.between(0.88, 1.28), 0.5 - Math.abs(t) * 0.3);
      }
    };

    const addCherry = (cx, cy, cz, ang, scale = 1.0) => {
      const pts = Math.max(10, n(56));
      for (let i = 0; i < pts; i++) {
        const theta = rng.between(0, TAU);
        const phi = Math.acos(rng.between(-1, 1));
        const rad = 0.14 * scale * (rng.rand() < 0.8 ? rng.between(0.78, 1.0) : Math.cbrt(rng.rand()) * 0.78);
        addFruitPt(
          cx + rad * Math.sin(phi) * Math.cos(theta),
          cy + (0.13 + rad * Math.cos(phi)) * scale,
          cz + rad * Math.sin(phi) * Math.sin(theta),
          0, rng.between(0.90, 1.32), Math.max(0, Math.cos(phi))
        );
      }
      const stemPts = Math.max(4, n(18));
      for (let i = 0; i < stemPts; i++) {
        const t = i / (stemPts - 1);
        const sx = cx + Math.sin(ang) * t * 0.08 * scale;
        const sy = cy + (0.25 + t * 0.22) * scale;
        const sz = cz + Math.cos(ang) * t * 0.08 * scale;
        addFruitPt(sx, sy, sz, 5, rng.between(0.78, 1.12), 0.3);
      }
    };

    const placeFruit = (type, x, y, z, ang, scale) => {
      if (type === 0) addBlueberryCluster(x, y, z, ang, scale);
      else if (type === 1) addKiwiSlice(x, y, z, ang, scale);
      else if (type === 2) addMangoWedge(x, y, z, ang, scale);
      else addCherry(x, y, z, ang, scale);
    };

    for (const [count, y, r, scale, offset] of [
      [18, 2.34, 3.58, 1.05, 0.12],
      [14, 4.18, 2.50, 0.94, 0.25],
      [10, 5.92, 1.38, 0.78, 0.18],
      [12, 0.34, 4.68, 0.92, 0.08],
    ]) {
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * TAU + offset;
        const type = count === 12 ? (i % 2 === 0 ? 0 : 3) : i % 4;
        placeFruit(type, r * Math.cos(ang), y, r * Math.sin(ang), ang, scale);
      }
    }

    // 4. 蛋糕顶部 3D 粒子年龄数字（若为空则改为高颜值生日蜡烛柱） (kind 15)
    const { segments, totalLen, centers } = buildAgeSegments(this.ageText);
    if (this.ageText && segments.length > 0) {
      const ageCount = n(22000);
      for (let i = 0; i < ageCount; i++) {
        const targetLen = rng.rand() * totalLen;
        let lo = 0;
        let hi = segments.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (segments[mid].acc < targetLen) lo = mid + 1;
          else hi = mid;
        }
        const seg = segments[lo];
        const prevAcc = lo > 0 ? segments[lo - 1].acc : 0;
        const u = clamp((targetLen - prevAcc) / Math.max(1e-5, seg.acc - prevAcc), 0, 1);
        const cx = seg.x0 + (seg.x1 - seg.x0) * u;
        const cy = seg.y0 + (seg.y1 - seg.y0) * u;
        const angle = rng.between(0, TAU);
        const radial = Math.sqrt(rng.rand()) * 0.185;
        const x = cx + radial * Math.cos(angle);
        const y = cy + radial * Math.sin(angle);
        const z = rng.between(-0.22, 0.22);
        const rim = radial / 0.185;
        add(x, y, z, 4, rng.between(0.75, 1.25), 1 - rim, rng.between(0.048, 0.095), 15);
      }
    } else {
      for (let i = 0; i < n(8000); i++) {
        const h = rng.rand();
        const y = 5.94 + h * 2.16;
        const a = rng.between(0, TAU);
        const r = rng.between(0.06, 0.18);
        const stripe = 0.5 + 0.5 * Math.sin(h * 22.0 + a * 2.0);
        add(r * Math.cos(a), y, r * Math.sin(a), 4, rng.between(0.72, 1.18), stripe, rng.between(0.048, 0.092), 15);
      }
    }

    // 5. 每个年龄数字顶部的独立跳动蜡烛火苗与烛芯 (kind 16)
    const flameBases = centers.length ? centers : [{ x: 0, topY: 8.10 }];
    const perFlameCount = n(Math.round(1650 / Math.max(1, flameBases.length * 0.75)));
    for (const base of flameBases) {
      for (let i = 0; i < n(80); i++) {
        const y = rng.between(base.topY - 0.02, base.topY + 0.10);
        const r = rng.between(0, 0.026);
        const a = rng.between(0, TAU);
        add(base.x + r * Math.cos(a), y, r * Math.sin(a), 0, 0.22, 0, rng.between(0.036, 0.055), 16);
      }
      for (let i = 0; i < perFlameCount; i++) {
        const h = rng.rand();
        const y = base.topY + 0.08 + h * 0.90;
        const profile = Math.pow(Math.sin(Math.pow(h, 0.52) * Math.PI), 1.35);
        const maxR = Math.max(0.006, 0.14 * profile);
        const r = maxR * Math.sqrt(rng.rand());
        const a = rng.between(0, TAU);
        const coreness = clamp(1 - r / maxR, 0, 1);
        add(base.x + r * Math.cos(a), y, r * Math.sin(a), h, rng.between(0.72, 1.18), coreness, rng.between(0.042, 0.082), 16);
      }
    }

    // 6. 蛋糕表面与外盘十字闪烁星芒 (kind 10)
    for (let i = 0; i < n(160); i++) {
      const tier = CAKE_TIERS[rng.int(CAKE_TIERS.length)];
      const a = rng.between(0, TAU);
      const r = tier.r * rng.between(0.88, 1.04);
      const y = rng.between(tier.y0 + 0.08, tier.y1);
      add(r * Math.cos(a), y, r * Math.sin(a), tier.role, 1.35, 0.35, rng.between(0.32, 0.58), 10, rng.between(0.2, 1.3));
    }

    for (let i = 0; i < n(110); i++) {
      const r = rng.between(5.4, 15.0);
      const a = rng.between(0, TAU);
      const role = rng.pick([4, 0, 1, 3]);
      add(r * Math.cos(a), rng.between(0.05, 0.18), r * Math.sin(a), role, 1.15, 0.2, rng.between(0.24, 0.46), 10, rng.between(0.2, 1.2));
    }

    // 7. 遥远背景星辰 (kind 4)
    for (let i = 0; i < n(14000); i++) {
      const role = rng.pick([0, 2, 1, 3, 4]);
      add(
        rng.between(-45, 45),
        rng.between(-7, 33),
        rng.between(-45, 45),
        role,
        rng.between(0.45, 1.15),
        0.15,
        rng.between(0.09, 0.216),
        4
      );
    }

    // 8. 飘落星尘 (kind 5) 与前景柔焦光斑 (kind 12)
    for (let i = 0; i < n(3200); i++) {
      const role = rng.pick([0, 2, 1, 3, 4]);
      add(
        rng.between(-18, 18),
        rng.between(-4, 27),
        rng.between(-18, 18),
        role,
        rng.between(0.68, 1.25),
        0.2,
        rng.between(0.1125, 0.275),
        5,
        rng.between(0.45, 1.15)
      );
    }

    for (let i = 0; i < n(65); i++) {
      const role = rng.pick([0, 2, 1, 3, 4]);
      add(
        rng.between(-16, 16),
        rng.between(-3, 20),
        rng.between(-10, 12),
        role,
        0.26,
        0.15,
        rng.between(0.5, 1.12),
        12,
        rng.between(0.35, 0.85)
      );
    }

    this.particleCount = positions.length / 3 + 1;
    this.uniforms.u_densityNormalizer.value = clamp(Math.pow(0.75 / qualityScale, 0.55), 0.75, 2.15);
    this.uniforms.u_sizeBoost.value = sizeBoost;

    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute('aScatterPos', new THREE.Float32BufferAttribute(scatterPositions, 3));
    this.geometry.setAttribute('aColorSpec', new THREE.Float32BufferAttribute(colorSpecs, 3));
    this.geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    this.geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
    this.geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
    this.geometry.computeBoundingSphere();

    return this.particleCount;
  }

  triggerPulse(worldPos) {
    this.uniforms.u_pulseOrigin.value.copy(worldPos);
    this.uniforms.u_pulseAge.value = 0;
    this.uniforms.u_pulseStrength.value = 1.0;
  }

  prepareCountdown() {
    this.uniforms.u_digits.value ??= createDigitTexture();
  }

  setTreeVisible(visible) {
    this.uniforms.u_treeVisible.value = visible;
    this.starPoints.visible = visible;
    this.starDepthPoints.visible = visible;
    this.scatterOrnamentsUniforms.u_treeVisible.value = visible;
  }

  update(dt, elapsed, pixelScale, scatterFactor, introProgress = 1, countdown = -1, countdownRestore = 0) {
    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_pixelScale.value = pixelScale;
    this.uniforms.u_scatter.value = scatterFactor;
    this.uniforms.u_intro.value = introProgress;
    this.uniforms.u_countdown.value = countdown;
    this.uniforms.u_countdownRestore.value = countdownRestore;

    this.starUniforms.u_time.value = elapsed;
    this.starUniforms.u_pixelScale.value = pixelScale;
    this.starUniforms.u_scatter.value = scatterFactor;
    this.starUniforms.u_intro.value = introProgress;
    this.starUniforms.u_countdownVisibility.value = 1 - smooth(countdown / 0.58) *
      (1 - smooth(scatterFactor)) * (1 - countdownRestore);

    this.bigSnowUniforms.u_time.value = elapsed;
    this.bigSnowUniforms.u_pixelScale.value = pixelScale;
    this.bigSnowUniforms.u_intro.value = introProgress;

    this.scatterOrnamentsUniforms.u_time.value = elapsed;
    this.scatterOrnamentsUniforms.u_pixelScale.value = pixelScale;
    this.scatterOrnamentsUniforms.u_scatter.value = scatterFactor;
    this.scatterOrnamentsUniforms.u_intro.value = introProgress;

    if (this.uniforms.u_pulseStrength.value > 0.001) {
      this.uniforms.u_pulseAge.value += dt;
      if (this.uniforms.u_pulseAge.value > 3.2) {
        this.uniforms.u_pulseStrength.value = 0;
      }
    }
  }

  setLerpedTheme(paletteVectors, starBody, starCore, skyGlow, ageColor) {
    for (let i = 0; i < 5; i++) {
      this.uniforms.u_palette.value[i].copy(paletteVectors[i]);
    }
    if (ageColor) {
      this.uniforms.u_ageColor.value.copy(ageColor);
    }
    if (skyGlow) {
      this.uniforms.u_skyAtmo.value.copy(skyGlow);
    }
    this.uniforms.u_starBody.value.copy(starBody);
    this.uniforms.u_starCore.value.copy(starCore);
    this.starUniforms.u_starBody.value.copy(starBody);
    this.starUniforms.u_starCore.value.copy(starCore);

    const p2 = paletteVectors[2];
    const tintMax = Math.max(1, p2.x, p2.y, p2.z);
    this.bigSnowUniforms.u_tint.value.set(p2.x / tintMax, p2.y / tintMax, p2.z / tintMax);
  }

  starBodyDepthAtNDC(camera, ndcX, ndcY, width, height, hardwarePointLimit) {
    const u = this.starUniforms;
    const reveal = smooth((u.u_intro.value - 0.70) / 0.22) * u.u_countdownVisibility.value;
    if (reveal <= 0.001) return Infinity;

    const star = this._starHitPoint.fromBufferAttribute(this.starGeometry.getAttribute('position'), 0);
    star.y = THREE.MathUtils.lerp(star.y, STAR_SCATTER_HEIGHT, smooth(u.u_scatter.value));
    camera.updateMatrixWorld();
    this.starPoints.localToWorld(star).applyMatrix4(camera.matrixWorldInverse);
    const depth = -star.z;
    if (depth < camera.near || depth > camera.far) return Infinity;

    star.applyMatrix4(camera.projectionMatrix);
    const pop = reveal * (1 + 0.34 * Math.sin(Math.PI * reveal));
    const szScale = THREE.MathUtils.lerp(1.18, 1.62, smooth(u.u_scatter.value));
    const pointSize = clamp(szScale * STAR_UV_SCALE * u.u_pixelScale.value * pop / Math.max(depth, 0.1),
      2, Math.min(STAR_PIXEL_LIMIT, hardwarePointLimit));
    const units = STAR_UV_SCALE / (pointSize * STAR_OUTLINE_SCALE);
    const x = (ndcX - star.x) * width * units;
    const y = (ndcY - star.y) * height * units;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return Infinity;

    // 与深度着色器共用星形顶点，星芒范围内仍可命中后方照片。
    let inside = false;
    for (let i = 0; i < STAR_OUTLINE.length; i++) {
      const [ax, ay] = STAR_OUTLINE[i];
      const [bx, by] = STAR_OUTLINE[(i + 1) % STAR_OUTLINE.length];
      if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
    }
    return inside ? depth : Infinity;
  }

  dispose() {
    this.uniforms.u_digits.value?.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.starGeometry.dispose();
    this.starMaterial.dispose();
    this.starDepthPoints.material.dispose();
    this.bigSnowGeometry.dispose();
    this.bigSnowMaterial.dispose();
    this.scatterOrnamentsGeometry.dispose();
    this.scatterOrnamentsMaterial.dispose();
  }
}
