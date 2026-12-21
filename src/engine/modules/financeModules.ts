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
import { fitFontSize, fontSpec, truncateWithEllipsis } from '../typographyEngine';
import {
  drawAccentGlowDot,
  getSurfaceCardOpts,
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

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  // Header ticker strip
  const isUp = !changeText.trim().startsWith('-');
  ctx.save();
  ctx.font = fontSpec(800, 38, art.fonts.mono);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(ticker.toUpperCase(), box.x + 40, box.y + 38);

  const badgeCol = isUp ? art.palette.success : art.palette.danger;
  ctx.font = fontSpec(800, 32, art.fonts.mono);
  const cw = ctx.measureText(changeText).width + 38;
  drawRoundedRect(ctx, box.x + box.w - cw - 40, box.y + 32, cw, 52, 12);
  ctx.fillStyle = hexToRgba(badgeCol, 0.22);
  ctx.fill();
  ctx.fillStyle = badgeCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(changeText, box.x + box.w - cw / 2 - 40, box.y + 58);

  const gx = box.x + 44;
  const gy = box.y + 122;
  const gw = box.w - 88;
  const gh = box.h - 196;

  // Grid lines
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.08);
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    const y = gy + (gh / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
    ctx.stroke();
  }

  const allVals = candles.flatMap((c) => [Number(c.h) || 50, Number(c.l) || 10]);
  const minV = Math.min(...allVals) * 0.92;
  const maxV = Math.max(...allVals, minV + 5) * 1.05;
  const toY = (v: number) => gy + gh - ((v - minV) / (maxV - minV)) * gh;

  const slotW = gw / candles.length;
  const bodyW = Math.min(54, slotW * 0.58);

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
    const rectH = Math.max(12, (yBot - yTop) * p);

    // Wick
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, lerp(yMid, toY(h), p));
    ctx.lineTo(cx, lerp(yMid, toY(l), p));
    ctx.stroke();

    // Body
    drawRoundedRect(ctx, cx - bodyW / 2, yMid - rectH / 2, bodyW, rectH, 6);
    ctx.fillStyle = col;
    ctx.fill();
  });

  ctx.restore();
};

export const renderMoneyFlow: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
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

  const srcW = 300;
  const srcH = 148;
  const srcX = box.x + (box.w - srcW) / 2;
  const srcY = box.y + 24;

  const srcP = springPop(clamp(progress / 0.25, 0, 1));
  ctx.save();
  ctx.translate(srcX + srcW / 2, srcY + srcH / 2);
  ctx.scale(srcP, srcP);
  ctx.translate(-(srcX + srcW / 2), -(srcY + srcH / 2));
  drawCard(ctx, srcX, srcY, srcW, srcH, getSurfaceCardOpts(art, art.palette.success));
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 26, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, sourceLabel.toUpperCase(), srcW - 30), srcX + srcW / 2, srcY + 42);
  ctx.fillStyle = art.palette.success;
  ctx.font = fontSpec(900, 48, art.fonts.mono);
  ctx.fillText(truncateWithEllipsis(ctx, amountText, srcW - 24), srcX + srcW / 2, srcY + 104);
  ctx.restore();

  // Destination cards + animated Bezier cash streams + moving coins
  const targetY = box.y + box.h - 230;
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

    // Curved bezier conduit
    ctx.save();
    ctx.strokeStyle = hexToRgba(col, 0.38);
    ctx.lineWidth = Math.max(8, (Number(tg.pct) || 30) * 0.34);
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.bezierCurveTo(scx, scy + 130, tcx, targetY - 120, tcx, targetY);
    ctx.stroke();

    // Animated flowing energy coin pulse along curve
    for (let k = 0; k < 2; k++) {
      const u = (progress * 1.4 + k * 0.5 + idx * 0.17) % 1;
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

    // Target bucket card
    ctx.translate(tcx, targetY + tH / 2);
    ctx.scale(0.8 + 0.2 * flowT, 0.8 + 0.2 * flowT);
    ctx.translate(-tcx, -(targetY + tH / 2));
    drawCard(ctx, tx, targetY, tW, tH, getSurfaceCardOpts(art, col));

    ctx.fillStyle = col;
    ctx.font = fontSpec(900, 42, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(tg.shareText || `${tg.pct}%`), tW - 20), tcx, targetY + 72);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 28, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, String(tg.label || ''), tW - 22), tcx, targetY + 132);
    ctx.restore();
  });
};

export const renderMultiplierCalc: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const baseText = String(scene.moduleData.baseText || '$200/mo');
  const factorText = String(scene.moduleData.factorText || '× 20 YRS');
  const resultText = String(scene.moduleData.resultText || '$152,000');
  const subNote = String(scene.moduleData.subNote || 'COMPOUND GROWTH');

  const p1 = springPop(clamp(progress / 0.28, 0, 1));
  const p2 = springPop(clamp((progress - 0.2) / 0.28, 0, 1));
  const p3 = springPop(clamp((progress - 0.42) / 0.34, 0, 1));

  // Top equation row: Base Card  x  Factor Card
  const topY = box.y + 36;
  const halfW = (box.w - 36) / 2;
  const topH = 220;

  ctx.save();
  ctx.translate(box.x + halfW / 2, topY + topH / 2);
  ctx.scale(p1, p1);
  drawCard(ctx, -halfW / 2, -topH / 2, halfW, topH, getSurfaceCardOpts(art));
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText('INPUT', 0, -48);
  const s1 = fitFontSize(ctx, baseText, art.fonts.mono, 900, halfW - 36, 56, 30);
  ctx.font = fontSpec(900, s1, art.fonts.mono);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.fillText(baseText, 0, 22);
  ctx.restore();

  ctx.save();
  ctx.translate(box.x + halfW + 36 + halfW / 2, topY + topH / 2);
  ctx.scale(p2, p2);
  drawCard(ctx, -halfW / 2, -topH / 2, halfW, topH, getSurfaceCardOpts(art, art.palette.secondary));
  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText('MULTIPLIER', 0, -48);
  const s2 = fitFontSize(ctx, factorText, art.fonts.mono, 900, halfW - 36, 56, 30);
  ctx.font = fontSpec(900, s2, art.fonts.mono);
  ctx.fillStyle = art.palette.textPrimary;
  ctx.fillText(factorText, 0, 22);
  ctx.restore();

  // Animated downward arrow
  const arrowY = topY + topH + 38;
  ctx.save();
  ctx.strokeStyle = art.palette.accent;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(box.x + box.w / 2, arrowY - 12);
  ctx.lineTo(box.x + box.w / 2, arrowY + 46);
  ctx.moveTo(box.x + box.w / 2 - 20, arrowY + 26);
  ctx.lineTo(box.x + box.w / 2, arrowY + 48);
  ctx.lineTo(box.x + box.w / 2 + 20, arrowY + 26);
  ctx.stroke();
  ctx.restore();

  // Hero Result Card
  const resY = arrowY + 74;
  const resH = Math.max(250, box.y + box.h - resY - 26);
  ctx.save();
  ctx.translate(box.x + box.w / 2, resY + resH / 2);
  ctx.scale(p3, p3);
  drawCard(ctx, -box.w / 2, -resH / 2, box.w, resH, getSurfaceCardOpts(art, art.palette.accent));
  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(800, 28, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, subNote.toUpperCase(), box.w - 80), 0, -resH * 0.25);

  const s3 = fitFontSize(ctx, resultText, art.fonts.mono, 900, box.w - 88, 108, 46);
  ctx.font = fontSpec(900, s3, art.fonts.mono);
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
  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.38;
  const radius = Math.min(box.w * 0.3, box.h * 0.28);
  const sweepAll = easeOutExpo(clamp((progress - 0.06) / 0.56, 0, 1)) * Math.PI * 2;

  let curA = -Math.PI / 2;
  slices.forEach((sl, idx) => {
    const share = (Math.max(1, Number(sl.pct) || 10) / total) * sweepAll;
    const midA = curA + share / 2;
    const explode = idx === 0 ? 14 : 4;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(midA) * explode, cy + Math.sin(midA) * explode);
    ctx.arc(cx + Math.cos(midA) * explode, cy + Math.sin(midA) * explode, radius, curA, curA + share);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = art.palette.surface;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
    curA += share;
  });

  // Legend pills below pie
  const legY = cy + radius + 54;
  const cols = 2;
  const cellW = (box.w - 96) / cols;
  slices.forEach((sl, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const lx = box.x + 48 + c * cellW;
    const ly = legY + r * 62;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    drawRoundedRect(ctx, lx, ly, 26, 26, 7);
    ctx.fillStyle = col;
    ctx.fill();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 28, art.fonts.body);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateWithEllipsis(ctx, `${sl.label} (${Math.round(Number(sl.pct) || 0)}%)`, cellW - 44),
      lx + 38,
      ly + 14
    );
    ctx.restore();
  });
};
