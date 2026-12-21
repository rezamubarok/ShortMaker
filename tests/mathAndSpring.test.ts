import { describe, expect, it } from 'vitest';
import {
  clamp,
  easeOutCubic,
  lerp,
  mulberry32,
  springPop,
  stagger,
} from '../src/engine/mathAndSpring';

describe('mathAndSpring deterministic primitives', () => {
  it('produces identical PRNG sequences for the same seed', () => {
    const a = mulberry32(123456);
    const b = mulberry32(123456);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('bounds springPop cleanly at endpoints and overshoots smoothly in middle', () => {
    expect(springPop(0)).toBe(0);
    expect(springPop(1)).toBe(1);
    const mid = springPop(0.25);
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1.3);
  });

  it('clamps, lerps, eases, and staggers monotonically', () => {
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(5, 0, 1)).toBe(1);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(stagger(0.05, 2, 0.1, 0.3)).toBe(0);
    expect(stagger(0.5, 1, 0.1, 0.3)).toBe(1);
  });
});
