import {
  clamp,
  drawCard,
  drawRoundedRect,
  easeOutCubic,
  hexToRgba,
  springPop,
  stagger,
} from '../mathAndSpring';
import { drawVectorIcon } from '../svgVectorRenderer';
import { fontSpec, truncateWithEllipsis, wrapTextLines } from '../typographyEngine';
import { getSurfaceCardOpts, type ModuleRendererFn } from './types';

type CharacterMood = 'happy' | 'shocked' | 'thinking' | 'stressed' | 'confident';

/**
 * Draws a charming Kurzgesagt-inspired flat-vector character with deterministic breathing,
 * blinking, head tilt, arm gestures, and expressive brows/mouths!
 */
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
  const breathe = Math.sin(timeSec * 3.2) * 5;
  const headTilt = Math.sin(timeSec * 2.1) * 0.055;
  // Blink cleanly every ~2.8s deterministically
  const blinkCycle = (timeSec % 2.8) / 2.8;
  const isBlinking = blinkCycle > 0.93;

  ctx.save();
  ctx.translate(cx, cy + breathe);
  ctx.scale(scale, scale);

  // Soft floor shadow oval
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 155, 110, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive arms behind torso
  const armWave = Math.sin(timeSec * 5.2) * 0.18;
  const leftArmAng = mood === 'shocked' || mood === 'stressed' ? -2.35 + armWave : -0.6 + armWave * 0.5;
  const rightArmAng =
    mood === 'confident' || mood === 'happy'
      ? 2.25 - armWave
      : mood === 'thinking'
        ? 1.55
        : 0.65 - armWave * 0.5;

  const drawArm = (side: -1 | 1, angle: number) => {
    ctx.save();
    ctx.translate(side * 66, 36);
    ctx.rotate(angle);
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * 58, 44);
    ctx.stroke();

    // Hand dot
    ctx.fillStyle = '#FCD3A8';
    ctx.beginPath();
    ctx.arc(side * 64, 48, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawArm(-1, leftArmAng);
  drawArm(1, rightArmAng);

  // Rounded geometric torso
  ctx.fillStyle = shirtColor;
  ctx.beginPath();
  ctx.moveTo(-74, 148);
  ctx.quadraticCurveTo(-80, 18, 0, 14);
  ctx.quadraticCurveTo(80, 18, 74, 148);
  ctx.closePath();
  ctx.fill();

  // Collar / accent stripe
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-26, 20);
  ctx.lineTo(0, 52);
  ctx.lineTo(26, 20);
  ctx.closePath();
  ctx.fill();

  // Head group
  ctx.save();
  ctx.translate(0, -56);
  ctx.rotate(headTilt);

  // Hair / cap silhouette
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(0, -14, 72, Math.PI, 0);
  ctx.fill();

  // Face circle
  ctx.fillStyle = '#FCD3A8';
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.fill();

  // Blush cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-36, 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(36, 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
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

  // Eyebrows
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

  // Mouth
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

  // Stress sweat drop or spark indicator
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
  const mood = (String(scene.moduleData.mood || 'shocked') as CharacterMood);
  const speechBubble = String(scene.moduleData.speechBubble || '');
  const label = String(scene.moduleData.label || '');
  const accessory = String(scene.moduleData.accessory || 'bulb');

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const cx = box.x + box.w / 2;
  const charY = box.y + box.h * 0.58;
  const p = springPop(clamp(progress / 0.34, 0, 1));

  // Floating accessory icon top-right of character
  drawVectorIcon(ctx, accessory, cx + 225, charY - 190, 72, art, clamp((progress - 0.2) / 0.32, 0, 1));

  drawFlatCharacter(ctx, cx, charY, 1.42 * p, mood, art.palette.primary, art.palette.accent, timeSec, progress);

  if (speechBubble) {
    const bp = springPop(clamp((progress - 0.16) / 0.28, 0, 1));
    ctx.save();
    ctx.translate(cx - 80, box.y + 116);
    ctx.scale(bp, bp);
    const bw = Math.min(540, box.w - 220);
    const bh = 112;
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 26);
    ctx.fillStyle = art.palette.accent;
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = fontSpec(800, 30, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapTextLines(ctx, speechBubble, bw - 48, 2);
    lines.forEach((ln, li) =>
      ctx.fillText(ln, 0, (li - (lines.length - 1) / 2) * 38)
    );
    ctx.restore();
  }

  if (label) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(800, 28, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, label.toUpperCase(), box.w - 80), cx, box.y + box.h - 62);
  }
};

export const renderCharacterVsCharacter: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const leftName = String(scene.moduleData.leftName || 'AGE 20');
  const leftMood = (String(scene.moduleData.leftMood || 'happy') as CharacterMood);
  const leftStat = String(scene.moduleData.leftStat || '3.2x');
  const rightName = String(scene.moduleData.rightName || 'AGE 30');
  const rightMood = (String(scene.moduleData.rightMood || 'stressed') as CharacterMood);
  const rightStat = String(scene.moduleData.rightStat || '1.0x');

  const gap = 24;
  const colW = (box.w - gap) / 2;
  const cardY = box.y + 18;
  const cardH = box.h - 46;

  const drawPanel = (
    x: number,
    name: string,
    mood: CharacterMood,
    stat: string,
    col: string,
    delayIdx: number
  ) => {
    const p = springPop(stagger(progress, delayIdx, 0.14, 0.32));
    drawCard(ctx, x, cardY, colW, cardH, getSurfaceCardOpts(art, col));

    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(800, 28, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, name.toUpperCase(), colW - 36), x + colW / 2, cardY + 56);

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

    drawRoundedRect(ctx, x + 30, cardY + cardH - 110, colW - 60, 74, 18);
    ctx.fillStyle = hexToRgba(col, 0.2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = fontSpec(900, 42, art.fonts.mono);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateWithEllipsis(ctx, stat, colW - 84), x + colW / 2, cardY + cardH - 72);
  };

  drawPanel(box.x, leftName, leftMood, leftStat, art.palette.success, 0);
  drawPanel(box.x + colW + gap, rightName, rightMood, rightStat, art.palette.danger, 1);
};

export const renderCharacterWithProp: ModuleRendererFn = ({ ctx, scene, art, progress, timeSec, box }) => {
  const mood = (String(scene.moduleData.mood || 'confident') as CharacterMood);
  const prop = String(scene.moduleData.prop || 'rocket');
  const calloutText = String(scene.moduleData.calloutText || 'LEVEL UP');

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  const p1 = springPop(clamp(progress / 0.3, 0, 1));
  const p2 = springPop(clamp((progress - 0.18) / 0.32, 0, 1));

  drawFlatCharacter(
    ctx,
    box.x + box.w * 0.32,
    box.y + box.h * 0.52,
    1.28 * p1,
    mood,
    art.palette.primary,
    art.palette.accent,
    timeSec,
    progress
  );

  // Connecting glowing dotted line between character & animated prop
  ctx.save();
  ctx.strokeStyle = hexToRgba(art.palette.accent, 0.7);
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(box.x + box.w * 0.48, box.y + box.h * 0.45);
  ctx.lineTo(box.x + box.w * 0.64, box.y + box.h * 0.45);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawVectorIcon(ctx, prop, box.x + box.w * 0.74, box.y + box.h * 0.45, 115, art, p2);

  // Bottom callout ribbon
  const bw = box.w - 96;
  drawRoundedRect(ctx, box.x + 48, box.y + box.h - 116, bw, 68, 18);
  ctx.fillStyle = hexToRgba(art.palette.primary, 0.18);
  ctx.fill();
  ctx.fillStyle = art.palette.textPrimary;
  ctx.font = fontSpec(800, 32, art.fonts.body);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateWithEllipsis(ctx, calloutText, bw - 44), box.x + box.w / 2, box.y + box.h - 81);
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

  drawCard(ctx, box.x, box.y + 10, box.w, box.h - 30, getSurfaceCardOpts(art));

  // Big ratio headline inside card
  ctx.fillStyle = art.palette.accent;
  ctx.font = fontSpec(900, 74, art.fonts.mono);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(ratioText.toUpperCase(), box.x + box.w / 2, box.y + 42);

  // Person silhouette grid
  const cols = totalIcons <= 10 ? 5 : 5;
  const rows = Math.ceil(totalIcons / cols);
  const gridW = box.w - 130;
  const gridH = box.h - 280;
  const cellW = gridW / cols;
  const cellH = gridH / rows;
  const startX = box.x + 65 + cellW / 2;
  const startY = box.y + 178 + cellH / 2;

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
    ctx.scale((isHit ? 1.12 : 0.92) * p, (isHit ? 1.12 : 0.92) * p);
    // Head
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, -24, 17, 0, Math.PI * 2);
    ctx.fill();
    // Shoulders
    ctx.beginPath();
    ctx.arc(0, 26, 28, Math.PI, 0);
    ctx.lineTo(28, 38);
    ctx.lineTo(-28, 38);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (caption) {
    ctx.fillStyle = art.palette.textMuted;
    ctx.font = fontSpec(700, 30, art.fonts.body);
    ctx.textAlign = 'center';
    ctx.fillText(truncateWithEllipsis(ctx, caption, box.w - 90), box.x + box.w / 2, box.y + box.h - 82);
  }
};
