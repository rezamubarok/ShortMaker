import {
  clamp,
  drawRoundedRect,
  hexToRgba,
  springPop,
  stagger,
} from '../mathAndSpring';
import { drawVectorIcon } from '../svgVectorRenderer';
import { fontSpec, truncateWithEllipsis, wrapTextLines } from '../typographyEngine';
import { drawGlassPanel, drawStageAura, type ModuleRendererFn } from './types';

type CharacterMood = 'happy' | 'shocked' | 'thinking' | 'stressed' | 'confident';

function drawFlatCharacter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  mood: CharacterMood,
  shirtColor: string,
  accentColor: string,
  timeSec: number,
  progress: number
): void {
  const breathe = Math.sin(timeSec * 3.2) * 6;
  const headTilt = Math.sin(timeSec * 2.1) * 0.06;
  const blinkCycle = (timeSec % 2.8) / 2.8;
  const isBlinking = blinkCycle > 0.93;

  ctx.save();
  ctx.translate(cx, cy + breathe);
  ctx.scale(scale, scale);

  // Comic motion burst lines behind shocked/stressed characters!
  if (mood === 'shocked' || mood === 'stressed') {
    ctx.save();
    ctx.strokeStyle = hexToRgba(accentColor, 0.55);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI * 0.92 + (i / 7) * Math.PI * 0.84;
      const r1 = 104 + Math.sin(timeSec * 9 + i) * 6;
      const r2 = r1 + 26;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r1, -52 + Math.sin(ang) * r1);
      ctx.lineTo(Math.cos(ang) * r2, -52 + Math.sin(ang) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soft studio ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 158, 114, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  const armWave = Math.sin(timeSec * 5.2) * 0.14;
  // Angle is measured from +X (right) / -X (left); negative lifts arm UPWARD outward!
  const leftArmUp = mood === 'shocked' || mood === 'stressed' ? -0.92 + armWave : 0.52 + armWave * 0.4;
  const rightArmUp =
    mood === 'shocked' || mood === 'stressed'
      ? -0.92 - armWave
      : mood === 'confident' || mood === 'happy'
        ? -0.78 - armWave
        : 0.48 - armWave * 0.4;

  const drawArm = (side: -1 | 1, elevAngle: number) => {
    ctx.save();
    ctx.translate(side * 68, 38);
    const ex = side * Math.cos(elevAngle) * 66;
    const ey = Math.sin(elevAngle) * 66;
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = '#FCD3A8';
    ctx.beginPath();
    ctx.arc(ex + side * 6, ey + Math.sin(elevAngle) * 6, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawArm(-1, leftArmUp);
  drawArm(1, rightArmUp);

  // Shaded torso
  const torsoGrad = ctx.createLinearGradient(-75, 16, 75, 150);
  torsoGrad.addColorStop(0, shirtColor);
  torsoGrad.addColorStop(1, hexToRgba(shirtColor, 0.72));
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(-74, 148);
  ctx.quadraticCurveTo(-80, 18, 0, 14);
  ctx.quadraticCurveTo(80, 18, 74, 148);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-26, 20);
  ctx.lineTo(0, 52);
  ctx.lineTo(26, 20);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(0, -56);
  ctx.rotate(headTilt);

  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, -14, 72, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = '#FCD3A8';
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-36, 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(36, 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyeY = -4;
  [-24, 24].forEach((ex) => {
    if (isBlinking) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - 10, eyeY);
      ctx.lineTo(ex + 10, eyeY);
      ctx.stroke();
    } else if (mood === 'shocked') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 3, eyeY - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  if (mood === 'stressed') {
    ctx.beginPath();
    ctx.moveTo(-36, -24);
    ctx.lineTo(-14, -18);
    ctx.moveTo(36, -24);
    ctx.lineTo(14, -18);
    ctx.stroke();
  } else if (mood === 'thinking') {
    ctx.beginPath();
    ctx.moveTo(-36, -22);
    ctx.lineTo(-14, -22);
    ctx.moveTo(14, -30);
    ctx.lineTo(36, -22);
    ctx.stroke();
  }

  ctx.strokeStyle = '#0F172A';
  ctx.fillStyle = '#0F172A';
  ctx.lineWidth = 5.5;
  if (mood === 'happy' || mood === 'confident') {
    ctx.beginPath();
    ctx.arc(0, 14, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (mood === 'shocked') {
    ctx.beginPath();
    ctx.ellipse(0, 24, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'stressed') {
    ctx.beginPath();
    ctx.moveTo(-18, 28);
    ctx.quadraticCurveTo(-8, 18, 0, 26);
    ctx.quadraticCurveTo(8, 34, 18, 22);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-14, 24);
    ctx.lineTo(14, 20);
    ctx.stroke();
  }

  if (mood === 'stressed' && progress > 0.2) {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(54, -22 + ((timeSec * 20) % 14), 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}

export const renderFlatCharacterReact: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const mood = String(scene.moduleData.mood || 'shocked') as CharacterMood;
  const speechBubble = String(scene.moduleData.speechBubble || '');
  const label = String(scene.moduleData.label || '');
  const accessory = String(scene.moduleData.accessory || 'bulb');

  const cx = box.x + box.w / 2;
  const charY = box.y + box.h * 0.56;
  const p = springPop(clamp(progress / 0.34, 0, 1));

  // Borderless studio spotlight halo behind character!
  drawStageAura(ctx, cx, charY - 20, 390, art.palette.primary, 0.28);

  drawVectorIcon(ctx, accessory, cx + 235, charY - 195, 76, art, clamp((progress - 0.18) / 0.32, 0, 1));
  drawFlatCharacter(ctx, cx, charY, 1.52 * p, mood, art.palette.primary, art.palette.accent, timeSec, progress);

  if (speechBubble) {
    const bp = springPop(clamp((progress - 0.16) / 0.28, 0, 1));
    ctx.save();
    ctx.translate(cx - 72, box.y + 92);
    ctx.scale(bp, bp);
    const bw = Math.min(560, box.w - 200);
    const bh = 112;
    ctx.shadowColor = hexToRgba(art.palette.accent, 0.4);
    ctx.shadowBlur = 24;
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 28);
    ctx.fillStyle = art.palette.accent;
    ctx.fill();
    // Speech bubble pointer tail toward character head
    ctx.beginPath();
    ctx.moveTo(24, bh / 2 - 4);
    ctx.lineTo(54, bh / 2 + 26);
    ctx.lineTo(68, bh / 2 - 4);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#0F172A';
    ctx.font = fontSpec(800, 31, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapTextLines(ctx, speechBubble, bw - 48, 2);
    lines.forEach((ln, li) =>
      ctx.fillText(ln, 0, (li - (lines.length - 1) / 2) * 38)
    );
    ctx.restore();
  }

  if (label) {
    drawGlassPanel(ctx, cx - 240, box.y + box.h - 84, 480, 56, art, { radius: 999 });
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 26, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, label.toUpperCase(), 420), cx, box.y + box.h - 56);
  }
};

export const renderCharacterVsCharacter: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const leftName = String(scene.moduleData.leftName || 'AGE 20');
  const leftMood = String(scene.moduleData.leftMood || 'happy') as CharacterMood;
  const leftStat = String(scene.moduleData.leftStat || '3.2x');
  const rightName = String(scene.moduleData.rightName || 'AGE 30');
  const rightMood = String(scene.moduleData.rightMood || 'stressed') as CharacterMood;
  const rightStat = String(scene.moduleData.rightStat || '1.0x');

  const gap = 24;
  const colW = (box.w - gap) / 2;
  const cardY = box.y + 12;
  const cardH = box.h - 32;

  const drawPanel = (
    x: number,
    name: string,
    mood: CharacterMood,
    stat: string,
    col: string,
    delayIdx: number
  ) => {
    const p = springPop(stagger(progress, delayIdx, 0.14, 0.32));
    drawGlassPanel(ctx, x, cardY, colW, cardH, art, { accent: col });

    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(800, 28, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, name.toUpperCase(), colW - 36), x + colW / 2, cardY + 54);

    drawFlatCharacter(
      ctx,
      x + colW / 2,
      cardY + cardH * 0.48,
      1.05 * p,
      mood,
      col,
      art.palette.accent,
      timeSec + delayIdx,
      progress
    );

    drawRoundedRect(ctx, x + 30, cardY + cardH - 108, colW - 60, 74, 20);
    ctx.fillStyle = hexToRgba(col, 0.22);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = fontSpec(800, 44, 'Outfit');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, stat, colW - 84), x + colW / 2, cardY + cardH - 70);
  };

  drawPanel(box.x, leftName, leftMood, leftStat, art.palette.success, 0);
  drawPanel(box.x + colW + gap, rightName, rightMood, rightStat, art.palette.danger, 1);
};

export const renderCharacterWithProp: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const mood = String(scene.moduleData.mood || 'confident') as CharacterMood;
  const prop = String(scene.moduleData.prop || 'rocket');
  const calloutText = String(scene.moduleData.calloutText || 'LEVEL UP');

  const p1 = springPop(clamp(progress / 0.3, 0, 1));
  const p2 = springPop(clamp((progress - 0.18) / 0.32, 0, 1));

  drawStageAura(ctx, box.x + box.w * 0.5, box.y + box.h * 0.46, 420, art.palette.primary, 0.22);

  drawFlatCharacter(
    ctx,
    box.x + box.w * 0.31,
    box.y + box.h * 0.5,
    1.34 * p1,
    mood,
    art.palette.primary,
    art.palette.accent,
    timeSec,
    progress
  );

  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.accent, 0.8);
  ctx.lineWidth = 6;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -timeSec * 45;
  ctx.beginPath();
  ctx.moveTo(box.x + box.w * 0.46, box.y + box.h * 0.44);
  ctx.lineTo(box.x + box.w * 0.64, box.y + box.h * 0.44);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawVectorIcon(ctx, prop, box.x + box.w * 0.75, box.y + box.h * 0.44, 126, art, p2);

  const bw = box.w - 64;
  drawGlassPanel(ctx, box.x + 32, box.y + box.h - 104, bw, 74, art, { accent: art.palette.primary, radius: 22 });
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(800, 32, art.fonts.body);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, calloutText, bw - 48), box.x + box.w / 2, box.y + box.h - 66);
};

export const renderCrowdSilhouetteRatio: ModuleRendererFn = ({ ctx, scene, art, progress, box }) => {
  const totalIcons = clamp(Math.round(Number(scene.moduleData.totalIcons) || 10), 6, 20);
  const highlightedCount = clamp(
    Math.round(Number(scene.moduleData.highlightedCount) || 2),
    1,
    totalIcons
  );
  const ratioText = String(scene.moduleData.ratioText || `${highlightedCount} IN ${totalIcons}`);
  const caption = String(scene.moduleData.caption || '');

  drawStageAura(ctx, box.x + box.w / 2, box.y + box.h * 0.45, 380, art.palette.primary, 0.2);

  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(900, 86, 'Outfit');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(ratioText.toUpperCase(), box.x + box.w / 2, box.y + 16);

  const cols = 5;
  const rows = Math.ceil(totalIcons / cols);
  const gridW = box.w - 80;
  const gridH = box.h - 240;
  const cellW = gridW / cols;
  const cellH = gridH / rows;
  const startX = box.x + 40 + cellW / 2;
  const startY = box.y + 150 + cellH / 2;

  for (let i = 0; i < totalIcons; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const ix = startX + c * cellW;
    const iy = startY + r * cellH;
    const isHit = i < highlightedCount;
    const p = springPop(stagger(progress, i, 0.035, 0.25));
    const col = isHit ? art.palette.primary : hexToRgba(art.palette.textPrimary, 0.22);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale((isHit ? 1.18 : 0.94) * p, (isHit ? 1.18 : 0.94) * p);
    if (isHit) {
      ctx.shadowColor = hexToRgba(art.palette.primary, 0.5);
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -24, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 26, 29, Math.PI, 0);
    ctx.lineTo(29, 38);
    ctx.lineTo(-29, 38);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (caption) {
    ctx.fillStyle = art.palette.textPrimary;
    ctx.font = fontSpec(700, 31, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 60), box.x + box.w / 2, box.y + box.h - 56);
  }
};
