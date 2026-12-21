import { APP_CONFIG, STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec, AssetCache, SceneSpec, ShortMakerProject } from '../types/motion';
import { renderAnimatedBackground } from './backgroundEngine';
import { applyCameraTransform, renderSceneTransition } from './cameraAndTransitions';
import { renderBoldKaraokeCaptions } from './captionRenderer';
import { clamp, drawRoundedRect, hexToRgba } from './mathAndSpring';
import { MODULE_RENDERERS } from './modules';
import { drawSceneHeader, fontSpec } from './typographyEngine';

function drawSingleSceneStage(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  art: ArtDirectionSpec,
  localTimeSec: number,
  globalTimeSec: number,
  assets: AssetCache
): void {
  const progress = clamp(localTimeSec / Math.max(0.25, scene.durationSec), 0, 1);

  ctx.save();
  // Clip strictly to the Upper 65% Primary Motion Graphics Stage so nothing ever leaks into Captions!
  ctx.beginPath();
  ctx.rect(0, 0, STAGE_BOUNDS.width, STAGE_BOUNDS.motionY + STAGE_BOUNDS.motionH + 12);
  ctx.clip();

  applyCameraTransform(ctx, scene.camera, progress, scene.durationSec);

  // Kinetic headline sits at top of the 65% stage (skip duplicate header on full-stage kinetic_slam_headline)
  let bodyTopY = STAGE_BOUNDS.motionY + 18;
  if (scene.moduleType !== 'kinetic_slam_headline') {
    bodyTopY = drawSceneHeader(
      ctx,
      art,
      scene.headline,
      scene.sublabel,
      scene.highlightWord,
      progress,
      STAGE_BOUNDS.motionCenterX,
      STAGE_BOUNDS.motionY + 14,
      STAGE_BOUNDS.motionW - 24
    );
  }

  const bodyBox = {
    x: STAGE_BOUNDS.motionX + 8,
    y: bodyTopY,
    w: STAGE_BOUNDS.motionW - 16,
    h: Math.max(360, STAGE_BOUNDS.motionY + STAGE_BOUNDS.motionH - bodyTopY),
  };

  const renderer = MODULE_RENDERERS[scene.moduleType] ?? MODULE_RENDERERS.stat_spotlight_ring;
  renderer({
    ctx,
    scene,
    art,
    progress,
    timeSec: globalTimeSec,
    box: bodyBox,
    assets,
  });

  ctx.restore();
}

export function findActiveSceneIndex(scenes: SceneSpec[], timeSec: number): number {
  if (scenes.length === 0) return -1;
  for (let i = 0; i < scenes.length; i++) {
    if (timeSec < scenes[i].endSec) return i;
  }
  return scenes.length - 1;
}

/**
 * Pure deterministic 1080x1920 frame renderer.
 * Renders identical pixels for 60fps Live Preview, Vision-Critic Contact Sheets, and WebCodecs H.264 Export.
 */
export function renderProjectFrame(
  ctx: CanvasRenderingContext2D,
  project: ShortMakerProject,
  timeSec: number,
  assets: AssetCache,
  options?: { showSafeZoneOverlay?: boolean }
): void {
  const scenes = project.scenes;
  if (!scenes || scenes.length === 0) return;

  const t = clamp(timeSec, 0, project.totalDurationSec);
  const activeIdx = findActiveSceneIndex(scenes, t);
  const activeScene = scenes[activeIdx];
  const prevScene = activeIdx > 0 ? scenes[activeIdx - 1] : null;
  const art = project.artDirection;

  // 1. Multi-layer animated background (continuous across whole video)
  renderAnimatedBackground(ctx, art, t, activeIdx);

  // 2. Scene stage with smooth cinematic transition overlap
  const transDur = APP_CONFIG.video.transitionDurationSec;
  const timeIntoScene = t - activeScene.startSec;

  if (prevScene && timeIntoScene >= 0 && timeIntoScene < transDur) {
    const transT = clamp(timeIntoScene / transDur, 0, 1);
    renderSceneTransition(
      ctx,
      activeScene.transitionIn,
      transT,
      art,
      () =>
        drawSingleSceneStage(
          ctx,
          prevScene,
          art,
          prevScene.durationSec,
          t,
          assets
        ),
      () =>
        drawSingleSceneStage(
          ctx,
          activeScene,
          art,
          timeIntoScene,
          t,
          assets
        )
    );
  } else {
    drawSingleSceneStage(ctx, activeScene, art, timeIntoScene, t, assets);
  }

  // 3. Subtle top progress hairline (native Shorts polish)
  const globalProg = clamp(t / Math.max(0.1, project.totalDurationSec), 0, 1);
  ctx.save();
  ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.12);
  ctx.fillRect(48, 86, STAGE_BOUNDS.width - 96, 6);
  ctx.fillStyle = art.palette.primary;
  ctx.fillRect(48, 86, (STAGE_BOUNDS.width - 96) * globalProg, 6);
  ctx.restore();

  // 4. Always-on Bold Karaoke Captions in the dedicated Lower-Middle Safe Band
  renderBoldKaraokeCaptions(ctx, activeScene, art, t);

  // 5. Optional TikTok / Shorts Safe-Zone Guide Overlay (preview inspection only, never exported!)
  if (options?.showSafeZoneOverlay) {
    drawSafeZoneDebugOverlay(ctx);
  }
}

function drawSafeZoneDebugOverlay(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;

  // Upper 65% Motion Stage outline
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.strokeRect(
    STAGE_BOUNDS.motionX,
    STAGE_BOUNDS.motionY,
    STAGE_BOUNDS.motionW,
    STAGE_BOUNDS.motionH
  );

  // Bold Karaoke Caption band outline
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
  ctx.strokeRect(
    STAGE_BOUNDS.captionX,
    STAGE_BOUNDS.captionY,
    STAGE_BOUNDS.captionW,
    STAGE_BOUNDS.captionH
  );

  // Right-side TikTok/Shorts UI danger zone
  ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
  ctx.fillRect(916, 1180, 164, 560);
  // Bottom description danger zone
  ctx.fillRect(0, 1575, 1080, 345);

  ctx.setLineDash([]);
  ctx.fillStyle = '#38BDF8';
  ctx.font = fontSpec(800, 24, 'JetBrains Mono');
  ctx.textAlign = 'left';
  ctx.fillText('MOTION STAGE (65%)', STAGE_BOUNDS.motionX + 12, STAGE_BOUNDS.motionY + 32);

  ctx.fillStyle = '#FACC15';
  ctx.fillText('KARAOKE SAFE BAND', STAGE_BOUNDS.captionX + 12, STAGE_BOUNDS.captionY + 32);
  ctx.restore();
}

/**
 * Renders a crisp 3-column Contact Sheet PNG of all scene midpoints (up to 9 tiles)
 * for Stage 6's Gemini Vision-Critic pass.
 */
export function renderContactSheet(
  project: ShortMakerProject,
  assets: AssetCache
): string | null {
  if (typeof document === 'undefined') return null;

  try {
    const scenes = project.scenes.slice(0, 9);
    if (scenes.length === 0) return null;

    const cols = Math.min(3, scenes.length);
    const rows = Math.ceil(scenes.length / cols);
    const tileW = 360;
    const tileH = 640;

    const sheet = document.createElement('canvas');
    sheet.width = cols * tileW;
    sheet.height = rows * tileH;
    const sCtx = sheet.getContext('2d');
    if (!sCtx) return null;

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = STAGE_BOUNDS.width;
    frameCanvas.height = STAGE_BOUNDS.height;
    const fCtx = frameCanvas.getContext('2d');
    if (!fCtx) return null;

    sCtx.fillStyle = '#07090f';
    sCtx.fillRect(0, 0, sheet.width, sheet.height);

    scenes.forEach((sc, idx) => {
      const sampleTime = sc.startSec + sc.durationSec * 0.58;
      fCtx.clearRect(0, 0, STAGE_BOUNDS.width, STAGE_BOUNDS.height);
      renderProjectFrame(fCtx, project, sampleTime, assets);

      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const dx = c * tileW;
      const dy = r * tileH;

      sCtx.drawImage(frameCanvas, 0, 0, STAGE_BOUNDS.width, STAGE_BOUNDS.height, dx, dy, tileW, tileH);

      // Scene index badge for Gemini Vision referencing
      drawRoundedRect(sCtx, dx + 10, dy + 10, 72, 34, 8);
      sCtx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      sCtx.fill();
      sCtx.fillStyle = '#FACC15';
      sCtx.font = '800 20px monospace';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText(`#${idx + 1}`, dx + 46, dy + 28);
    });

    return sheet.toDataURL('image/png');
  } catch {
    return null;
  }
}
