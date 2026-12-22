import {
  clamp,
  drawRoundedRect,
  easeOutCubic,
  hexToRgba,
  lerp,
  springPop,
  stagger,
} from '../mathAndSpring';
import { drawVectorIcon } from '../svgVectorRenderer';
import { drawAutoFitBoxText, fontSpec, truncateWithEllipsis } from '../typographyEngine';
import {
  drawAccentGlowDot,
  drawGlassPanel,
  drawStageAura,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderFlowchartNetwork: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const nodes = safeArray<{ id?: string; label: string; accent?: boolean }>(scene.moduleData.nodes, [
    { label: 'Trigger' },
    { label: 'Process' },
    { label: 'Feedback' },
    { label: 'Outcome', accent: true },
  ]).slice(0, 5);

  drawStageAura(ctx, box.x + box.w / 2, box.y + box.h / 2, 420, art.palette.primary, 0.16);

  const positions = nodes.map((_, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const totalRows = Math.ceil(nodes.length / 2);
    const isLastOdd = idx === nodes.length - 1 && nodes.length % 2 === 1;
    const x = isLastOdd ? box.x + box.w / 2 : box.x + box.w * (col === 0 ? 0.27 : 0.73);
    const y = box.y + 92 + ((box.h - 196) / Math.max(1, totalRows - 1 || 1)) * row;
    return { x, y };
  });

  const edges = safeArray<[number, number]>(
    scene.moduleData.edges,
    nodes.slice(0, -1).map((_, i) => [i, i + 1] as [number, number])
  );

  edges.forEach(([fromIdx, toIdx], ei) => {
    const a = positions[fromIdx];
    const b = positions[toIdx];
    if (!a || !b) return;
    const ep = easeOutCubic(clamp((progress - 0.1 - ei * 0.1) / 0.32, 0, 1));
    ctx.save();
    ctx.strokeStyle = hexToRgba(art.palette.primary, 0.58);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(lerp(a.x, b.x, ep), lerp(a.y, b.y, ep));
    ctx.stroke();

    const u = (timeSec * 0.8 + ei * 0.28) % 1;
    drawAccentGlowDot(ctx, lerp(a.x, b.x, u), lerp(a.y, b.y, u), 10, art.palette.accent);
    ctx.restore();
  });

  nodes.forEach((n, idx) => {
    const pos = positions[idx];
    const p = springPop(stagger(progress, idx, 0.1, 0.3));
    const nw = 340;
    const nh = 112;
    const col = n.accent ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(p, p);
    if (n.accent) {
      ctx.shadowColor = hexToRgba(art.palette.accent, 0.45);
      ctx.shadowBlur = 28;
      drawRoundedRect(ctx, -nw / 2, -nh / 2, nw, nh, 24);
      ctx.fillStyle = art.palette.accent;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      drawGlassPanel(ctx, -nw / 2, -nh / 2, nw, nh, art, { accent: col, radius: 24 });
    }

    drawAutoFitBoxText(ctx, String(n.label || ''), 0, 1, nw - 36, nh - 20, {
      family: art.fonts.body,
      weight: 800,
      maxFontSize: 29,
      minFontSize: 18,
      maxLines: 2,
      color: n.accent ? '#0F172A' : art.palette.textPrimary,
    });
    ctx.restore();
  });
};

export const renderCycleWheel: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const centerText = String(scene.moduleData.centerText || 'LOOP');
  const steps = safeArray<string>(scene.moduleData.steps, ['Cue', 'Craving', 'Action', 'Reward']).slice(0, 5);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.49;
  const orbitR = Math.min(box.w, box.h) * 0.34;
  const rot = timeSec * 0.22;

  drawStageAura(ctx, cx, cy, orbitR * 1.45, art.palette.primary, 0.22);

  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.55);
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 14]);
  ctx.lineDashOffset = -timeSec * 65;
  ctx.beginPath();
  ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const cp = springPop(clamp(progress / 0.25, 0, 1));
  ctx.save();
  ctx.shadowColor = hexToRgba(art.palette.primary, 0.5);
  ctx.shadowBlur = 32;
  ctx.beginPath();
  ctx.arc(cx, cy, 102 * cp, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.primary;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(800, 32, 'Outfit');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, centerText.toUpperCase(), 176), cx, cy + 1);

  steps.forEach((step, idx) => {
    const ang = -Math.PI / 2 + (idx / steps.length) * Math.PI * 2 + rot;
    const sx = cx + Math.cos(ang) * orbitR;
    const sy = cy + Math.sin(ang) * orbitR;
    const p = springPop(stagger(progress, idx, 0.1, 0.3));
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(p, p);
    drawGlassPanel(ctx, -118, -46, 236, 92, art, { accent: col, radius: 22 });

    drawAutoFitBoxText(ctx, String(step), 0, 1, 210, 74, {
      family: art.fonts.body,
      weight: 800,
      maxFontSize: 25,
      minFontSize: 16,
      maxLines: 2,
      color: art.palette.textPrimary,
    });
    ctx.restore();
  });

  ctx.restore();
};

export const renderAnatomySpotlight: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const coreLabel = String(scene.moduleData.coreLabel || 'CORE SYSTEM');
  const iconKind = String(scene.moduleData.iconKind || 'brain');
  const callouts = safeArray<{ label: string; value?: string }>(scene.moduleData.callouts, [
    { label: 'Focus Zone', value: '-40%' },
    { label: 'Memory Sync', value: 'SLOW' },
    { label: 'Recovery', value: 'BLOCKED' },
  ]).slice(0, 4);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.47;

  drawStageAura(ctx, cx, cy, 350, art.palette.primary, 0.28);

  for (let r = 1; r <= 3; r++) {
    ctx.strokeStyle = hexToRgba(r === 1 ? art.palette.accent : art.palette.primary, 0.28 / r + 0.08);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 118 + r * 54 + Math.sin(timeSec * 3.2 + r) * 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawVectorIcon(ctx, iconKind, cx, cy, 128, art, clamp(progress / 0.34, 0, 1));

  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 25, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, coreLabel.toUpperCase(), 320), cx, cy + 174);

  const anchors = [
    { x: box.x + 165, y: box.y + 105 },
    { x: box.x + box.w - 165, y: box.y + 105 },
    { x: box.x + 165, y: box.y + box.h - 115 },
    { x: box.x + box.w - 165, y: box.y + box.h - 115 },
  ];

  callouts.forEach((c, idx) => {
    const a = anchors[idx % anchors.length];
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.strokeStyle = hexToRgba(col, 0.78);
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(cx + (a.x > cx ? 105 : -105), cy + (a.y > cy ? 65 : -65));
    ctx.lineTo(lerp(cx, a.x, easeOutCubic(clamp(p, 0, 1))), lerp(cy, a.y, easeOutCubic(clamp(p, 0, 1))));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(a.x, a.y);
    ctx.scale(p, p);
    drawGlassPanel(ctx, -148, -52, 296, 104, art, { accent: col, radius: 20 });

    drawAutoFitBoxText(ctx, String(c.value || 'ACTIVE'), 0, -16, 262, 38, {
      family: 'Outfit',
      weight: 800,
      maxFontSize: 30,
      minFontSize: 18,
      maxLines: 1,
      color: col,
    });
    drawAutoFitBoxText(ctx, String(c.label || ''), 0, 22, 266, 40, {
      family: art.fonts.body,
      weight: 700,
      maxFontSize: 23,
      minFontSize: 16,
      maxLines: 2,
      color: art.palette.textPrimary,
    });
    ctx.restore();
  });
};

export const renderGeoRadarPing: ModuleRendererFn = ({ ctx, scene, art, timeSec, box }) => {
  const radarLabel = String(scene.moduleData.radarLabel || 'GLOBAL SIGNAL');
  const pings = safeArray<{ label: string; x: number; y: number; active?: boolean }>(
    scene.moduleData.pings,
    [
      { label: 'US', x: 0.28, y: 0.36, active: true },
      { label: 'EU', x: 0.56, y: 0.32 },
      { label: 'ASIA', x: 0.76, y: 0.56, active: true },
    ]
  ).slice(0, 5);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.47;
  const maxR = Math.min(box.w, box.h) * 0.43;

  drawStageAura(ctx, cx, cy, maxR * 1.2, art.palette.secondary, 0.2);

  ctx.save();
  for (let i = 1; i <= 4; i++) {
    ctx.strokeStyle = hexToRgba(art.palette.secondary, 0.28);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, (maxR / 4) * i, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - maxR, cy);
  ctx.lineTo(cx + maxR, cy);
  ctx.moveTo(cx, cy - maxR);
  ctx.lineTo(cx, cy + maxR);
  ctx.stroke();

  const sweepA = timeSec * 1.8 - Math.PI / 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, maxR, sweepA - 0.65, sweepA);
  ctx.closePath();
  ctx.fillStyle = hexToRgba(art.palette.secondary, 0.26);
  ctx.fill();

  pings.forEach((pg, idx) => {
    const px = box.x + 80 + clamp(Number(pg.x) || 0.5, 0.1, 0.9) * (box.w - 160);
    const py = box.y + 80 + clamp(Number(pg.y) || 0.5, 0.12, 0.84) * (box.h - 190);
    const ripple = (timeSec * 0.85 + idx * 0.3) % 1;
    const col = pg.active ? art.palette.accent : art.palette.primary;

    ctx.strokeStyle = hexToRgba(col, 1 - ripple);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, 14 + ripple * 58, 0, Math.PI * 2);
    ctx.stroke();

    drawAccentGlowDot(ctx, px, py, 12, col);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 27, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(pg.label || ''), 170), px, py - 26);
  });

  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(800, 26, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(radarLabel.toUpperCase(), cx, box.y + box.h - 46);
  ctx.restore();
};

export const renderHierarchyPyramid: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const tiers = safeArray<{ label: string; sub?: string }>(scene.moduleData.tiers, [
    { label: 'Peak Mastery', sub: 'Top 1%' },
    { label: 'Systems', sub: 'Compounding' },
    { label: 'Daily Habits', sub: 'Consistency' },
    { label: 'Foundation', sub: 'Core Skills' },
  ]).slice(0, 4);

  const cx = box.x + box.w / 2;
  const gap = 16;
  const totalH = box.h - 46;
  const tierH = (totalH - gap * (tiers.length - 1)) / tiers.length;
  const startY = box.y + 18;

  tiers.forEach((tier, idx) => {
    const revIdx = tiers.length - 1 - idx;
    const p = springPop(stagger(progress, revIdx, 0.12, 0.3));
    const y = startY + idx * (tierH + gap);

    const wTop = lerp(140, box.w - 30, idx / tiers.length) * p;
    const wBot = lerp(140, box.w - 30, (idx + 1) / tiers.length) * p;
    const col = idx === 0 ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    ctx.shadowColor = hexToRgba(col, 0.35);
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(cx - wTop / 2, y);
    ctx.lineTo(cx + wTop / 2, y);
    ctx.lineTo(cx + wBot / 2, y + tierH);
    ctx.lineTo(cx - wBot / 2, y + tierH);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = idx === 0 ? '#0F172A' : '#FFFFFF';
    ctx.font = fontSpec(800, 32, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      truncateWithEllipsis(ctx, String(tier.label || ''), Math.max(120, wBot - 36)),
      cx,
      y + tierH * (tier.sub ? 0.42 : 0.52)
    );

    if (tier.sub) {
      ctx.font = fontSpec(700, 23, art.fonts.mono);
      ctx.fillStyle = idx === 0 ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.85)';
      ctx.fillText(truncateWithEllipsis(ctx, String(tier.sub), Math.max(110, wBot - 40)), cx, y + tierH * 0.74);
    }
    ctx.restore();
  });
};
