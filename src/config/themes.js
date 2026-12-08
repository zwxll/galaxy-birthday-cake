/**
 * 主题预设与画质档位配置
 * 每个主题包含 5 组 HDR 调色板颜色（对应 5 层生日蛋糕渐变色彩）、
 * 年龄数字顶饰色、烛火光晕色、宇宙背景渐变、地面薄雾、边缘光带与星光粒子色彩。
 */

export const THEMES = {
  pinkGold: {
    id: 'pinkGold',
    name: '梦幻彩虹',
    swatch: 'linear-gradient(135deg, #f3a6d2 0%, #f9dda0 35%, #a8f0c6 68%, #9ec8ff 100%)',
    accent: '#f9b8cf',
    accentSoft: 'rgba(249, 184, 207, 0.24)',
    palette: [
      [2.15, 0.95, 1.38], // 0: 底层 玫瑰莓粉
      [2.45, 1.80, 1.05], // 1: 二层 香槟蜜桃金
      [1.38, 2.25, 1.52], // 2: 三层 薄荷嫩绿
      [1.22, 1.78, 2.68], // 3: 四层 晴空天蓝
      [2.60, 2.38, 2.98], // 4: 顶层 霜雪丁香白
    ],
    ageColor: [3.45, 0.92, 1.32],
    starBody: [3.75, 1.78, 0.55],
    starCore: [10.0, 9.0, 5.4],
    skyBase: [0.004, 0.004, 0.008],
    skyGlow: [0.010, 0.007, 0.016],
    floorHaze: [0.016, 0.010, 0.020],
    auroraA: [0.08, 0.56, 0.54],
    auroraB: [0.44, 0.18, 0.72],
    nebulaA: [0.76, 0.20, 0.54],
    nebulaB: [0.72, 0.44, 0.14],
    ribbonColor: [2.75, 2.28, 2.58],
    textColor: '#fdebf3',
    textShadow: '0 1px 2px #000, 0 0 6px #f7bfd6, 0 0 18px #e48bb0',
    sparkColors: [
      [3.8, 2.8, 1.4],
      [3.6, 2.1, 2.9],
      [2.4, 3.6, 4.0],
    ],
  },
  auroraIce: {
    id: 'auroraIce',
    name: '冰蓝极光',
    swatch: 'linear-gradient(135deg, #a8f5ff 0%, #6d9bff 100%)',
    accent: '#9eeeff',
    accentSoft: 'rgba(158, 238, 255, 0.24)',
    palette: [
      [0.72, 1.32, 2.22], // 0: 底层 深海幽蓝
      [0.92, 1.88, 2.55], // 1: 二层 冰川蓝
      [1.05, 2.32, 2.15], // 2: 三层 极光青绿
      [1.55, 2.38, 2.95], // 3: 四层 浅晶蓝
      [2.85, 3.12, 3.45], // 4: 顶层 霜雪银白
    ],
    ageColor: [2.65, 3.55, 3.95],
    starBody: [1.85, 2.95, 3.85],
    starCore: [8.8, 9.6, 10.4],
    skyBase: [0.003, 0.006, 0.011],
    skyGlow: [0.005, 0.013, 0.020],
    floorHaze: [0.008, 0.022, 0.036],
    auroraA: [0.06, 0.64, 0.78],
    auroraB: [0.16, 0.34, 0.82],
    nebulaA: [0.14, 0.48, 0.80],
    nebulaB: [0.10, 0.66, 0.58],
    ribbonColor: [1.85, 2.85, 3.35],
    textColor: '#e4f6ff',
    textShadow: '0 1px 2px #000, 0 0 6px #9ae8ff, 0 0 18px #58a6ff',
    sparkColors: [
      [1.9, 3.4, 4.1],
      [1.6, 3.8, 3.1],
      [3.8, 4.1, 4.4],
    ],
  },
  classicEmerald: {
    id: 'classicEmerald',
    name: '抹茶金辉',
    swatch: 'linear-gradient(135deg, #f8d47b 0%, #37b874 100%)',
    accent: '#f8d47b',
    accentSoft: 'rgba(248, 212, 123, 0.24)',
    palette: [
      [0.62, 1.52, 0.88], // 0: 底层 浓郁抹茶
      [0.95, 1.98, 1.15], // 1: 二层 祖母绿
      [1.75, 2.15, 1.12], // 2: 三层 开心果金绿
      [2.55, 2.02, 1.02], // 3: 四层 暖香槟金
      [3.12, 2.92, 2.42], // 4: 顶层 奶油象牙白
    ],
    ageColor: [3.65, 2.25, 0.92],
    starBody: [3.65, 2.35, 0.72],
    starCore: [9.8, 8.9, 6.5],
    skyBase: [0.004, 0.007, 0.005],
    skyGlow: [0.007, 0.015, 0.008],
    floorHaze: [0.020, 0.024, 0.009],
    auroraA: [0.12, 0.62, 0.36],
    auroraB: [0.62, 0.44, 0.10],
    nebulaA: [0.14, 0.54, 0.30],
    nebulaB: [0.76, 0.48, 0.12],
    ribbonColor: [2.95, 2.48, 1.48],
    textColor: '#fdf2d6',
    textShadow: '0 1px 2px #000, 0 0 6px #f6d37b, 0 0 18px #d78a35',
    sparkColors: [
      [3.9, 2.9, 1.1],
      [1.6, 3.3, 1.9],
      [4.0, 2.0, 1.4],
    ],
  },
  violetNebula: {
    id: 'violetNebula',
    name: '紫罗兰星云',
    swatch: 'linear-gradient(135deg, #c9a0ff 0%, #ff7ec9 100%)',
    accent: '#dbb6ff',
    accentSoft: 'rgba(219, 182, 255, 0.24)',
    palette: [
      [1.32, 0.78, 2.18], // 0: 底层 深空靛紫
      [1.92, 1.18, 2.58], // 1: 二层 梦幻紫罗兰
      [2.35, 1.18, 2.32], // 2: 三层 霓虹洋红
      [2.45, 1.82, 2.95], // 3: 四层 薰衣草紫
      [3.05, 2.75, 3.40], // 4: 顶层 月光淡紫
    ],
    ageColor: [3.45, 1.45, 2.85],
    starBody: [2.85, 2.05, 3.65],
    starCore: [9.4, 8.8, 10.2],
    skyBase: [0.006, 0.004, 0.011],
    skyGlow: [0.013, 0.006, 0.021],
    floorHaze: [0.022, 0.010, 0.032],
    auroraA: [0.58, 0.16, 0.82],
    auroraB: [0.78, 0.18, 0.56],
    nebulaA: [0.52, 0.18, 0.80],
    nebulaB: [0.80, 0.24, 0.60],
    ribbonColor: [2.58, 1.92, 3.15],
    textColor: '#f3e7ff',
    textShadow: '0 1px 2px #000, 0 0 6px #d6a4ff, 0 0 18px #a15eff',
    sparkColors: [
      [3.2, 2.1, 4.2],
      [3.8, 1.9, 3.3],
      [4.1, 3.8, 4.5],
    ],
  },
};

export const THEME_ORDER = ['pinkGold', 'auroraIce', 'classicEmerald', 'violetNebula'];

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: '流畅',
    scaleDesktop: 0.16,
    scaleMobile: 0.12,
    maxDpr: 1.0,
    maxDim: 1280,
    sizeBoost: 1.24,
  },
  medium: {
    id: 'medium',
    label: '标准',
    scaleDesktop: 0.30,
    scaleMobile: 0.20,
    maxDpr: 1.25,
    maxDim: 1600,
    sizeBoost: 1.14,
  },
  high: {
    id: 'high',
    label: '精细',
    scaleDesktop: 0.56,
    scaleMobile: 0.35,
    maxDpr: 1.5,
    maxDim: 1920,
    sizeBoost: 1.04,
  },
};
