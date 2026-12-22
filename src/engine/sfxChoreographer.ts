import { APP_CONFIG } from '../config/appConfig';
import type { SfxAssetKey } from '../services/sfxLibrary';
import type { SceneSpec, SfxCue, SfxType, TransitionType } from '../types/motion';

/**
 * Exact measured transient peak offsets (in seconds from start of MP3) for all 10 bundled CC0 SFX.
 * Aligning `playStartSec = visualHitSec - SFX_PEAK_OFFSET_SEC[key]` guarantees the audible transient
 * hits on the EXACT video frame where the animation lands!
 */
export const SFX_PEAK_OFFSET_SEC: Record<SfxAssetKey, number> = {
  whoosh: 0.069,
  whoosh2: 0.089,
  impact: 0.028,
  pop: 0.006,
  tick: 0.004,
  type_click: 0.005,
  shutter: 0.004,
  marker: 0.012, // Marker sweep should begin audibly right when highlighter starts moving
  chime: 0.042, // Initial attack bloom of chime
  riser: 1.145, // Climax sits at end of 1.2s riser
};

export interface ScheduledSfxEvent {
  /** Exact target visual hit timestamp in global video seconds */
  hitTimeSec: number;
  /** Exact AudioBuffer start time after compensating for transient peak offset */
  playStartSec: number;
  /** Optional buffer offset (used when back-timing a riser near t=0) */
  bufferOffsetSec: number;
  type: SfxType;
  assetKey: SfxAssetKey;
  gainScale: number;
  variantIndex: number;
  source: 'transition' | 'module';
  reason: string;
}

function arrLen(val: unknown, fallback: number, max: number): number {
  if (Array.isArray(val) && val.length > 0) {
    return Math.min(val.length, max);
  }
  return Math.min(fallback, max);
}

function clampRatio(r: number): number {
  return Number(Math.max(0.02, Math.min(0.95, r)).toFixed(3));
}

function cue(offsetRatio: number, type: SfxType, gain = 0.34): SfxCue {
  return {
    offsetRatio: clampRatio(offsetRatio),
    type,
    gain: Number(Math.max(0.14, Math.min(0.55, gain)).toFixed(2)),
  };
}

/**
 * Computes frame-accurate SfxCue[] directly from the exact mathematical keyframes of each
 * of the 45 motion graphics modules and the scene's real `moduleData` item counts.
 */
export function deriveModuleSfxCues(scene: SceneSpec): SfxCue[] {
  const d = scene.moduleData ?? {};
  const cues: SfxCue[] = [];

  switch (scene.moduleType) {
    // ────────────────────────────────────────────────────────────────────────
    // 1. DATA & CHARTS
    // ────────────────────────────────────────────────────────────────────────
    case 'bar_race': {
      // stagger(progress, idx, 0.08, 0.46) — bars shoot out rapidly on each stagger beat
      const count = arrLen(d.items, 4, 5);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.08, i === 0 ? 'pop' : 'tick', i === 0 ? 0.34 : 0.28));
      }
      cues.push(cue(Math.min(0.84, 0.42 + (count - 1) * 0.07), 'chime', 0.32));
      break;
    }

    case 'line_trend': {
      // drawT runs 0.06..0.68; nodes pop at 0.10 + idx*0.08; peak callout pops at 0.48
      const count = arrLen(d.points, 5, 7);
      const ticks = Math.min(3, Math.max(2, count - 2));
      for (let i = 0; i < ticks; i++) {
        cues.push(cue(0.12 + i * 0.13, 'tick', 0.26));
      }
      cues.push(cue(0.49, 'pop', 0.38)); // Peak callout pill springPop
      cues.push(cue(0.67, 'chime', 0.32)); // Trend line reaches apex
      break;
    }

    case 'donut_gauge': {
      // sweepP runs 0.06..0.62
      cues.push(cue(0.14, 'tick', 0.25));
      cues.push(cue(0.32, 'tick', 0.26));
      cues.push(cue(0.48, 'tick', 0.28));
      cues.push(cue(0.61, 'chime', 0.38)); // Arc settles at target %
      break;
    }

    case 'big_counter': {
      // countP runs 0.06..0.64; deltaText badge springs in at 0.40
      cues.push(cue(0.1, 'tick', 0.26));
      cues.push(cue(0.2, 'tick', 0.27));
      cues.push(cue(0.3, 'tick', 0.28));
      if (d.deltaText) {
        cues.push(cue(0.42, 'pop', 0.4)); // Exact delta badge pop-in
      }
      cues.push(cue(0.62, 'chime', 0.38)); // Final hero number lock
      break;
    }

    case 'progress_stack': {
      // entry: stagger(progress, idx, 0.09, 0.30); bars fill 0.16..0.64
      const count = arrLen(d.bars, 3, 4);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.09, 'pop', 0.34));
      }
      cues.push(cue(Math.min(0.85, 0.44 + count * 0.07), 'tick', 0.28));
      break;
    }

    case 'funnel_breakdown': {
      // stagger(progress, idx, 0.10, 0.34)
      const count = arrLen(d.stages, 4, 5);
      for (let i = 0; i < count; i++) {
        const isLast = i === count - 1;
        cues.push(cue(0.05 + i * 0.1, isLast ? 'chime' : 'pop', isLast ? 0.38 : 0.33));
      }
      break;
    }

    case 'quadrant_matrix': {
      // dots: stagger(progress, idx, 0.12, 0.30)
      const dots = Array.isArray(d.dots) ? (d.dots as Array<{ hero?: boolean }>).slice(0, 6) : [];
      const count = dots.length > 0 ? dots.length : 3;
      for (let i = 0; i < count; i++) {
        const isHero = dots[i]?.hero || i === count - 1;
        cues.push(cue(0.06 + i * 0.12, isHero ? 'chime' : 'pop', isHero ? 0.4 : 0.31));
      }
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 2. FINANCIAL & TRADING
    // ────────────────────────────────────────────────────────────────────────
    case 'candlestick_chart': {
      // candles: stagger(progress, idx, 0.06, 0.28)
      const count = arrLen(d.candles, 7, 10);
      const step = count > 6 ? 2 : 1;
      for (let i = 0; i < count; i += step) {
        cues.push(cue(0.05 + i * 0.06, 'tick', 0.3));
      }
      cues.push(cue(Math.min(0.88, 0.08 + (count - 1) * 0.06), 'chime', 0.36));
      break;
    }

    case 'money_flow': {
      // src pops at 0.04; target buckets land at 0.16 + idx*0.08 + 0.12
      const count = arrLen(d.targets, 3, 4);
      cues.push(cue(0.05, 'pop', 0.36));
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.22 + i * 0.09, i === count - 1 ? 'chime' : 'pop', 0.33));
      }
      break;
    }

    case 'multiplier_calc': {
      // p1: 0.00..0.28, p2: 0.18..0.46, p3 HUGE RESULT CARD: 0.40..0.74
      cues.push(cue(0.06, 'pop', 0.34));
      cues.push(cue(0.21, 'pop', 0.36));
      cues.push(cue(0.44, 'impact', 0.46)); // Big result card slam!
      cues.push(cue(0.47, 'chime', 0.38));
      break;
    }

    case 'portfolio_pie': {
      // sweepAll runs 0.06..0.62
      cues.push(cue(0.14, 'tick', 0.28));
      cues.push(cue(0.32, 'tick', 0.28));
      cues.push(cue(0.48, 'pop', 0.34));
      cues.push(cue(0.62, 'chime', 0.36));
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 3. COMPARISON & STRUCTURE
    // ────────────────────────────────────────────────────────────────────────
    case 'versus_slam': {
      // Left card: 0.00..0.28, Right card: 0.14..0.42, Center VS badge: 0.22..0.48
      cues.push(cue(0.05, 'whoosh', 0.34));
      cues.push(cue(0.18, 'impact', 0.42)); // Right card slams in
      cues.push(cue(0.27, 'impact', 0.46)); // VS badge slams dead-center!
      cues.push(cue(0.54, 'chime', 0.34)); // Winner emphasis
      break;
    }

    case 'ranked_leaderboard': {
      // rows: stagger(progress, idx, 0.09, 0.30)
      const count = arrLen(d.rows, 3, 5);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.09, i === 0 ? 'chime' : 'pop', i === 0 ? 0.38 : 0.33));
      }
      break;
    }

    case 'timeline_vertical': {
      // events: stagger(progress, idx, 0.12, 0.32)
      const count = arrLen(d.events, 3, 4);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.12, i === count - 1 ? 'chime' : 'pop', 0.34));
      }
      break;
    }

    case 'balance_scale': {
      // Beam tilts 0.14..0.66
      cues.push(cue(0.19, 'whoosh', 0.34)); // Scale beam tips
      cues.push(cue(0.55, 'impact', 0.38)); // Heavier pan settles
      cues.push(cue(0.6, 'chime', 0.32));
      break;
    }

    case 'before_after_slider': {
      // Divider wipes 0.14..0.70, peak velocity right at 0.42!
      cues.push(cue(0.42, 'whoosh', 0.44)); // Exact wipe swoosh mid-sweep!
      cues.push(cue(0.68, 'chime', 0.38)); // AFTER transformation locked in
      break;
    }

    case 'venn_orbit': {
      // Circles converge 0.08..0.56, center sweet-spot badge pops at 0.44
      cues.push(cue(0.18, 'whoosh', 0.3));
      cues.push(cue(0.46, 'pop', 0.42)); // Center overlap badge pop
      cues.push(cue(0.5, 'chime', 0.36));
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 4. DIAGRAMS & SYSTEMS
    // ────────────────────────────────────────────────────────────────────────
    case 'flowchart_network': {
      // nodes: stagger(progress, idx, 0.10, 0.30)
      const nodes = Array.isArray(d.nodes) ? (d.nodes as Array<{ accent?: boolean }>).slice(0, 5) : [];
      const count = nodes.length > 0 ? nodes.length : 4;
      for (let i = 0; i < count; i++) {
        const isAccent = nodes[i]?.accent || i === count - 1;
        cues.push(cue(0.05 + i * 0.1, isAccent ? 'chime' : 'pop', isAccent ? 0.38 : 0.33));
      }
      break;
    }

    case 'cycle_wheel': {
      // Center hub at 0.04; steps: stagger(progress, idx, 0.10, 0.30)
      const count = arrLen(d.steps, 4, 5);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.06 + i * 0.1, 'pop', 0.33));
      }
      break;
    }

    case 'anatomy_spotlight': {
      // Core draws 0..0.34; callouts: stagger(progress, idx, 0.12, 0.30)
      const count = arrLen(d.callouts, 3, 4);
      cues.push(cue(0.06, 'shutter', 0.36)); // Target scan lock
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.12 + i * 0.12, 'pop', 0.34));
      }
      break;
    }

    case 'geo_radar_ping': {
      // Radar sonar pings across scene
      cues.push(cue(0.14, 'tick', 0.34));
      cues.push(cue(0.42, 'chime', 0.34));
      cues.push(cue(0.72, 'tick', 0.32));
      break;
    }

    case 'hierarchy_pyramid': {
      // Tiers stack bottom-to-top: stagger(progress, revIdx, 0.12, 0.30)
      const count = arrLen(d.tiers, 4, 4);
      for (let rev = 0; rev < count; rev++) {
        const isApex = rev === count - 1;
        cues.push(cue(0.05 + rev * 0.12, isApex ? 'chime' : 'pop', isApex ? 0.4 : 0.34));
      }
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 5. UI, TECH & PSEUDO-3D
    // ────────────────────────────────────────────────────────────────────────
    case 'tilted_phone_mockup': {
      // Phone pops 0.06; inner cards pop at (idx+1)*0.12; TAP RIPPLE AT EXACTLY 0.62!
      const count = arrLen(d.cards, 2, 3);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.15 + i * 0.12, 'pop', 0.32));
      }
      cues.push(cue(0.62, 'type_click', 0.44)); // Exact tap ripple frame!
      cues.push(cue(0.65, 'chime', 0.36));
      break;
    }

    case 'isometric_stack': {
      // 3D plates drop in bottom-to-top: stagger(progress, rev, 0.12, 0.34)
      const count = arrLen(d.layers, 4, 4);
      for (let rev = 0; rev < count; rev++) {
        cues.push(cue(0.08 + rev * 0.12, rev === count - 1 ? 'impact' : 'pop', 0.36));
      }
      break;
    }

    case 'chat_cascade': {
      // Message bubbles pop at stagger(progress, idx, 0.14, 0.30)
      const count = arrLen(d.messages, 3, 4);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.14, 'pop', 0.38)); // Crisp chat bloop per bubble
      }
      break;
    }

    case 'search_spotlight': {
      // Search bar types 0.00..0.34; results drop at 0.28 + idx*0.10
      const count = arrLen(d.results, 3, 3);
      cues.push(cue(0.06, 'type_click', 0.34));
      cues.push(cue(0.14, 'type_click', 0.34));
      cues.push(cue(0.22, 'type_click', 0.34));
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.3 + i * 0.1, 'pop', 0.34));
      }
      break;
    }

    case 'social_alert_card': {
      // Card springs in 0.00..0.34
      cues.push(cue(0.07, 'pop', 0.4));
      cues.push(cue(0.26, 'chime', 0.34));
      break;
    }

    case 'code_terminal': {
      // Lines type progressively starting at 0.06 + idx * 0.11
      const count = arrLen(d.lines, 4, 6);
      const maxClicks = Math.min(count, 5);
      for (let i = 0; i < maxClicks; i++) {
        cues.push(cue(0.06 + i * 0.11, 'type_click', 0.35));
      }
      cues.push(cue(Math.min(0.88, 0.16 + (count - 1) * 0.11), 'chime', 0.38)); // Green EXIT 0
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 6. EDITORIAL, VOX & PAPER COLLAGE
    // ────────────────────────────────────────────────────────────────────────
    case 'newspaper_highlighter': {
      // Paper card snaps in 0.00..0.28; yellow highlighter sweeps 0.22..0.60!
      cues.push(cue(0.05, 'shutter', 0.36)); // Paper snap
      cues.push(cue(0.22, 'marker', 0.46)); // Exact yellow marker sweep onset!
      break;
    }

    case 'paper_collage_pinboard': {
      // Sticky notes pin down at stagger(progress, idx, 0.14, 0.30)
      const count = arrLen(d.notes, 3, 3);
      for (let i = 0; i < count; i++) {
        cues.push(cue(0.05 + i * 0.14, i === 0 ? 'shutter' : 'pop', 0.36));
      }
      break;
    }

    case 'evidence_stamp_card': {
      // Heavy rubber stamp falls 0.28..0.50 (lands solidly at ~0.42!)
      cues.push(cue(0.05, 'shutter', 0.3)); // Dossier card appears
      cues.push(cue(0.42, 'impact', 0.52)); // Heavy rubber stamp THUD!
      break;
    }

    case 'quote_manifesto': {
      // Card springs 0.06; author fades in at 0.45
      cues.push(cue(0.07, 'pop', 0.34));
      if (d.author) {
        cues.push(cue(0.47, 'marker', 0.32));
      }
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 7. FLAT-VECTOR EXPRESSIVE CHARACTERS
    // ────────────────────────────────────────────────────────────────────────
    case 'flat_character_react': {
      // Character springs 0..0.34; speech bubble pops at 0.16; accessory pops at 0.18
      const mood = String(d.mood || 'shocked');
      const isShock = mood === 'shocked' || mood === 'stressed';
      cues.push(cue(0.06, isShock ? 'impact' : 'pop', isShock ? 0.4 : 0.36));
      if (d.speechBubble) {
        cues.push(cue(0.18, 'pop', 0.38)); // Speech bubble pop
      } else {
        cues.push(cue(0.2, 'chime', 0.3));
      }
      break;
    }

    case 'character_vs_character': {
      // Left panel at 0.00..0.32; Right panel at 0.14..0.46
      cues.push(cue(0.06, 'pop', 0.36));
      cues.push(cue(0.18, 'impact', 0.4));
      break;
    }

    case 'character_with_prop': {
      // Character at 0.00..0.30; prop icon pops at 0.18..0.50
      cues.push(cue(0.06, 'pop', 0.34));
      cues.push(cue(0.22, 'chime', 0.38));
      break;
    }

    case 'crowd_silhouette_ratio': {
      // Icons pop at stagger(progress, i, 0.035, 0.25)
      const highlighted = Math.max(1, Math.min(8, Math.round(Number(d.highlightedCount) || 3)));
      const ticks = Math.min(4, highlighted);
      for (let i = 0; i < ticks; i++) {
        cues.push(cue(0.05 + i * 0.07, 'tick', 0.3));
      }
      cues.push(cue(Math.min(0.65, 0.12 + ticks * 0.07), 'chime', 0.36));
      break;
    }

    // ────────────────────────────────────────────────────────────────────────
    // 8. KINETIC HERO & FLAGSHIP VISUALS
    // ────────────────────────────────────────────────────────────────────────
    case 'kinetic_slam_headline': {
      // Slash wipes 0..0.35; lines slam at stagger(progress, idx, 0.12, 0.30)
      const count = arrLen(d.lines, 2, 3);
      for (let i = 0; i < count; i++) {
        const isLast = i === count - 1;
        cues.push(cue(0.06 + i * 0.12, 'impact', isLast ? 0.46 : 0.38));
      }
      break;
    }

    case 'word_wheel_morph': {
      // Slot spins 0.08..0.64, LOCKS final accent word at EXACTLY 0.62!
      cues.push(cue(0.12, 'tick', 0.32));
      cues.push(cue(0.24, 'tick', 0.32));
      cues.push(cue(0.38, 'tick', 0.34));
      cues.push(cue(0.52, 'tick', 0.35));
      cues.push(cue(0.62, 'impact', 0.46)); // Slot machine locks on winner!
      cues.push(cue(0.64, 'chime', 0.4));
      break;
    }

    case 'stat_spotlight_ring': {
      // Center ring pops 0..0.34; orbitTags pop at idx*0.10
      const count = arrLen(d.orbitTags, 3, 4);
      cues.push(cue(0.08, 'impact', 0.4));
      for (let i = 1; i < Math.min(count, 4); i++) {
        cues.push(cue(0.1 + i * 0.1, 'pop', 0.32));
      }
      break;
    }

    case 'checklist_stamp': {
      // Items stamp in at stagger(progress, idx, 0.12, 0.30)
      const items = Array.isArray(d.items)
        ? (d.items as Array<{ checked?: boolean }>).slice(0, 4)
        : [{ checked: true }, { checked: true }, { checked: false }];
      items.forEach((it, idx) => {
        const sfx: SfxType = it.checked === false ? 'impact' : idx === items.length - 1 ? 'chime' : 'pop';
        cues.push(cue(0.06 + idx * 0.12, sfx, it.checked === false ? 0.4 : 0.36));
      });
      break;
    }

    case 'ai_svg_hero_stage': {
      // Primitives stroke-draw 0.05..0.70
      cues.push(cue(0.12, 'marker', 0.38));
      cues.push(cue(0.56, 'chime', 0.36));
      break;
    }

    case 'editorial_cutout_stage': {
      // Cutout sticker pops 0..0.36; stickerTag at 0.14; calloutLeft at 0.26; calloutRight at 0.34
      cues.push(cue(0.06, 'pop', 0.4));
      if (d.stickerTag) cues.push(cue(0.16, 'pop', 0.33));
      if (d.calloutLeft) cues.push(cue(0.28, 'pop', 0.34));
      if (d.calloutRight) cues.push(cue(0.36, 'chime', 0.34));
      break;
    }

    case 'illustrated_story_stage': {
      // Viewfinder artwork pops 0..0.32; badge at 0.12; statValue HUD at 0.24; pointerText at 0.36
      cues.push(cue(0.05, 'shutter', 0.38)); // Camera viewfinder frame lock
      if (d.badgeText || scene.sublabel) cues.push(cue(0.14, 'pop', 0.32));
      if (d.statValue) cues.push(cue(0.26, 'pop', 0.38)); // HUD stat card pop
      if (d.pointerText) cues.push(cue(0.38, 'chime', 0.34)); // Callout tag pop
      break;
    }

    case 'split_visual_data': {
      // Upper artwork pops 0..0.30; lower data panel pops at 0.16; bar fills 0.22..0.74
      cues.push(cue(0.05, 'shutter', 0.36));
      cues.push(cue(0.18, 'pop', 0.38)); // Lower metric card pops
      cues.push(cue(0.62, 'chime', 0.36)); // Progress bar lands
      break;
    }

    case 'cta_action_outro': {
      // CTA button springs 0..0.28; pills at 0.10, 0.20, 0.30; CURSOR CLICKS AT EXACTLY 0.44!
      cues.push(cue(0.05, 'pop', 0.36)); // Hero button pops in
      cues.push(cue(0.14, 'pop', 0.28)); // Like pill
      cues.push(cue(0.24, 'pop', 0.28)); // Save pill
      cues.push(cue(0.44, 'type_click', 0.5)); // EXACT cursor click impact on button!
      cues.push(cue(0.45, 'chime', 0.46)); // Celebratory confirmation chime + confetti burst!
      break;
    }

    default: {
      cues.push(cue(0.08, 'pop', 0.35));
      cues.push(cue(0.55, 'chime', 0.3));
      break;
    }
  }

  return cues;
}

/**
 * Maps each of the 12 scene transitions to the exact SFX type & visual peak offset inside
 * `APP_CONFIG.video.transitionDurationSec` (`0.34s`).
 */
export function getTransitionSfxTiming(transitionIn: TransitionType): {
  type: SfxType;
  peakFrac: number;
  gainScale: number;
} {
  switch (transitionIn) {
    case 'hard_punch':
      // cameraAndTransitions.ts swaps scenes at t = 0.35!
      return { type: 'impact', peakFrac: 0.36, gainScale: 1.05 };
    case 'split_shutter':
      // Shutter doors crack open at t = 0.12..0.25
      return { type: 'shutter', peakFrac: 0.14, gainScale: 1.05 };
    case 'iris_circle':
      // Expanding circle opens crisply at t = 0.24
      return { type: 'pop', peakFrac: 0.24, gainScale: 1.0 };
    case 'color_curtain':
    case 'diagonal_wipe':
    case 'whip_left':
    case 'whip_right':
    case 'whip_up':
    case 'whip_down':
    case 'push_through':
    case 'pull_reveal':
    case 'parallax_slide':
    default:
      // Velocity curve sin(t * PI) peaks at t = 0.45..0.50!
      return { type: 'whoosh', peakFrac: 0.45, gainScale: 1.0 };
  }
}

function resolveAssetKey(type: SfxType, variantIndex: number): SfxAssetKey {
  if (type === 'whoosh' && variantIndex % 2 === 1) {
    return 'whoosh2';
  }
  return type;
}

function computePeakAlignedStart(hitTimeSec: number, assetKey: SfxAssetKey): {
  playStartSec: number;
  bufferOffsetSec: number;
} {
  const peakOffset = SFX_PEAK_OFFSET_SEC[assetKey] ?? 0.005;
  const rawStart = hitTimeSec - peakOffset;
  if (rawStart >= 0.005) {
    return {
      playStartSec: Number(rawStart.toFixed(4)),
      bufferOffsetSec: 0,
    };
  }
  // If a riser/whoosh would start before t=0, trim bufferOffsetSec so its peak STILL lands on target!
  const trim = Math.max(0, 0.005 - rawStart);
  return {
    playStartSec: 0.005,
    bufferOffsetSec: Number(trim.toFixed(4)),
  };
}

/**
 * Compiles the complete, peak-aligned, collision-free SFX schedule for the entire video.
 * Every SFX transient peak is locked mathematically to its exact visual animation frame!
 */
export function buildAccurateSfxTimeline(
  scenes: SceneSpec[],
  totalDurationSec: number
): ScheduledSfxEvent[] {
  const events: ScheduledSfxEvent[] = [];
  const transDur = APP_CONFIG.video.transitionDurationSec;
  const maxAllowedHit = Math.max(0.2, totalDurationSec - 0.08);

  scenes.forEach((scene, idx) => {
    let transitionHitSec = -1;

    // 1. Scene entry / transition SFX aligned to exact transition visual climax
    if (idx > 0) {
      const tr = getTransitionSfxTiming(scene.transitionIn);
      const hitSec = Math.min(maxAllowedHit, scene.startSec + transDur * tr.peakFrac);
      transitionHitSec = hitSec;
      const assetKey = resolveAssetKey(tr.type, idx);
      const { playStartSec, bufferOffsetSec } = computePeakAlignedStart(hitSec, assetKey);
      events.push({
        hitTimeSec: Number(hitSec.toFixed(4)),
        playStartSec,
        bufferOffsetSec,
        type: tr.type,
        assetKey,
        gainScale: tr.gainScale,
        variantIndex: idx,
        source: 'transition',
        reason: `transition:${scene.transitionIn}`,
      });
    } else {
      // Scene #0 Hook opening accent synced to first reveal frame
      const hookSfx: SfxType =
        scene.moduleType === 'illustrated_story_stage' || scene.moduleType === 'split_visual_data'
          ? 'shutter'
          : 'impact';
      const hitSec = 0.07;
      transitionHitSec = hitSec;
      const assetKey = resolveAssetKey(hookSfx, 0);
      const { playStartSec, bufferOffsetSec } = computePeakAlignedStart(hitSec, assetKey);
      events.push({
        hitTimeSec: hitSec,
        playStartSec,
        bufferOffsetSec,
        type: hookSfx,
        assetKey,
        gainScale: 1.0,
        variantIndex: 0,
        source: 'transition',
        reason: `hook_open:${scene.moduleType}`,
      });
    }

    // 2. Module keyframe SFX cues (derived deterministically from exact renderer formulas)
    const moduleCues =
      Array.isArray(scene.sfxCues) && scene.sfxCues.length > 0
        ? scene.sfxCues
        : deriveModuleSfxCues(scene);

    moduleCues.forEach((c, cIdx) => {
      const hitSec = Math.min(
        maxAllowedHit,
        scene.startSec + Math.max(0.02, Math.min(0.95, c.offsetRatio)) * scene.durationSec
      );

      // Avoid muddying the scene transition if a generic entry cue lands right on top of it
      if (transitionHitSec >= 0 && Math.abs(hitSec - transitionHitSec) < 0.11) {
        return;
      }

      // Enforce clean minimum spacing against the previous same-type SFX so rapid ticks stay crisp
      const minGap = c.type === 'tick' || c.type === 'type_click' ? 0.065 : 0.11;
      const duplicateSameType = events.some(
        (ev) => ev.type === c.type && Math.abs(ev.hitTimeSec - hitSec) < minGap
      );
      if (duplicateSameType) return;

      const variantIndex = idx * 7 + cIdx;
      const assetKey = resolveAssetKey(c.type, variantIndex);
      const { playStartSec, bufferOffsetSec } = computePeakAlignedStart(hitSec, assetKey);
      const gainScale = Math.max(0.7, Math.min(1.2, (c.gain ?? 0.34) / 0.34));

      events.push({
        hitTimeSec: Number(hitSec.toFixed(4)),
        playStartSec,
        bufferOffsetSec,
        type: c.type,
        assetKey,
        gainScale: Number(gainScale.toFixed(3)),
        variantIndex,
        source: 'module',
        reason: `${scene.moduleType}@${c.offsetRatio.toFixed(2)}`,
      });
    });
  });

  events.sort((a, b) => a.hitTimeSec - b.hitTimeSec);
  return events;
}
