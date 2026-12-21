import type { ArtDirectionSpec, AssetCache, SceneSpec } from '../../types/motion';
import { drawRoundedRect, hexToRgba } from '../mathAndSpring';

export interface ModuleRenderContext {
  ctx: CanvasRenderingContext2D;
  scene: SceneSpec;
  art: ArtDirectionSpec;
  progress: number;
  timeSec: number;
  box: { x: number; y: number; w: number; h: number };
  assets: AssetCache;
}

export type ModuleRendererFn = (m: ModuleRenderContext) => void;

export function getSurfaceCardOpts(art: ArtDirectionSpec, accentBorder?: string) {
  const isBrutalist = art.styleFamily === 'brutalist_mono' || art.styleFamily === 'editorial_paper';
  return {
    radius: art.styleFamily === 'brutalist_mono' ? 8 : 26,
    fill: art.isDarkTheme ? hexToRgba(art.palette.surface, 0.84) : art.palette.surface,
    border: accentBorder || hexToRgba(art.palette.surfaceBorder, art.isDarkTheme ? 0.65 : 0.9),
    borderWidth: isBrutalist ? 3.5 : 2,
    shadowColor: art.isDarkTheme ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.13)',
    shadowBlur: isBrutalist ? 0 : 32,
    shadowOffsetY: isBrutalist ? 0 : 14,
    brutalistOffset: isBrutalist ? 8 : 0,
  };
}

/**
 * Draws a sleek translucent glass/studio panel with subtle top specular rim highlight
 * (for floating UI elements — much lighter & richer than opaque dashboard boxes).
 */
export function drawGlassPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  art: ArtDirectionSpec,
  options?: { radius?: number; accent?: string; alpha?: number }
): void {
  const r = options?.radius ?? 24;
  const alpha = options?.alpha ?? (art.isDarkTheme ? 0.62 : 0.92);

  ctx.save();
  ctx.shadowColor = art.isDarkTheme ? 'rgba(0,0,0,0.5)' : 'rgba(15,23,42,0.12)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 14;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = hexToRgba(art.palette.surface, alpha);
  ctx.fill();
  ctx.restore();

  // Crisp subtle outer stroke
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = options?.accent
    ? hexToRgba(options.accent, 0.72)
    : hexToRgba(art.isDarkTheme ? '#FFFFFF' : art.palette.surfaceBorder, art.isDarkTheme ? 0.14 : 0.55);
  ctx.lineWidth = options?.accent ? 3 : 2;
  ctx.stroke();

  // Top glossy specular rim highlight
  if (art.isDarkTheme) {
    const rimGrad = ctx.createLinearGradient(x, y, x + w, y);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rimGrad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y + 1);
    ctx.lineTo(x + w - r, y + 1);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStageAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha = 0.24
): void {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, hexToRgba(color, alpha));
  g.addColorStop(0.55, hexToRgba(color, alpha * 0.35));
  g.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function pickSeriesColor(art: ArtDirectionSpec, index: number): string {
  const list = [
    art.palette.primary,
    art.palette.secondary,
    art.palette.accent,
    art.palette.success,
    art.palette.danger,
  ];
  return list[index % list.length];
}

export function safeArray<T>(val: unknown, fallback: T[]): T[] {
  return Array.isArray(val) && val.length > 0 ? (val as T[]) : fallback;
}

export function drawAccentGlowDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
  g.addColorStop(0, hexToRgba(color, 0.58));
  g.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
