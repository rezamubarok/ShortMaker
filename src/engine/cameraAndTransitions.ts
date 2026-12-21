import { STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec, CameraRigSpec, TransitionType } from '../types/motion';
import { clamp, easeInOutCubic, easeOutCubic, hexToRgba, lerp } from './mathAndSpring';

/**
 * Applies continuous deterministic camera zoom, drift, subtle tilt, and beat-punch micro-shake
 * centered around the 65% Primary Motion Graphics Stage.
 */
export function applyCameraTransform(
  ctx: CanvasRenderingContext2D,
  camera: CameraRigSpec,
  sceneProgress: number,
  sceneDurationSec: number
): void {
  const p = clamp(sceneProgress, 0, 1);
  const eased = easeInOutCubic(p);

  let zoom = lerp(camera.zoomStart, camera.zoomEnd, eased);
  let panX = lerp(camera.panXStart, camera.panXEnd, eased);
  let panY = lerp(camera.panYStart, camera.panYEnd, eased);

  // Subtle organic breathing motion (pure sinusoid — deterministic!)
  const breathe = Math.sin(p * sceneDurationSec * 1.4);
  zoom += breathe * 0.006;
  panY += Math.cos(p * sceneDurationSec * 1.1) * 4;

  // Optional beat-impact micro punch (crisp kinetic emphasis)
  if (camera.punchAtBeat !== undefined) {
    const dt = p - camera.punchAtBeat;
    if (dt >= 0 && dt < 0.16) {
      const decay = Math.exp(-dt * 28);
      zoom += decay * 0.032;
      panX += Math.sin(dt * 120) * 6 * decay;
      panY += Math.cos(dt * 105) * 4 * decay;
    }
  }

  const tiltRad = ((camera.tiltDeg ?? 0) * Math.PI) / 180 * Math.sin(p * Math.PI);

  ctx.translate(STAGE_BOUNDS.motionCenterX + panX, STAGE_BOUNDS.motionCenterY + panY);
  ctx.rotate(tiltRad);
  ctx.scale(zoom, zoom);
  ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
}

/**
 * Renders a smooth, agency-grade transition between outgoing and incoming scene drawers.
 * `t` is 0..1 across the transition overlap window.
 */
export function renderSceneTransition(
  ctx: CanvasRenderingContext2D,
  type: TransitionType,
  tRaw: number,
  art: ArtDirectionSpec,
  drawOutgoing: () => void,
  drawIncoming: () => void
): void {
  const t = clamp(tRaw, 0, 1);
  const e = easeInOutCubic(t);
  const W = STAGE_BOUNDS.width;
  const H = STAGE_BOUNDS.height;

  // Velocity curve peaks at t=0.5 (used for directional motion-blur streaks)
  const velocity = Math.sin(t * Math.PI);

  switch (type) {
    case 'whip_left':
    case 'whip_right':
    case 'whip_up':
    case 'whip_down': {
      const dx = type === 'whip_left' ? -W : type === 'whip_right' ? W : 0;
      const dy = type === 'whip_up' ? -H * 0.72 : type === 'whip_down' ? H * 0.72 : 0;

      // Outgoing scene whips off
      ctx.save();
      ctx.translate(dx * e, dy * e);
      ctx.globalAlpha = 1 - e * 0.35;
      drawOutgoing();
      ctx.restore();

      // Incoming scene whips in
      ctx.save();
      ctx.translate(-dx * (1 - e), -dy * (1 - e));
      ctx.globalAlpha = 0.4 + 0.6 * e;
      drawIncoming();
      ctx.restore();

      // Subtle directional speed streaks during peak whip velocity
      if (velocity > 0.25) {
        ctx.save();
        ctx.fillStyle = hexToRgba(art.palette.primary, 0.14 * velocity);
        for (let i = 0; i < 6; i++) {
          if (dx !== 0) {
            ctx.fillRect(0, 200 + i * 170, W, 12 * velocity);
          } else {
            ctx.fillRect(140 + i * 160, 120, 12 * velocity, 1140);
          }
        }
        ctx.restore();
      }
      break;
    }

    case 'push_through': {
      // Camera pushes through outgoing layer (zooming out past lens) into incoming layer
      ctx.save();
      const outScale = 1 + e * 0.65;
      ctx.translate(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY);
      ctx.scale(outScale, outScale);
      ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
      ctx.globalAlpha = clamp(1 - e * 1.45, 0, 1);
      drawOutgoing();
      ctx.restore();

      ctx.save();
      const inScale = lerp(0.72, 1, easeOutCubic(t));
      ctx.translate(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY);
      ctx.scale(inScale, inScale);
      ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
      ctx.globalAlpha = clamp((t - 0.15) / 0.75, 0, 1);
      drawIncoming();
      ctx.restore();
      break;
    }

    case 'pull_reveal': {
      ctx.save();
      const outScale = lerp(1, 0.78, e);
      ctx.translate(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY);
      ctx.scale(outScale, outScale);
      ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
      ctx.globalAlpha = 1 - e;
      drawOutgoing();
      ctx.restore();

      ctx.save();
      const inScale = lerp(1.24, 1, easeOutCubic(t));
      ctx.translate(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY);
      ctx.scale(inScale, inScale);
      ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
      ctx.globalAlpha = e;
      drawIncoming();
      ctx.restore();
      break;
    }

    case 'color_curtain': {
      // Brand color block sweeps across stage, swapping scenes cleanly behind the curtain!
      if (t < 0.5) {
        drawOutgoing();
      } else {
        drawIncoming();
      }
      const curtainX = lerp(-W * 1.1, W * 1.1, e);
      ctx.save();
      ctx.fillStyle = art.palette.primary;
      ctx.fillRect(curtainX, 0, W * 0.75, H);
      ctx.fillStyle = art.palette.accent;
      ctx.fillRect(curtainX + W * 0.75, 0, 48, H);
      ctx.restore();
      break;
    }

    case 'split_shutter': {
      // Outgoing splits open left/right like mechanical doors revealing incoming
      drawIncoming();
      const gap = (W / 2) * e;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W / 2 - gap, H);
      ctx.clip();
      ctx.translate(-gap * 0.4, 0);
      drawOutgoing();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(W / 2 + gap, 0, W / 2 - gap, H);
      ctx.clip();
      ctx.translate(gap * 0.4, 0);
      drawOutgoing();
      ctx.restore();

      // Bright shutter seam edge
      if (velocity > 0.1) {
        ctx.fillStyle = hexToRgba(art.palette.accent, 0.7 * velocity);
        ctx.fillRect(W / 2 - gap - 4, 0, 5, H);
        ctx.fillRect(W / 2 + gap, 0, 5, H);
      }
      break;
    }

    case 'iris_circle': {
      drawOutgoing();
      const maxR = Math.hypot(W, H) * 0.7;
      ctx.save();
      ctx.beginPath();
      ctx.arc(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY, maxR * e, 0, Math.PI * 2);
      ctx.clip();
      drawIncoming();
      ctx.restore();

      // Crisp accent ring around expanding iris
      ctx.save();
      ctx.strokeStyle = hexToRgba(art.palette.accent, 0.85 * velocity);
      ctx.lineWidth = 8 * velocity;
      ctx.beginPath();
      ctx.arc(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY, maxR * e, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'diagonal_wipe': {
      drawOutgoing();
      const sweep = lerp(-W * 0.6, W * 1.65, e);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sweep, 0);
      ctx.lineTo(sweep - 380, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.clip();
      drawIncoming();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = art.palette.primary;
      ctx.lineWidth = 10 * velocity;
      ctx.beginPath();
      ctx.moveTo(sweep, 0);
      ctx.lineTo(sweep - 380, H);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'parallax_slide': {
      ctx.save();
      ctx.translate(-W * 0.35 * e, 0);
      ctx.globalAlpha = 1 - e;
      drawOutgoing();
      ctx.restore();

      ctx.save();
      ctx.translate(W * 0.55 * (1 - e), 0);
      ctx.globalAlpha = e;
      drawIncoming();
      ctx.restore();
      break;
    }

    case 'hard_punch':
    default: {
      if (t < 0.35) {
        drawOutgoing();
      } else {
        const punchScale = lerp(1.14, 1, easeOutCubic((t - 0.35) / 0.65));
        ctx.save();
        ctx.translate(STAGE_BOUNDS.motionCenterX, STAGE_BOUNDS.motionCenterY);
        ctx.scale(punchScale, punchScale);
        ctx.translate(-STAGE_BOUNDS.motionCenterX, -STAGE_BOUNDS.motionCenterY);
        drawIncoming();
        ctx.restore();
      }
      break;
    }
  }
}
