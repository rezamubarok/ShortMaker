import { STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec, SceneSpec, WordTiming } from '../types/motion';
import { clamp, drawRoundedRect, hexToRgba, springPop } from './mathAndSpring';
import { fontSpec } from './typographyEngine';

/**
 * Renders always-on Bold Karaoke Captions cleanly in the Lower-Middle Safe Band
 * (y: 1320..1560, x: 64..900) using proportional real-weight Outfit 800 typography
 * (zero faux-bold squashing!) over a seamless atmospheric studio floor.
 */
export function renderBoldKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  art: ArtDirectionSpec,
  globalTimeSec: number
): void {
  const words = scene.wordTimings;
  if (!words || words.length === 0) return;

  const chunkSize = 3;
  const chunks: WordTiming[][] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize));
  }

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
  const entryP = springPop(clamp((globalTimeSec - chunkStart + 0.04) / 0.16, 0, 1));

  ctx.save();
  const maxW = STAGE_BOUNDS.captionW;
  // Always use Outfit 800 (true loaded weight, crisp balanced proportions — never gepeng!)
  const captionFamily = 'Outfit';
  let fontSize = 58;

  const measureChunkWidth = (size: number) => {
    ctx.font = fontSpec(800, size, captionFamily);
    const gapW = Math.max(46, size * 0.82);
    return (
      activeChunk.reduce((sum, w) => sum + ctx.measureText(w.word.toUpperCase()).width, 0) +
      gapW * Math.max(0, activeChunk.length - 1) +
      92
    );
  };

  while (fontSize > 34 && measureChunkWidth(fontSize) > maxW) {
    fontSize -= 2;
  }

  ctx.font = fontSpec(800, fontSize, captionFamily);
  const spaceW = Math.max(46, fontSize * 0.82);
  const wordWidths = activeChunk.map((w) => ctx.measureText(w.word.toUpperCase()).width);
  const totalW =
    wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, activeChunk.length - 1);

  const cx = STAGE_BOUNDS.width / 2;
  const cy = STAGE_BOUNDS.captionCenterY;

  ctx.translate(cx, cy);
  ctx.scale(0.94 + 0.06 * entryP, 0.94 + 0.06 * entryP);

  // Clean frosted dark pill backdrop on light themes so karaoke text always pops effortlessly
  if (!art.isDarkTheme) {
    drawRoundedRect(ctx, -totalW / 2 - 48, -fontSize * 0.88, totalW + 96, fontSize * 1.76, 26);
    ctx.fillStyle = hexToRgba('#0F172A', 0.88);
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
      ? 1 + 0.11 * springPop(clamp((globalTimeSec - wt.startSec + 0.03) / 0.12, 0, 1))
      : 1;

    ctx.save();
    ctx.translate(wordCenterX, 0);
    ctx.scale(wordPop, wordPop);

    const label = wt.word.toUpperCase();

    if (isActive) {
      const padX = 16;
      const padY = 10;
      drawRoundedRect(
        ctx,
        -ww / 2 - padX,
        -fontSize * 0.58 - padY / 2,
        ww + padX * 2,
        fontSize * 1.16 + padY,
        16
      );
      ctx.fillStyle = art.palette.captionActiveBg;
      ctx.shadowColor = hexToRgba(art.palette.captionActiveBg, 0.5);
      ctx.shadowBlur = 24;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = art.palette.captionActiveFill;
      ctx.fillText(label, 0, 2);
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = art.palette.captionStroke;
      ctx.strokeText(label, 0, 2);
      ctx.shadowBlur = 0;

      ctx.fillStyle = wt.emphasis
        ? art.palette.accent
        : isSpoken
          ? hexToRgba(art.palette.captionFill, 0.82)
          : art.palette.captionFill;
      ctx.fillText(label, 0, 2);
    }

    ctx.restore();
    cursorX += ww + spaceW;
  });

  ctx.restore();
}
