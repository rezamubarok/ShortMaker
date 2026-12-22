import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '../src/config/appConfig';
import { ALL_MODULE_TYPES } from '../src/config/moduleCatalog';
import {
  buildAccurateSfxTimeline,
  deriveModuleSfxCues,
  getTransitionSfxTiming,
  SFX_PEAK_OFFSET_SEC,
} from '../src/engine/sfxChoreographer';
import type { ModuleType, SceneSpec } from '../src/types/motion';

function makeMockScene(
  moduleType: ModuleType,
  overrides?: Partial<SceneSpec>
): SceneSpec {
  const base: SceneSpec = {
    id: `scene-${moduleType}`,
    index: 0,
    beatRole: moduleType === 'cta_action_outro' ? 'cta' : 'context',
    narration: 'Contoh narasi singkat untuk pengujian akurasi SFX.',
    startSec: 0,
    endSec: 4.0,
    durationSec: 4.0,
    moduleType,
    headline: 'TEST HEADLINE',
    sublabel: 'SUBLABEL',
    moduleData: {},
    camera: {
      zoomStart: 1,
      zoomEnd: 1.05,
      panXStart: -10,
      panXEnd: 10,
      panYStart: 5,
      panYEnd: -5,
    },
    transitionIn: 'whip_left',
    sfxCues: [],
    wordTimings: [],
    ...overrides,
  };
  base.sfxCues = deriveModuleSfxCues(base);
  return base;
}

describe('sfxChoreographer — frame-exact animation-to-SFX alignment', () => {
  it('derives valid, in-bounds SFX cues for all 45 motion graphics modules', () => {
    expect(ALL_MODULE_TYPES.length).toBe(45);
    for (const mod of ALL_MODULE_TYPES) {
      const sc = makeMockScene(mod);
      expect(sc.sfxCues.length).toBeGreaterThanOrEqual(1);
      for (const c of sc.sfxCues) {
        expect(c.type).not.toBe('chime');
        expect(c.offsetRatio).toBeGreaterThanOrEqual(0.02);
        expect(c.offsetRatio).toBeLessThanOrEqual(0.95);
        expect(c.gain ?? 0.3).toBeGreaterThanOrEqual(0.14);
        expect(c.gain ?? 0.3).toBeLessThanOrEqual(0.55);
      }
    }
  });

  it('locks signature module SFX to their exact visual animation keyframes', () => {
    const cta = makeMockScene('cta_action_outro');
    expect(cta.sfxCues.some((c) => c.type === 'type_click' && c.offsetRatio === 0.44)).toBe(true);
    expect(cta.sfxCues.some((c) => c.type === 'pop' && c.offsetRatio === 0.47)).toBe(true);

    const stamp = makeMockScene('evidence_stamp_card');
    expect(stamp.sfxCues.some((c) => c.type === 'impact' && c.offsetRatio === 0.42)).toBe(true);

    const paper = makeMockScene('newspaper_highlighter');
    expect(paper.sfxCues.some((c) => c.type === 'marker' && c.offsetRatio === 0.22)).toBe(true);

    const phone = makeMockScene('tilted_phone_mockup');
    expect(phone.sfxCues.some((c) => c.type === 'type_click' && c.offsetRatio === 0.62)).toBe(true);

    const wheel = makeMockScene('word_wheel_morph');
    expect(wheel.sfxCues.some((c) => c.type === 'impact' && c.offsetRatio === 0.62)).toBe(true);

    const slider = makeMockScene('before_after_slider');
    expect(slider.sfxCues.some((c) => c.type === 'whoosh' && c.offsetRatio === 0.42)).toBe(true);
  });

  it('aligns transition SFX peaks to actual visual transition climaxes (not 140ms early)', () => {
    const transDur = APP_CONFIG.video.transitionDurationSec;
    const s0 = makeMockScene('illustrated_story_stage', {
      index: 0,
      startSec: 0,
      endSec: 4,
      durationSec: 4,
    });
    const s1 = makeMockScene('versus_slam', {
      index: 1,
      startSec: 4,
      endSec: 8,
      durationSec: 4,
      transitionIn: 'whip_left',
    });
    const s2 = makeMockScene('evidence_stamp_card', {
      index: 2,
      startSec: 8,
      endSec: 12,
      durationSec: 4,
      transitionIn: 'hard_punch',
    });
    const s3 = makeMockScene('cta_action_outro', {
      index: 3,
      startSec: 12,
      endSec: 16,
      durationSec: 4,
      transitionIn: 'split_shutter',
    });

    const events = buildAccurateSfxTimeline([s0, s1, s2, s3], 16.35);

    const trWhip = events.find((e) => e.reason === 'transition:whip_left');
    expect(trWhip).toBeDefined();
    const expectedWhipHit = 4 + transDur * getTransitionSfxTiming('whip_left').peakFrac;
    expect(trWhip!.hitTimeSec).toBeCloseTo(expectedWhipHit, 3);
    // Transient peak offset compensated so audible peak hits at hitTimeSec!
    expect(trWhip!.playStartSec + SFX_PEAK_OFFSET_SEC[trWhip!.assetKey]).toBeCloseTo(
      trWhip!.hitTimeSec,
      3
    );

    const trPunch = events.find((e) => e.reason === 'transition:hard_punch');
    expect(trPunch).toBeDefined();
    expect(trPunch!.type).toBe('impact');
    expect(trPunch!.hitTimeSec).toBeCloseTo(8 + transDur * 0.36, 3);
    expect(trPunch!.playStartSec + SFX_PEAK_OFFSET_SEC.impact).toBeCloseTo(trPunch!.hitTimeSec, 3);

    const trShutter = events.find((e) => e.reason === 'transition:split_shutter');
    expect(trShutter).toBeDefined();
    expect(trShutter!.type).toBe('shutter');
    expect(trShutter!.hitTimeSec).toBeCloseTo(12 + transDur * 0.14, 3);

    // CTA cursor click + burst pop BOTH survive collision filter (different types!)
    const ctaClick = events.find((e) => e.reason === 'cta_action_outro@0.44');
    const ctaBurst = events.find((e) => e.reason === 'cta_action_outro@0.47');
    expect(ctaClick).toBeDefined();
    expect(ctaBurst).toBeDefined();
    expect(ctaClick!.hitTimeSec).toBeCloseTo(12 + 4 * 0.44, 3);
  });
});
