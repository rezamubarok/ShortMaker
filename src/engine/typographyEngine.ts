import type { ArtDirectionSpec } from '../types/motion';
import { clamp, drawRoundedRect, easeOutCubic, hexToRgba, lerp, springPop } from './mathAndSpring';

const MAX_LOADED_WEIGHT: Record<string, number> = {
  'Outfit': 900,
  'Playfair Display': 900,
  'Bricolage Grotesque': 800,
  'Plus Jakarta Sans': 800,
  'JetBrains Mono': 800,
  'Space Grotesk': 700,
  'Oswald': 700,
  'Caveat': 700,
};

/**
 * Clamps requested font weight to the exact weights actually loaded by Google Fonts,
 * preventing browser faux-bold synthesis that makes canvas typography look squashed ("gepeng").
 */
export function fontSpec(weight: number, sizePx: number, family: string): string {
  const maxW = MAX_LOADED_WEIGHT[family] ?? 800;
  const safeW = Math.max(500, Math.min(maxW, Math.round(weight / 100) * 100));
  return `${safeW} ${Math.round(sizePx)}px "${family}", "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(truncateWithEllipsis(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateWithEllipsis(ctx, current, maxWidth));
  return lines;
}

export function truncateWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 3 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s.trim()}…`;
}

/**
 * Binary-search auto-fitting font size so text NEVER overflows or gets squashed.
 */
export function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  maxWidth: number,
  maxSize: number,
  minSize = 24
): number {
  let lo = minSize;
  let hi = maxSize;
  let best = minSize;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    ctx.font = fontSpec(weight, mid, family);
    if (ctx.measureText(text).width <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/**
 * Draws the cinematic scene header (subtle kicker pill + proportional kinetic display title)
 * with directional motion-blur entrance and crisp contrast.
 */
export function drawSceneHeader(
  ctx: CanvasRenderingContext2D,
  art: ArtDirectionSpec,
  headline: string,
  sublabel: string | undefined,
  highlightWord: string | undefined,
  progress: number,
  centerX: number,
  topY: number,
  maxWidth: number
): number {
  const p = clamp(progress / 0.22, 0, 1);
  const eased = easeOutCubic(p);
  const entryOffsetY = lerp(28, 0, eased);
  const blurTrail = (1 - eased) * 14;

  let cursorY = topY;

  if (sublabel && sublabel.trim().length > 0) {
    const tagP = springPop(clamp(progress / 0.16, 0, 1));
    ctx.save();
    ctx.font = fontSpec(700, 24, art.fonts.mono);
    const labelText = sublabel.toUpperCase();
    const tw = Math.min(maxWidth - 60, ctx.measureText(labelText).width + 44);
    const th = 42;
    ctx.translate(centerX, cursorY + th / 2);
    ctx.scale(0.88 + 0.12 * tagP, 0.88 + 0.12 * tagP);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    drawRoundedRect(ctx, -tw / 2, -th / 2, tw, th, 999);
    ctx.fillStyle = hexToRgba(art.palette.primary, art.isDarkTheme ? 0.18 : 0.13);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(art.palette.primary, 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Small glowing live dot inside pill
    ctx.fillStyle = art.palette.accent;
    ctx.beginPath();
    ctx.arc(-tw / 2 + 18, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = art.isDarkTheme ? art.palette.primary : art.palette.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, labelText, tw - 36), 5, 1);
    ctx.restore();

    cursorY += th + 16;
  }

  ctx.save();
  const baseSize = fitFontSize(ctx, headline, art.fonts.display, 800, maxWidth * 1.6, 66, 40);
  ctx.font = fontSpec(800, baseSize, art.fonts.display);
  const lines = wrapTextLines(ctx, headline, maxWidth, 2);
  const lineHeight = baseSize * 1.18;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const highlightLower = highlightWord?.toLowerCase().trim();

  lines.forEach((line, li) => {
    const y = cursorY + li * lineHeight + entryOffsetY;

    if (blurTrail > 1.5) {
      ctx.save();
      ctx.globalAlpha = 0.2 * eased;
      ctx.fillStyle = art.palette.primary;
      ctx.fillText(line, centerX, y + blurTrail);
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = clamp(eased * 1.25, 0, 1);
    if (art.isDarkTheme) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
    }

    if (highlightLower && line.toLowerCase().includes(highlightLower)) {
      const words = line.split(' ');
      const spaceW = ctx.measureText(' ').width;
      const totalW =
        words.reduce((acc, w) => acc + ctx.measureText(w).width, 0) +
        spaceW * Math.max(0, words.length - 1);
      let wx = centerX - totalW / 2;
      ctx.textAlign = 'left';

      words.forEach((w) => {
        const ww = ctx.measureText(w).width;
        const isMatch =
          w.toLowerCase().replace(/[^a-z0-9]/gi, '') ===
          highlightLower.replace(/[^a-z0-9]/gi, '');
        if (isMatch) {
          const sweep = easeOutCubic(clamp((progress - 0.1) / 0.22, 0, 1));
          ctx.save();
          ctx.shadowBlur = 0;
          drawRoundedRect(ctx, wx - 6, y + baseSize * 1.06, (ww + 12) * sweep, 7, 4);
          ctx.fillStyle = art.palette.accent;
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = art.isDarkTheme ? art.palette.accent : art.palette.primary;
        } else {
          ctx.fillStyle = art.palette.textPrimary;
        }
        ctx.fillText(w, wx, y);
        wx += ww + spaceW;
      });
    } else {
      ctx.fillStyle = art.palette.textPrimary;
      ctx.fillText(line, centerX, y);
    }

    ctx.restore();
  });

  ctx.restore();
  return cursorY + lines.length * lineHeight + 22;
}

export function formatAnimatedNumber(value: number, prefix = '', suffix = '', targetIsInt?: boolean): string {
  const abs = Math.abs(value);
  let formatted: string;
  if (targetIsInt) {
    formatted = Math.round(value).toLocaleString('en-US');
  } else if (abs >= 1000 && Number.isInteger(Math.round(value))) {
    formatted = Math.round(value).toLocaleString('en-US');
  } else if (Math.abs(value - Math.round(value)) > 0.05) {
    formatted = value.toFixed(1);
  } else {
    formatted = String(Math.round(value));
  }
  return `${prefix}${formatted}${suffix}`;
}

/**
 * Draws text guaranteed NEVER to overflow or get clipped by its containing box:
 * automatically searches down from maxFontSize to minFontSize and wraps cleanly
 * across up to `maxLines` lines centered vertically within the available box!
 */
export function drawAutoFitBoxText(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  centerY: number,
  maxWidth: number,
  maxHeight: number,
  options: {
    family: string;
    weight?: number;
    maxFontSize: number;
    minFontSize?: number;
    maxLines?: number;
    align?: CanvasTextAlign;
    color: string;
    lineHeightRatio?: number;
  }
): void {
  const clean = String(text || '').trim();
  if (!clean || maxWidth <= 10 || maxHeight <= 10) return;

  const weight = options.weight ?? 700;
  const minSz = options.minFontSize ?? 18;
  const maxLines = options.maxLines ?? 2;
  const lhRatio = options.lineHeightRatio ?? 1.2;

  let chosenSize = minSz;
  let chosenLines: string[] = [clean];

  for (let sz = Math.round(options.maxFontSize); sz >= minSz; sz -= 2) {
    ctx.font = fontSpec(weight, sz, options.family);
    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let cur = words[0];
    let fitsAllWords = ctx.measureText(cur).width <= maxWidth;

    for (let i = 1; i < words.length; i++) {
      const test = `${cur} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        cur = test;
      } else {
        lines.push(cur);
        cur = words[i];
        if (ctx.measureText(cur).width > maxWidth) fitsAllWords = false;
      }
    }
    lines.push(cur);

    const totalH = lines.length * sz * lhRatio;
    if (fitsAllWords && lines.length <= maxLines && totalH <= maxHeight) {
      chosenSize = sz;
      chosenLines = lines;
      break;
    }

    if (sz === minSz) {
      chosenSize = minSz;
      chosenLines = wrapTextLines(ctx, clean, maxWidth, maxLines);
    }
  }

  ctx.save();
  ctx.font = fontSpec(weight, chosenSize, options.family);
  ctx.fillStyle = options.color;
  ctx.textAlign = options.align ?? 'center';
  ctx.textBaseline = 'middle';

  const lineH = chosenSize * lhRatio;
  const startY = centerY - ((chosenLines.length - 1) * lineH) / 2;
  chosenLines.forEach((ln, idx) => {
    ctx.fillText(ln, anchorX, startY + idx * lineH);
  });
  ctx.restore();
}
