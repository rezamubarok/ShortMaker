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
import { drawVectorIcon, renderCustomSvgSpec } from '../svgVectorRenderer';
import {
  drawAutoFitBoxText,
  fitFontSize,
  fontSpec,
  truncateWithEllipsis,
} from '../typographyEngine';
import { drawGlassPanel, drawStageAura, safeArray, type ModuleRendererFn } from './types';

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
  const lineSpacing = Math.min(182, (box.h - 110) / Math.max(1, lines.length));
  const startY = box.y + (box.h - lineSpacing * lines.length) / 2 + lineSpacing * 0.45;

  drawStageAura(ctx, cx, box.y + box.h * 0.48, 450, art.palette.primary, 0.25);

  const slashP = easeOutExpo(clamp(progress / 0.35, 0, 1));
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.24);
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(box.x + 28, box.y + box.h - 100);
  ctx.lineTo(lerp(box.x + 28, box.x + box.w - 28, slashP), lerp(box.y + box.h - 100, box.y + 84, slashP));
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

    const sz = fitFontSize(ctx, text, 'Outfit', 900, box.w - 72, 118, 52);
    ctx.font = fontSpec(900, sz, 'Outfit');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (Math.abs(offsetX) > 4) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = art.palette.secondary;
      ctx.fillText(text, -offsetX * 0.25, 0);
      ctx.restore();
    }

    if (isAccent) {
      const tw = ctx.measureText(text).width + 58;
      ctx.shadowColor = hexToRgba(art.palette.accent, 0.48);
      ctx.shadowBlur = 28;
      drawRoundedRect(ctx, -tw / 2, -sz * 0.62, tw, sz * 1.24, 24);
      ctx.fillStyle = art.palette.accent;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0F172A';
      ctx.fillText(text, 0, 4);
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 20;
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

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;

  drawStageAura(ctx, cx, cy, 400, art.palette.primary, 0.24);

  ctx.save();
  ctx.fillStyle = art.palette.textMuted;
  ctx.font = fontSpec(800, 36, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.fillText(prefix.toUpperCase(), cx, cy - 140);

  const slotW = box.w - 48;
  const slotH = 160;
  drawGlassPanel(ctx, cx - slotW / 2, cy - slotH / 2, slotW, slotH, art, {
    accent: progress > 0.62 ? art.palette.accent : art.palette.primary,
    radius: 28,
  });

  ctx.save();
  drawRoundedRect(ctx, cx - slotW / 2 + 4, cy - slotH / 2 + 4, slotW - 8, slotH - 8, 24);
  ctx.clip();

  const allWords = [...spinning, finalWord];
  const spinT = easeOutExpo(clamp((progress - 0.08) / 0.56, 0, 1));
  const floatIdx = spinT * (allWords.length - 1);
  const locked = progress >= 0.62;

  allWords.forEach((w, wi) => {
    const dy = (wi - floatIdx) * 148;
    if (Math.abs(dy) > 175) return;
    const isFinal = wi === allWords.length - 1;
    const sz = fitFontSize(ctx, w.toUpperCase(), 'Outfit', 900, slotW - 60, 92, 40);
    ctx.font = fontSpec(900, sz, 'Outfit');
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
    ctx.fillText(truncateWithEllipsis(ctx, suffix, box.w - 80), cx, cy + 144);
  }
  ctx.restore();
};

export const renderStatSpotlightRing: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const bigValue = String(scene.moduleData.bigValue || '10X');
  const label = String(scene.moduleData.label || scene.sublabel || 'CORE IMPACT');
  const orbitTags = safeArray<string>(scene.moduleData.orbitTags, ['FAST', 'PROVEN', 'REAL']).slice(0, 4);

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;
  const p = springPop(clamp(progress / 0.34, 0, 1));

  drawStageAura(ctx, cx, cy, 410, art.palette.primary, 0.28);

  ctx.save();
  for (let i = 0; i < 2; i++) {
    const r = 225 + i * 74;
    ctx.strokeStyle = hexToRgba(i === 0 ? art.palette.primary : art.palette.secondary, 0.36);
    ctx.lineWidth = i === 0 ? 5 : 3;
    ctx.setLineDash(i === 0 ? [18, 12] : [6, 12]);
    ctx.lineDashOffset = (i === 0 ? 1 : -1) * timeSec * 52;
    ctx.beginPath();
    ctx.arc(cx, cy, r * p, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.save();
  ctx.shadowColor = hexToRgba(art.palette.primary, 0.48);
  ctx.shadowBlur = 34;
  ctx.beginPath();
  ctx.arc(cx, cy, 188 * p, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(art.palette.surface, art.isDarkTheme ? 0.85 : 0.96);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = art.palette.primary;
  ctx.stroke();
  ctx.restore();

  const sz = fitFontSize(ctx, bigValue, 'Outfit', 900, 310, 118, 44);
  ctx.font = fontSpec(900, sz, 'Outfit');
  ctx.fillStyle = art.palette.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bigValue, cx, cy - 16);

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 26, art.fonts.body);
  ctx.fillText(truncateWithEllipsis(ctx, label.toUpperCase(), 290), cx, cy + 72);

  orbitTags.forEach((tag, idx) => {
    const ang = -Math.PI * 0.75 + (idx / orbitTags.length) * Math.PI * 2 + timeSec * 0.26;
    const ox = cx + Math.cos(ang) * 298;
    const oy = cy + Math.sin(ang) * 298;
    const tp = springPop(stagger(progress, idx, 0.1, 0.28));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(tp, tp);
    ctx.font = fontSpec(800, 22, art.fonts.mono);
    const tw = Math.min(200, ctx.measureText(String(tag).toUpperCase()).width + 34);
    drawGlassPanel(ctx, -tw / 2, -24, tw, 48, art, { accent: art.palette.secondary, radius: 999 });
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
  const rowH = Math.min(156, (box.h - 32 - gap * (items.length - 1)) / items.length);
  const startY = box.y + (box.h - (rowH * items.length + gap * (items.length - 1))) / 2;

  items.forEach((it, idx) => {
    const p = springPop(stagger(progress, idx, 0.12, 0.3));
    const y = startY + idx * (rowH + gap);
    const col = it.checked ? art.palette.success : art.palette.danger;

    ctx.save();
    ctx.translate(lerp(80, 0, easeOutCubic(clamp(p, 0, 1))), 0);
    ctx.globalAlpha = clamp(p * 1.4, 0, 1);

    drawGlassPanel(ctx, box.x, y, box.w, rowH, art, { accent: hexToRgba(col, 0.72) });

    const cx = box.x + 62;
    const cy = y + rowH / 2;
    ctx.shadowColor = hexToRgba(col, 0.5);
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, 32 * p, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.shadowBlur = 0;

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

    drawAutoFitBoxText(ctx, String(it.text || ''), box.x + 116, cy + 1, box.w - 152, rowH - 22, {
      family: art.fonts.body,
      weight: 700,
      maxFontSize: 33,
      minFontSize: 21,
      maxLines: 2,
      align: 'left',
      color: art.palette.textPrimary,
    });
    ctx.restore();
  });
};

export const renderAiSvgHeroStage: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const caption = String(scene.moduleData.caption || '');
  const badge = String(scene.moduleData.badge || 'VISUAL MODEL');

  drawStageAura(ctx, box.x + box.w / 2, box.y + box.h * 0.45, 420, art.palette.primary, 0.25);

  const svgBox = {
    x: box.x + 36,
    y: box.y + 52,
    w: box.w - 72,
    h: box.h - 170,
  };

  if (scene.customSvg && Array.isArray(scene.customSvg.primitives) && scene.customSvg.primitives.length > 0) {
    renderCustomSvgSpec(ctx, scene.customSvg, art, svgBox.x, svgBox.y, svgBox.w, svgBox.h, progress);
  } else {
    drawVectorIcon(ctx, 'bulb', box.x + box.w / 2, box.y + box.h * 0.46, 165, art, progress);
  }

  drawGlassPanel(ctx, box.x + 16, box.y + 12, 218, 44, art, { accent: art.palette.secondary, radius: 999 });
  ctx.fillStyle = art.palette.secondary;
  ctx.font = fontSpec(800, 20, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, badge.toUpperCase(), 190), box.x + 125, box.y + 34);

  if (caption) {
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 32, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 64), box.x + box.w / 2, box.y + box.h - 54);
  }
};

export const renderEditorialCutoutStage: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box, assets }) => {
  const stickerTag = String(scene.moduleData.stickerTag || 'FEATURED');
  const calloutLeft = String(scene.moduleData.calloutLeft || '');
  const calloutRight = String(scene.moduleData.calloutRight || '');

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h * 0.48;
  const p = springPop(clamp(progress / 0.36, 0, 1));
  const floatY = Math.sin(timeSec * 3.1) * 14;
  const tilt = Math.sin(timeSec * 2.0) * 0.045;

  drawStageAura(ctx, cx, cy, 410, art.palette.accent, 0.25);

  // Rotating editorial starburst behind cutout
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(timeSec * 0.2);
  ctx.fillStyle = hexToRgba(art.palette.accent, 0.18);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 310 * p : 250 * p;
    if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Render preloaded transparent Gemini cutout sticker with crisp white die-cut outline!
  const img = assets.images.get(scene.id);
  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.rotate(tilt);
  ctx.scale(p, p);

  if (img && img.complete && img.naturalWidth > 0) {
    const maxDim = Math.min(box.w - 140, box.h - 150, 580);
    const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;

    // White die-cut sticker halo glow + crisp ambient drop shadow
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 10;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);

    ctx.shadowColor = 'rgba(0,0,0,0.52)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 18;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  } else {
    drawVectorIcon(ctx, 'rocket', 0, 0, 175, art, progress);
  }
  ctx.restore();

  const drawStickerPill = (tx: number, ty: number, text: string, bg: string, fg: string, delay: number) => {
    if (!text) return;
    const tp = springPop(clamp((progress - delay) / 0.26, 0, 1));
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(tp, tp);
    ctx.font = fontSpec(800, 26, art.fonts.mono);
    const tw = Math.min(340, ctx.measureText(text.toUpperCase()).width + 44);
    ctx.shadowColor = hexToRgba(bg, 0.45);
    ctx.shadowBlur = 18;
    drawRoundedRect(ctx, -tw / 2, -28, tw, 56, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, text.toUpperCase(), tw - 24), 0, 1);
    ctx.restore();
  };

  drawStickerPill(cx, box.y + 42, stickerTag, art.palette.accent, '#0F172A', 0.14);
  drawStickerPill(box.x + 190, box.y + box.h - 62, calloutLeft, art.palette.primary, '#FFFFFF', 0.26);
  drawStickerPill(box.x + box.w - 190, box.y + box.h - 62, calloutRight, art.palette.secondary, '#FFFFFF', 0.34);
};

/**
 * Helper to draw an AI-generated editorial image cleanly with object-fit: cover + subtle dolly zoom.
 */
function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1.04,
  panX = 0,
  panY = 0
): void {
  const iw = img.naturalWidth || 512;
  const ih = img.naturalHeight || 512;
  const baseScale = Math.max(w / iw, h / ih) * zoom;
  const dw = iw * baseScale;
  const dh = ih * baseScale;
  const dx = x + (w - dw) / 2 + panX;
  const dy = y + (h - dh) / 2 + panY;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Flagship Module #43: Full Cinematic AI Illustration Stage with animated dolly-zoom frame,
 * viewfinder corner brackets, floating HUD stat card, and animated curved callout pointer!
 */
export const renderIllustratedStoryStage: ModuleRendererFn = ({
  ctx,
  scene,
  art,
  progress,
  timeSec,
  box,
  assets,
}) => {
  const badgeText = String(scene.moduleData.badgeText || scene.sublabel || 'VISUAL STORY');
  const statValue = String(scene.moduleData.statValue || '');
  const statLabel = String(scene.moduleData.statLabel || '');
  const pointerText = String(scene.moduleData.pointerText || '');
  const caption = String(scene.moduleData.caption || '');

  const frameP = springPop(clamp(progress / 0.32, 0, 1));
  const frameX = box.x + 14;
  const frameY = box.y + 18;
  const frameW = box.w - 28;
  const frameH = Math.min(box.h - (caption ? 124 : 52), 680);
  const cx = frameX + frameW / 2;
  const cy = frameY + frameH / 2;

  drawStageAura(ctx, cx, cy, 460, art.palette.primary, 0.28);

  // Subtle organic tilt & spring scale on the cinematic artwork frame
  const tilt = Math.sin(timeSec * 1.4) * 0.012;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(0.92 + 0.08 * frameP, 0.92 + 0.08 * frameP);
  ctx.translate(-cx, -cy);

  // Deep studio drop shadow + glowing rim
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.58)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 32);
  ctx.fillStyle = art.palette.surface;
  ctx.fill();
  ctx.restore();

  // Clip artwork cleanly inside rounded frame + animate smooth dolly zoom & parallax
  ctx.save();
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 32);
  ctx.clip();

  const img = assets.images.get(scene.id);
  if (img && img.complete && img.naturalWidth > 0) {
    const dolly = lerp(1.02, 1.13, easeOutCubic(progress));
    const panX = lerp(-14, 14, progress);
    drawCoverImage(ctx, img, frameX, frameY, frameW, frameH, dolly, panX, 0);
  } else {
    // Rich gradient editorial fallback if image unavailable
    const bgG = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
    bgG.addColorStop(0, art.palette.bgSecondary);
    bgG.addColorStop(1, hexToRgba(art.palette.primary, 0.35));
    ctx.fillStyle = bgG;
    ctx.fillRect(frameX, frameY, frameW, frameH);
    drawVectorIcon(ctx, 'bulb', cx, cy, 150, art, progress);
  }

  // Subtle bottom cinematic scrim inside artwork so overlaid badges pop crisply
  const scrim = ctx.createLinearGradient(0, frameY + frameH * 0.55, 0, frameY + frameH);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = scrim;
  ctx.fillRect(frameX, frameY + frameH * 0.55, frameW, frameH * 0.45);
  ctx.restore();

  // Glowing rim border
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 32);
  ctx.strokeStyle = hexToRgba(art.palette.primary, 0.78);
  ctx.lineWidth = 4;
  ctx.stroke();

  // Motion-design corner viewfinder brackets
  const bLen = 30;
  const inset = 18;
  ctx.strokeStyle = hexToRgba('#FFFFFF', 0.65);
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  const corners = [
    [frameX + inset, frameY + inset, 1, 1],
    [frameX + frameW - inset, frameY + inset, -1, 1],
    [frameX + inset, frameY + frameH - inset, 1, -1],
    [frameX + frameW - inset, frameY + frameH - inset, -1, -1],
  ];
  for (const [bx, by, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(bx, by + dy * bLen);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + dx * bLen, by);
    ctx.stroke();
  }

  // Top-left floating badge pill
  const bp = springPop(clamp((progress - 0.12) / 0.24, 0, 1));
  if (badgeText && bp > 0.01) {
    ctx.save();
    ctx.font = fontSpec(800, 22, art.fonts.mono);
    const bw = Math.min(340, ctx.measureText(badgeText.toUpperCase()).width + 44);
    ctx.translate(frameX + 26 + bw / 2, frameY + 46);
    ctx.scale(bp, bp);
    drawRoundedRect(ctx, -bw / 2, -22, bw, 44, 999);
    ctx.fillStyle = 'rgba(7, 11, 20, 0.82)';
    ctx.fill();
    ctx.strokeStyle = art.palette.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = art.palette.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, badgeText.toUpperCase(), bw - 26), 0, 1);
    ctx.restore();
  }

  // Beat 2: Floating Glass HUD Stat Card overlapping bottom-right corner (never collides with caption!)
  let hudBottomY = frameY + frameH;
  if (statValue) {
    const sp = springPop(clamp((progress - 0.24) / 0.28, 0, 1));
    ctx.save();
    const sw = 308;
    const sh = 114;
    const sx = frameX + frameW - sw - 20;
    const sy = frameY + frameH - sh - 16;
    hudBottomY = sy + sh;
    ctx.translate(sx + sw / 2, sy + sh / 2);
    ctx.scale(sp, sp);
    drawGlassPanel(ctx, -sw / 2, -sh / 2, sw, sh, art, {
      accent: art.palette.accent,
      radius: 20,
      alpha: 0.94,
    });
    const valSz = fitFontSize(ctx, statValue, 'Outfit', 900, sw - 42, 52, 28);
    ctx.font = fontSpec(900, valSz, 'Outfit');
    ctx.fillStyle = art.palette.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(statValue, 0, statLabel ? -16 : 2);
    if (statLabel) {
      drawAutoFitBoxText(ctx, statLabel.toUpperCase(), 0, 30, sw - 34, 34, {
        family: art.fonts.mono,
        weight: 700,
        maxFontSize: 21,
        minFontSize: 15,
        maxLines: 1,
        color: art.palette.textPrimary,
      });
    }
    ctx.restore();
  }

  // Beat 3: Floating editorial callout tag on bottom-left (strictly sized so it NEVER hits HUD box!)
  if (pointerText) {
    const pp = springPop(clamp((progress - 0.36) / 0.26, 0, 1));
    ctx.save();
    const maxPointerW = statValue ? frameW - 368 : frameW - 56;
    ctx.font = fontSpec(800, 24, art.fonts.body);
    const pw = Math.min(maxPointerW, Math.max(180, ctx.measureText(pointerText).width + 46));
    const ph = 58;
    const px = frameX + 20;
    const py = frameY + frameH - ph - 18;
    ctx.translate(px + pw / 2, py + ph / 2);
    ctx.scale(pp, pp);
    drawRoundedRect(ctx, -pw / 2, -ph / 2, pw, ph, 16);
    ctx.fillStyle = art.palette.primary;
    ctx.fill();
    drawAutoFitBoxText(ctx, pointerText, 0, 1, pw - 28, ph - 12, {
      family: art.fonts.body,
      weight: 800,
      maxFontSize: 24,
      minFontSize: 16,
      maxLines: 2,
      color: '#FFFFFF',
    });
    ctx.restore();
  }

  ctx.restore();

  if (caption) {
    drawAutoFitBoxText(
      ctx,
      caption,
      cx,
      Math.max(frameY + frameH + 44, hudBottomY + 42),
      box.w - 48,
      74,
      {
        family: art.fonts.body,
        weight: 700,
        maxFontSize: 29,
        minFontSize: 20,
        maxLines: 2,
        color: art.palette.textPrimary,
      }
    );
  }
};

/**
 * Flagship Module #44: Split AI Illustration + Live Animated Data Panel!
 * Upper 58% shows a bespoke AI visual scene; lower 42% shows an animated live counter & glowing meter bar.
 */
export const renderSplitVisualData: ModuleRendererFn = ({
  ctx,
  scene,
  art,
  progress,
  box,
  assets,
}) => {
  const metricValue = String(scene.moduleData.metricValue || '85%');
  const metricLabel = String(scene.moduleData.metricLabel || scene.sublabel || 'KEY IMPACT');
  const barPct = clamp(Number(scene.moduleData.barPct) || 78, 8, 100);
  const barCaption = String(scene.moduleData.barCaption || '');
  const status = String(scene.moduleData.status || 'good');

  const barCol =
    status === 'bad'
      ? art.palette.danger
      : status === 'warn'
        ? art.palette.accent
        : art.palette.primary;

  const imgX = box.x + 12;
  const imgY = box.y + 8;
  const imgW = box.w - 24;
  const imgH = Math.round(box.h * 0.56);

  const imgP = springPop(clamp(progress / 0.3, 0, 1));
  drawStageAura(ctx, imgX + imgW / 2, imgY + imgH / 2, 420, barCol, 0.22);

  // Upper AI Illustration Frame
  ctx.save();
  ctx.translate(imgX + imgW / 2, imgY + imgH / 2);
  ctx.scale(0.92 + 0.08 * imgP, 0.92 + 0.08 * imgP);
  ctx.translate(-(imgX + imgW / 2), -(imgY + imgH / 2));

  ctx.save();
  drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 28);
  ctx.clip();
  const img = assets.images.get(scene.id);
  if (img && img.complete && img.naturalWidth > 0) {
    drawCoverImage(ctx, img, imgX, imgY, imgW, imgH, lerp(1.02, 1.12, easeOutCubic(progress)), 0, 0);
  } else {
    const g = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
    g.addColorStop(0, art.palette.bgSecondary);
    g.addColorStop(1, hexToRgba(barCol, 0.32));
    ctx.fillStyle = g;
    ctx.fillRect(imgX, imgY, imgW, imgH);
    drawVectorIcon(ctx, 'chart', imgX + imgW / 2, imgY + imgH / 2, 115, art, progress);
  }
  ctx.restore();

  drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 28);
  ctx.strokeStyle = hexToRgba(barCol, 0.72);
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  // Lower Live Data Glass Panel (compact, balanced proportions)
  const dataY = imgY + imgH + 22;
  const dataH = Math.min(224, Math.max(196, box.y + box.h - dataY - 18));
  const dp = springPop(clamp((progress - 0.16) / 0.3, 0, 1));
  const fillT = easeOutExpo(clamp((progress - 0.22) / 0.52, 0, 1));

  ctx.save();
  ctx.translate(imgX + imgW / 2, dataY + dataH / 2);
  ctx.scale(0.94 + 0.06 * dp, 0.94 + 0.06 * dp);
  ctx.translate(-(imgX + imgW / 2), -(dataY + dataH / 2));

  drawGlassPanel(ctx, imgX, dataY, imgW, dataH, art, { accent: barCol, radius: 26 });

  // Left: Metric Label & Bar Caption (auto-fit multi-line, zero cutoff!) | Right: Big Animated Stat
  const mvSz = fitFontSize(ctx, metricValue, 'Outfit', 900, 250, 66, 32);
  ctx.font = fontSpec(900, mvSz, 'Outfit');
  const mvWidth = Math.min(265, ctx.measureText(metricValue).width + 24);
  const leftMaxW = Math.max(240, imgW - mvWidth - 82);

  drawAutoFitBoxText(ctx, metricLabel, imgX + 34, dataY + (barCaption ? 46 : 62), leftMaxW, 56, {
    family: art.fonts.body,
    weight: 800,
    maxFontSize: 32,
    minFontSize: 20,
    maxLines: 2,
    align: 'left',
    color: art.palette.textPrimary,
  });

  if (barCaption) {
    drawAutoFitBoxText(ctx, barCaption, imgX + 34, dataY + 98, leftMaxW, 38, {
      family: art.fonts.body,
      weight: 600,
      maxFontSize: 23,
      minFontSize: 16,
      maxLines: 1,
      align: 'left',
      color: art.palette.textMuted,
    });
  }

  ctx.font = fontSpec(900, mvSz, 'Outfit');
  ctx.fillStyle = barCol;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(metricValue, imgX + imgW - 34, dataY + 62);

  // Glowing animated meter bar
  const trackX = imgX + 34;
  const trackY = dataY + dataH - 68;
  const trackW = imgW - 68;
  const trackH = 34;
  drawRoundedRect(ctx, trackX, trackY, trackW, trackH, 14);
  ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.12);
  ctx.fill();

  const fillW = Math.max(28, (trackW * barPct * fillT) / 100);
  ctx.shadowColor = hexToRgba(barCol, 0.45);
  ctx.shadowBlur = 18;
  drawRoundedRect(ctx, trackX, trackY, fillW, trackH, 14);
  ctx.fillStyle = barCol;
  ctx.fill();
  ctx.restore();
};

/**
 * Flagship Module #45: High-Converting Animated Social CTA Outro!
 * Features a glowing pulsing CTA button, an animated pointer cursor that glides in and
 * clicks the button with a shockwave ripple + confetti spark burst, 3 social action pills
 * (Like / Save / Share), and a comment debate prompt bar.
 */
export const renderCtaActionOutro: ModuleRendererFn = ({
  ctx,
  scene,
  art,
  progress,
  timeSec,
  box,
}) => {
  const ctaButtonText = String(scene.moduleData.ctaButtonText || 'FOLLOW SEKARANG');
  const isSubscribeMode =
    String(scene.moduleData.ctaStyle || '').toLowerCase() === 'subscribe' ||
    ctaButtonText.toUpperCase().includes('SUBSCRIBE');
  const ctaClickedText = String(
    scene.moduleData.ctaClickedText || (isSubscribeMode ? '✓ SUBSCRIBED!' : '✓ TERIMA KASIH!')
  );
  const actionPills = safeArray<string>(scene.moduleData.actionPills, [
    '♥ LIKE',
    '★ SIMPAN',
    '↗ SHARE',
  ]).slice(0, 3);
  const commentPrompt = String(scene.moduleData.commentPrompt || '');
  const subNote = String(scene.moduleData.subNote || '');

  const cx = box.x + box.w / 2;
  const btnY = box.y + box.h * 0.34;
  const btnW = Math.min(680, box.w - 72);
  const btnH = 132;

  const clickTime = 0.44;
  const isClicked = progress >= clickTime;
  const postClick = clamp((progress - clickTime) / 0.35, 0, 1);

  drawStageAura(
    ctx,
    cx,
    btnY,
    430,
    isClicked ? art.palette.success : isSubscribeMode ? '#EF4444' : art.palette.primary,
    0.34
  );

  // Pulsing concentric radar invitation rings around CTA button
  for (let r = 0; r < 2; r++) {
    const wave = (timeSec * 0.9 + r * 0.5) % 1;
    ctx.save();
    ctx.strokeStyle = hexToRgba(
      isClicked ? art.palette.success : isSubscribeMode ? '#EF4444' : art.palette.accent,
      (1 - wave) * 0.52
    );
    ctx.lineWidth = 4;
    drawRoundedRect(
      ctx,
      cx - btnW / 2 - wave * 58,
      btnY - btnH / 2 - wave * 42,
      btnW + wave * 116,
      btnH + wave * 84,
      38 + wave * 18
    );
    ctx.stroke();
    ctx.restore();
  }

  // Shockwave burst & spark particles right on click!
  if (isClicked && postClick < 0.95) {
    const burst = easeOutExpo(postClick);
    ctx.save();
    ctx.strokeStyle = hexToRgba(art.palette.accent, 1 - burst);
    ctx.lineWidth = 8 * (1 - burst);
    ctx.beginPath();
    ctx.arc(cx + btnW * 0.16, btnY + 8, 30 + burst * 180, 0, Math.PI * 2);
    ctx.stroke();

    // 12 deterministic celebratory confetti/sparks radiating outward
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.2;
      const dist = 50 + burst * (150 + (i % 3) * 45);
      const sx = cx + btnW * 0.16 + Math.cos(ang) * dist;
      const sy = btnY + Math.sin(ang) * dist * 0.72;
      ctx.fillStyle =
        i % 3 === 0 ? art.palette.accent : i % 3 === 1 ? art.palette.success : art.palette.primary;
      ctx.globalAlpha = clamp(1 - burst * 1.05, 0, 1);
      ctx.beginPath();
      ctx.arc(sx, sy, 8 * (1 - burst * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Main Hero CTA Button with elastic click press bounce
  const entryP = springPop(clamp(progress / 0.28, 0, 1));
  const clickDip =
    progress >= clickTime - 0.04 && progress < clickTime + 0.08
      ? 0.92
      : isClicked
        ? 1 + 0.05 * Math.sin(postClick * Math.PI)
        : 1 + Math.sin(timeSec * 4.5) * 0.02;

  ctx.save();
  ctx.translate(cx, btnY);
  ctx.scale(entryP * clickDip, entryP * clickDip);

  const btnBg = isClicked ? art.palette.success : isSubscribeMode ? '#EF4444' : art.palette.accent;
  const btnFg = isClicked || isSubscribeMode ? '#FFFFFF' : '#0F172A';
  ctx.shadowColor = hexToRgba(btnBg, 0.55);
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, -btnW / 2, -btnH / 2, btnW, btnH, 32);
  ctx.fillStyle = btnBg;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Glossy specular shine sweeping across CTA button
  const shineX = lerp(-btnW * 0.7, btnW * 0.7, (timeSec * 0.65) % 1);
  ctx.save();
  drawRoundedRect(ctx, -btnW / 2, -btnH / 2, btnW, btnH, 32);
  ctx.clip();
  const sg = ctx.createLinearGradient(shineX - 60, -btnH / 2, shineX + 60, btnH / 2);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.5, 'rgba(255,255,255,0.38)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(-btnW / 2, -btnH / 2, btnW, btnH);
  ctx.restore();

  const activeLabel = (isClicked ? ctaClickedText : ctaButtonText).toUpperCase();
  const btnFontSz = fitFontSize(ctx, activeLabel, 'Outfit', 900, btnW - 72, 52, 30);
  ctx.font = fontSpec(900, btnFontSz, 'Outfit');
  ctx.fillStyle = btnFg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(activeLabel, 0, 3);
  ctx.restore();

  // Animated sleek vector pointer cursor gliding in to click the CTA button!
  const cursorApproach = easeOutCubic(clamp((progress - 0.14) / (clickTime - 0.14), 0, 1));
  const curX = lerp(cx + btnW * 0.45, cx + btnW * 0.18, cursorApproach);
  const curY = lerp(btnY + 210, btnY + 26, cursorApproach);
  const cursorPress =
    progress >= clickTime - 0.03 && progress <= clickTime + 0.09 ? 0.84 : 1.0;

  ctx.save();
  ctx.translate(curX, curY);
  ctx.scale(cursorPress * clamp(progress / 0.18, 0, 1), cursorPress * clamp(progress / 0.18, 0, 1));
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 62);
  ctx.lineTo(17, 47);
  ctx.lineTo(31, 70);
  ctx.lineTo(42, 63);
  ctx.lineTo(28, 41);
  ctx.lineTo(49, 41);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();
  ctx.restore();

  // 3 Animated Social Action Pills row (Like / Save / Share)
  const pillsY = btnY + btnH / 2 + 78;
  const pillGap = 18;
  const pillW = Math.min(276, (box.w - 36 - pillGap * (actionPills.length - 1)) / actionPills.length);
  const pillsTotalW = pillW * actionPills.length + pillGap * (actionPills.length - 1);
  const pillsStartX = cx - pillsTotalW / 2;

  actionPills.forEach((pill, idx) => {
    const pp = springPop(stagger(progress, idx + 1, 0.1, 0.28));
    const px = pillsStartX + idx * (pillW + pillGap);
    const col =
      idx === 0 ? art.palette.danger : idx === 1 ? art.palette.accent : art.palette.secondary;

    ctx.save();
    ctx.translate(px + pillW / 2, pillsY + 38);
    ctx.scale(pp, pp);
    drawGlassPanel(ctx, -pillW / 2, -38, pillW, 76, art, { accent: col, radius: 22 });
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(800, 27, 'Outfit');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, String(pill).toUpperCase(), pillW - 24), 0, 2);
    ctx.restore();
  });

  // Optional Comment Debate Prompt Card underneath (auto-fit up to 2 lines, never truncated!)
  if (commentPrompt) {
    const cp = springPop(clamp((progress - 0.34) / 0.28, 0, 1));
    const cardY = pillsY + 106;
    const cardW = box.w - 40;
    const cardH = 128;

    ctx.save();
    ctx.translate(cx, cardY + cardH / 2);
    ctx.scale(0.92 + 0.08 * cp, 0.92 + 0.08 * cp);
    drawGlassPanel(ctx, -cardW / 2, -cardH / 2, cardW, cardH, art, {
      accent: art.palette.primary,
      radius: 24,
    });
    drawAutoFitBoxText(
      ctx,
      (subNote || 'TULIS DI KOMENTAR ↓').toUpperCase(),
      0,
      -34,
      cardW - 56,
      28,
      {
        family: art.fonts.mono,
        weight: 800,
        maxFontSize: 21,
        minFontSize: 16,
        maxLines: 1,
        color: art.palette.primary,
      }
    );
    drawAutoFitBoxText(ctx, commentPrompt, 0, 18, cardW - 56, 68, {
      family: art.fonts.body,
      weight: 700,
      maxFontSize: 29,
      minFontSize: 19,
      maxLines: 2,
      color: art.palette.textPrimary,
    });
    ctx.restore();
  }
};
