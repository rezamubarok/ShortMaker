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
import { drawVectorIcon, renderCustomSvgSpec } from '../svgVectorRenderer';
import { fitFontSize, fontSpec, truncateWithEllipsis } from '../typographyEngine';
import { getSurfaceCardOpts, safeArray, type ModuleRendererFn } from './types';

export const renderKineticSlamHeadline: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const lines = safeArray<string>(
    scene.moduleData.lines,
    scene.headline.split(' ').length >= 3
      ? [
          scene.headline.split(' ').slice(0, 2).join(' '),
          scene.headline.split(' ').slice(2).join(' '),
        ]
      : [scene.headline, scene.sublabel || 'WATCH THIS']
  ).slice(0, 3);
  const accentIdx = clamp(Number(scene.moduleData.accentLineIndex ?? lines.length - 1), 0, lines.length - 1);

  const cx = box.x + box.w / 2;
  const lineSpacing = Math.min(186, (box.h - 140) / Math.max(1, lines.length));
  const startY = box.y + (box.h - lineSpacing * lines.length) / 2 + lineSpacing * 0.45;

  // Dynamic diagonal energy slash behind slam text
  const slashP = easeOutExpo(clamp(progress / 0.35, 0, 1));
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.25);
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(box.x + 40, box.y + box.h - 120);
  ctx.lineTo(lerp(box.x + 40, box.x + box.w - 40, slashP), lerp(box.y + box.h - 120, box.y + 100, slashP));
  ctx.stroke();
  ctx.restore();

  lines.forEach((ln, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const dir = idx % 2 === 0 ? -1 : 1;
    const offsetX = lerp(dir * 160, 0, easeOutCubic(clamp(p, 0, 1)));
    const y = startY + idx * lineSpacing;
    const isAccent = idx === accentIdx;
    const text = String(ln).toUpperCase();

    ctx.save();
    ctx.translate(cx + offsetX, y);
    ctx.scale(0.86 + 0.14 * p, 0.86 + 0.14 * p);

    const sz = fitFontSize(ctx, text, art.fonts.display, 900, box.w - 72, 128, 52);
    ctx.font = fontSpec(900, sz, art.fonts.display);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Motion blur trail on slam entry
    if (Math.abs(offsetX) > 4) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = art.palette.secondary;
      ctx.fillText(text, -offsetX * 0.25, 0);
      ctx.restore();
    }

    if (isAccent) {
      const tw = ctx.measureText(text).width + 52;
      drawRoundedRect(ctx, -tw / 2, -sz * 0.62, tw, sz * 1.24, 22);
      ctx.fillStyle = art.palette.accent;
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillText(text, 0, 4);
    } else {
      ctx.fillStyle = art.palette.textPrimary;
      ctx.fillText(text, 0, 0);
    }
    ctx.restore();
  });
};

export const renderWordWheelMorph: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const prefix = String(scene.moduleData.prefix || 'IT IS NOT');
  const spinning = safeArray<string>(scene.moduleData.spinningWords, ['LUCK', 'TALENT', 'HYPE']);
  const finalWord = String(scene.moduleData.finalWord || 'SYSTEMS');
  const suffix = String(scene.moduleData.suffix || '');

  drawCard(ctx, box.x, box.y + 34, box.w, box.h - 80, getSurfaceCardOpts(art, art.palette.primary));

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;

  ctx.save();
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(800, 36, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(prefix.toUpperCase(), cx, cy - 130);

  // Slot-machine rolling window
  const slotW = box.w - 120;
  const slotH = 148;
  drawRoundedRect(ctx, cx - slotW / 2, cy - slotH / 2, slotW, slotH, 24);
  ctx.fillStyle = art.palette.bgBase;
  ctx.fill();
  ctx.strokeStyle = progress > 0.62 ? art.palette.accent : art.palette.primary;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Clip inside slot window
  ctx.save();
  drawRoundedRect(ctx, cx - slotW / 2 + 4, cy - slotH / 2 + 4, slotW - 8, slotH - 8, 20);
  ctx.clip();

  const allWords = [...spinning, finalWord];
  const spinT = easeOutExpo(clamp((progress - 0.08) / 0.56, 0, 1));
  const floatIdx = spinT * (allWords.length - 1);
  const locked = progress >= 0.62;

  allWords.forEach((w, wi) => {
    const dy = (wi - floatIdx) * 140;
    if (Math.abs(dy) > 170) return;
    const isFinal = wi === allWords.length - 1;
    const sz = fitFontSize(ctx, w.toUpperCase(), art.fonts.display, 900, slotW - 60, 88, 38);
    ctx.font = fontSpec(900, sz, art.fonts.display);
    ctx.fillStyle = isFinal && locked ? art.palette.accent : art.palette.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(w.toUpperCase(), cx, cy + dy + 4);
  });
  ctx.restore();

  if (suffix) {
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 34, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, suffix, box.w - 100), cx, cy + 132);
  }
  ctx.restore();
};

export const renderStatSpotlightRing: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const bigValue = String(scene.moduleData.bigValue || '10X');
  const label = String(scene.moduleData.label || scene.sublabel || 'CORE IMPACT');
  const orbitTags = safeArray<string>(scene.moduleData.orbitTags, ['FAST', 'PROVEN', 'REAL']).slice(0, 4);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;
  const p = springPop(clamp(progress / 0.34, 0, 1));

  ctx.save();
  // Pulsing dual orbital rings
  for (let i = 0; i < 2; i++) {
    const r = 225 + i * 74;
    ctx.strokeStyle = hexToRgba(i === 0 ? art.palette.primary : art.palette.secondary, 0.34);
    ctx.lineWidth = i === 0 ? 5 : 3;
    ctx.setLineDash(i === 0 ? [18, 12] : [6, 12]);
    ctx.lineDashOffset = (i === 0 ? 1 : -1) * progress * 140;
    ctx.beginPath();
    ctx.arc(cx, cy, r * p, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Center luminous hero medallion
  ctx.beginPath();
  ctx.arc(cx, cy, 188 * p, 0, Math.PI * 2);
  ctx.fillStyle = art.palette.surface;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = art.palette.primary;
  ctx.stroke();

  const sz = fitFontSize(ctx, bigValue, art.fonts.mono, 900, 310, 114, 42);
  ctx.font = fontSpec(900, sz, art.fonts.mono);
  ctx.fillStyle = art.palette.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bigValue, cx, cy - 16);

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 26, art.fonts.body);
  ctx.fillText(truncateWithEllipsis(ctx, label.toUpperCase(), 290), cx, cy + 72);

  // Orbiting mini pills
  orbitTags.forEach((tag, idx) => {
    const ang = -Math.PI * 0.75 + (idx / orbitTags.length) * Math.PI * 2 + progress * 0.55;
    const ox = cx + Math.cos(ang) * 298;
    const oy = cy + Math.sin(ang) * 298;
    const tp = springPop(stagger(progress, idx, 0.1, 0.28));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(tp, tp);
    ctx.font = fontSpec(800, 22, art.fonts.mono);
    const tw = Math.min(200, ctx.measureText(String(tag).toUpperCase()).width + 32);
    drawRoundedRect(ctx, -tw / 2, -24, tw, 48, 999);
    ctx.fillStyle = art.palette.bgSecondary;
    ctx.fill();
    ctx.strokeStyle = art.palette.secondary;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = art.palette.textPrimary;
    ctx.fillText(truncateWithEllipsis(ctx, String(tag).toUpperCase(), tw - 20), 0, 1);
    ctx.restore();
  });

  ctx.restore();
};

export const renderChecklistStamp: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const items = safeArray<{ text: string; checked: boolean }>(scene.moduleData.items, [
    { text: 'Consistent sleep schedule', checked: true },
    { text: 'Zero screens 30m before bed', checked: true },
    { text: 'Late night caffeine', checked: false },
  ]).slice(0, 4);

  const gap = 22;
  const rowH = Math.min(156, (box.h - 40 - gap * (items.length - 1)) / items.length);
  const startY = box.y + (box.h - (rowH * items.length + gap * (items.length - 1))) / 2;

  items.forEach((it, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const y = startY + idx * (rowH + gap);
    const col = it.checked ? art.palette.success : art.palette.danger;

    ctx.save();
    ctx.translate(lerp(80, 0, easeOutCubic(clamp(p, 0, 1))), 0);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    drawCard(ctx, box.x, y, box.w, rowH, getSurfaceCardOpts(art, col));

    // Animated check / cross circle badge
    const cx = box.x + 62;
    const cy = y + rowH / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 32 * p, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (it.checked) {
      ctx.moveTo(cx - 14, cy + 2);
      ctx.lineTo(cx - 3, cy + 13);
      ctx.lineTo(cx + 16, cy - 11);
    } else {
      ctx.moveTo(cx - 12, cy - 12);
      ctx.lineTo(cx + 12, cy + 12);
      ctx.moveTo(cx + 12, cy - 12);
      ctx.lineTo(cx - 12, cy + 12);
    }
    ctx.stroke();

    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 34, art.fonts.body);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(it.text || ''), box.w - 150), box.x + 116, cy + 1);
    ctx.restore();
  });
};

export const renderAiSvgHeroStage: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const caption = String(scene.moduleData.caption || '');
  const badge = String(scene.moduleData.badge || 'VISUAL MODEL');

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art, art.palette.primary));

  const svgBox = {
    x: box.x + 64,
    y: box.y + 74,
    w: box.w - 128,
    h: box.h - 220,
  };

  if (scene.customSvg && Array.isArray(scene.customSvg.primitives) && scene.customSvg.primitives.length > 0) {
    renderCustomSvgSpec(ctx, scene.customSvg, art, svgBox.x, svgBox.y, svgBox.w, svgBox.h, progress);
  } else {
    drawVectorIcon(ctx, 'bulb', box.x + box.w / 2, box.y + box.h * 0.46, 150, art, progress);
  }

  // Top-left technical badge
  drawRoundedRect(ctx, box.x + 34, box.y + 34, 210, 42, 999);
  ctx.fillStyle = hexToRgba(art.palette.secondary, 0.2);
  ctx.fill();
  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(800, 21, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, badge.toUpperCase(), 184), box.x + 139, box.y + 55);

  if (caption) {
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 32, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 90), box.x + box.w / 2, box.y + box.h - 76);
  }
};

export const renderEditorialCutoutStage: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box, assets }) => {
  const stickerTag = String(scene.moduleData.stickerTag || 'FEATURED');
  const calloutLeft = String(scene.moduleData.calloutLeft || '');
  const calloutRight = String(scene.moduleData.calloutRight || '');

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.49;
  const p = springPop(clamp(progress / 0.36, 0, 1));
  const floatY = Math.sin(timeSec * 3.1) * 14;
  const tilt = Math.sin(timeSec * 2.0) * 0.04;

  // Dynamic editorial burst halo behind sticker
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(progress * 0.45);
  ctx.fillStyle = hexToRgba(art.palette.accent, 0.22);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 295 * p : 240 * p;
    if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Render preloaded transparent Gemini cutout sticker (with drop shadow & spring parallax!)
  const img = assets.images.get(scene.id);
  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.rotate(tilt);
  ctx.scale(p, p);

  if (img && img.complete && img.naturalWidth > 0) {
    const maxDim = Math.min(box.w - 180, box.h - 190, 560);
    const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 18;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    drawVectorIcon(ctx, 'rocket', 0, 0, 165, art, progress);
  }
  ctx.restore();

  // Floating sticker pill tags around cutout
  const drawStickerPill = (tx: number, ty: number, text: string, bg: string, fg: string, delay: number) => {
    if (!text) return;
    const tp = springPop(clamp((progress - delay) / 0.26, 0, 1));
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(tp, tp);
    ctx.font = fontSpec(800, 26, art.fonts.mono);
    const tw = Math.min(320, ctx.measureText(text.toUpperCase()).width + 40);
    drawRoundedRect(ctx, -tw / 2, -28, tw, 56, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, text.toUpperCase(), tw - 24), 0, 1);
    ctx.restore();
  };

  drawStickerPill(cx, box.y + 62, stickerTag, art.palette.accent, '#0F172A', 0.14);
  drawStickerPill(box.x + 190, box.y + box.h - 90, calloutLeft, art.palette.primary, '#FFFFFF', 0.26);
  drawStickerPill(box.x + box.w - 190, box.y + box.h - 90, calloutRight, art.palette.secondary, '#FFFFFF', 0.34);
};
