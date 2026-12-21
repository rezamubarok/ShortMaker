import {
  clamp,
  drawCard,
  drawRoundedRect,
  easeOutCubic,
  hexToRgba,
  lerp,
  springPop,
  stagger,
} from '../mathAndSpring';
import { drawVectorIcon } from '../svgVectorRenderer';
import { fontSpec, truncateWithEllipsis } from '../typographyEngine';
import {
  drawAccentGlowDot,
  getSurfaceCardOpts,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderFlowchartNetwork: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const nodes = safeArray<{ id?: string; label: string; accent?: boolean }>(scene.moduleData.nodes, [
    { label: 'Trigger' },
    { label: 'Process' },
    { label: 'Feedback' },
    { label: 'Outcome', accent: true },
  ]).slice(0, 5);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const positions = nodes.map((_, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const totalRows = Math.ceil(nodes.length / 2);
    const isLastOdd = idx === nodes.length - 1 && nodes.length % 2 === 1;
    const x = isLastOdd ? box.x + box.w / 2 : box.x + box.w * (col === 0 ? 0.29 : 0.71);
    const y = box.y + 120 + ((box.h - 240) / Math.max(1, totalRows - 1 || 1)) * row;
    return { x, y };
  });

  // Draw sequential animated edges + glowing signal packets
  const edges = safeArray<[number, number]>(
    scene.moduleData.edges,
    nodes.slice(0, -1).map((_, i) => [i, i + 1] as [number, number])
  );

  edges.forEach(([fromIdx, toIdx], ei) => {
    const a = positions[fromIdx];
    const b = positions[toIdx];
    if (!a || !b) return;
    const ep = easeOutCubic(clamp((progress - 0.12 - ei * 0.1) / 0.32, 0, 1));
    ctx.save();
    ctx.strokeStyle = hexToRgba(art.palette.primary, 0.55);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(lerp(a.x, b.x, ep), lerp(a.y, b.y, ep));
    ctx.stroke();

    // Flowing signal pulse
    const u = (progress * 1.5 + ei * 0.25) % 1;
    drawAccentGlowDot(ctx, lerp(a.x, b.x, u), lerp(a.y, b.y, u), 9, art.palette.accent);
    ctx.restore();
  });

  // Draw nodes on top
  nodes.forEach((n, idx) => {
    const pos = positions[idx];
    const p = springPop(stagger(progress, idx, 0.1, 0.3));
    const nw = 320;
    const nh = 104;
    const col = n.accent ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(p, p);
    drawRoundedRect(ctx, -nw / 2, -nh / 2, nw, nh, 22);
    ctx.fillStyle = n.accent ? art.palette.accent : art.palette.bgSecondary;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = n.accent ? '#0F172A' : art.palette.textPrimary;
    ctx.font = fontSpec(800, 30, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(n.label || ''), nw - 32), 0, 2);
    ctx.restore();
  });
};

export const renderCycleWheel: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const centerText = String(scene.moduleData.centerText || 'LOOP');
  const steps = safeArray<string>(scene.moduleData.steps, ['Cue', 'Craving', 'Action', 'Reward']).slice(0, 5);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.49;
  const orbitR = Math.min(box.w, box.h) * 0.31;
  const rot = progress * 0.45;

  // Orbit ring with directional arrows
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.45);
  ctx.lineWidth = 7;
  ctx.setLineDash([22, 14]);
  ctx.lineDashOffset = -progress * 180;
  ctx.beginPath();
  ctx.arc(cx, cy, orbitR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center core hub
  const cp = springPop(clamp(progress / 0.25, 0, 1));
  ctx.beginPath();
  ctx.arc(cx, cy, 96 * cp, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.primary;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(900, 30, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, centerText.toUpperCase(), 164), cx, cy + 1);

  // Orbit step pills
  steps.forEach((step, idx) => {
    const ang = -Math.PI / 2 + (idx / steps.length) * Math.PI * 2 + rot;
    const sx = cx + Math.cos(ang) * orbitR;
    const sy = cy + Math.sin(ang) * orbitR;
    const p = springPop(stagger(progress, idx, 0.1, 0.3));
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(p, p);
    drawRoundedRect(ctx, -112, -44, 224, 88, 22);
    ctx.fillStyle = art.palette.surface;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 26, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(step), 196), 0, 1);
    ctx.restore();
  });

  ctx.restore();
};

export const renderAnatomySpotlight: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const coreLabel = String(scene.moduleData.coreLabel || 'CORE SYSTEM');
  const iconKind = String(scene.moduleData.iconKind || 'brain');
  const callouts = safeArray<{ label: string; value?: string }>(scene.moduleData.callouts, [
    { label: 'Focus Zone', value: '-40%' },
    { label: 'Memory Sync', value: 'SLOW' },
    { label: 'Recovery', value: 'BLOCKED' },
  ]).slice(0, 4);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.47;

  // Radar focus rings
  for (let r = 1; r <= 2; r++) {
    ctx.strokeStyle = hexToRgba(art.palette.primary, 0.2);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 130 + r * 54 + Math.sin(progress * 6 + r) * 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawVectorIcon(ctx, iconKind, cx, cy, 118, art, clamp(progress / 0.35, 0, 1));

  // Core caption under icon
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, coreLabel.toUpperCase(), 300), cx, cy + 160);

  // Corner callout pointers
  const anchors = [
    { x: box.x + 175, y: box.y + 125 },
    { x: box.x + box.w - 175, y: box.y + 125 },
    { x: box.x + 175, y: box.y + box.h - 135 },
    { x: box.x + box.w - 175, y: box.y + box.h - 135 },
  ];

  callouts.forEach((c, idx) => {
    const a = anchors[idx % anchors.length];
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.strokeStyle = hexToRgba(col, 0.7);
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(cx + (a.x > cx ? 95 : -95), cy + (a.y > cy ? 65 : -65));
    ctx.lineTo(lerp(cx, a.x, easeOutCubic(clamp(p, 0, 1))), lerp(cy, a.y, easeOutCubic(clamp(p, 0, 1))));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(a.x, a.y);
    ctx.scale(p, p);
    drawRoundedRect(ctx, -142, -50, 284, 100, 18);
    ctx.fillStyle = art.palette.bgSecondary;
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.font = fontSpec(900, 30, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(c.value || 'ACTIVE'), 250), 0, -14);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 24, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, String(c.label || ''), 256), 0, 22);
    ctx.restore();
  });
};

export const renderGeoRadarPing: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const radarLabel = String(scene.moduleData.radarLabel || 'GLOBAL SIGNAL');
  const pings = safeArray<{ label: string; x: number; y: number; active?: boolean }>(
    scene.moduleData.pings,
    [
      { label: 'US', x: 0.28, y: 0.36, active: true },
      { label: 'EU', x: 0.56, y: 0.32 },
      { label: 'ASIA', x: 0.76, y: 0.56, active: true },
    ]
  ).slice(0, 5);

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;
  const maxR = Math.min(box.w, box.h) * 0.39;

  ctx.save();
  // Radar concentric circles + crosshairs
  for (let i = 1; i <= 4; i++) {
    ctx.strokeStyle = hexToRgba(art.palette.secondary, 0.24);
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

  // Rotating radar sweep wedge
  const sweepA = progress * Math.PI * 4 - Math.PI / 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, maxR, sweepA - 0.55, sweepA);
  ctx.closePath();
  ctx.fillStyle = hexToRgba(art.palette.secondary, 0.22);
  ctx.fill();

  // Pings
  pings.forEach((pg, idx) => {
    const px = box.x + 90 + clamp(Number(pg.x) || 0.5, 0.1, 0.9) * (box.w - 180);
    const py = box.y + 100 + clamp(Number(pg.y) || 0.5, 0.12, 0.85) * (box.h - 220);
    const ripple = (progress * 2.2 + idx * 0.3) % 1;
    const col = pg.active ? art.palette.accent : art.palette.primary;

    ctx.strokeStyle = hexToRgba(col, 1 - ripple);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, 14 + ripple * 52, 0, Math.PI * 2);
    ctx.stroke();

    drawAccentGlowDot(ctx, px, py, 11, col);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 26, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, String(pg.label || ''), 160), px, py - 24);
  });

  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(800, 26, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(radarLabel.toUpperCase(), cx, box.y + box.h - 72);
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
  const totalH = box.h - 70;
  const tierH = (totalH - gap * (tiers.length - 1)) / tiers.length;
  const startY = box.y + 30;

  tiers.forEach((tier, idx) => {
    // Animate bottom foundation up to top peak!
    const revIdx = tiers.length - 1 - idx;
    const p = springPop(stagger(progress, revIdx, 0.12, 0.3));
    const y = startY + idx * (tierH + gap);

    const wTop = lerp(120, box.w - 40, idx / tiers.length) * p;
    const wBot = lerp(120, box.w - 40, (idx + 1) / tiers.length) * p;
    const col = idx === 0 ? art.palette.accent : pickSeriesColor(art, idx);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - wTop / 2, y);
    ctx.lineTo(cx + wTop / 2, y);
    ctx.lineTo(cx + wBot / 2, y + tierH);
    ctx.lineTo(cx - wBot / 2, y + tierH);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();

    ctx.fillStyle = idx === 0 ? '#0F172A' : '#FFFFFF';
    ctx.font = fontSpec(800, 32, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(tier.label || ''), Math.max(120, wBot - 36)), cx, y + tierH * (tier.sub ? 0.42 : 0.52));

    if (tier.sub) {
      ctx.font = fontSpec(700, 23, art.fonts.mono);
      ctx.fillStyle = idx === 0 ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.85)';
      ctx.fillText(truncateWithEllipsis(ctx, String(tier.sub), Math.max(110, wBot - 40)), cx, y + tierH * 0.74);
    }
    ctx.restore();
  });
};
