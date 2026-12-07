const BURST_SECONDS = 2.25;
const TEXT_SECONDS = 4.0;
const CENTER_BURST_START = 2.36;
const LAUNCH_WINDOW = 0.56;
const GOLD = '#ffd082';
const IVORY = '#fff7e2';

const SHELL_STYLES = ['chrysanthemum', 'willow', 'doubleRing', 'crackle', 'palm'];

const unit = (value) => Math.max(0, Math.min(1, value));
const easeOut = (value) => 1 - (1 - unit(value)) ** 3;
const clean = (value, max) => Array.from((value || '').trim().replace(/\s+/g, ' ')).slice(0, max).join('');

function sparkSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 48;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.10, IVORY);
  glow.addColorStop(0.24, color);
  glow.addColorStop(0.46, color + '38');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 48, 48);
  return sprite;
}

function paintSpark(ctx, sprite, x, y, radius) {
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}

const textFont = (size) => '400 ' + size
  + 'px "Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", Georgia, serif';

function wrapText(text, maxWidth, size, widthOf) {
  if (widthOf(text) <= maxWidth * 1.18) return [text];
  const chars = Array.from(text);
  let lines = [text];
  let best = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const left = chars.slice(0, i).join('').trim();
    const right = chars.slice(i).join('').trim();
    if (!left || !right) continue;
    const penalty = /^[，、。！？；：,.!?;:]/.test(right)
      || (/[a-z0-9]$/i.test(chars[i - 1]) && /^[a-z0-9]/i.test(chars[i]));
    const score = Math.max(widthOf(left), widthOf(right)) + (penalty ? size * 1.35 : 0);
    if (score < best) {
      best = score;
      lines = [left, right];
    }
  }
  return lines;
}

// 先将文字绘制到小画布，再从字形内部采样火星的位置。
function sampleText(mask, ctx, lines, size, width) {
  const lineHeight = size * 1.18;
  const height = lineHeight * lines.length;
  mask.width = Math.ceil(width + 16);
  mask.height = Math.ceil(height + size * 0.36 + 16);
  ctx.font = textFont(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 只加厚用于采样的字形，让较细的笔锋也能留下火星。
  ctx.lineWidth = Math.max(0.65, size * 0.009);
  ctx.lineJoin = 'round';
  lines.forEach((line, i) => {
    const y = mask.height / 2 + (i - (lines.length - 1) / 2) * lineHeight;
    ctx.fillText(line, mask.width / 2, y);
    ctx.strokeText(line, mask.width / 2, y);
  });
  const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
  const points = [];
  const step = Math.max(1, Math.sqrt(mask.width * mask.height / 36000));
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      if (pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 120) {
        points.push([
          x - mask.width / 2 + (Math.random() - 0.5) * step,
          y - mask.height / 2 + (Math.random() - 0.5) * step,
          Math.random(),
        ]);
      }
    }
  }
  return { points, height };
}

function layoutText(sender, message, width, height) {
  const mask = document.createElement('canvas');
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  const widthOf = (text) => ctx.measureText(text).width;
  const preferred = Math.min(width * (width >= 820 ? 0.076 : 0.125), height * 0.132, 118);
  const maxWidth = width * 0.86;
  ctx.font = textFont(preferred);
  const groups = [sender, message].filter(Boolean).map((text) => wrapText(text, maxWidth, preferred, widthOf));
  const widest = Math.max(...groups.flat().map(widthOf));
  const rowCount = groups.reduce((sum, lines) => sum + lines.length, 0);
  const size = Math.min(preferred, preferred * maxWidth / widest, height * 0.65 / (1.18 * rowCount + 0.30));
  ctx.font = textFont(size);
  const widths = groups.map((lines) => Math.max(...lines.map(widthOf)));
  const labels = groups.map((lines, i) => sampleText(mask, ctx, lines, size, widths[i]));
  const gap = labels.length > 1 ? size * 0.30 : 0;
  const totalHeight = rowCount * size * 1.18 + gap;
  const centerY = height * 0.49;
  let top = centerY - totalHeight / 2;
  for (const label of labels) {
    label.y = top + label.height / 2;
    top += label.height + gap;
  }
  return labels;
}

function makeBurst(x, y, start, color, sprite, scale, outer = 104, { style = 'chrysanthemum', coreSprite = sprite } = {}) {
  const isPalm = style === 'palm';
  const effectiveOuter = isPalm ? Math.round(outer * 0.55) : outer;
  const inner = style === 'doubleRing' ? Math.round(effectiveOuter * 0.66) : Math.round(effectiveOuter * 0.52);
  const total = effectiveOuter + inner;
  const sparks = Array.from({ length: total }, (_, i) => {
    const core = i >= effectiveOuter;
    const count = core ? inner : effectiveOuter;
    const localIdx = core ? i - effectiveOuter : i;
    const seed = Math.random();
    const angle = (localIdx + (isPalm ? 0.35 : 0.9) * seed) * (2 * Math.PI / count);

    // 3D spherical projection latitude: equatorial band keeps full radius, polar band adds depth
    const u = ((localIdx * 0.61803398875) % 1) * 2 - 1;
    const zWeight = style === 'doubleRing' ? 0.32 : 0.68;
    const z = u * zWeight;
    const planar = Math.sqrt(Math.max(0.18, 1 - z * z));

    let speed;
    if (style === 'doubleRing') {
      speed = core ? 0.44 + seed * 0.08 : 0.86 + seed * 0.14;
    } else if (style === 'willow' || style === 'brocade') {
      speed = core ? 0.30 + seed * 0.34 : 0.72 + seed * 0.36;
    } else if (style === 'palm') {
      speed = core ? 0.35 + seed * 0.30 : 0.84 + seed * 0.28;
    } else {
      speed = core ? 0.27 + seed * 0.44 : 0.78 + seed * 0.34;
    }

    const lifeBase = style === 'willow' || style === 'brocade' ? 1.25 : 0.92;
    const crackleAt = (style === 'crackle' || style === 'brocade') && seed > 0.42
      ? 0.52 + ((localIdx % 11) / 11) * 0.62
      : 0;

    return {
      vx: Math.cos(angle) * speed * planar,
      vy: Math.sin(angle) * speed * (planar * 0.94 + Math.abs(z) * 0.08) - z * 0.12,
      z,
      life: lifeBase + seed * (BURST_SECONDS - lifeBase),
      size: isPalm
        ? (core ? 3.0 + seed * 2.0 : 5.0 + seed * 3.2)
        : (core ? 2.4 + seed * 2.4 : 3.8 + seed * 3.4),
      seed,
      core,
      crackleAt,
    };
  });
  return {
    x,
    y,
    start,
    color,
    sprite,
    coreSprite,
    scale,
    style,
    sparks,
    launchSounded: false,
    burstSounded: false,
  };
}

function makeSideBursts(palette, compact) {
  const sides = ['left', 'left', 'right', 'left', 'right', 'right', 'right', 'left', 'right', 'left'];
  return sides.slice(0, compact ? 8 : sides.length).map((direction, index) => {
    const offset = (index * 29 % 53) / 53;
    const tier = (index * 19 % 47) / 47;
    const side = compact ? 0.24 + 0.10 * offset : 0.18 + 0.16 * offset;
    const x = direction === 'left' ? side : 1 - side;
    const y = 0.19 + 0.37 * tier;
    const start = 0.48 + 0.5 * index;
    const [color, sprite] = palette[(index * 3 + Math.floor(index / 4)) % palette.length];
    const [, coreSprite] = palette[(index * 3 + 1) % palette.length];
    const style = SHELL_STYLES[index % SHELL_STYLES.length];
    const radius = (compact ? 0.72 : 0.86) + 0.31 * tier;
    return makeBurst(x, y, start, color, sprite, radius, compact ? 48 : 72, { style, coreSprite });
  });
}

const burstRadius = (burst, width, height) => Math.min(width * 0.46, height * 0.34, 325) * burst.scale;
const burstTravel = (radius, age, drag = 3.1) => (1 - Math.exp(-Math.max(0, age) * drag)) * radius;

function drawLaunch(ctx, age, x, y, height, color, sprite) {
  const travel = easeOut(1 + age / LAUNCH_WINDOW);
  const rise = Math.min(height * 0.38, 285);
  const headX = x - 11 * (1 - travel) + Math.sin(travel * 9) * 3.5 * (1 - travel);
  const headY = y + (1 - travel) * rise;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.85 * travel;
  ctx.beginPath();
  ctx.moveTo(headX, headY);
  ctx.lineTo(x - 16 * (1 - travel), headY + 26 * travel);
  ctx.stroke();
  for (let i = 5; i >= 0; i--) {
    ctx.globalAlpha = (1 - i * 0.16) * travel;
    const jitter = (i % 2 ? 1.5 : -1.5) * i * 0.35;
    paintSpark(ctx, sprite, headX + jitter - i * 0.5, headY + i * 5.2, 6.5 - i * 0.75);
  }
}

function drawBurst(ctx, burst, time, width, height, radius = burstRadius(burst, width, height), ivorySprite = burst.sprite) {
  const age = time - burst.start;
  if (age < -LAUNCH_WINDOW || age >= BURST_SECONDS) return;
  const x = burst.x * width;
  const y = burst.y * height;
  ctx.strokeStyle = burst.color;
  ctx.lineWidth = 1.35;
  if (age < 0) {
    drawLaunch(ctx, age, x, y, height, burst.color, burst.sprite);
    return;
  }

  const isWillow = burst.style === 'willow' || burst.style === 'brocade';
  const drag = isWillow ? 2.45 : burst.style === 'palm' ? 2.7 : 3.15;
  const gravity = isWillow ? 68 : burst.style === 'palm' ? 52 : 44;
  const tailLag = isWillow ? 0.22 : burst.style === 'palm' ? 0.18 : 0.13;

  // Atmospheric night-sky flash illumination around explosion center
  const skyFlash = Math.exp(-age * 5.2);
  if (skyFlash > 0.03) {
    const glowR = radius * 0.95;
    const skyGlow = ctx.createRadialGradient(x, y, 0, x, y, glowR);
    skyGlow.addColorStop(0, burst.color);
    skyGlow.addColorStop(0.35, burst.color + '44');
    skyGlow.addColorStop(1, burst.color + '00');
    ctx.globalAlpha = skyFlash * 0.24;
    ctx.fillStyle = skyGlow;
    ctx.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
  }

  // Initial hot center flash (ONLY paintSpark call allowed to have radius >= 20 / diameter >= 40)
  const bloom = 1 - unit(age / 0.21);
  if (bloom > 0) {
    ctx.globalAlpha = bloom * 0.92;
    paintSpark(ctx, burst.sprite, x, y, 20 + 42 * (1 - bloom));
  }

  const travel = burstTravel(radius, age, drag);
  const t1 = burstTravel(radius, age - tailLag * 0.33, drag);
  const t2 = burstTravel(radius, age - tailLag * 0.66, drag);
  const t3 = burstTravel(radius, age - tailLag, drag);

  const fall = age * age * gravity;
  const fall1 = Math.max(0, age - tailLag * 0.33) ** 2 * gravity;
  const fall2 = Math.max(0, age - tailLag * 0.66) ** 2 * gravity;
  const fall3 = Math.max(0, age - tailLag) ** 2 * gravity;
  const hotMix = Math.exp(-age * 5.5);

  ctx.strokeStyle = burst.color;
  ctx.lineWidth = burst.style === 'palm' ? 2.0 : isWillow ? 1.55 : 1.35;

  for (const spark of burst.sparks) {
    if (age >= spark.life) continue;
    const px = x + spark.vx * travel;
    const py = y + spark.vy * travel + fall;
    const fade = unit((spark.life - age) / 0.56);
    const shimmer = isWillow
      ? 0.62 + 0.38 * Math.cos(spark.seed * 48 + age * 28)
      : 0.74 + 0.26 * Math.cos(spark.seed * 32 + age * 24);
    const brightness = fade * shimmer;

    ctx.globalAlpha = brightness * (isWillow ? 0.65 : 0.54);
    ctx.beginPath();
    ctx.moveTo(x + spark.vx * t3, y + spark.vy * t3 + fall3);
    ctx.lineTo(x + spark.vx * t2, y + spark.vy * t2 + fall2);
    ctx.lineTo(x + spark.vx * t1, y + spark.vy * t1 + fall1);
    ctx.lineTo(px, py);
    ctx.stroke();

    const activeSprite = spark.core && burst.style === 'doubleRing'
      ? burst.coreSprite
      : hotMix > 0.45 && spark.seed > 0.35
        ? ivorySprite
        : burst.sprite;
    ctx.globalAlpha = brightness;
    paintSpark(ctx, activeSprite, px, py, Math.min(13, spark.size));

    if (spark.core && spark.seed > 0.62 && age > 0.27) {
      ctx.globalAlpha = brightness * 0.68;
      paintSpark(ctx, burst.sprite, px + spark.vx * 8, py + 9 + age * 10, 2.8);
    }

    // Delayed secondary crackle micro-flashes for crackle & brocade shells
    if (spark.crackleAt > 0 && age >= spark.crackleAt && age <= spark.crackleAt + 0.22) {
      const cAge = (age - spark.crackleAt) / 0.22;
      const cAlpha = (1 - cAge) * fade;
      if (cAlpha > 0.05) {
        const spread = 4 + cAge * 11;
        const a1 = spark.seed * Math.PI * 2;
        ctx.globalAlpha = cAlpha * 0.9;
        paintSpark(ctx, ivorySprite, px + Math.cos(a1) * spread, py + Math.sin(a1) * spread, 4.2 * (1 - cAge * 0.5));
        paintSpark(ctx, ivorySprite, px - Math.cos(a1) * spread * 0.8, py + Math.sin(a1 + 1.9) * spread * 0.8, 3.4 * (1 - cAge * 0.5));
      }
    }
  }
}

function drawBlessing(ctx, labels, width, age, alpha, reduced, theme, sprite) {
  const release = reduced ? 0 : unit((age - TEXT_SECONDS + 1.05) / 1.05);
  const flash = reduced ? 0 : Math.exp(-age * 5);
  const expansion = 1 - 0.16 * flash;
  const centerY = (labels[0].y - labels[0].height / 2
    + labels.at(-1).y + labels.at(-1).height / 2) / 2;
  ctx.fillStyle = theme.textColor;
  for (const label of labels) {
    for (const [x, y, seed] of label.points) {
      const angle = seed * Math.PI * 2;
      const px = width / 2 + x * expansion + Math.cos(angle) * release * 38;
      const py = centerY + (label.y + y - centerY) * expansion + (16 + Math.sin(angle) * 31) * release;
      const size = 0.90 + seed * 0.80;
      const twinkle = reduced ? 0.94 : 0.72 + 0.27 * Math.cos(age * 5 + seed * 31);
      ctx.globalAlpha = Math.min(1, alpha * twinkle * (1 + 0.26 * flash));
      ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size);
      if (seed > 0.93) paintSpark(ctx, sprite, px, py, 3.8 + flash * 2);
    }
  }
}

export class BlessingFinale {
  constructor(canvas, getTheme, onSound = () => {}) {
    this.canvas = canvas;
    this.getTheme = getTheme;
    this.onSound = typeof onSound === 'function' ? onSound : () => {};
    this.frame = 0;
  }

  cancel() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.canvas.hidden = true;
  }

  _syncBurstAudio(burst, elapsed, big = false) {
    const age = elapsed - burst.start;
    if (age < -LAUNCH_WINDOW || age >= BURST_SECONDS) return;
    const pan = Math.max(-0.75, Math.min(0.75, (burst.x - 0.5) * 1.5));
    if (!burst.launchSounded) {
      burst.launchSounded = true;
      this.onSound('launch', { pan, big });
    }
    if (!burst.burstSounded && age >= 0) {
      burst.burstSounded = true;
      this.onSound('burst', { pan, big });
    }
  }

  play(blessing, complete, { standalone = false } = {}) {
    this.cancel();
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      complete();
      return;
    }
    const sender = clean(blessing.sender, 16);
    const ageText = String(blessing.age ?? '').replace(/\D+/g, '').slice(0, 3);
    const message = clean(blessing.fireworkText, 24) || (ageText ? `${ageText}岁生日快乐` : '生日快乐');
    this.canvas.setAttribute('aria-label', [sender, message].filter(Boolean).join(' · '));
    this.canvas.hidden = false;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const ivorySprite = sparkSprite(IVORY);
    const amber = sparkSprite('#ffb54b');
    const rose = sparkSprite('#ff826f');
    const blue = sparkSprite('#a2bbff');
    const pearl = sparkSprite('#e9a9ff');
    const bursts = reduced ? [] : standalone ? makeSideBursts(
      [['#ffc877', amber], ['#ffad92', rose], ['#b9caff', blue], ['#f2bdff', pearl]],
      (this.canvas.clientWidth || window.innerWidth) <= 820
    ) : [
      makeBurst(0.17, 0.25, 0.54, '#ffc877', amber, 1.03, 92, { style: 'chrysanthemum', coreSprite: rose }),
      makeBurst(0.80, 0.21, 0.72, '#b9caff', blue, 0.94, 88, { style: 'willow', coreSprite: amber }),
      makeBurst(0.31, 0.40, 0.94, '#ffad92', rose, 0.85, 84, { style: 'doubleRing', coreSprite: blue }),
      makeBurst(0.71, 0.43, 1.14, GOLD, amber, 1.06, 94, { style: 'crackle', coreSprite: ivorySprite }),
      makeBurst(0.105, 0.51, 1.47, '#b9caff', blue, 0.69, 76, { style: 'palm', coreSprite: amber }),
      makeBurst(0.89, 0.55, 1.67, '#f2bdff', pearl, 0.81, 84, { style: 'willow', coreSprite: rose }),
    ];
    const centerBurst = reduced ? null : makeBurst(
      0.5, 0.49, standalone ? bursts.at(-1).start + 0.95 : CENTER_BURST_START, GOLD, amber, 1, 260,
      { style: 'brocade', coreSprite: ivorySprite }
    );
    const textStart = centerBurst ? centerBurst.start + 0.30 : 0;
    let width = 0;
    let height = 0;
    let labels, previous, theme, letterSpark;
    let elapsed = 0;
    let textChimed = false;
    const render = (now) => {
      if (previous !== undefined) elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      if (elapsed >= textStart + TEXT_SECONDS) {
        this.cancel();
        complete();
        return;
      }
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        labels = layoutText(sender, message, w, h);
      }
      const selected = this.getTheme();
      if (selected !== theme) {
        theme = selected;
        letterSpark = sparkSprite(theme.accent);
        if (centerBurst) {
          centerBurst.color = theme.accent;
          centerBurst.sprite = letterSpark;
        }
      }
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      const age = elapsed - textStart;
      ctx.globalCompositeOperation = reduced ? 'source-over' : 'lighter';
      if (centerBurst) {
        for (const burst of bursts) {
          this._syncBurstAudio(burst, elapsed, false);
          drawBurst(ctx, burst, elapsed, width, height, undefined, ivorySprite);
        }
        const radius = Math.min(width * 0.47, height * 0.59, 460);
        this._syncBurstAudio(centerBurst, elapsed, true);
        drawBurst(ctx, centerBurst, elapsed, width, height, radius, ivorySprite);
      }
      if (age >= 0) {
        if (!textChimed) {
          textChimed = true;
          this.onSound('chime');
        }
        const ignition = reduced ? 1 : 0.48 + 0.52 * unit(age / 0.22);
        const alpha = ignition * unit((TEXT_SECONDS - age) / 1.05);
        drawBlessing(ctx, labels, width, age, alpha, reduced, theme, letterSpark);
      }
      this.frame = requestAnimationFrame(render);
    };
    this.frame = requestAnimationFrame(render);
  }
}
