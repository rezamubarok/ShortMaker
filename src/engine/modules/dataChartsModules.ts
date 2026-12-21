import {
  clamp,
  drawCard,
  drawRoundedRect,
  easeOutCubic,
  easeOutExpo,
  hexToRgba,
  lerp,
  springPop,
  stagger,
} from '../mathAndSpring';
import { fitFontSize, fontSpec, formatAnimatedNumber, truncateWithEllipsis } from '../typographyEngine';
import {
  drawAccentGlowDot,
  getSurfaceCardOpts,
  pickSeriesColor,
  safeArray,
  type ModuleRenderContext,
  type ModuleRendererFn,
} from './types';

export const renderBarRace: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const rawItems = safeArray<{ label: string; value: number; unit?: string; highlight?: boolean }>(
    scene.moduleData.items,
    [
      { label: 'Tier A', value: 88, unit: '%', highlight: true },
      { label: 'Tier B', value: 62, unit: '%' },
      { label: 'Tier C', value: 41, unit: '%' },
      { label: 'Tier D', value: 24, unit: '%' },
    ]
  ).slice(0, 5);

  const maxVal =
    Number(scene.moduleData.maxVal) ||
    Math.max(...rawItems.map((i) => Math.abs(Number(i.value) || 0)), 1);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const innerX = box.x + 42;
  const innerW = box.w - 84;
  const rowGap = 24;
  const availH = box.h - 110;
  const rowH = Math.min(124, (availH - rowGap * (rawItems.length - 1)) / rawItems.length);
  const startY = box.y + 52 + (availH - (rowH * rawItems.length + rowGap * (rawItems.length - 1))) / 2;

  rawItems.forEach((item, idx) => {
    const p = easeOutExpo(stagger(progress, idx, 0.08, 0.45));
    const y = startY + idx * (rowH + rowGap);
    const val = Number(item.value) || 0;
    const ratio = clamp(val / maxVal, 0.06, 1);
    const color = item.highlight ? art.palette.accent : pickSeriesColor(art, idx);

    // Label row
    ctx.save();
    ctx.font = fontSpec(700, 32, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateWithEllipsis(ctx, String(item.label || `Item ${idx + 1}`), innerW * 0.65), innerX, y);

    // Animated value counter
    ctx.font = fontSpec(800, 34, art.fonts.mono);
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(formatAnimatedNumber(val * p, '', item.unit || ''), innerX + innerW, y - 2);

    // Bar track
    const trackY = y + 46;
    const barH = Math.max(30, rowH - 54);
    drawRoundedRect(ctx, innerX, trackY, innerW, barH, 14);
    ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.09);
    ctx.fill();

    // Animated bar fill
    const fillW = Math.max(24, innerW * ratio * p);
    const grad = ctx.createLinearGradient(innerX, trackY, innerX + fillW, trackY);
    grad.addColorStop(0, hexToRgba(color, 0.78));
    grad.addColorStop(1, color);
    drawRoundedRect(ctx, innerX, trackY, fillW, barH, 14);
    ctx.fillStyle = grad;
    ctx.fill();

    // Specular tip highlight
    if (p > 0.15) {
      drawRoundedRect(ctx, innerX + fillW - 14, trackY + 6, 8, barH - 12, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
    }
    ctx.restore();
  });
};

export const renderLineTrend: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const pts = safeArray<{ label: string; value: number }>(scene.moduleData.points, [
    { label: 'Y1', value: 18 },
    { label: 'Y2', value: 32 },
    { label: 'Y3', value: 49 },
    { label: 'Y4', value: 84 },
    { label: 'Y5', value: 145 },
  ]).slice(0, 7);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const padL = 68;
  const padR = 52;
  const padT = 82;
  const padB = 96;
  const gx = box.x + padL;
  const gy = box.y + padT;
  const gw = box.w - padL - padR;
  const gh = box.h - padT - padB - 20;

  const vals = pts.map((p) => Number(p.value) || 0);
  const minV = Math.min(...vals) * 0.85;
  const maxV = Math.max(...vals, minV + 1) * 1.12;

  // Horizontal grid lines
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.1);
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    const y = gy + (gh / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
    ctx.stroke();
  }

  const coords = pts.map((pt, i) => ({
    x: gx + (gw / Math.max(1, pts.length - 1)) * i,
    y: gy + gh - ((Number(pt.value) - minV) / (maxV - minV)) * gh,
    label: String(pt.label || ''),
    value: Number(pt.value) || 0,
  }));

  const drawT = easeOutCubic(clamp((progress - 0.08) / 0.56, 0, 1));
  const segFloat = drawT * (coords.length - 1);
  const wholeSegs = Math.floor(segFloat);
  const frac = segFloat - wholeSegs;

  // Build partial polyline
  const activePts = coords.slice(0, wholeSegs + 1);
  if (wholeSegs < coords.length - 1 && frac > 0) {
    const a = coords[wholeSegs];
    const b = coords[wholeSegs + 1];
    activePts.push({
      x: lerp(a.x, b.x, frac),
      y: lerp(a.y, b.y, frac),
      label: '',
      value: lerp(a.value, b.value, frac),
    });
  }

  if (activePts.length >= 2) {
    // Gradient area fill under curve
    ctx.beginPath();
    ctx.moveTo(activePts[0].x, gy + gh);
    activePts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(activePts[activePts.length - 1].x, gy + gh);
    ctx.closePath();
    const fillG = ctx.createLinearGradient(0, gy, 0, gy + gh);
    fillG.addColorStop(0, hexToRgba(art.palette.primary, 0.36));
    fillG.addColorStop(1, hexToRgba(art.palette.primary, 0.01));
    ctx.fillStyle = fillG;
    ctx.fill();

    // Glowing trend stroke
    ctx.beginPath();
    activePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = art.palette.primary;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    const tip = activePts[activePts.length - 1];
    drawAccentGlowDot(ctx, tip.x, tip.y, 12, art.palette.accent);
  }

  // X-axis labels & data points
  coords.forEach((c, idx) => {
    const pNode = springPop(clamp((progress - 0.1 - idx * 0.07) / 0.25, 0, 1));
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(700, 26, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(c.label.slice(0, 8), c.x, gy + gh + 36);

    if (idx <= wholeSegs) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 9 * pNode, 0, Math.PI * 2);
      ctx.fillStyle = art.palette.surface;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = art.palette.primary;
      ctx.stroke();
    }
  });

  // Callout badge on peak/specified point
  const callIdx = clamp(
    Number(scene.moduleData.calloutIndex ?? coords.length - 1),
    0,
    coords.length - 1
  );
  const callP = springPop(clamp((progress - 0.52) / 0.26, 0, 1));
  if (callP > 0.01) {
    const target = coords[callIdx];
    const unit = String(scene.moduleData.unit || '');
    const text = String(scene.moduleData.calloutText || formatAnimatedNumber(target.value, '', unit));
    ctx.save();
    ctx.font = fontSpec(800, 30, art.fonts.mono);
    const bw = Math.min(280, ctx.measureText(text).width + 38);
    const bh = 54;
    const bx = clamp(target.x - bw / 2, gx + 8, gx + gw - bw - 8);
    const by = Math.max(gy + 8, target.y - 82);
    ctx.translate(bx + bw / 2, by + bh / 2);
    ctx.scale(callP, callP);
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 14);
    ctx.fillStyle = art.palette.accent;
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, text, bw - 20), 0, 1);
    ctx.restore();
  }
  ctx.restore();
};

export const renderDonutGauge: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const percent = clamp(Number(scene.moduleData.percent) || 74, 1, 100);
  const centerLabel = String(scene.moduleData.centerLabel || 'IMPACT');
  const subtitle = String(scene.moduleData.subtitle || '');

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.45;
  const radius = Math.min(box.w, box.h) * 0.31;
  const strokeW = 54;
  const sweepP = easeOutExpo(clamp((progress - 0.08) / 0.55, 0, 1));

  ctx.save();
  // Outer subtle tick ring
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const r1 = radius + strokeW * 0.72;
    const r2 = r1 + (i % 3 === 0 ? 14 : 7);
    ctx.strokeStyle = hexToRgba(art.palette.textPrimary, i % 3 === 0 ? 0.25 : 0.1);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
    ctx.stroke();
  }

  // Base donut track
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.1);
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Animated progress arc
  const startA = -Math.PI / 2;
  const endA = startA + (Math.PI * 2 * percent * sweepP) / 100;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startA, endA);
  ctx.strokeStyle = art.palette.primary;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Glowing end cap dot
  drawAccentGlowDot(
    ctx,
    cx + Math.cos(endA) * radius,
    cy + Math.sin(endA) * radius,
    14,
    art.palette.accent
  );

  // Center animated percentage
  const displayPct = Math.round(percent * sweepP);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(900, 118, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${displayPct}%`, cx, cy - 12);

  ctx.fillStyle = art.palette.primary;
  ctx.font = fontSpec(800, 32, art.fonts.body);
  ctx.fillText(truncateWithEllipsis(ctx, centerLabel.toUpperCase(), radius * 1.45), cx, cy + 68);

  if (subtitle) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(600, 30, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, subtitle, box.w - 90), cx, box.y + box.h - 86);
  }
  ctx.restore();
};

export const renderBigCounter: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const from = Number(scene.moduleData.from) || 0;
  const to = Number(scene.moduleData.to) || 100;
  const prefix = String(scene.moduleData.prefix || '');
  const suffix = String(scene.moduleData.suffix || '');
  const deltaText = String(scene.moduleData.deltaText || '');
  const caption = String(scene.moduleData.caption || '');

  drawCard(ctx, box.x, box.y + 28, box.w, box.h - 68, getSurfaceCardOpts(art, art.palette.primary));

  const countP = easeOutExpo(clamp((progress - 0.08) / 0.56, 0, 1));
  const currentVal = lerp(from, to, countP);
  const numStr = formatAnimatedNumber(currentVal, prefix, suffix);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.46;

  ctx.save();
  // Ambient pulse ring behind counter
  const pulse = 1 + Math.sin(progress * Math.PI * 3) * 0.04;
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.22);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 240 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  const size = fitFontSize(ctx, numStr, art.fonts.mono, 900, box.w - 96, 152, 66);
  ctx.font = fontSpec(900, size, art.fonts.mono);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numStr, cx, cy);

  if (deltaText) {
    const dp = springPop(clamp((progress - 0.45) / 0.28, 0, 1));
    ctx.save();
    ctx.translate(cx, cy + size * 0.68);
    ctx.scale(dp, dp);
    ctx.font = fontSpec(800, 34, art.fonts.mono);
    const dw = Math.min(box.w - 110, ctx.measureText(deltaText).width + 52);
    const isNeg = deltaText.trim().startsWith('-');
    const bg = isNeg ? art.palette.danger : art.palette.success;
    drawRoundedRect(ctx, -dw / 2, -32, dw, 64, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateWithEllipsis(ctx, deltaText, dw - 24), 0, 2);
    ctx.restore();
  }

  if (caption) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(600, 32, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 100), cx, box.y + box.h - 92);
  }
  ctx.restore();
};

export const renderProgressStack: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const bars = safeArray<{ label: string; fromPct: number; toPct: number; status?: string }>(
    scene.moduleData.bars,
    [
      { label: 'Focus Level', fromPct: 95, toPct: 42, status: 'bad' },
      { label: 'Memory Recall', fromPct: 90, toPct: 51, status: 'warn' },
      { label: 'Reaction Speed', fromPct: 88, toPct: 60, status: 'warn' },
    ]
  ).slice(0, 4);

  const gap = 24;
  const cardH = Math.min(182, (box.h - 40 - gap * (bars.length - 1)) / bars.length);
  const startY = box.y + (box.h - (cardH * bars.length + gap * (bars.length - 1))) / 2;

  bars.forEach((b, idx) => {
    const entry = springPop(stagger(progress, idx, 0.08, 0.3));
    const fillT = easeOutCubic(clamp((progress - 0.16 - idx * 0.08) / 0.45, 0, 1));
    const curPct = clamp(lerp(Number(b.fromPct) || 0, Number(b.toPct) || 50, fillT), 2, 100);
    const y = startY + idx * (cardH + gap);

    const barColor =
      b.status === 'bad'
        ? art.palette.danger
        : b.status === 'good'
          ? art.palette.success
          : b.status === 'warn'
            ? art.palette.accent
            : art.palette.primary;

    ctx.save();
    ctx.translate(box.x + box.w / 2, y + cardH / 2);
    ctx.scale(0.92 + 0.08 * entry, 0.92 + 0.08 * entry);
    ctx.translate(-(box.x + box.w / 2), -(y + cardH / 2));

    drawCard(ctx, box.x, y, box.w, cardH, getSurfaceCardOpts(art));

    ctx.font = fontSpec(700, 34, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateWithEllipsis(ctx, String(b.label || ''), box.w - 220), box.x + 36, y + 26);

    ctx.font = fontSpec(800, 38, art.fonts.mono);
    ctx.fillStyle = barColor;
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(curPct)}%`, box.x + box.w - 36, y + 24);

    // Segmented energy bar track
    const tx = box.x + 36;
    const ty = y + cardH - 64;
    const tw = box.w - 72;
    const th = 34;
    drawRoundedRect(ctx, tx, ty, tw, th, 12);
    ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.1);
    ctx.fill();

    drawRoundedRect(ctx, tx, ty, (tw * curPct) / 100, th, 12);
    ctx.fillStyle = barColor;
    ctx.fill();
    ctx.restore();
  });
};

export const renderFunnelBreakdown: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const stages = safeArray<{ label: string; valueText: string; widthPct: number }>(
    scene.moduleData.stages,
    [
      { label: 'Total Views', valueText: '100%', widthPct: 100 },
      { label: 'Watched 3s', valueText: '64%', widthPct: 74 },
      { label: 'Engaged', valueText: '28%', widthPct: 50 },
      { label: 'Converted', valueText: '6%', widthPct: 30 },
    ]
  ).slice(0, 5);

  const gap = 18;
  const rowH = Math.min(138, (box.h - 60 - gap * (stages.length - 1)) / stages.length);
  const startY = box.y + (box.h - (rowH * stages.length + gap * (stages.length - 1))) / 2;
  const cx = box.x + box.w / 2;

  stages.forEach((st, idx) => {
    const p = springPop(stagger(progress, idx, 0.1, 0.34));
    const y = startY + idx * (rowH + gap);
    const wTop = box.w * clamp((Number(st.widthPct) || (100 - idx * 18)) / 100, 0.36, 1) * p;
    const wBot = Math.max(wTop * 0.84, 240 * p);
    const color = pickSeriesColor(art, idx);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - wTop / 2, y);
    ctx.lineTo(cx + wTop / 2, y);
    ctx.lineTo(cx + wBot / 2, y + rowH);
    ctx.lineTo(cx - wBot / 2, y + rowH);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = fontSpec(800, 34, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(st.valueText || ''), cx, y + rowH * 0.38);

    ctx.font = fontSpec(700, 26, art.fonts.body);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(truncateWithEllipsis(ctx, String(st.label || ''), Math.max(120, wBot - 24)), cx, y + rowH * 0.72);
    ctx.restore();
  });
};

export const renderQuadrantMatrix: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const xLabel = String(scene.moduleData.xLabel || 'EFFORT →');
  const yLabel = String(scene.moduleData.yLabel || 'IMPACT ↑');
  const dots = safeArray<{ label: string; x: number; y: number; hero?: boolean }>(
    scene.moduleData.dots,
    [
      { label: 'Old Way', x: 0.25, y: 0.28 },
      { label: 'Average', x: 0.52, y: 0.48 },
      { label: 'Winner', x: 0.82, y: 0.84, hero: true },
    ]
  ).slice(0, 6);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const pad = 74;
  const gx = box.x + pad;
  const gy = box.y + pad;
  const gw = box.w - pad * 2;
  const gh = box.h - pad * 2 - 20;

  ctx.save();
  // Highlight top-right sweet-spot quadrant
  ctx.fillStyle = hexToRgba(art.palette.success, 0.12);
  ctx.fillRect(gx + gw / 2, gy, gw / 2, gh / 2);

  // Axes
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.35);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gx, gy + gh / 2);
  ctx.lineTo(gx + gw, gy + gh / 2);
  ctx.moveTo(gx + gw / 2, gy);
  ctx.lineTo(gx + gw / 2, gy + gh);
  ctx.stroke();

  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.fillStyle = art.palette.textMuted;
  ctx.textAlign = 'center';
  ctx.fillText(xLabel.toUpperCase(), gx + gw / 2, gy + gh + 36);
  ctx.fillText(yLabel.toUpperCase(), gx + gw / 2, gy - 24);

  dots.forEach((d, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const px = gx + clamp(Number(d.x) || 0.5, 0.08, 0.92) * gw;
    const py = gy + (1 - clamp(Number(d.y) || 0.5, 0.08, 0.92)) * gh;
    const col = d.hero ? art.palette.accent : pickSeriesColor(art, idx);

    drawAccentGlowDot(ctx, px, py, (d.hero ? 20 : 14) * p, col);

    ctx.font = fontSpec(800, 26, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(d.label || ''), 210), px, py - 30);
  });
  ctx.restore();
};
