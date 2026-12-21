import type { ArtDirectionSpec, CustomSvgSpec } from '../types/motion';
import { clamp, easeOutCubic, hexToRgba, springPop } from './mathAndSpring';

function resolveSemanticColor(token: string | undefined, art: ArtDirectionSpec): string | null {
  if (!token || token === 'none') return null;
  const low = token.toLowerCase().trim();
  if (low === 'primary') return art.palette.primary;
  if (low === 'secondary') return art.palette.secondary;
  if (low === 'accent') return art.palette.accent;
  if (low === 'danger') return art.palette.danger;
  if (low === 'success') return art.palette.success;
  if (low === 'text') return art.palette.textPrimary;
  if (low === 'muted') return art.palette.textMuted;
  if (low === 'surface') return art.palette.surface;
  if (/^#[0-9a-f]{3,8}$/i.test(low) || low.startsWith('rgb')) return token;
  return art.palette.primary;
}

/**
 * Renders AI-authored structured CustomSvgSpec directly on Canvas 2D with animated
 * stroke-draw reveals & spring scale-pops. Completely deterministic & safe (no DOM/SVG security risks).
 */
export function renderCustomSvgSpec(
  ctx: CanvasRenderingContext2D,
  spec: CustomSvgSpec,
  art: ArtDirectionSpec,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  progress: number
): void {
  const vw = Math.max(10, spec.viewBoxWidth || 400);
  const vh = Math.max(10, spec.viewBoxHeight || 400);
  const scale = Math.min(boxW / vw, boxH / vh);
  const ox = boxX + (boxW - vw * scale) / 2;
  const oy = boxY + (boxH - vh * scale) / 2;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  const primitives = Array.isArray(spec.primitives) ? spec.primitives : [];

  primitives.forEach((prim, idx) => {
    const order = typeof prim.drawOrder === 'number' ? clamp(prim.drawOrder, 0, 0.8) : (idx / Math.max(1, primitives.length)) * 0.65;
    const localP = clamp((progress - order * 0.55) / 0.35, 0, 1);
    if (localP <= 0.001) return;

    const pop = springPop(localP);
    const fill = resolveSemanticColor(prim.fill, art);
    const stroke = resolveSemanticColor(prim.stroke, art);
    const lw = Math.max(1.5, Number(prim.strokeWidth) || 4);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = clamp(easeOutCubic(localP) * 1.1, 0, 1);

    if (prim.kind === 'circle') {
      const cx = Number(prim.cx) || vw / 2;
      const cy = Number(prim.cy) || vh / 2;
      const r = Math.max(2, (Number(prim.r) || 40) * pop);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    } else if (prim.kind === 'ellipse') {
      const cx = Number(prim.cx) || vw / 2;
      const cy = Number(prim.cy) || vh / 2;
      const rx = Math.max(2, (Number(prim.rx) || 45) * pop);
      const ry = Math.max(2, (Number(prim.ry) || 30) * pop);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    } else if (prim.kind === 'rect') {
      const x = Number(prim.x) || 60;
      const y = Number(prim.y) || 60;
      const w = Number(prim.width) || 120;
      const h = Number(prim.height) || 80;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(pop, pop);
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    } else if (prim.kind === 'line') {
      const x1 = Number(prim.x1) || 40;
      const y1 = Number(prim.y1) || 40;
      const x2 = Number(prim.x2) || 360;
      const y2 = Number(prim.y2) || 360;
      const drawT = easeOutCubic(localP);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (x2 - x1) * drawT, y1 + (y2 - y1) * drawT);
      ctx.strokeStyle = stroke || fill || art.palette.primary;
      ctx.lineWidth = lw;
      ctx.stroke();
    } else if (prim.kind === 'polygon' && Array.isArray(prim.points) && prim.points.length >= 3) {
      let cx = 0;
      let cy = 0;
      prim.points.forEach(([px, py]) => {
        cx += px;
        cy += py;
      });
      cx /= prim.points.length;
      cy /= prim.points.length;

      ctx.translate(cx, cy);
      ctx.scale(pop, pop);
      ctx.beginPath();
      prim.points.forEach(([px, py], pi) => {
        if (pi === 0) ctx.moveTo(px - cx, py - cy);
        else ctx.lineTo(px - cx, py - cy);
      });
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    } else if (prim.kind === 'path' && prim.d && typeof Path2D !== 'undefined') {
      try {
        const path = new Path2D(prim.d);
        if (fill) {
          ctx.save();
          ctx.globalAlpha *= clamp((localP - 0.25) / 0.75, 0, 1);
          ctx.fillStyle = fill;
          ctx.fill(path);
          ctx.restore();
        }
        if (stroke) {
          // Animated dash draw effect
          const dashLen = 1200;
          ctx.setLineDash([dashLen]);
          ctx.lineDashOffset = dashLen * (1 - easeOutCubic(localP));
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.stroke(path);
        }
      } catch {
        // Skip malformed AI path gracefully
      }
    }

    ctx.restore();
  });

  ctx.restore();
}

export type VectorIconKind =
  | 'brain'
  | 'chip'
  | 'heart'
  | 'globe'
  | 'shield'
  | 'rocket'
  | 'clock'
  | 'money'
  | 'bulb'
  | 'bolt'
  | 'phone'
  | 'chart';

/**
 * Built-in crisp procedural vector icon set used across anatomy, character props, and diagrams.
 */
export function drawVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: VectorIconKind | string,
  cx: number,
  cy: number,
  radius: number,
  art: ArtDirectionSpec,
  progress = 1
): void {
  const s = springPop(clamp(progress, 0, 1));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer aura ring
  ctx.fillStyle = hexToRgba(art.palette.primary, 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2);
  ctx.fill();

  const k = String(kind || 'bulb').toLowerCase();

  if (k === 'brain') {
    // Stylized two-hemisphere geometric brain
    ctx.fillStyle = art.palette.primary;
    ctx.beginPath();
    ctx.arc(-radius * 0.26, -radius * 0.1, radius * 0.44, 0, Math.PI * 2);
    ctx.arc(radius * 0.26, -radius * 0.1, radius * 0.44, 0, Math.PI * 2);
    ctx.arc(-radius * 0.18, radius * 0.24, radius * 0.34, 0, Math.PI * 2);
    ctx.arc(radius * 0.18, radius * 0.24, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = art.palette.bgBase;
    ctx.lineWidth = radius * 0.08;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.52);
    ctx.lineTo(0, radius * 0.54);
    ctx.moveTo(-radius * 0.35, -radius * 0.06);
    ctx.quadraticCurveTo(-radius * 0.12, -radius * 0.22, -radius * 0.06, 0);
    ctx.moveTo(radius * 0.35, 0.04 * radius);
    ctx.quadraticCurveTo(radius * 0.14, radius * 0.2, radius * 0.06, 0.04 * radius);
    ctx.stroke();
  } else if (k === 'chip') {
    const r = radius * 0.56;
    ctx.strokeStyle = art.palette.secondary;
    ctx.lineWidth = radius * 0.08;
    for (let i = -1; i <= 1; i++) {
      const off = i * r * 0.52;
      ctx.beginPath();
      ctx.moveTo(off, -r);
      ctx.lineTo(off, -r * 1.45);
      ctx.moveTo(off, r);
      ctx.lineTo(off, r * 1.45);
      ctx.moveTo(-r, off);
      ctx.lineTo(-r * 1.45, off);
      ctx.moveTo(r, off);
      ctx.lineTo(r * 1.45, off);
      ctx.stroke();
    }
    ctx.fillStyle = art.palette.surface;
    ctx.strokeStyle = art.palette.primary;
    ctx.lineWidth = radius * 0.09;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.fillStyle = art.palette.accent;
    ctx.fillRect(-r * 0.42, -r * 0.42, r * 0.84, r * 0.84);
  } else if (k === 'rocket') {
    ctx.rotate(-0.35);
    ctx.fillStyle = art.palette.accent;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.18, radius * 0.48);
    ctx.lineTo(0, radius * (0.9 + 0.15 * Math.sin(progress * 24)));
    ctx.lineTo(radius * 0.18, radius * 0.48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = art.palette.primary;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.78);
    ctx.quadraticCurveTo(radius * 0.45, -radius * 0.2, radius * 0.3, radius * 0.48);
    ctx.lineTo(-radius * 0.3, radius * 0.48);
    ctx.quadraticCurveTo(-radius * 0.45, -radius * 0.2, 0, -radius * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = art.palette.surface;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.12, radius * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (k === 'clock') {
    ctx.fillStyle = art.palette.surface;
    ctx.strokeStyle = art.palette.primary;
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const angle = progress * Math.PI * 2.5;
    ctx.strokeStyle = art.palette.accent;
    ctx.lineWidth = radius * 0.09;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle - Math.PI / 2) * radius * 0.46, Math.sin(angle - Math.PI / 2) * radius * 0.46);
    ctx.moveTo(0, 0);
    ctx.lineTo(radius * 0.28, 0);
    ctx.stroke();
  } else if (k === 'money') {
    ctx.fillStyle = art.palette.success;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = art.palette.accent;
    ctx.lineWidth = radius * 0.08;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(radius * 0.9)}px "${art.fonts.display}", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 4);
  } else if (k === 'shield') {
    ctx.fillStyle = art.palette.secondary;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.78);
    ctx.lineTo(radius * 0.65, -radius * 0.45);
    ctx.lineTo(radius * 0.55, radius * 0.25);
    ctx.quadraticCurveTo(0, radius * 0.85, 0, radius * 0.85);
    ctx.quadraticCurveTo(0, radius * 0.85, -radius * 0.55, radius * 0.25);
    ctx.lineTo(-radius * 0.65, -radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.25, 0);
    ctx.lineTo(-radius * 0.05, radius * 0.22);
    ctx.lineTo(radius * 0.3, -radius * 0.2);
    ctx.stroke();
  } else if (k === 'globe') {
    ctx.strokeStyle = art.palette.secondary;
    ctx.lineWidth = radius * 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.34, radius * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-radius * 0.72, 0);
    ctx.lineTo(radius * 0.72, 0);
    ctx.stroke();
  } else if (k === 'bolt') {
    ctx.fillStyle = art.palette.accent;
    ctx.beginPath();
    ctx.moveTo(radius * 0.12, -radius * 0.8);
    ctx.lineTo(-radius * 0.45, radius * 0.08);
    ctx.lineTo(0, radius * 0.08);
    ctx.lineTo(-radius * 0.16, radius * 0.82);
    ctx.lineTo(radius * 0.48, -radius * 0.12);
    ctx.lineTo(0.02 * radius, -radius * 0.12);
    ctx.closePath();
    ctx.fill();
  } else if (k === 'phone') {
    ctx.fillStyle = art.palette.surface;
    ctx.strokeStyle = art.palette.primary;
    ctx.lineWidth = radius * 0.09;
    ctx.fillRect(-radius * 0.44, -radius * 0.76, radius * 0.88, radius * 1.52);
    ctx.strokeRect(-radius * 0.44, -radius * 0.76, radius * 0.88, radius * 1.52);
    ctx.fillStyle = art.palette.accent;
    ctx.fillRect(-radius * 0.3, -radius * 0.46, radius * 0.6, radius * 0.32);
    ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.35);
    ctx.fillRect(-radius * 0.3, -radius * 0.02, radius * 0.56, radius * 0.12);
    ctx.fillRect(-radius * 0.3, radius * 0.2, radius * 0.42, radius * 0.12);
  } else if (k === 'chart') {
    const bars = [0.35, 0.65, 0.95];
    bars.forEach((bh, bi) => {
      ctx.fillStyle = bi === 2 ? art.palette.accent : art.palette.primary;
      const bw = radius * 0.32;
      const bx = -radius * 0.6 + bi * (bw + radius * 0.12);
      const h = radius * 1.2 * bh;
      ctx.fillRect(bx, radius * 0.6 - h, bw, h);
    });
  } else if (k === 'heart') {
    ctx.fillStyle = art.palette.danger;
    ctx.beginPath();
    ctx.moveTo(0, radius * 0.65);
    ctx.bezierCurveTo(-radius * 0.95, 0, -radius * 0.75, -radius * 0.85, 0, -radius * 0.3);
    ctx.bezierCurveTo(radius * 0.75, -radius * 0.85, radius * 0.95, 0, 0, radius * 0.65);
    ctx.fill();
  } else {
    // Default: glowing lightbulb
    ctx.fillStyle = art.palette.accent;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.14, radius * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = art.palette.textMuted;
    ctx.fillRect(-radius * 0.22, radius * 0.34, radius * 0.44, radius * 0.28);
  }

  ctx.restore();
}
