import { describe, expect, it } from 'vitest';
import { cloneStyleFamily } from '../src/config/styleFamilies';
import { contrastRatio, runMechanicalQaValidator } from '../src/services/qaCritic';
import type { SceneSpec } from '../src/types/motion';

function makeDummyScene(overrides: Partial<SceneSpec>, idx: number): SceneSpec {
  return {
    id: `s-${idx}`,
    index: idx,
    beatRole: 'proof',
    narration: 'Sample narration sentence for testing.',
    startSec: idx * 3,
    endSec: (idx + 1) * 3,
    durationSec: 3,
    moduleType: 'bar_race',
    headline: 'Test Headline',
    moduleData: {},
    camera: {
      zoomStart: 1,
      zoomEnd: 1,
      panXStart: 0,
      panXEnd: 0,
      panYStart: 0,
      panYEnd: 0,
    },
    transitionIn: 'whip_left',
    sfxCues: [],
    wordTimings: [],
    ...overrides,
  };
}

describe('qaCritic Layer-1 Mechanical Anti-PPT Validator', () => {
  it('computes WCAG contrast ratio accurately', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 1);
    expect(contrastRatio('#888888', '#888888')).toBeCloseTo(1, 2);
  });

  it('auto-fixes consecutive duplicate modules, verbose headlines, static cameras, and low contrast', () => {
    const art = cloneStyleFamily('dark_keynote');
    art.palette.textPrimary = '#0B1020'; // intentionally broken low contrast on dark bg

    const scenes: SceneSpec[] = [
      makeDummyScene({ moduleType: 'bar_race', headline: 'This headline is way too long for a short video.' }, 0),
      makeDummyScene({ moduleType: 'bar_race', transitionIn: 'whip_left' }, 1),
      makeDummyScene({ moduleType: 'donut_gauge', transitionIn: 'whip_left' }, 2),
    ];

    const res = runMechanicalQaValidator(scenes, art);

    // Contrast repaired
    expect(contrastRatio(res.artDirection.palette.textPrimary, res.artDirection.palette.bgBase)).toBeGreaterThanOrEqual(4.5);
    // Consecutive duplicate module eliminated
    expect(res.scenes[1].moduleType).not.toBe(res.scenes[0].moduleType);
    // Verbose headline trimmed & trailing period stripped
    expect(res.scenes[0].headline.split(/\s+/).length).toBeLessThanOrEqual(5);
    expect(res.scenes[0].headline.endsWith('.')).toBe(false);
    // Static camera upgraded to live continuous drift
    expect(Math.abs(res.scenes[0].camera.zoomEnd - res.scenes[0].camera.zoomStart)).toBeGreaterThan(0.02);
    // Monotonous 3-in-a-row transition varied
    expect(res.scenes[2].transitionIn).not.toBe('whip_left');
    expect(res.fixes.length).toBeGreaterThanOrEqual(4);
  });
});
