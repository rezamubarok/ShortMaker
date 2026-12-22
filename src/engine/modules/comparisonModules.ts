import {
  clamp,
  drawCard,
  drawRoundedRect,
  easeInOutCubic,
  easeOutCubic,
  hexToRgba,
  lerp,
  springPop,
  stagger,
} from '../mathAndSpring';
import {
  drawAutoFitBoxText,
  fitFontSize,
  fontSpec,
  truncateWithEllipsis,
  wrapTextLines,
} from '../typographyEngine';
import {
  drawGlassPanel,
  drawStageAura,
  getSurfaceCardOpts,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderVersusSlam: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const leftTitle = String(scene.moduleData.leftTitle || 'OPTION A');
  const leftStat = String(scene.moduleData.leftStat || '1x');
  const leftPoints = safeArray<string>(scene.moduleData.leftPoints, ['Slower path', 'Higher friction']).slice(0, 3);
  const rightTitle = String(scene.moduleData.rightTitle || 'OPTION B');
  const rightStat = String(scene.moduleData.rightStat || '10x');
  const rightPoints = safeArray<string>(scene.moduleData.rightPoints, ['Faster growth', 'Compounds daily']).slice(0, 3);
  const winner = String(scene.moduleData.winner || 'right');

  const pLeft = springPop(clamp(progress / 0.28, 0, 1));
  const pRight = springPop(clamp((progress - 0.14) / 0.28, 0, 1));
  const pVs = springPop(clamp((progress - 0.22) / 0.26, 0, 1));

  const gap = 26;
  const colW = (box.w - gap) / 2;
  const maxPts = Math.max(leftPoints.length, rightPoints.length, 2);
  const colH = Math.min(box.h - 40, 395 + maxPts * 96);
  const topY = box.y + (box.h - colH) / 2;

  const drawSide = (
    x: number,
    slideFrom: number,
    p: number,
    title: string,
    stat: string,
    points: string[],
    isWinner: boolean,
    accentCol: string
  ) => {
    ctx.save();
    ctx.translate(lerp(slideFrom, 0, easeOutCubic(clamp(p, 0, 1))), 0);
    drawGlassPanel(ctx, x, topY, colW, colH, art, { accent: isWinner ? accentCol : undefined });

    // Top accent bar
    drawRoundedRect(ctx, x + 22, topY + 22, colW - 44, 14, 7);
    ctx.fillStyle = accentCol;
    ctx.fill();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 36, art.fonts.display);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, title.toUpperCase(), colW - 38), x + colW / 2, topY + 78);

    const statSz = fitFontSize(ctx, stat, art.fonts.mono, 900, colW - 44, 78, 36);
    ctx.font = fontSpec(900, statSz, art.fonts.mono);
    ctx.fillStyle = accentCol;
    ctx.fillText(stat, x + colW / 2, topY + 188);

    ctx.textAlign = 'left';
    points.forEach((pt, pi) => {
      const py = topY + 278 + pi * 92;
      ctx.fillStyle = accentCol;
      ctx.beginPath();
      ctx.arc(x + 36, py + 12, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = art.palette.textMuted;
      ctx.font = fontSpec(600, 27, art.fonts.body);
      const lines = wrapTextLines(ctx, String(pt), colW - 76, 2);
      lines.forEach((ln, li) => ctx.fillText(ln, x + 56, py + li * 34));
    });

    if (isWinner) {
      drawRoundedRect(ctx, x + colW / 2 - 86, topY + colH - 72, 172, 46, 999);
      ctx.fillStyle = art.palette.success;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = fontSpec(800, 24, art.fonts.mono);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ WINNER', x + colW / 2, topY + colH - 49);
    }
    ctx.restore();
  };

  drawSide(box.x, -180, pLeft, leftTitle, leftStat, leftPoints, winner === 'left', art.palette.danger);
  drawSide(box.x + colW + gap, 180, pRight, rightTitle, rightStat, rightPoints, winner === 'right', art.palette.success);

  // Center VS slam emblem
  ctx.save();
  ctx.translate(box.x + box.w / 2, topY + 170);
  ctx.scale(pVs, pVs);
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = art.palette.bgBase;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = fontSpec(900, 40, art.fonts.display);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', 0, 2);
  ctx.restore();
};

export const renderRankedLeaderboard: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const rows = safeArray<{ rank: string | number; title: string; tag: string; scorePct?: number }>(
    scene.moduleData.rows,
    [
      { rank: 1, title: 'Anchor Pricing', tag: 'HIGHEST LIFT', scorePct: 95 },
      { rank: 2, title: 'Decoy Tier', tag: 'CONVERSION', scorePct: 78 },
      { rank: 3, title: 'Scarcity Timer', tag: 'URGENCY', scorePct: 62 },
    ]
  ).slice(0, 5);

  const gap = 20;
  const rowH = Math.min(148, (box.h - 40 - gap * (rows.length - 1)) / rows.length);
  const startY = box.y + (box.h - (rowH * rows.length + gap * (rows.length - 1))) / 2;

  rows.forEach((r, idx) => {
    const p = springPop(stagger(progress, idx, 0.09, 0.3));
    const y = startY + idx * (rowH + gap);
    const col = idx === 0 ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(lerp(-90, 0, easeOutCubic(clamp(p, 0, 1))), 0);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    drawGlassPanel(ctx, box.x, y, box.w, rowH, art, { accent: idx === 0 ? art.palette.accent : undefined });

    // Rank medal square
    drawRoundedRect(ctx, box.x + 24, y + 24, rowH - 48, rowH - 48, 18);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.fillStyle = idx === 0 ? '#0F172A' : '#FFFFFF';
    ctx.font = fontSpec(900, 44, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${r.rank ?? idx + 1}`, box.x + 24 + (rowH - 48) / 2, y + rowH / 2 + 2);

    const textX = box.x + rowH + 14;
    const maxRowTextW = box.w - rowH - 160;
    drawAutoFitBoxText(ctx, String(r.title || ''), textX, y + rowH * 0.36, maxRowTextW, rowH * 0.44, {
      family: art.fonts.body,
      weight: 800,
      maxFontSize: 32,
      minFontSize: 20,
      maxLines: 2,
      align: 'left',
      color: art.palette.textPrimary,
    });

    drawAutoFitBoxText(ctx, String(r.tag || ''), textX, y + rowH * 0.76, maxRowTextW, rowH * 0.28, {
      family: art.fonts.mono,
      weight: 700,
      maxFontSize: 22,
      minFontSize: 16,
      maxLines: 1,
      align: 'left',
      color: art.palette.textMuted,
    });

    if (typeof r.scorePct === 'number') {
      ctx.fillStyle = col;
      ctx.font = fontSpec(900, 34, art.fonts.mono);
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(r.scorePct)}%`, box.x + box.w - 34, y + rowH / 2 + 2);
    }

    ctx.restore();
  });
};

export const renderTimelineVertical: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const events = safeArray<{ yearOrStep: string; title: string; detail?: string }>(
    scene.moduleData.events,
    [
      { yearOrStep: '2016', title: 'Early Spark', detail: 'First breakthrough' },
      { yearOrStep: '2020', title: 'Rapid Scaling', detail: '10x adoption wave' },
      { yearOrStep: '2025', title: 'Market Leader', detail: 'Dominant platform' },
    ]
  ).slice(0, 4);

  const spineX = box.x + 110;
  const topY = box.y + 36;
  const botY = box.y + box.h - 56;
  const drawLineP = easeOutCubic(clamp(progress / 0.55, 0, 1));

  // Spine vertical line
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.35);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(spineX, topY);
  ctx.lineTo(spineX, lerp(topY, botY, drawLineP));
  ctx.stroke();
  ctx.restore();

  const gap = 24;
  const itemH = Math.min(170, (botY - topY - gap * (events.length - 1)) / events.length);

  events.forEach((ev, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.32));
    const y = topY + idx * (itemH + gap);
    const cy = y + itemH / 2;
    const col = pickSeriesColor(art, idx);

    // Node circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(spineX, cy, 24 * p, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = art.palette.bgBase;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Year/Step label left of spine
    ctx.fillStyle = col;
    ctx.font = fontSpec(900, 26, art.fonts.mono);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(ev.yearOrStep || ''), 92), spineX - 34, cy);

    // Event card right of spine
    const cardX = spineX + 48;
    const cardW = box.x + box.w - cardX;
    ctx.translate(lerp(60, 0, easeOutCubic(clamp(p, 0, 1))), 0);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);
    drawCard(ctx, cardX, y, cardW, itemH, getSurfaceCardOpts(art));

    drawAutoFitBoxText(
      ctx,
      String(ev.title || ''),
      cardX + 26,
      y + itemH * (ev.detail ? 0.34 : 0.5),
      cardW - 52,
      itemH * (ev.detail ? 0.44 : 0.72),
      {
        family: art.fonts.body,
        weight: 800,
        maxFontSize: 30,
        minFontSize: 19,
        maxLines: 2,
        align: 'left',
        color: art.palette.textPrimary,
      }
    );

    if (ev.detail) {
      drawAutoFitBoxText(
        ctx,
        String(ev.detail),
        cardX + 26,
        y + itemH * 0.74,
        cardW - 52,
        itemH * 0.36,
        {
          family: art.fonts.body,
          weight: 600,
          maxFontSize: 24,
          minFontSize: 16,
          maxLines: 2,
          align: 'left',
          color: art.palette.textMuted,
        }
      );
    }
    ctx.restore();
  });
};

export const renderBalanceScale: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const leftLabel = String(scene.moduleData.leftLabel || 'SHORT-TERM');
  const leftW = clamp(Number(scene.moduleData.leftWeight) || 3, 1, 10);
  const rightLabel = String(scene.moduleData.rightLabel || 'LONG-TERM');
  const rightW = clamp(Number(scene.moduleData.rightWeight) || 8, 1, 10);
  const verdict = String(scene.moduleData.verdict || '');

  drawStageAura(ctx, box.x + box.w / 2, box.y + box.h * 0.44, 380, art.palette.primary, 0.2);

  const cx = box.x + box.w / 2;
  const pivotY = box.y + box.h * 0.44;
  const targetAngle = ((rightW - leftW) / 10) * 0.34;
  const curAngle = targetAngle * springPop(clamp((progress - 0.14) / 0.52, 0, 1));
  const armLen = box.w * 0.34;

  ctx.save();
  // Stand base triangle
  ctx.fillStyle = art.palette.textMuted;
  ctx.beginPath();
  ctx.moveTo(cx, pivotY);
  ctx.lineTo(cx - 88, pivotY + 210);
  ctx.lineTo(cx + 88, pivotY + 210);
  ctx.closePath();
  ctx.fill();

  // Tilting beam
  ctx.save();
  ctx.translate(cx, pivotY);
  ctx.rotate(curAngle);
  drawRoundedRect(ctx, -armLen, -12, armLen * 2, 24, 12);
  ctx.fillStyle = art.palette.primary;
  ctx.fill();
  ctx.restore();

  // Left & Right hanging pans
  const drawPan = (side: -1 | 1, label: string, weight: number, color: string) => {
    const px = cx + Math.cos(curAngle) * armLen * side;
    const py = pivotY + Math.sin(curAngle) * armLen * side;
    const panY = py + 115;

    ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.4);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - 62, panY);
    ctx.moveTo(px, py);
    ctx.lineTo(px + 62, panY);
    ctx.stroke();

    drawRoundedRect(ctx, px - 122, panY, 244, 110, 20);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = fontSpec(800, 28, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, label.toUpperCase(), 216), px, panY + 42);
    ctx.font = fontSpec(900, 30, art.fonts.mono);
    ctx.fillText(`${weight}/10`, px, panY + 82);
  };

  drawPan(-1, leftLabel, leftW, leftW > rightW ? art.palette.success : art.palette.danger);
  drawPan(1, rightLabel, rightW, rightW >= leftW ? art.palette.success : art.palette.danger);

  // Center pin
  ctx.beginPath();
  ctx.arc(cx, pivotY, 22, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();

  if (verdict) {
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 32, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, verdict, box.w - 90), cx, box.y + box.h - 76);
  }
  ctx.restore();
};

export const renderBeforeAfterSlider: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const beforeTitle = String(scene.moduleData.beforeTitle || 'BEFORE');
  const beforeMetric = String(scene.moduleData.beforeMetric || 'Manual');
  const afterTitle = String(scene.moduleData.afterTitle || 'AFTER');
  const afterMetric = String(scene.moduleData.afterMetric || '10x Faster');
  const badge = String(scene.moduleData.badge || 'TRANSFORMATION');

  const cardY = box.y + 30;
  const cardH = box.h - 70;
  const wipeRatio = easeInOutCubic(clamp((progress - 0.14) / 0.56, 0, 1));
  const splitX = box.x + box.w * lerp(0.84, 0.16, wipeRatio);

  // Left (Before) full card underneath
  drawCard(ctx, box.x, cardY, box.w, cardH, getSurfaceCardOpts(art, art.palette.danger));
  ctx.save();
  ctx.fillStyle = hexToRgba(art.palette.danger, 0.14);
  drawRoundedRect(ctx, box.x, cardY, box.w, cardH, 26);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = art.palette.danger;
  ctx.font = fontSpec(800, 34, art.fonts.mono);
  ctx.fillText(beforeTitle.toUpperCase(), box.x + box.w * 0.34, cardY + cardH * 0.34);
  ctx.fillStyle = art.palette.textPrimary;
  const bs = fitFontSize(ctx, beforeMetric, art.fonts.display, 800, box.w * 0.55, 76, 36);
  ctx.font = fontSpec(800, bs, art.fonts.display);
  ctx.fillText(beforeMetric, box.x + box.w * 0.34, cardY + cardH * 0.54);
  ctx.restore();

  // Clipped Right (After) card sweeping across!
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, cardY - 4, box.x + box.w - splitX + 4, cardH + 8);
  ctx.clip();

  drawCard(ctx, box.x, cardY, box.w, cardH, getSurfaceCardOpts(art, art.palette.success));
  ctx.fillStyle = hexToRgba(art.palette.success, 0.18);
  drawRoundedRect(ctx, box.x, cardY, box.w, cardH, 26);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = art.palette.success;
  ctx.font = fontSpec(800, 36, art.fonts.mono);
  ctx.fillText(afterTitle.toUpperCase(), box.x + box.w * 0.54, cardY + cardH * 0.34);
  ctx.fillStyle = art.palette.textPrimary;
  const as = fitFontSize(ctx, afterMetric, art.fonts.display, 900, box.w * 0.72, 92, 42);
  ctx.font = fontSpec(900, as, art.fonts.display);
  ctx.fillText(afterMetric, box.x + box.w * 0.54, cardY + cardH * 0.55);

  drawRoundedRect(ctx, box.x + box.w * 0.54 - 140, cardY + cardH * 0.72, 280, 52, 999);
  ctx.fillStyle = art.palette.success;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(800, 24, art.fonts.mono);
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, badge.toUpperCase(), 240), box.x + box.w * 0.54, cardY + cardH * 0.72 + 26);
  ctx.restore();

  // Glowing animated divider handle
  ctx.save();
  ctx.strokeStyle = art.palette.accent;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(splitX, cardY);
  ctx.lineTo(splitX, cardY + cardH);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(splitX, cardY + cardH / 2, 34, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = fontSpec(900, 28, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⇄', splitX, cardY + cardH / 2 + 1);
  ctx.restore();
};

export const renderVennOrbit: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const circles = safeArray<string>(scene.moduleData.circles, ['Skill', 'Timing', 'Leverage']).slice(0, 3);
  const centerLabel = String(scene.moduleData.centerLabel || 'WIN');

  drawStageAura(ctx, box.x + box.w / 2, box.y + box.h * 0.5, 400, art.palette.primary, 0.22);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.5;
  const r = Math.min(box.w, box.h) * 0.25;
  const spreadP = easeOutCubic(clamp((progress - 0.08) / 0.48, 0, 1));
  const dist = lerp(r * 1.1, r * 0.58, spreadP);

  circles.forEach((label, idx) => {
    const angle =
      circles.length === 2
        ? idx === 0
          ? Math.PI
          : 0
        : -Math.PI / 2 + (idx * Math.PI * 2) / 3;
    const ox = cx + Math.cos(angle) * dist;
    const oy = cy + Math.sin(angle) * dist;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(col, 0.28);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = col;
    ctx.stroke();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 30, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateWithEllipsis(ctx, String(label), r * 1.35),
      cx + Math.cos(angle) * (dist + r * 0.35),
      cy + Math.sin(angle) * (dist + r * 0.35)
    );
    ctx.restore();
  });

  // Glowing center sweet-spot badge
  const cp = springPop(clamp((progress - 0.44) / 0.28, 0, 1));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(cp, cp);
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = fontSpec(900, 28, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, centerLabel.toUpperCase(), 128), 0, 1);
  ctx.restore();
};
