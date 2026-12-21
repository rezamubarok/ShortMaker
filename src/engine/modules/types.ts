import type { ArtDirectionSpec, AssetCache, SceneSpec } from '../../types/motion';
import { hexToRgba } from '../mathAndSpring';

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
    fill: art.palette.surface,
    border: accentBorder || art.palette.surfaceBorder,
    borderWidth: isBrutalist ? 3.5 : 2,
    shadowColor: art.isDarkTheme ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)',
    shadowBlur: isBrutalist ? 0 : 28,
    shadowOffsetY: isBrutalist ? 0 : 12,
    brutalistOffset: isBrutalist ? 8 : 0,
  };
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
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, hexToRgba(color, 0.5));
  g.addColorStop(1, hexToRgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
