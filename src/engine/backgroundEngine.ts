import { STAGE_BOUNDS } from '../config/appConfig';
import type { ArtDirectionSpec } from '../types/motion';
import { hexToRgba, mulberry32 } from './mathAndSpring';

/**
 * Renders 8 rich, multi-layer animated motion-graphics backgrounds.
 * Deterministically driven by globalTimeSec & sceneIndex — NEVER flat solid color,
 * and always keeps text pockets disciplined for crisp legibility.
 */
export function renderAnimatedBackground(
  ctx: CanvasRenderingContext2D,
  art: ArtDirectionSpec,
  globalTimeSec: number,
  sceneIndex: number
): void {
  const W = STAGE_BOUNDS.width;
  const H = STAGE_BOUNDS.height;
  const { palette, backgroundMotion } = art;

  // Base multi-stop surface gradient (never flat)
  const baseGrad = ctx.createLinearGradient(
    W * (0.2 + 0.15 * Math.sin(globalTimeSec * 0.4)),
    0,
    W * (0.8 - 0.15 * Math.cos(globalTimeSec * 0.35)),
    H
  );
  baseGrad.addColorStop(0, palette.bgBase);
  baseGrad.addColorStop(0.55, palette.bgSecondary);
  baseGrad.addColorStop(1, palette.bgBase);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();

  switch (backgroundMotion) {
    case 'editorial_paper_grain': {
      // Soft archival paper rules + warm drifting spotlight + fine deterministic grain
      ctx.strokeStyle = hexToRgba(palette.surfaceBorder, 0.06);
      ctx.lineWidth = 1.5;
      const offsetY = (globalTimeSec * 18) % 72;
      for (let y = -72 + offsetY; y < H; y += 72) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      // Vertical editorial margin line
      ctx.strokeStyle = hexToRgba(palette.primary, 0.14);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(74, 0);
      ctx.lineTo(74, H);
      ctx.stroke();

      // Warm radial vignette
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.38, 120, W * 0.5, H * 0.5, H * 0.72);
      vig.addColorStop(0, hexToRgba('#FFFFFF', 0.25));
      vig.addColorStop(1, hexToRgba('#785A3A', 0.16));
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      drawDeterministicGrain(ctx, W, H, globalTimeSec, 0.045, '#1C1917');
      break;
    }

    case 'dark_keynote': {
      // Sweeping studio volumetric light cones + subtle depth particles
      const beamX = W * (0.5 + 0.32 * Math.sin(globalTimeSec * 0.45 + sceneIndex));
      const cone = ctx.createRadialGradient(beamX, 160, 20, beamX, 620, 760);
      cone.addColorStop(0, hexToRgba(palette.primary, 0.22));
      cone.addColorStop(0.5, hexToRgba(palette.secondary, 0.09));
      cone.addColorStop(1, hexToRgba(palette.bgBase, 0));
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural perspective grid at bottom
      ctx.strokeStyle = hexToRgba(palette.primary, 0.07);
      ctx.lineWidth = 1.5;
      const step = 90;
      const shift = (globalTimeSec * 24) % step;
      for (let x = -step + shift; x < W + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      drawFloatingBokeh(ctx, W, H, globalTimeSec, palette.primary, 18, 0.18);
      break;
    }

    case 'poster_colorblock': {
      // Bold rotating geometric corner blocks that shift color polarity per scene
      const blockColor = sceneIndex % 2 === 0 ? palette.primary : palette.secondary;
      const pulse = Math.sin(globalTimeSec * 1.1) * 18;
      ctx.fillStyle = hexToRgba(blockColor, 0.14);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W * 0.62 + pulse, 0);
      ctx.lineTo(W * 0.28 + pulse, H * 0.42);
      ctx.lineTo(0, H * 0.34);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hexToRgba(palette.accent, 0.09);
      ctx.beginPath();
      ctx.arc(W * 0.92, H * 0.72 + pulse, 340, 0, Math.PI * 2);
      ctx.fill();

      // Halftone registration dots along right edge
      ctx.fillStyle = hexToRgba(palette.textPrimary, 0.08);
      for (let row = 0; row < 16; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.beginPath();
          ctx.arc(W - 42 - col * 24, 220 + row * 85 + ((globalTimeSec * 30) % 85), 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'flat_vibrant_shapes': {
      // Kurzgesagt-style floating cosmic rings & layered flat orbits
      const cx = W * 0.5;
      const cy = H * 0.38;
      for (let r = 1; r <= 4; r++) {
        ctx.strokeStyle = hexToRgba(r % 2 === 0 ? palette.secondary : palette.primary, 0.12);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 180 + r * 145 + Math.sin(globalTimeSec * 0.8 + r) * 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Soft floating planets/orbs
      const rng = mulberry32(4219);
      for (let i = 0; i < 14; i++) {
        const ox = rng() * W;
        const oy = (rng() * H - globalTimeSec * (14 + rng() * 18) + H * 10) % H;
        const rad = 6 + rng() * 18;
        ctx.fillStyle = hexToRgba(
          i % 3 === 0 ? palette.accent : i % 3 === 1 ? palette.secondary : palette.primary,
          0.16
        );
        ctx.beginPath();
        ctx.arc(ox, oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'grainy_blobs': {
      // Luminous multi-orb aurora mesh + live fine film grain
      const blobs = [
        {
          x: W * (0.25 + 0.2 * Math.sin(globalTimeSec * 0.6)),
          y: H * (0.24 + 0.08 * Math.cos(globalTimeSec * 0.5)),
          r: 480,
          c: palette.primary,
        },
        {
          x: W * (0.78 + 0.16 * Math.cos(globalTimeSec * 0.45)),
          y: H * (0.58 + 0.1 * Math.sin(globalTimeSec * 0.55)),
          r: 520,
          c: palette.secondary,
        },
        {
          x: W * (0.45 + 0.18 * Math.sin(globalTimeSec * 0.35 + 2)),
          y: H * 0.85,
          r: 420,
          c: palette.accent,
        },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.r);
        g.addColorStop(0, hexToRgba(b.c, 0.28));
        g.addColorStop(0.55, hexToRgba(b.c, 0.08));
        g.addColorStop(1, hexToRgba(b.c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      drawDeterministicGrain(ctx, W, H, globalTimeSec, 0.06, '#FFFFFF');
      break;
    }

    case 'clean_saas': {
      // Bright architectural grid + drifting soft pastel light orbs
      const orb1 = ctx.createRadialGradient(
        W * (0.8 + 0.1 * Math.sin(globalTimeSec * 0.5)),
        240,
        20,
        W * 0.8,
        240,
        520
      );
      orb1.addColorStop(0, hexToRgba(palette.primary, 0.15));
      orb1.addColorStop(1, hexToRgba(palette.primary, 0));
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, W, H);

      const orb2 = ctx.createRadialGradient(
        W * 0.2,
        H * (0.65 + 0.06 * Math.cos(globalTimeSec * 0.45)),
        20,
        W * 0.2,
        H * 0.65,
        480
      );
      orb2.addColorStop(0, hexToRgba(palette.secondary, 0.12));
      orb2.addColorStop(1, hexToRgba(palette.secondary, 0));
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural dot matrix
      ctx.fillStyle = hexToRgba(palette.textMuted, 0.16);
      const spacing = 64;
      const dy = (globalTimeSec * 12) % spacing;
      for (let x = 44; x < W; x += spacing) {
        for (let y = -spacing + dy; y < H; y += spacing) {
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'brutalist_mono': {
      // Swiss grid lines + animated registration crosses
      ctx.strokeStyle = hexToRgba('#0A0A0A', 0.09);
      ctx.lineWidth = 1.5;
      const cols = 6;
      for (let c = 1; c < cols; c++) {
        const x = (W / cols) * c;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      const rowStep = 120;
      const shiftY = (globalTimeSec * 22) % rowStep;
      for (let y = -rowStep + shiftY; y < H; y += rowStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      // Corner Swiss registration crosses
      ctx.strokeStyle = hexToRgba(palette.secondary, 0.45);
      ctx.lineWidth = 2.5;
      const marks = [
        [44, 108],
        [W - 44, 108],
        [44, 1265],
        [W - 44, 1265],
      ];
      for (const [mx, my] of marks) {
        ctx.beginPath();
        ctx.moveTo(mx - 12, my);
        ctx.lineTo(mx + 12, my);
        ctx.moveTo(mx, my - 12);
        ctx.lineTo(mx, my + 12);
        ctx.stroke();
      }
      break;
    }

    case 'retro_analog': {
      // Warm amber glow + horizontal CRT scanlines + film dust
      const glow = ctx.createRadialGradient(W * 0.5, H * 0.36, 40, W * 0.5, H * 0.36, 680);
      glow.addColorStop(0, hexToRgba(palette.primary, 0.18));
      glow.addColorStop(0.6, hexToRgba(palette.secondary, 0.07));
      glow.addColorStop(1, hexToRgba(palette.bgBase, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      const scanOffset = Math.floor((globalTimeSec * 30) % 6);
      for (let y = scanOffset; y < H; y += 6) {
        ctx.fillRect(0, y, W, 2);
      }
      drawDeterministicGrain(ctx, W, H, globalTimeSec, 0.055, '#FEF3C7');
      break;
    }
  }

  ctx.restore();
}

function drawFloatingBokeh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  color: string,
  count: number,
  maxAlpha: number
): void {
  const rng = mulberry32(9911);
  for (let i = 0; i < count; i++) {
    const bx = (rng() * w + Math.sin(timeSec * 0.6 + i) * 32 + w) % w;
    const by = (rng() * h - timeSec * (18 + rng() * 24) + h * 10) % h;
    const r = 3 + rng() * 9;
    ctx.fillStyle = hexToRgba(color, maxAlpha * (0.4 + 0.6 * rng()));
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDeterministicGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  alpha: number,
  color: string
): void {
  // Quantized at 12fps film-grain cadence for authentic cinema texture without per-pixel overhead
  const grainFrame = Math.floor(timeSec * 12);
  const rng = mulberry32(grainFrame * 7919 + 13);
  ctx.fillStyle = hexToRgba(color, alpha);
  for (let i = 0; i < 220; i++) {
    const gx = rng() * w;
    const gy = rng() * h;
    const sz = 1.5 + rng() * 2.5;
    ctx.fillRect(gx, gy, sz, sz);
  }
}
