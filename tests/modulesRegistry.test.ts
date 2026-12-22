import { describe, expect, it, vi } from 'vitest';
import { ALL_MODULE_TYPES } from '../src/config/moduleCatalog';
import { STYLE_FAMILY_LIST } from '../src/config/styleFamilies';
import { renderAnimatedBackground } from '../src/engine/backgroundEngine';
import { renderSceneTransition } from '../src/engine/cameraAndTransitions';
import { renderProjectFrame } from '../src/engine/masterRenderer';
import { MODULE_RENDERERS } from '../src/engine/modules';
import type { SceneSpec, ShortMakerProject, TransitionType } from '../src/types/motion';

function createMockCanvas2d(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  const noop = vi.fn();
  const mock: Record<string, unknown> = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    lineDashOffset: 0,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    setLineDash: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: (txt: string) => ({ width: String(txt || '').length * 16 }),
  };
  return mock as unknown as CanvasRenderingContext2D;
}

describe('45 Motion Modules, 8 Backgrounds, 12 Transitions smoke-render suite', () => {
  it('registers all 45 module types from MODULE_CATALOG with zero missing renderers', () => {
    expect(ALL_MODULE_TYPES.length).toBe(45);
    for (const mod of ALL_MODULE_TYPES) {
      expect(typeof MODULE_RENDERERS[mod]).toBe('function');
    }
  });

  it('renders all 8 animated background styles without errors', () => {
    const ctx = createMockCanvas2d();
    expect(STYLE_FAMILY_LIST.length).toBe(8);
    STYLE_FAMILY_LIST.forEach((art, idx) => {
      expect(() => renderAnimatedBackground(ctx, art, 1.5, idx)).not.toThrow();
    });
  });

  it('renders all 12 transitions cleanly at t = 0, 0.5, 1.0', () => {
    const ctx = createMockCanvas2d();
    const art = STYLE_FAMILY_LIST[0];
    const transitions: TransitionType[] = [
      'whip_left',
      'whip_right',
      'whip_up',
      'whip_down',
      'push_through',
      'pull_reveal',
      'color_curtain',
      'split_shutter',
      'iris_circle',
      'diagonal_wipe',
      'parallax_slide',
      'hard_punch',
    ];
    for (const tr of transitions) {
      for (const t of [0, 0.5, 1]) {
        expect(() =>
          renderSceneTransition(ctx, tr, t, art, () => {}, () => {})
        ).not.toThrow();
      }
    }
  });

  it('renders EVERY single one of the 45 motion modules end-to-end via masterRenderer at t=0, 0.5, 1.0', () => {
    const ctx = createMockCanvas2d();
    const art = STYLE_FAMILY_LIST[1];
    const assets = { images: new Map<string, HTMLImageElement>() };

    for (const mod of ALL_MODULE_TYPES) {
      const scene: SceneSpec = {
        id: `test-${mod}`,
        index: 0,
        beatRole: 'proof',
        narration: 'Ini uji coba motion grafik profesional',
        startSec: 0,
        endSec: 4,
        durationSec: 4,
        moduleType: mod,
        headline: 'Motion Test Hero',
        sublabel: 'LIVE MODULE',
        highlightWord: 'Test',
        moduleData: {},
        customSvg:
          mod === 'ai_svg_hero_stage'
            ? {
                viewBoxWidth: 400,
                viewBoxHeight: 400,
                primitives: [
                  { kind: 'circle', cx: 200, cy: 200, r: 90, fill: 'primary', stroke: 'accent' },
                  { kind: 'line', x1: 60, y1: 200, x2: 340, y2: 200, stroke: 'secondary' },
                ],
              }
            : undefined,
        camera: {
          zoomStart: 0.99,
          zoomEnd: 1.06,
          panXStart: -10,
          panXEnd: 10,
          panYStart: 5,
          panYEnd: -5,
          tiltDeg: 0.5,
          punchAtBeat: 0.25,
        },
        transitionIn: 'whip_left',
        sfxCues: [{ offsetRatio: 0.15, type: 'pop', gain: 0.3 }],
        wordTimings: [
          { word: 'Ini', startSec: 0.1, endSec: 0.8 },
          { word: 'uji', startSec: 0.8, endSec: 1.5 },
          { word: 'motion', startSec: 1.5, endSec: 2.5, emphasis: true },
          { word: 'grafik', startSec: 2.5, endSec: 3.6 },
        ],
      };

      const project: ShortMakerProject = {
        id: `proj-${mod}`,
        createdAt: 1,
        prompt: 'test',
        language: 'id',
        durationPreset: 'quick',
        title: 'Test Video',
        narrativeTone: 'Explainer',
        ttsVoiceName: 'Kore',
        artDirection: art,
        scenes: [scene],
        totalDurationSec: 4,
        qaSummary: { mechanicalFixes: [], semanticFixes: [], visionFixes: [] },
        modelLog: [],
      };

      for (const sampleT of [0, 2.0, 3.9]) {
        expect(() => renderProjectFrame(ctx, project, sampleT, assets, { showSafeZoneOverlay: true })).not.toThrow();
      }
    }
  });
});
