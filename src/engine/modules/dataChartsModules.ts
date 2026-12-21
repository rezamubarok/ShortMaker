import {
  clamp,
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
  drawGlassPanel,
  drawStageAura,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderBarRace: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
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

  drawStageAura(ctx, box.x + box.w * 0.5, box.y + box.h * 0.45, 420, art.palette.primary, 0.16);

  const innerX = box.x + 16;
  const innerW = box.w - 32;
  const rowGap = 28;
  const availH = box.h - 48;
  const rowH = Math.min(142, (availH - rowGap * (rawItems.length - 1)) / rawItems.length);
  const startY = box.y + 18 + (availH - (rowH * rawItems.length + rowGap * (rawItems.length - 1))) / 2;

  rawItems.forEach((item, idx) => {
    const p = easeOutExpo(stagger(progress, idx, 0.08, 0.46));
    const y = startY + idx * (rowH + rowGap);
    const val = Number(item.value) || 0;
    const ratio = clamp(val / maxVal, 0.08, 1);
    const color = item.highlight ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    // Subtle alive pulse on winner bar
    const breath = item.highlight ? 1 + Math.sin(timeSec * 4) * 0.015 : 1;

    // Label + counter
    ctx.font = fontSpec(700, 34, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateWithEllipsis(ctx, String(item.label || `Item ${idx + 1}`), innerW * 0.65), innerX, y);

    ctx.font = fontSpec(800, 38, art.fonts.mono);
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(
      formatAnimatedNumber(val * p, '', item.unit || '', Number.isInteger(val)),
      innerX + innerW,
      y - 4
    );

    // Floating translucent bar track (borderless!)
    const trackY = y + 50;
    const barH = Math.max(38, rowH - 56);
    drawRoundedRect(ctx, innerX, trackY, innerW, barH, 18);
    ctx.fillStyle = hexToRgba(art.palette.textPrimary, art.isDarkTheme ? 0.09 : 0.08);
    ctx.fill();

    // Glowing gradient filled bar with shimmer sweep!
    const fillW = Math.max(34, innerW * ratio * p * breath);
    const grad = ctx.createLinearGradient(innerX, trackY, innerX + fillW, trackY);
    grad.addColorStop(0, hexToRgba(color, 0.72));
    grad.addColorStop(1, color);

    ctx.save();
    ctx.shadowColor = hexToRgba(color, 0.42);
    ctx.shadowBlur = item.highlight ? 26 : 14;
    drawRoundedRect(ctx, innerX, trackY, fillW, barH, 18);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Animated light shimmer glinting across bar continuously!
    if (p > 0.3) {
      const shimmerX = innerX + ((progress * 1.8 + idx * 0.22) % 1.2) * fillW;
      ctx.save();
      drawRoundedRect(ctx, innerX, trackY, fillW, barH, 18);
      ctx.clip();
      const sg = ctx.createLinearGradient(shimmerX - 60, trackY, shimmerX + 60, trackY);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.34)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(shimmerX - 60, trackY, 120, barH);
      ctx.restore();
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

  drawStageAura(ctx, box.x + box.w * 0.65, box.y + box.h * 0.35, 420, art.palette.primary, 0.2);

  const gx = box.x + 28;
  const gy = box.y + 72;
  const gw = box.w - 56;
  const gh = box.h - 154;

  const vals = pts.map((p) => Number(p.value) || 0);
  const minV = Math.min(...vals) * 0.85;
  const maxV = Math.max(...vals, minV + 1) * 1.12;

  ctx.save();
  // Subtle editorial dashed grid lines (borderless floating graph)
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.12);
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  for (let i = 0; i <= 4; i++) {
    const y = gy + (gh / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const coords = pts.map((pt, i) => ({
    x: gx + (gw / Math.max(1, pts.length - 1)) * i,
    y: gy + gh - ((Number(pt.value) - minV) / (maxV - minV)) * gh,
    label: String(pt.label || ''),
    value: Number(pt.value) || 0,
  }));

  const drawT = easeOutCubic(clamp((progress - 0.06) / 0.62, 0, 1));
  const segFloat = drawT * (coords.length - 1);
  const wholeSegs = Math.floor(segFloat);
  const frac = segFloat - wholeSegs;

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
    // Rich volumetric area fill
    ctx.beginPath();
    ctx.moveTo(activePts[0].x, gy + gh);
    activePts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(activePts[activePts.length - 1].x, gy + gh);
    ctx.closePath();
    const fillG = ctx.createLinearGradient(0, gy, 0, gy + gh);
    fillG.addColorStop(0, hexToRgba(art.palette.primary, 0.44));
    fillG.addColorStop(0.7, hexToRgba(art.palette.secondary, 0.12));
    fillG.addColorStop(1, hexToRgba(art.palette.primary, 0));
    ctx.fillStyle = fillG;
    ctx.fill();

    // Glowing laser trend curve
    ctx.save();
    ctx.shadowColor = art.palette.primary;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    activePts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = art.palette.primary;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Pulsing tracer head
    const tip = activePts[activePts.length - 1];
    drawAccentGlowDot(ctx, tip.x, tip.y, 15, art.palette.accent);
  }

  coords.forEach((c, idx) => {
    const pNode = springPop(clamp((progress - 0.1 - idx * 0.08) / 0.24, 0, 1));
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(700, 26, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(c.label.slice(0, 8), c.x, gy + gh + 38);

    if (idx <= wholeSegs) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10 * pNode, 0, Math.PI * 2);
      ctx.fillStyle = art.palette.bgBase;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = art.palette.primary;
      ctx.stroke();
    }
  });

  // Floating peak callout pill
  const callIdx = clamp(
    Number(scene.moduleData.calloutIndex ?? coords.length - 1),
    0,
    coords.length - 1
  );
  const callP = springPop(clamp((progress - 0.48) / 0.28, 0, 1));
  if (callP > 0.01) {
    const target = coords[callIdx];
    const unit = String(scene.moduleData.unit || '');
    const text = String(scene.moduleData.calloutText || formatAnimatedNumber(target.value, '', unit));
    ctx.save();
    ctx.font = fontSpec(800, 32, art.fonts.mono);
    const bw = Math.min(310, ctx.measureText(text).width + 44);
    const bh = 58;
    const bx = clamp(target.x - bw / 2, gx + 4, gx + gw - bw - 4);
    const by = Math.max(gy - 12, target.y - 90);
    ctx.translate(bx + bw / 2, by + bh / 2);
    ctx.scale(callP, callP);
    ctx.shadowColor = hexToRgba(art.palette.accent, 0.45);
    ctx.shadowBlur = 22;
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 16);
    ctx.fillStyle = art.palette.accent;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, text, bw - 22), 0, 1);
    ctx.restore();
  }
  ctx.restore();
};

export const renderDonutGauge: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const percent = clamp(Number(scene.moduleData.percent) || 74, 1, 100);
  const centerLabel = String(scene.moduleData.centerLabel || 'IMPACT');
  const subtitle = String(scene.moduleData.subtitle || '');

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.45;
  const radius = Math.min(box.w, box.h) * 0.34;
  const strokeW = 58;
  const sweepP = easeOutExpo(clamp((progress - 0.06) / 0.56, 0, 1));

  drawStageAura(ctx, cx, cy, radius * 1.85, art.palette.primary, 0.25);

  ctx.save();
  // Slowly rotating precision telemetry tick ring (always alive!)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(timeSec * 0.18);
  for (let i = 0; i < 40; i++) {
    const ang = (i / 40) * Math.PI * 2;
    const r1 = radius + strokeW * 0.72;
    const r2 = r1 + (i % 4 === 0 ? 18 : 8);
    ctx.strokeStyle = hexToRgba(i % 4 === 0 ? art.palette.accent : art.palette.textPrimary, i % 4 === 0 ? 0.45 : 0.14);
    ctx.lineWidth = i % 4 === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
    ctx.stroke();
  }
  ctx.restore();

  // Translucent track
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.12);
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Glowing vibrant sweep arc
  const startA = -Math.PI / 2;
  const endA = startA + (Math.PI * 2 * percent * sweepP) / 100;
  ctx.save();
  ctx.shadowColor = hexToRgba(art.palette.primary, 0.55);
  ctx.shadowBlur = 28;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startA, endA);
  ctx.strokeStyle = art.palette.primary;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  drawAccentGlowDot(
    ctx,
    cx + Math.cos(endA) * radius,
    cy + Math.sin(endA) * radius,
    16,
    art.palette.accent
  );

  // Hero animated percentage
  const displayPct = Math.round(percent * sweepP);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(800, 128, 'Outfit');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${displayPct}%`, cx, cy - 14);

  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(700, 32, art.fonts.mono);
  ctx.fillText(truncateWithEllipsis(ctx, centerLabel.toUpperCase(), radius * 1.45), cx, cy + 74);

  if (subtitle) {
    drawGlassPanel(ctx, cx - 320, box.y + box.h - 102, 640, 68, art, { radius: 999 });
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 29, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, subtitle, 580), cx, box.y + box.h - 68);
  }
  ctx.restore();
};

export const renderBigCounter: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const from = Number(scene.moduleData.from) || 0;
  const to = Number(scene.moduleData.to) || 100;
  const prefix = String(scene.moduleData.prefix || '');
  const suffix = String(scene.moduleData.suffix || '');
  const deltaText = String(scene.moduleData.deltaText || '');
  const caption = String(scene.moduleData.caption || '');

  const countP = easeOutExpo(clamp((progress - 0.06) / 0.58, 0, 1));
  const currentVal = lerp(from, to, countP);
  const numStr = formatAnimatedNumber(currentVal, prefix, suffix);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.44;

  drawStageAura(ctx, cx, cy, 430, art.palette.primary, 0.28);

  ctx.save();
  // Rotating energy halo rings behind hero number (borderless cinematic look!)
  for (let r = 0; r < 2; r++) {
    const rad = 220 + r * 72 + Math.sin(timeSec * 2.5 + r) * 10;
    ctx.strokeStyle = hexToRgba(r === 0 ? art.palette.primary : art.palette.accent, 0.24);
    ctx.lineWidth = r === 0 ? 4 : 2.5;
    ctx.setLineDash(r === 0 ? [24, 16] : [8, 16]);
    ctx.lineDashOffset = (r === 0 ? 1 : -1) * timeSec * 45;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const size = fitFontSize(ctx, numStr, 'Outfit', 900, box.w - 48, 178, 76);
  ctx.font = fontSpec(900, size, 'Outfit');
  ctx.shadowColor = hexToRgba(art.palette.primary, 0.4);
  ctx.shadowBlur = 32;
  ctx.fillStyle = art.palette.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numStr, cx, cy);
  ctx.shadowBlur = 0;

  if (deltaText) {
    const dp = springPop(clamp((progress - 0.4) / 0.28, 0, 1));
    ctx.save();
    ctx.translate(cx, cy + size * 0.68);
    ctx.scale(dp, dp);
    ctx.font = fontSpec(800, 34, art.fonts.mono);
    const dw = Math.min(box.w - 90, ctx.measureText(deltaText).width + 58);
    const isNeg = deltaText.trim().startsWith('-');
    const bg = isNeg ? art.palette.danger : art.palette.success;
    ctx.shadowColor = hexToRgba(bg, 0.45);
    ctx.shadowBlur = 24;
    drawRoundedRect(ctx, -dw / 2, -34, dw, 68, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateWithEllipsis(ctx, deltaText, dw - 28), 0, 2);
    ctx.restore();
  }

  if (caption) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(700, 32, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 60), cx, box.y + box.h - 68);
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
  const cardH = Math.min(178, (box.h - 32 - gap * (bars.length - 1)) / bars.length);
  const startY = box.y + (box.h - (cardH * bars.length + gap * (bars.length - 1))) / 2;

  bars.forEach((b, idx) => {
    const entry = springPop(stagger(progress, idx, 0.09, 0.3));
    const fillT = easeOutCubic(clamp((progress - 0.16 - idx * 0.08) / 0.48, 0, 1));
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

    drawGlassPanel(ctx, box.x, y, box.w, cardH, art, { accent: hexToRgba(barColor, 0.6) });

    ctx.font = fontSpec(700, 34, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateWithEllipsis(ctx, String(b.label || ''), box.w - 220), box.x + 36, y + 26);

    ctx.font = fontSpec(800, 38, art.fonts.mono);
    ctx.fillStyle = barColor;
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(curPct)}%`, box.x + box.w - 36, y + 24);

    const tx = box.x + 36;
    const ty = y + cardH - 64;
    const tw = box.w - 72;
    const th = 34;
    drawRoundedRect(ctx, tx, ty, tw, th, 14);
    ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.11);
    ctx.fill();

    ctx.shadowColor = hexToRgba(barColor, 0.45);
    ctx.shadowBlur = 16;
    drawRoundedRect(ctx, tx, ty, (tw * curPct) / 100, th, 14);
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
  const rowH = Math.min(138, (box.h - 40 - gap * (stages.length - 1)) / stages.length);
  const startY = box.y + (box.h - (rowH * stages.length + gap * (stages.length - 1))) / 2;
  const cx = box.x + box.w / 2;

  stages.forEach((st, idx) => {
    const p = springPop(stagger(progress, idx, 0.1, 0.34));
    const y = startY + idx * (rowH + gap);
    const wTop = box.w * clamp((Number(st.widthPct) || (100 - idx * 18)) / 100, 0.38, 1) * p;
    const wBot = Math.max(wTop * 0.85, 250 * p);
    const color = pickSeriesColor(art, idx);

    ctx.save();
    ctx.shadowColor = hexToRgba(color, 0.35);
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(cx - wTop / 2, y);
    ctx.lineTo(cx + wTop / 2, y);
    ctx.lineTo(cx + wBot / 2, y + rowH);
    ctx.lineTo(cx - wBot / 2, y + rowH);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#FFFFFF';
    ctx.font = fontSpec(800, 36, 'Outfit');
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

  const pad = 54;
  const gx = box.x + pad;
  const gy = box.y + pad;
  const gw = box.w - pad * 2;
  const gh = box.h - pad * 2 - 20;

  ctx.save();
  // Glowing sweet-spot quadrant
  drawRoundedRect(ctx, gx + gw / 2 + 6, gy, gw / 2 - 6, gh / 2 - 6, 20);
  ctx.fillStyle = hexToRgba(art.palette.success, 0.16);
  ctx.fill();

  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.35);
  ctx.lineWidth = 3.5;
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
  ctx.fillText(yLabel.toUpperCase(), gx + gw / 2, gy - 22);

  dots.forEach((d, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const px = gx + clamp(Number(d.x) || 0.5, 0.08, 0.92) * gw;
    const py = gy + (1 - clamp(Number(d.y) || 0.5, 0.08, 0.92)) * gh;
    const col = d.hero ? art.palette.accent : pickSeriesColor(art, idx);

    drawAccentGlowDot(ctx, px, py, (d.hero ? 22 : 14) * p, col);

    ctx.font = fontSpec(800, 28, art.fonts.body);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(d.label || ''), 220), px, py - 34);
  });
  ctx.restore();
};
