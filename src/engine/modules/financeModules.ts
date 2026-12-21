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
import { fitFontSize, fontSpec, truncateWithEllipsis } from '../typographyEngine';
import {
  drawAccentGlowDot,
  drawGlassPanel,
  drawStageAura,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderCandlestickChart: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const ticker = String(scene.moduleData.ticker || 'NVDA');
  const changeText = String(scene.moduleData.changeText || '+142%');
  const candles = safeArray<{ o: number; h: number; l: number; c: number }>(
    scene.moduleData.candles,
    [
      { o: 28, h: 35, l: 24, c: 33 },
      { o: 33, h: 38, l: 29, c: 31 },
      { o: 31, h: 44, l: 30, c: 42 },
      { o: 42, h: 52, l: 39, c: 49 },
      { o: 49, h: 66, l: 47, c: 63 },
      { o: 63, h: 84, l: 60, c: 81 },
      { o: 81, h: 98, l: 77, c: 95 },
    ]
  ).slice(0, 10);

  const isUp = !changeText.trim().startsWith('-');
  const badgeCol = isUp ? art.palette.success : art.palette.danger;
  drawStageAura(ctx, box.x + box.w * 0.55, box.y + box.h * 0.45, 420, badgeCol, 0.16);

  // Floating ticker bar (borderless!)
  ctx.save();
  ctx.font = fontSpec(800, 42, 'Outfit');
  ctx.fillStyle = art.palette.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(ticker.toUpperCase(), box.x + 16, box.y + 16);

  ctx.font = fontSpec(800, 32, art.fonts.mono);
  const cw = ctx.measureText(changeText).width + 44;
  drawRoundedRect(ctx, box.x + box.w - cw - 16, box.y + 12, cw, 54, 999);
  ctx.fillStyle = hexToRgba(badgeCol, 0.22);
  ctx.fill();
  ctx.strokeStyle = badgeCol;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = badgeCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(changeText, box.x + box.w - cw / 2 - 16, box.y + 39);

  const gx = box.x + 20;
  const gy = box.y + 104;
  const gw = box.w - 40;
  const gh = box.h - 150;

  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.1);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 10]);
  for (let i = 0; i <= 4; i++) {
    const y = gy + (gh / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const allVals = candles.flatMap((c) => [Number(c.h) || 50, Number(c.l) || 10]);
  const minV = Math.min(...allVals) * 0.92;
  const maxV = Math.max(...allVals, minV + 5) * 1.05;
  const toY = (v: number) => gy + gh - ((v - minV) / (maxV - minV)) * gh;

  const slotW = gw / candles.length;
  const bodyW = Math.min(58, slotW * 0.58);

  candles.forEach((c, idx) => {
    const p = springPop(stagger(progress, idx, 0.06, 0.28));
    if (p <= 0.01) return;
    const cx = gx + slotW * idx + slotW / 2;
    const o = Number(c.o) || 30;
    const cl = Number(c.c) || 40;
    const h = Math.max(Number(c.h) || cl, o, cl);
    const l = Math.min(Number(c.l) || o, o, cl);
    const bullish = cl >= o;
    const col = bullish ? art.palette.success : art.palette.danger;

    const yTop = toY(Math.max(o, cl));
    const yBot = toY(Math.min(o, cl));
    const yMid = (yTop + yBot) / 2;
    const rectH = Math.max(14, (yBot - yTop) * p);

    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, lerp(yMid, toY(h), p));
    ctx.lineTo(cx, lerp(yMid, toY(l), p));
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = hexToRgba(col, 0.45);
    ctx.shadowBlur = 18;
    drawRoundedRect(ctx, cx - bodyW / 2, yMid - rectH / 2, bodyW, rectH, 8);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  });

  ctx.restore();
};

export const renderMoneyFlow: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const sourceLabel = String(scene.moduleData.sourceLabel || 'INCOME');
  const amountText = String(scene.moduleData.amountText || '$1,000');
  const targets = safeArray<{ label: string; shareText: string; pct: number }>(
    scene.moduleData.targets,
    [
      { label: 'Invest', shareText: '50%', pct: 50 },
      { label: 'Needs', shareText: '30%', pct: 30 },
      { label: 'Fun', shareText: '20%', pct: 20 },
    ]
  ).slice(0, 4);

  const srcW = 340;
  const srcH = 148;
  const srcX = box.x + (box.w - srcW) / 2;
  const srcY = box.y + 18;

  const srcP = springPop(clamp(progress / 0.25, 0, 1));
  ctx.save();
  ctx.translate(srcX + srcW / 2, srcY + srcH / 2);
  ctx.scale(srcP, srcP);
  ctx.translate(-(srcX + srcW / 2), -(srcY + srcH / 2));
  drawGlassPanel(ctx, srcX, srcY, srcW, srcH, art, { accent: art.palette.success });
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, sourceLabel.toUpperCase(), srcW - 30), srcX + srcW / 2, srcY + 42);
  ctx.fillStyle = art.palette.success;
  ctx.font = fontSpec(800, 50, 'Outfit');
  ctx.fillText(truncateWithEllipsis(ctx, amountText, srcW - 24), srcX + srcW / 2, srcY + 104);
  ctx.restore();

  const targetY = box.y + box.h - 220;
  const gap = 22;
  const tW = (box.w - gap * (targets.length - 1)) / targets.length;
  const tH = 190;

  targets.forEach((tg, idx) => {
    const tx = box.x + idx * (tW + gap);
    const tcx = tx + tW / 2;
    const scx = srcX + srcW / 2;
    const scy = srcY + srcH;
    const col = pickSeriesColor(art, idx);
    const flowT = easeOutCubic(clamp((progress - 0.16 - idx * 0.08) / 0.45, 0, 1));

    ctx.save();
    ctx.strokeStyle = hexToRgba(col, 0.42);
    ctx.lineWidth = Math.max(8, (Number(tg.pct) || 30) * 0.34);
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.bezierCurveTo(scx, scy + 130, tcx, targetY - 120, tcx, targetY);
    ctx.stroke();

    for (let k = 0; k < 3; k++) {
      const u = (timeSec * 0.65 + k * 0.33 + idx * 0.17) % 1;
      const omt = 1 - u;
      const px =
        omt * omt * omt * scx +
        3 * omt * omt * u * scx +
        3 * omt * u * u * tcx +
        u * u * u * tcx;
      const py =
        omt * omt * omt * scy +
        3 * omt * omt * u * (scy + 130) +
        3 * omt * u * u * (targetY - 120) +
        u * u * u * targetY;
      drawAccentGlowDot(ctx, px, py, 10, col);
    }

    ctx.translate(tcx, targetY + tH / 2);
    ctx.scale(0.84 + 0.16 * flowT, 0.84 + 0.16 * flowT);
    ctx.translate(-tcx, -(targetY + tH / 2));
    drawGlassPanel(ctx, tx, targetY, tW, tH, art, { accent: col });

    ctx.fillStyle = col;
    ctx.font = fontSpec(800, 44, 'Outfit');
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(tg.shareText || `${tg.pct}%`), tW - 20), tcx, targetY + 76);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 28, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, String(tg.label || ''), tW - 22), tcx, targetY + 136);
    ctx.restore();
  });
};

export const renderMultiplierCalc: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const baseText = String(scene.moduleData.baseText || '$200/mo');
  const factorText = String(scene.moduleData.factorText || '× 20 YRS');
  const resultText = String(scene.moduleData.resultText || '$152,000');
  const subNote = String(scene.moduleData.subNote || 'COMPOUND GROWTH');

  const p1 = springPop(clamp(progress / 0.28, 0, 1));
  const p2 = springPop(clamp((progress - 0.18) / 0.28, 0, 1));
  const p3 = springPop(clamp((progress - 0.4) / 0.34, 0, 1));

  const topY = box.y + 24;
  const halfW = (box.w - 32) / 2;
  const topH = 200;

  ctx.save();
  ctx.translate(box.x + halfW / 2, topY + topH / 2);
  ctx.scale(p1, p1);
  drawGlassPanel(ctx, -halfW / 2, -topH / 2, halfW, topH, art);
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 23, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText('INPUT', 0, -44);
  const s1 = fitFontSize(ctx, baseText, 'Outfit', 800, halfW - 36, 56, 30);
  ctx.font = fontSpec(800, s1, 'Outfit');
  ctx.fillStyle = art.palette.textPrimary;
  ctx.fillText(baseText, 0, 22);
  ctx.restore();

  ctx.save();
  ctx.translate(box.x + halfW + 32 + halfW / 2, topY + topH / 2);
  ctx.scale(p2, p2);
  drawGlassPanel(ctx, -halfW / 2, -topH / 2, halfW, topH, art, { accent: art.palette.secondary });
  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(700, 23, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText('MULTIPLIER', 0, -44);
  const s2 = fitFontSize(ctx, factorText, 'Outfit', 800, halfW - 36, 56, 30);
  ctx.font = fontSpec(800, s2, 'Outfit');
  ctx.fillStyle = art.palette.textPrimary;
  ctx.fillText(factorText, 0, 22);
  ctx.restore();

  const arrowY = topY + topH + 34;
  ctx.save();
  ctx.strokeStyle = art.palette.accent;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(box.x + box.w / 2, arrowY - 10);
  ctx.lineTo(box.x + box.w / 2, arrowY + 42);
  ctx.moveTo(box.x + box.w / 2 - 20, arrowY + 22);
  ctx.lineTo(box.x + box.w / 2, arrowY + 44);
  ctx.lineTo(box.x + box.w / 2 + 20, arrowY + 22);
  ctx.stroke();
  ctx.restore();

  const resY = arrowY + 68;
  const resH = Math.max(240, box.y + box.h - resY - 18);
  drawStageAura(ctx, box.x + box.w / 2, resY + resH / 2, 360, art.palette.success, 0.24);

  ctx.save();
  ctx.translate(box.x + box.w / 2, resY + resH / 2);
  ctx.scale(p3, p3);
  drawGlassPanel(ctx, -box.w / 2, -resH / 2, box.w, resH, art, { accent: art.palette.success });
  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(800, 26, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, subNote.toUpperCase(), box.w - 80), 0, -resH * 0.25);

  const s3 = fitFontSize(ctx, resultText, 'Outfit', 900, box.w - 88, 114, 48);
  ctx.font = fontSpec(900, s3, 'Outfit');
  ctx.shadowColor = hexToRgba(art.palette.success, 0.4);
  ctx.shadowBlur = 26;
  ctx.fillStyle = art.palette.success;
  ctx.fillText(resultText, 0, 26);
  ctx.restore();
};

export const renderPortfolioPie: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const slices = safeArray<{ label: string; pct: number }>(scene.moduleData.slices, [
    { label: 'Core Asset', pct: 50 },
    { label: 'Growth', pct: 30 },
    { label: 'Reserve', pct: 20 },
  ]).slice(0, 5);

  const total = slices.reduce((a, b) => a + Math.max(1, Number(b.pct) || 10), 0);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.37;
  const radius = Math.min(box.w * 0.31, box.h * 0.3);
  const sweepAll = easeOutExpo(clamp((progress - 0.06) / 0.56, 0, 1)) * Math.PI * 2;

  drawStageAura(ctx, cx, cy, radius * 1.8, art.palette.primary, 0.22);

  let curA = -Math.PI / 2;
  slices.forEach((sl, idx) => {
    const share = (Math.max(1, Number(sl.pct) || 10) / total) * sweepAll;
    const midA = curA + share / 2;
    const explode = idx === 0 ? 18 : 5;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.shadowColor = hexToRgba(col, 0.35);
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(midA) * explode, cy + Math.sin(midA) * explode);
    ctx.arc(cx + Math.cos(midA) * explode, cy + Math.sin(midA) * explode, radius, curA, curA + share);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = art.palette.bgBase;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
    curA += share;
  });

  // Floating glass legend pills
  const legY = cy + radius + 54;
  const cols = 2;
  const cellW = (box.w - 28) / cols;
  slices.forEach((sl, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const lx = box.x + c * (cellW + 20);
    const ly = legY + r * 72;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    drawGlassPanel(ctx, lx, ly, cellW - 8, 56, art, { radius: 16 });
    drawRoundedRect(ctx, lx + 16, ly + 15, 26, 26, 8);
    ctx.fillStyle = col;
    ctx.fill();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 26, art.fonts.body);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateWithEllipsis(ctx, `${sl.label} (${Math.round(Number(sl.pct) || 0)}%)`, cellW - 72),
      lx + 54,
      ly + 29
    );
    ctx.restore();
  });
};
