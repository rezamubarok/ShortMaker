import { STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec, SceneSpec, WordTiming } from '../types/motion';
import { clamp, drawRoundedRect, hexToRgba, springPop } from './mathAndSpring';
import { fontSpec } from './typographyEngine';

/**
 * Renders always-on Bold Karaoke Captions strictly inside the Lower-Middle Safe Band
 * (y: 1285..1555, x: 64..900), avoiding TikTok/Shorts right-side buttons & bottom description
 * AND guaranteed zero collision with the 65% upper motion graphics stage!
 */
export function renderBoldKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  art: ArtDirectionSpec,
  globalTimeSec: number
): void {
  const words = scene.wordTimings;
  if (!words || words.length === 0) return;

  // Group words into punchy 3-word karaoke chunks for high TikTok/Shorts readability
  const chunkSize = 3;
  const chunks: WordTiming[][] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize));
  }

  // Pick active chunk matching globalTimeSec
  let activeChunk = chunks[0];
  for (const ch of chunks) {
    const chStart = ch[0].startSec;
    const chEnd = ch[ch.length - 1].endSec;
    if (globalTimeSec >= chStart - 0.06 && globalTimeSec <= chEnd + 0.18) {
      activeChunk = ch;
      break;
    }
    if (globalTimeSec > chEnd) {
      activeChunk = ch;
    }
  }

  if (!activeChunk || activeChunk.length === 0) return;

  const chunkStart = activeChunk[0].startSec;
  const entryP = springPop(clamp((globalTimeSec - chunkStart + 0.05) / 0.16, 0, 1));

  ctx.save();
  const maxW = STAGE_BOUNDS.captionW;
  let fontSize = 62;
  ctx.font = fontSpec(900, fontSize, art.fonts.body);

  const measureChunkWidth = (size: number) => {
    ctx.font = fontSpec(900, size, art.fonts.body);
    const spaceW = ctx.measureText(' ').width * 1.15;
    return (
      activeChunk.reduce((sum, w) => sum + ctx.measureText(w.word.toUpperCase()).width, 0) +
      spaceW * Math.max(0, activeChunk.length - 1) +
      44
    );
  };

  while (fontSize > 38 && measureChunkWidth(fontSize) > maxW) {
    fontSize -= 3;
  }

  ctx.font = fontSpec(900, fontSize, art.fonts.body);
  const spaceW = ctx.measureText(' ').width * 1.18;
  const wordWidths = activeChunk.map((w) => ctx.measureText(w.word.toUpperCase()).width);
  const totalW =
    wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, activeChunk.length - 1);

  // Subtle dark frosted backdrop pill on light themes so white bold captions ALWAYS pop!
  const cx = STAGE_BOUNDS.captionCenterX;
  const cy = STAGE_BOUNDS.captionCenterY;

  ctx.translate(cx, cy);
  ctx.scale(0.92 + 0.08 * entryP, 0.92 + 0.08 * entryP);

  if (!art.isDarkTheme) {
    drawRoundedRect(ctx, -totalW / 2 - 34, -fontSize * 0.85, totalW + 68, fontSize * 1.7, 24);
    ctx.fillStyle = hexToRgba('#0F172A', 0.84);
    ctx.fill();
  }

  let cursorX = -totalW / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  activeChunk.forEach((wt, idx) => {
    const ww = wordWidths[idx];
    const wordCenterX = cursorX + ww / 2;
    const isActive = globalTimeSec >= wt.startSec - 0.03 && globalTimeSec <= wt.endSec + 0.08;
    const isSpoken = globalTimeSec > wt.endSec + 0.08;

    const wordPop = isActive
      ? 1 + 0.14 * springPop(clamp((globalTimeSec - wt.startSec + 0.03) / 0.12, 0, 1))
      : 1;

    ctx.save();
    ctx.translate(wordCenterX, 0);
    ctx.scale(wordPop, wordPop);

    const label = wt.word.toUpperCase();

    if (isActive) {
      // Glowing vibrant pill behind active karaoke word
      const padX = 16;
      const padY = 10;
      drawRoundedRect(
        ctx,
        -ww / 2 - padX,
        -fontSize * 0.62 - padY / 2,
        ww + padX * 2,
        fontSize * 1.24 + padY,
        16
      );
      ctx.fillStyle = art.palette.captionActiveBg;
      ctx.shadowColor = hexToRgba(art.palette.captionActiveBg, 0.55);
      ctx.shadowBlur = 22;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = art.palette.captionActiveFill;
      ctx.fillText(label, 0, 2);
    } else {
      // Heavy readable stroke + crisp fill
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = art.palette.captionStroke;
      ctx.strokeText(label, 0, 2);

      ctx.fillStyle = wt.emphasis
        ? art.palette.accent
        : isSpoken
          ? hexToRgba(art.palette.captionFill, 0.78)
          : art.palette.captionFill;
      ctx.fillText(label, 0, 2);
    }

    ctx.restore();
    cursorX += ww + spaceW;
  });

  ctx.restore();
}
