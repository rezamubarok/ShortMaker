export function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function invLerp(a: number, b: number, v: number): number {
  if (Math.abs(b - a) < 1e-6) return 0;
  return clamp((v - a) / (b - a), 0, 1);
}

export function easeOutCubic(t: number): number {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInCubic(t: number): number {
  const x = clamp(t);
  return x * x * x;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutQuart(t: number): number {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 4);
}

export function easeOutExpo(t: number): number {
  const x = clamp(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeOutBack(t: number, overshoot = 1.65): number {
  const x = clamp(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

/**
 * Deterministic underdamped spring curve [0 -> ~1.08 -> 1.0].
 * Pure function of normalized progress t (0..1).
 */
export function springPop(t: number, damping = 7.2, freq = 13.5): number {
  const x = clamp(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.exp(-damping * x) * Math.cos(freq * x);
}

/**
 * Computes staggered local progress (0..1) for item `index` inside a scene.
 */
export function stagger(sceneProgress: number, index: number, delay = 0.08, span = 0.28): number {
  return clamp((sceneProgress - index * delay) / Math.max(0.04, span), 0, 1);
}

/**
 * Deterministic seeded PRNG (Mulberry32) — zero Math.random() in render path!
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#ffffff').replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${clamp(alpha)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${clamp(alpha)})`;
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  options: {
    radius?: number;
    fill: string;
    border?: string;
    borderWidth?: number;
    shadowColor?: string;
    shadowBlur?: number;
    shadowOffsetY?: number;
    brutalistOffset?: number;
  }
): void {
  const r = options.radius ?? 24;
  ctx.save();
  if (options.brutalistOffset && options.brutalistOffset > 0) {
    drawRoundedRect(ctx, x + options.brutalistOffset, y + options.brutalistOffset, w, h, r);
    ctx.fillStyle = options.border || '#0A0A0A';
    ctx.fill();
  } else if (options.shadowColor) {
    ctx.shadowColor = options.shadowColor;
    ctx.shadowBlur = options.shadowBlur ?? 28;
    ctx.shadowOffsetY = options.shadowOffsetY ?? 12;
  }

  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = options.fill;
  ctx.fill();
  ctx.restore();

  if (options.border) {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = options.border;
    ctx.lineWidth = options.borderWidth ?? 2;
    ctx.stroke();
    ctx.restore();
  }
}
