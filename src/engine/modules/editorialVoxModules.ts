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
import { fontSpec, truncateWithEllipsis, wrapTextLines } from '../typographyEngine';
import { getSurfaceCardOpts, safeArray, type ModuleRendererFn } from './types';

export const renderNewspaperHighlighter: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const masthead = String(scene.moduleData.masthead || 'RESEARCH BRIEFING');
  const dateText = String(scene.moduleData.dateText || 'VERIFIED REPORT');
  const excerpt = String(scene.moduleData.excerpt || scene.narration);
  const highlightPhrase = String(scene.moduleData.highlightPhrase || '').toLowerCase().trim();
  const sourceTag = String(scene.moduleData.sourceTag || 'DATA ARCHIVE');

  const p = springPop(clamp(progress / 0.28, 0, 1));
  const cardY = box.y + 24;
  const cardH = box.h - 60;

  ctx.save();
  ctx.translate(box.x + box.w / 2, cardY + cardH / 2);
  ctx.rotate(lerp(-0.04, -0.012, easeOutCubic(progress)));
  ctx.scale(p, p);
  ctx.translate(-(box.x + box.w / 2), -(cardY + cardH / 2));

  // Tactile paper sheet (always crisp archival cream so Vox highlighter pops unmistakably!)
  drawCard(ctx, box.x, cardY, box.w, cardH, {
    radius: 10,
    fill: '#FBF7EE',
    border: '#1C1917',
    borderWidth: 4,
    brutalistOffset: 10,
  });

  // Newspaper double masthead rule
  ctx.fillStyle = '#1C1917';
  ctx.font = fontSpec(900, 36, art.fonts.display);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateWithEllipsis(ctx, masthead.toUpperCase(), box.w - 80), box.x + box.w / 2, cardY + 34);

  ctx.fillStyle = '#57534E';
  ctx.font = fontSpec(700, 22, art.fonts.mono);
  ctx.fillText(dateText.toUpperCase(), box.x + box.w / 2, cardY + 84);

  ctx.strokeStyle = '#1C1917';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(box.x + 36, cardY + 122);
  ctx.lineTo(box.x + box.w - 36, cardY + 122);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(box.x + 36, cardY + 131);
  ctx.lineTo(box.x + box.w - 36, cardY + 131);
  ctx.stroke();

  // Editorial excerpt + sweeping yellow marker animation!
  ctx.font = fontSpec(700, 40, art.fonts.body);
  ctx.textAlign = 'left';
  const lines = wrapTextLines(ctx, excerpt, box.w - 92, 5);
  const hlSweep = easeOutCubic(clamp((progress - 0.22) / 0.38, 0, 1));

  lines.forEach((ln, li) => {
    const ly = cardY + 174 + li * 68;
    const isHighlightLine =
      (highlightPhrase && ln.toLowerCase().includes(highlightPhrase.split(' ')[0])) ||
      (!highlightPhrase && (li === 1 || li === 2));

    if (isHighlightLine) {
      const lw = ctx.measureText(ln).width;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.fillRect(box.x + 40, ly - 4, (lw + 16) * hlSweep, 54);
    }

    ctx.fillStyle = '#161412';
    ctx.fillText(ln, box.x + 46, ly);
  });

  // Authentic faint 2-column Vox editorial article skeleton below the highlighted excerpt
  const skelTop = cardY + 174 + lines.length * 68 + 30;
  const skelBottom = cardY + cardH - 116;
  if (skelBottom - skelTop > 48) {
    ctx.fillStyle = 'rgba(28, 25, 23, 0.11)';
    const colGap = 32;
    const colW = (box.w - 92 - colGap) / 2;
    for (let y = skelTop; y < skelBottom - 16; y += 26) {
      drawRoundedRect(ctx, box.x + 46, y, colW * (y % 52 === 0 ? 0.92 : 0.78), 11, 4);
      ctx.fill();
      drawRoundedRect(ctx, box.x + 46 + colW + colGap, y, colW * (y % 52 === 0 ? 0.84 : 0.95), 11, 4);
      ctx.fill();
    }
  }

  // Bottom editorial red underline + source stamp
  drawRoundedRect(ctx, box.x + 46, cardY + cardH - 86, 280, 48, 6);
  ctx.fillStyle = '#D9381E';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontSpec(800, 23, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, sourceTag.toUpperCase(), 248), box.x + 186, cardY + cardH - 62);

  ctx.restore();
};

export const renderPaperCollagePinboard: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const notes = safeArray<{ title: string; body: string; tag?: string }>(scene.moduleData.notes, [
    { title: 'Clue #1', body: 'Hidden price anchor sets perception', tag: 'STEP A' },
    { title: 'Clue #2', body: 'Decoy plan makes pro look cheap', tag: 'STEP B' },
    { title: 'Clue #3', body: '72% pick the middle tier', tag: 'RESULT' },
  ]).slice(0, 3);

  const slots = [
    { x: box.x + 28, y: box.y + 30, rot: -0.045 },
    { x: box.x + box.w - 498, y: box.y + 245, rot: 0.04 },
    { x: box.x + 74, y: box.y + 470, rot: -0.025 },
  ];
  const noteW = 470;
  const noteH = 224;

  // Red investigation string connecting pinheads!
  const stringP = easeOutCubic(clamp((progress - 0.16) / 0.45, 0, 1));
  ctx.save();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 6;
  ctx.setLineDash([14, 8]);
  ctx.beginPath();
  for (let i = 0; i < notes.length - 1; i++) {
    const a = slots[i];
    const b = slots[i + 1];
    const ax = a.x + noteW / 2;
    const ay = a.y + 18;
    const bx = b.x + noteW / 2;
    const by = b.y + 18;
    ctx.moveTo(ax, ay);
    ctx.lineTo(lerp(ax, bx, stringP), lerp(ay, by, stringP));
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  notes.forEach((n, idx) => {
    const sl = slots[idx];
    const p = springPop(stagger(progress, idx, 0.14, 0.3));
    ctx.save();
    ctx.translate(sl.x + noteW / 2, sl.y + noteH / 2);
    ctx.rotate(sl.rot);
    ctx.scale(p, p);

    // Sticky note / Polaroid card
    drawCard(ctx, -noteW / 2, -noteH / 2, noteW, noteH, {
      radius: 10,
      fill: idx === 2 ? '#FEF08A' : '#FFFDF7',
      border: '#1E1B18',
      borderWidth: 3.5,
      brutalistOffset: 8,
    });

    // Red push-pin
    ctx.beginPath();
    ctx.arc(0, -noteH / 2 + 18, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-4, -noteH / 2 + 14, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fill();

    ctx.fillStyle = '#D9381E';
    ctx.font = fontSpec(800, 22, art.fonts.mono);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(n.tag || `NOTE ${idx + 1}`).toUpperCase(), -noteW / 2 + 26, -noteH / 2 + 34);

    ctx.fillStyle = '#161412';
    ctx.font = fontSpec(800, 32, art.fonts.body);
    ctx.fillText(truncateWithEllipsis(ctx, String(n.title || ''), noteW - 52), -noteW / 2 + 26, -noteH / 2 + 66);

    ctx.fillStyle = '#44403C';
    ctx.font = fontSpec(600, 26, art.fonts.body);
    const lines = wrapTextLines(ctx, String(n.body || ''), noteW - 52, 2);
    lines.forEach((ln, li) => ctx.fillText(ln, -noteW / 2 + 26, -noteH / 2 + 114 + li * 34));

    ctx.restore();
  });
};

export const renderEvidenceStampCard: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const claimText = String(scene.moduleData.claimText || scene.narration);
  const stampText = String(scene.moduleData.stampText || 'MYTH BUSTED');
  const stampColorKey = String(scene.moduleData.stampColor || 'danger');
  const footnote = String(scene.moduleData.footnote || '');

  const stampCol =
    stampColorKey === 'success'
      ? art.palette.success
      : stampColorKey === 'accent'
        ? art.palette.accent
        : art.palette.danger;

  const cardY = box.y + 40;
  const cardH = box.h - 100;
  drawCard(ctx, box.x, cardY, box.w, cardH, getSurfaceCardOpts(art));

  ctx.save();
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 42, art.fonts.body);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const lines = wrapTextLines(ctx, claimText, box.w - 110, 4);
  lines.forEach((ln, li) => ctx.fillText(ln, box.x + box.w / 2, cardY + 82 + li * 58));

  if (footnote) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(700, 26, art.fonts.mono);
    ctx.fillText(truncateWithEllipsis(ctx, footnote, box.w - 90), box.x + box.w / 2, cardY + cardH - 72);
  }

  // Heavy slam rubber ink stamp!
  const stampT = clamp((progress - 0.28) / 0.22, 0, 1);
  if (stampT > 0) {
    const scale = lerp(2.5, 1.0, easeOutCubic(stampT));
    ctx.save();
    ctx.translate(box.x + box.w / 2, cardY + cardH * 0.58);
    ctx.rotate(-0.18);
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp(stampT * 1.6, 0, 0.95);

    ctx.font = fontSpec(900, 68, art.fonts.mono);
    const tw = Math.min(box.w - 120, ctx.measureText(stampText.toUpperCase()).width + 64);
    const th = 112;
    drawRoundedRect(ctx, -tw / 2, -th / 2, tw, th, 14);
    ctx.fillStyle = hexToRgba(stampCol, 0.14);
    ctx.fill();
    ctx.strokeStyle = stampCol;
    ctx.lineWidth = 9;
    ctx.stroke();

    ctx.fillStyle = stampCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, stampText.toUpperCase(), tw - 36), 0, 3);
    ctx.restore();
  }
  ctx.restore();
};

export const renderQuoteManifesto: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const quote = String(scene.moduleData.quote || scene.narration);
  const author = String(scene.moduleData.author || '');

  const p = springPop(clamp(progress / 0.34, 0, 1));
  const cardY = box.y + 42;
  const cardH = box.h - 96;

  ctx.save();
  ctx.translate(box.x + box.w / 2, cardY + cardH / 2);
  ctx.scale(0.92 + 0.08 * p, 0.92 + 0.08 * p);
  ctx.translate(-(box.x + box.w / 2), -(cardY + cardH / 2));

  drawCard(ctx, box.x, cardY, box.w, cardH, getSurfaceCardOpts(art, art.palette.primary));

  // Giant decorative opening quote mark
  ctx.fillStyle = hexToRgba(art.palette.primary, 0.25);
  ctx.font = fontSpec(900, 210, art.fonts.display);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', box.x + 36, cardY - 12);

  // Accent left vertical bar
  drawRoundedRect(ctx, box.x + 48, cardY + 132, 10, cardH - 250, 5);
  ctx.fillStyle = art.palette.accent;
  ctx.fill();

  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(700, 44, art.fonts.display);
  const lines = wrapTextLines(ctx, quote, box.w - 134, 5);
  lines.forEach((ln, li) => {
    const lp = easeOutCubic(clamp((progress - 0.1 - li * 0.07) / 0.24, 0, 1));
    ctx.globalAlpha = lp;
    ctx.fillText(ln, box.x + 84, cardY + 140 + li * 62);
  });

  if (author) {
    ctx.globalAlpha = easeOutCubic(clamp((progress - 0.45) / 0.25, 0, 1));
    ctx.fillStyle = art.palette.primary;
    ctx.font = fontSpec(800, 28, art.fonts.mono);
    ctx.fillText(`— ${author.toUpperCase()}`, box.x + 84, cardY + cardH - 86);
  }
  ctx.restore();
};
