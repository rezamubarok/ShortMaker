import { APP_CONFIG, STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec, AssetCache, SceneSpec, ShortMakerProject } from '../types/motion';
import { renderAnimatedBackground } from './backgroundEngine';
import { applyCameraTransform, renderSceneTransition } from './cameraAndTransitions';
import { renderBoldKaraokeCaptions } from './captionRenderer';
import { clamp, drawRoundedRect, hexToRgba, lerp } from './mathAndSpring';
import { MODULE_RENDERERS } from './modules';
import { drawSceneHeader, fontSpec } from './typographyEngine';

/**
 * Draws oversized slow-drifting ghost typography & ambient lighting depth behind each scene
 * so the 9:16 stage feels continuous, editorial, and cinematic rather than flat slides.
 */
function drawParallaxGhostBackdrop(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  art: ArtDirectionSpec,
  progress: number
): void {
  const ghostWord = (scene.highlightWord || scene.headline.split(' ')[0] || 'MOTION').toUpperCase();
  const dir = scene.index % 2 === 0 ? 1 : -1;
  const driftX = lerp(-90 * dir, 90 * dir, progress);

  ctx.save();
  // Soft volumetric spotlight behind primary visual centerpiece
  const spot = ctx.createRadialGradient(
    STAGE_BOUNDS.motionCenterX + driftX * 0.4,
    STAGE_BOUNDS.motionCenterY,
    40,
    STAGE_BOUNDS.motionCenterX,
    STAGE_BOUNDS.motionCenterY,
    560
  );
  spot.addColorStop(0, hexToRgba(art.palette.primary, art.isDarkTheme ? 0.16 : 0.1));
  spot.addColorStop(0.55, hexToRgba(art.palette.secondary, art.isDarkTheme ? 0.06 : 0.04));
  spot.addColorStop(1, hexToRgba(art.palette.bgBase, 0));
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, STAGE_BOUNDS.width, STAGE_BOUNDS.height);

  // Oversized parallax ghost headline drifting slowly behind the visual
  ctx.font = fontSpec(900, 210, 'Outfit');
  ctx.fillStyle = hexToRgba(art.palette.textPrimary, art.isDarkTheme ? 0.036 : 0.028);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ghostWord, STAGE_BOUNDS.motionCenterX + driftX, STAGE_BOUNDS.motionCenterY - 60);
  ctx.restore();
}

function drawAtmosphericEditorialBackdrop(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  art: ArtDirectionSpec,
  progress: number,
  assets: AssetCache
): void {
  if (
    scene.moduleType === 'editorial_cutout_stage' ||
    scene.moduleType === 'illustrated_story_stage' ||
    scene.moduleType === 'split_visual_data'
  ) {
    return;
  }
  const img = assets.images.get(scene.id);
  if (!img || !img.complete || img.naturalWidth === 0) return;

  const W = STAGE_BOUNDS.width;
  const H = 1460;
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * lerp(1.03, 1.12, progress);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;

  ctx.save();
  ctx.globalAlpha = art.isDarkTheme ? 0.24 : 0.16;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  // Seamless vignette so backdrop melts invisibly into bgBase well above captions
  ctx.globalAlpha = 1;
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0, hexToRgba(art.palette.bgBase, 0.52));
  vig.addColorStop(0.42, hexToRgba(art.palette.bgBase, 0.3));
  vig.addColorStop(0.76, art.palette.bgBase);
  vig.addColorStop(1, art.palette.bgBase);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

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
  // NO harsh rectangular ctx.clip()! Full-bleed continuous stage with generous bottom margin
  // so camera zooms and transitions NEVER razor-slice graphics above subtitles!
  drawAtmosphericEditorialBackdrop(ctx, scene, art, progress, assets);
  drawParallaxGhostBackdrop(ctx, scene, art, progress);

  applyCameraTransform(ctx, scene.camera, progress, scene.durationSec);

  let bodyTopY = STAGE_BOUNDS.motionY + 14;
  if (scene.moduleType !== 'kinetic_slam_headline') {
    bodyTopY = drawSceneHeader(
      ctx,
      art,
      scene.headline,
      scene.sublabel,
      scene.highlightWord,
      progress,
      STAGE_BOUNDS.motionCenterX,
      STAGE_BOUNDS.motionY + 8,
      STAGE_BOUNDS.motionW - 24
    );
  }

  const bodyBox = {
    x: STAGE_BOUNDS.motionX + 10,
    y: bodyTopY,
    w: STAGE_BOUNDS.motionW - 20,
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

  // 2. Full-bleed motion graphics stage with smooth cinematic transition overlap
  const transDur = APP_CONFIG.video.transitionDurationSec;
  const timeIntoScene = t - activeScene.startSec;

  if (prevScene && timeIntoScene >= 0 && timeIntoScene < transDur) {
    const transT = clamp(timeIntoScene / transDur, 0, 1);
    renderSceneTransition(
      ctx,
      activeScene.transitionIn,
      transT,
      art,
      () => drawSingleSceneStage(ctx, prevScene, art, prevScene.durationSec, t, assets),
      () => drawSingleSceneStage(ctx, activeScene, art, timeIntoScene, t, assets)
    );
  } else {
    drawSingleSceneStage(ctx, activeScene, art, timeIntoScene, t, assets);
  }

  // 3. Soft seamless atmospheric floor gradient behind captions (replaces harsh hard clipping!)
  ctx.save();
  const floorGrad = ctx.createLinearGradient(0, 1180, 0, STAGE_BOUNDS.height);
  floorGrad.addColorStop(0, hexToRgba(art.palette.bgBase, 0));
  floorGrad.addColorStop(0.28, hexToRgba(art.palette.bgBase, art.isDarkTheme ? 0.58 : 0.35));
  floorGrad.addColorStop(0.65, hexToRgba(art.palette.bgBase, art.isDarkTheme ? 0.86 : 0.65));
  floorGrad.addColorStop(1, hexToRgba(art.palette.bgBase, art.isDarkTheme ? 0.94 : 0.8));
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 1180, STAGE_BOUNDS.width, STAGE_BOUNDS.height - 1180);
  ctx.restore();

  // 4. Subtle top progress hairline
  const globalProg = clamp(t / Math.max(0.1, project.totalDurationSec), 0, 1);
  ctx.save();
  ctx.fillStyle = hexToRgba(art.palette.textPrimary, 0.14);
  drawRoundedRect(ctx, 56, 88, STAGE_BOUNDS.width - 112, 6, 3);
  ctx.fill();
  ctx.fillStyle = art.palette.primary;
  drawRoundedRect(ctx, 56, 88, Math.max(8, (STAGE_BOUNDS.width - 112) * globalProg), 6, 3);
  ctx.fill();
  ctx.restore();

  // 5. Always-on Bold Karaoke Captions in the dedicated Lower-Middle Safe Band
  renderBoldKaraokeCaptions(ctx, activeScene, art, t);

  // 6. Optional TikTok / Shorts Safe-Zone Guide Overlay (preview inspection only)
  if (options?.showSafeZoneOverlay) {
    drawSafeZoneDebugOverlay(ctx);
  }
}

function drawSafeZoneDebugOverlay(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.strokeRect(
    STAGE_BOUNDS.motionX,
    STAGE_BOUNDS.motionY,
    STAGE_BOUNDS.motionW,
    STAGE_BOUNDS.motionH
  );

  ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
  ctx.strokeRect(
    STAGE_BOUNDS.captionX,
    STAGE_BOUNDS.captionY,
    STAGE_BOUNDS.captionW,
    STAGE_BOUNDS.captionH
  );

  ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
  ctx.fillRect(916, 1180, 164, 560);
  ctx.fillRect(0, 1580, 1080, 340);

  ctx.setLineDash([]);
  ctx.fillStyle = '#38BDF8';
  ctx.font = fontSpec(700, 24, 'JetBrains Mono');
  ctx.textAlign = 'left';
  ctx.fillText('MOTION STAGE (BORDERLESS)', STAGE_BOUNDS.motionX + 12, STAGE_BOUNDS.motionY + 32);

  ctx.fillStyle = '#FACC15';
  ctx.fillText('KARAOKE SAFE BAND', STAGE_BOUNDS.captionX + 12, STAGE_BOUNDS.captionY + 32);
  ctx.restore();
}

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

      sCtx.drawImage(
        frameCanvas,
        0,
        0,
        STAGE_BOUNDS.width,
        STAGE_BOUNDS.height,
        dx,
        dy,
        tileW,
        tileH
      );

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
