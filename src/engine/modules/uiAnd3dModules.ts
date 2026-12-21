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
import { fitFontSize, fontSpec, truncateWithEllipsis, wrapTextLines } from '../typographyEngine';
import {
  getSurfaceCardOpts,
  pickSeriesColor,
  safeArray,
  type ModuleRendererFn,
} from './types';

export const renderTiltedPhoneMockup: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const appName = String(scene.moduleData.appName || 'APP STUDIO');
  const screenTitle = String(scene.moduleData.screenTitle || 'Live Dashboard');
  const metricBig = String(scene.moduleData.metricBig || '+248%');
  const cards = safeArray<{ title: string; value: string }>(scene.moduleData.cards, [
    { title: 'Active Reach', value: '1.4M' },
    { title: 'Conversion', value: '9.8%' },
  ]).slice(0, 3);
  const ctaText = String(scene.moduleData.ctaText || 'START NOW');

  const p = springPop(clamp(progress / 0.34, 0, 1));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.5;
  const phoneW = 430;
  const phoneH = Math.min(760, box.h - 48);
  const tilt = lerp(-0.14, 0.04, easeOutCubic(progress));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(p, p);
  ctx.rotate(tilt);

  // Pseudo-3D extruded side depth edge
  drawRoundedRect(ctx, -phoneW / 2 + 18, -phoneH / 2 + 18, phoneW, phoneH, 52);
  ctx.fillStyle = hexToRgba(art.palette.primary, 0.38);
  ctx.fill();

  // Phone bezel
  drawRoundedRect(ctx, -phoneW / 2, -phoneH / 2, phoneW, phoneH, 52);
  ctx.fillStyle = '#0B1020';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = art.palette.primary;
  ctx.stroke();

  // Inner screen
  const pad = 18;
  const sx = -phoneW / 2 + pad;
  const sy = -phoneH / 2 + pad;
  const sw = phoneW - pad * 2;
  const sh = phoneH - pad * 2;
  drawRoundedRect(ctx, sx, sy, sw, sh, 38);
  ctx.fillStyle = art.palette.surface;
  ctx.fill();

  // Dynamic Island notch
  drawRoundedRect(ctx, -56, sy + 16, 112, 26, 999);
  ctx.fillStyle = '#020617';
  ctx.fill();

  // App Header
  ctx.fillStyle = art.palette.primary;
  ctx.font = fontSpec(800, 22, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, appName.toUpperCase(), sw - 40), 0, sy + 72);

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(800, 32, art.fonts.body);
  ctx.fillText(truncateWithEllipsis(ctx, screenTitle, sw - 40), 0, sy + 114);

  // Hero metric banner
  drawRoundedRect(ctx, sx + 22, sy + 144, sw - 44, 134, 24);
  ctx.fillStyle = hexToRgba(art.palette.primary, 0.16);
  ctx.fill();
  const ms = fitFontSize(ctx, metricBig, art.fonts.mono, 900, sw - 70, 68, 34);
  ctx.font = fontSpec(900, ms, art.fonts.mono);
  ctx.fillStyle = art.palette.primary;
  ctx.textBaseline = 'middle';
  ctx.fillText(metricBig, 0, sy + 211);

  // Inner UI cards
  cards.forEach((c, idx) => {
    const cp = springPop(stagger(progress, idx + 1, 0.12, 0.28));
    const cyRow = sy + 302 + idx * 92;
    ctx.save();
    ctx.translate(0, (1 - cp) * 28);
    drawRoundedRect(ctx, sx + 22, cyRow, sw - 44, 76, 18);
    ctx.fillStyle = art.palette.bgSecondary;
    ctx.fill();
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(600, 23, art.fonts.body);
    ctx.textAlign = 'left';
    ctx.fillText(truncateWithEllipsis(ctx, String(c.title || ''), sw - 165), sx + 42, cyRow + 38);
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 26, art.fonts.mono);
    ctx.textAlign = 'right';
    ctx.fillText(truncateWithEllipsis(ctx, String(c.value || ''), 115), sx + sw - 42, cyRow + 38);
    ctx.restore();
  });

  // Animated CTA button + tap ripple at progress > 0.65
  const btnY = sy + sh - 92;
  drawRoundedRect(ctx, sx + 28, btnY, sw - 56, 64, 18);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = fontSpec(900, 26, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(truncateWithEllipsis(ctx, ctaText.toUpperCase(), sw - 84), 0, btnY + 33);

  if (progress > 0.62) {
    const rip = clamp((progress - 0.62) / 0.28, 0, 1);
    ctx.strokeStyle = hexToRgba('#FFFFFF', 1 - rip);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, btnY + 32, 18 + rip * 78, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
};

export const renderIsometricStack: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const layers = safeArray<{ label: string; tag?: string }>(scene.moduleData.layers, [
    { label: 'User Interface', tag: 'TOP LAYER' },
    { label: 'AI Engine', tag: 'CORE LOGIC' },
    { label: 'GPU Compute', tag: 'HARDWARE' },
    { label: 'Data Infrastructure', tag: 'BASE' },
  ]).slice(0, 4);

  const cx = box.x + box.w / 2;
  const rx = 310;
  const ry = 88;
  const thickness = 38;
  const stepY = Math.min(156, (box.h - 210) / Math.max(1, layers.length));
  const baseY = box.y + box.h - 150;

  // Render bottom-to-top so upper isometric plates cleanly overlap lower ones!
  for (let rev = 0; rev < layers.length; rev++) {
    const idx = layers.length - 1 - rev;
    const layer = layers[idx];
    const p = springPop(stagger(progress, rev, 0.12, 0.34));
    const y = baseY - rev * stepY - (1 - p) * 120;
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    // Left 3D extruded face
    ctx.beginPath();
    ctx.moveTo(cx - rx, y);
    ctx.lineTo(cx, y + ry);
    ctx.lineTo(cx, y + ry + thickness);
    ctx.lineTo(cx - rx, y + thickness);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(col, 0.65);
    ctx.fill();

    // Right 3D extruded face
    ctx.beginPath();
    ctx.moveTo(cx + rx, y);
    ctx.lineTo(cx, y + ry);
    ctx.lineTo(cx, y + ry + thickness);
    ctx.lineTo(cx + rx, y + thickness);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(col, 0.42);
    ctx.fill();

    // Top diamond face
    ctx.beginPath();
    ctx.moveTo(cx, y - ry);
    ctx.lineTo(cx + rx, y);
    ctx.lineTo(cx, y + ry);
    ctx.lineTo(cx - rx, y);
    ctx.closePath();
    ctx.fillStyle = art.palette.surface;
    ctx.fill();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = col;
    ctx.stroke();

    // Label on top diamond
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 30, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(layer.label || ''), 360), cx, y - 6);

    if (layer.tag) {
      ctx.fillStyle = col;
      ctx.font = fontSpec(800, 21, art.fonts.mono);
      ctx.fillText(truncateWithEllipsis(ctx, String(layer.tag).toUpperCase(), 260), cx, y + 26);
    }
    ctx.restore();
  }
};

export const renderChatCascade: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const messages = safeArray<{ sender: string; text: string; isRight?: boolean; badge?: string }>(
    scene.moduleData.messages,
    [
      { sender: 'You', text: 'Why is my focus gone by 2 PM?', isRight: true },
      { sender: 'Science', text: 'Under 6h sleep cuts prefrontal glucose by 35%.', isRight: false, badge: 'STUDY' },
      { sender: 'You', text: 'Even with 3 cups of coffee?', isRight: true },
    ]
  ).slice(0, 4);

  const gap = 24;
  const bubbleH = Math.min(182, (box.h - 40 - gap * (messages.length - 1)) / messages.length);
  const startY = box.y + (box.h - (bubbleH * messages.length + gap * (messages.length - 1))) / 2;

  messages.forEach((m, idx) => {
    const p = springPop(stagger(progress, idx, 0.14, 0.3));
    const y = startY + idx * (bubbleH + gap);
    const bw = box.w * 0.84;
    const bx = m.isRight ? box.x + box.w - bw : box.x;
    const bg = m.isRight ? art.palette.primary : art.palette.surface;
    const textCol = m.isRight ? '#FFFFFF' : art.palette.textPrimary;

    ctx.save();
    ctx.translate(bx + (m.isRight ? bw : 0), y + bubbleH / 2);
    ctx.scale(p, p);
    ctx.translate(-(bx + (m.isRight ? bw : 0)), -(y + bubbleH / 2));
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    drawCard(ctx, bx, y, bw, bubbleH, {
      ...getSurfaceCardOpts(art, m.isRight ? art.palette.primary : undefined),
      fill: bg,
      radius: 28,
    });

    ctx.fillStyle = m.isRight ? 'rgba(255,255,255,0.78)' : art.palette.primary;
    ctx.font = fontSpec(800, 23, art.fonts.mono);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(m.sender || 'Alert').toUpperCase(), bx + 30, y + 22);

    ctx.fillStyle = textCol;
    ctx.font = fontSpec(700, 30, art.fonts.body);
    const lines = wrapTextLines(ctx, String(m.text || ''), bw - 60, 2);
    lines.forEach((ln, li) => ctx.fillText(ln, bx + 30, y + 58 + li * 40));

    ctx.restore();
  });
};

export const renderSearchSpotlight: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const query = String(scene.moduleData.query || 'why does this happen?');
  const results = safeArray<{ title: string; tag: string }>(scene.moduleData.results, [
    { title: 'Hidden psychological anchor effect', tag: 'TOP MATCH' },
    { title: '2.4x higher impulse conversion rate', tag: 'DATA' },
    { title: 'Used by 89% of top subscription apps', tag: 'TREND' },
  ]).slice(0, 3);

  // Typing progress on searchbar
  const typeP = clamp(progress / 0.34, 0, 1);
  const typedText = query.slice(0, Math.max(1, Math.floor(query.length * typeP)));
  const cursorOn = Math.floor(progress * 10) % 2 === 0;

  const barY = box.y + 32;
  const barH = 104;
  drawCard(ctx, box.x, barY, box.w, barH, getSurfaceCardOpts(art, art.palette.primary));

  // Magnifying glass icon
  ctx.save();
  ctx.strokeStyle = art.palette.primary;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(box.x + 54, barY + barH / 2 - 4, 18, 0, Math.PI * 2);
  ctx.moveTo(box.x + 67, barY + barH / 2 + 9);
  ctx.lineTo(box.x + 80, barY + barH / 2 + 22);
  ctx.stroke();

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 34, art.fonts.body);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateWithEllipsis(ctx, `${typedText}${cursorOn && typeP < 1 ? '|' : ''}`, box.w - 130),
    box.x + 104,
    barY + barH / 2 + 2
  );
  ctx.restore();

  // Dropdown result cards
  const resStartY = barY + barH + 34;
  const gap = 22;
  const cardH = Math.min(156, (box.y + box.h - resStartY - 30 - gap * (results.length - 1)) / results.length);

  results.forEach((r, idx) => {
    const p = springPop(clamp((progress - 0.28 - idx * 0.1) / 0.28, 0, 1));
    const y = resStartY + idx * (cardH + gap);
    const col = pickSeriesColor(art, idx);

    ctx.save();
    ctx.translate(0, (1 - easeOutCubic(clamp(p, 0, 1))) * 46);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);
    drawCard(ctx, box.x, y, box.w, cardH, getSurfaceCardOpts(art));

    drawRoundedRect(ctx, box.x + 30, y + 22, 168, 36, 999);
    ctx.fillStyle = hexToRgba(col, 0.2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = fontSpec(800, 20, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(r.tag || 'RESULT').toUpperCase(), 144), box.x + 114, y + 40);

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 32, art.fonts.body);
    ctx.textAlign = 'left';
    ctx.fillText(truncateWithEllipsis(ctx, String(r.title || ''), box.w - 64), box.x + 30, y + cardH - 46);
    ctx.restore();
  });
};

export const renderSocialAlertCard: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const handle = String(scene.moduleData.handle || '@insider_report');
  const postText = String(scene.moduleData.postText || scene.narration);
  const likesText = String(scene.moduleData.likesText || '148K');
  const sharesText = String(scene.moduleData.sharesText || '32K');
  const tag = String(scene.moduleData.tag || 'VIRAL INSIGHT');

  const p = springPop(clamp(progress / 0.34, 0, 1));
  const cardH = Math.min(540, box.h - 90);
  const cardY = box.y + (box.h - cardH) / 2;

  ctx.save();
  ctx.translate(box.x + box.w / 2, cardY + cardH / 2);
  ctx.scale(p, p);
  ctx.translate(-(box.x + box.w / 2), -(cardY + cardH / 2));

  drawCard(ctx, box.x, cardY, box.w, cardH, getSurfaceCardOpts(art, art.palette.primary));

  // Avatar circle + verified badge
  ctx.beginPath();
  ctx.arc(box.x + 76, cardY + 76, 36, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.primary;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(900, 32, art.fonts.display);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(handle.replace('@', '').slice(0, 1).toUpperCase() || 'A', box.x + 76, cardY + 78);

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(800, 32, art.fonts.body);
  ctx.textAlign = 'left';
  ctx.fillText(truncateWithEllipsis(ctx, handle, 420), box.x + 132, cardY + 62);

  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(800, 22, art.fonts.mono);
  ctx.fillText(tag.toUpperCase(), box.x + 132, cardY + 98);

  // Post body
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 38, art.fonts.body);
  ctx.textBaseline = 'top';
  const lines = wrapTextLines(ctx, postText, box.w - 84, 4);
  lines.forEach((ln, li) => ctx.fillText(ln, box.x + 42, cardY + 156 + li * 52));

  // Engagement bar at bottom
  const barY = cardY + cardH - 84;
  ctx.strokeStyle = hexToRgba(art.palette.textPrimary, 0.14);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(box.x + 36, barY - 16);
  ctx.lineTo(box.x + box.w - 36, barY - 16);
  ctx.stroke();

  ctx.fillStyle = art.palette.danger;
  ctx.font = fontSpec(800, 32, art.fonts.mono);
  ctx.fillText(`♥ ${likesText}`, box.x + 42, barY + 6);

  ctx.fillStyle = art.palette.secondary;
  ctx.fillText(`↻ ${sharesText}`, box.x + 320, barY + 6);

  ctx.restore();
};

export const renderCodeTerminal: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const title = String(scene.moduleData.title || 'engine.ts — terminal');
  const lines = safeArray<string>(scene.moduleData.lines, [
    '$ analyze --mode=parallel',
    '> gpu_cores: 16,384 active',
    '> throughput: 98.4 TFLOPS',
    '✓ SPEEDUP: 42x FASTER',
  ]).slice(0, 6);
  const statusText = String(scene.moduleData.statusText || 'EXIT 0 · VERIFIED');

  const cardY = box.y + 24;
  const cardH = box.h - 60;

  drawCard(ctx, box.x, cardY, box.w, cardH, {
    ...getSurfaceCardOpts(art, art.palette.secondary),
    fill: '#0B1120',
  });

  // Mac-style terminal top bar
  drawRoundedRect(ctx, box.x, cardY, box.w, 64, 24);
  ctx.fillStyle = '#162033';
  ctx.fill();

  const dotCols = ['#EF4444', '#F59E0B', '#22C55E'];
  dotCols.forEach((dc, di) => {
    ctx.beginPath();
    ctx.arc(box.x + 38 + di * 30, cardY + 32, 9, 0, Math.PI * 2);
    ctx.fillStyle = dc;
    ctx.fill();
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = fontSpec(700, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, title, box.w - 260), box.x + box.w / 2, cardY + 32);

  // Typing lines progressively
  const lineStartY = cardY + 104;
  const rowH = Math.min(82, (cardH - 190) / Math.max(1, lines.length));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  lines.forEach((ln, idx) => {
    const lp = clamp((progress - 0.06 - idx * 0.11) / 0.16, 0, 1);
    if (lp <= 0) return;
    const shown = String(ln).slice(0, Math.ceil(String(ln).length * lp));
    const isSuccess = shown.includes('✓') || idx === lines.length - 1;
    const isCmd = shown.trim().startsWith('$');
    ctx.fillStyle = isSuccess ? '#34D399' : isCmd ? '#38BDF8' : '#E2E8F0';
    ctx.font = fontSpec(700, 29, art.fonts.mono);
    ctx.fillText(truncateWithEllipsis(ctx, shown, box.w - 72), box.x + 36, lineStartY + idx * rowH);
  });

  // Status pill footer
  drawRoundedRect(ctx, box.x + 36, cardY + cardH - 76, box.w - 72, 48, 12);
  ctx.fillStyle = hexToRgba('#22C55E', 0.18);
  ctx.fill();
  ctx.fillStyle = '#4ADE80';
  ctx.font = fontSpec(800, 24, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, statusText.toUpperCase(), box.w - 110), box.x + box.w / 2, cardY + cardH - 52);
};
