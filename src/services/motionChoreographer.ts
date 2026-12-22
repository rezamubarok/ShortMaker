import { ALL_MODULE_TYPES, buildCompactCatalogPrompt } from '../config/moduleCatalog';
import type {
  ArtDirectionSpec,
  CameraRigSpec,
  CustomSvgSpec,
  ModuleType,
  SceneSpec,
  ScriptPlan,
  SfxCue,
  ShortMakerProject,
  TransitionType,
} from '../types/motion';
import type { SynthesizedSegmentAudio } from './audioEngine';
import { callGeminiJson } from './geminiClient';

const VALID_TRANSITIONS: TransitionType[] = [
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

const VALID_MODULE_SET = new Set<string>(ALL_MODULE_TYPES);

interface RawChoreoScene {
  index: number;
  moduleType: string;
  headline: string;
  sublabel?: string;
  highlightWord?: string;
  moduleData: Record<string, unknown>;
  customSvg?: CustomSvgSpec;
  cutoutPrompt?: string;
  visualImageMode?: 'cutout_sticker' | 'hero_illustration' | 'editorial_backdrop';
  camera?: Partial<CameraRigSpec>;
  transitionIn?: string;
  sfxCues?: SfxCue[];
}

interface RawChoreoResponse {
  scenes: RawChoreoScene[];
}

function normalizeCamera(raw?: Partial<CameraRigSpec>, idx = 0): CameraRigSpec {
  const dir = idx % 2 === 0 ? 1 : -1;
  return {
    zoomStart: clampNum(raw?.zoomStart, 0.96, 1.12, idx === 0 ? 1.08 : 0.99),
    zoomEnd: clampNum(raw?.zoomEnd, 0.98, 1.16, idx === 0 ? 1.0 : 1.06),
    panXStart: clampNum(raw?.panXStart, -38, 38, -14 * dir),
    panXEnd: clampNum(raw?.panXEnd, -38, 38, 14 * dir),
    panYStart: clampNum(raw?.panYStart, -32, 32, 8),
    panYEnd: clampNum(raw?.panYEnd, -32, 32, -8),
    tiltDeg: clampNum(raw?.tiltDeg, -3, 3, dir * 0.7),
    punchAtBeat: clampNum(raw?.punchAtBeat, 0.08, 0.7, 0.22),
  };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function defaultSfxForModule(moduleType: ModuleType): SfxCue[] {
  if (
    moduleType === 'big_counter' ||
    moduleType === 'bar_race' ||
    moduleType === 'line_trend' ||
    moduleType === 'candlestick_chart' ||
    moduleType === 'multiplier_calc'
  ) {
    return [
      { offsetRatio: 0.14, type: 'pop', gain: 0.28 },
      { offsetRatio: 0.35, type: 'tick', gain: 0.24 },
      { offsetRatio: 0.55, type: 'tick', gain: 0.24 },
      { offsetRatio: 0.72, type: 'chime', gain: 0.28 },
    ];
  }
  if (moduleType === 'newspaper_highlighter' || moduleType === 'paper_collage_pinboard') {
    return [
      { offsetRatio: 0.12, type: 'shutter', gain: 0.28 },
      { offsetRatio: 0.32, type: 'marker', gain: 0.36 },
    ];
  }
  if (moduleType === 'versus_slam' || moduleType === 'evidence_stamp_card' || moduleType === 'kinetic_slam_headline') {
    return [
      { offsetRatio: 0.12, type: 'impact', gain: 0.42 },
      { offsetRatio: 0.48, type: 'pop', gain: 0.26 },
    ];
  }
  if (moduleType === 'code_terminal' || moduleType === 'search_spotlight' || moduleType === 'chat_cascade') {
    return [
      { offsetRatio: 0.15, type: 'type_click', gain: 0.26 },
      { offsetRatio: 0.34, type: 'type_click', gain: 0.26 },
      { offsetRatio: 0.54, type: 'pop', gain: 0.3 },
    ];
  }
  if (moduleType === 'cta_action_outro') {
    return [
      { offsetRatio: 0.12, type: 'pop', gain: 0.3 },
      { offsetRatio: 0.44, type: 'type_click', gain: 0.36 },
      { offsetRatio: 0.46, type: 'chime', gain: 0.34 },
    ];
  }
  return [
    { offsetRatio: 0.14, type: 'pop', gain: 0.3 },
    { offsetRatio: 0.56, type: 'chime', gain: 0.22 },
  ];
}

function sanitizeScene(
  raw: RawChoreoScene | undefined,
  idx: number,
  plan: ScriptPlan,
  audioSeg: SynthesizedSegmentAudio,
  artDirection: ArtDirectionSpec,
  prevModule?: ModuleType
): SceneSpec {
  const draft = plan.segments[idx];
  let mod: ModuleType =
    raw?.moduleType && VALID_MODULE_SET.has(raw.moduleType)
      ? (raw.moduleType as ModuleType)
      : idx === 0
        ? 'kinetic_slam_headline'
        : 'stat_spotlight_ring';

  // Hard anti-repetition rule: never repeat same module back-to-back
  if (prevModule && mod === prevModule) {
    const fallbacks: ModuleType[] = [
      'bar_race',
      'flowchart_network',
      'flat_character_react',
      'newspaper_highlighter',
      'tilted_phone_mockup',
      'donut_gauge',
      'versus_slam',
    ];
    mod = fallbacks[idx % fallbacks.length];
  }

  const rawTrans = raw?.transitionIn as TransitionType | undefined;
  const preferred = artDirection.preferredTransitions;
  const transitionIn: TransitionType =
    rawTrans && VALID_TRANSITIONS.includes(rawTrans)
      ? rawTrans
      : preferred[idx % preferred.length] || 'whip_left';

  const headline = String(raw?.headline || draft.keyFactOrNumber || draft.narration.split(' ').slice(0, 4).join(' '))
    .trim()
    .slice(0, 44);

  const validSfx =
    Array.isArray(raw?.sfxCues) && raw.sfxCues.length > 0
      ? raw.sfxCues
          .slice(0, 5)
          .map((c) => ({
            offsetRatio: clampNum(c.offsetRatio, 0.05, 0.9, 0.25),
            type: c.type || 'pop',
            gain: clampNum(c.gain, 0.12, 0.55, 0.3),
          }))
      : defaultSfxForModule(mod);

  const isVisualHeroMod =
    mod === 'editorial_cutout_stage' ||
    mod === 'illustrated_story_stage' ||
    mod === 'split_visual_data';

  const inferredMode: SceneSpec['visualImageMode'] =
    raw?.visualImageMode ??
    (mod === 'editorial_cutout_stage'
      ? 'cutout_sticker'
      : mod === 'illustrated_story_stage' || mod === 'split_visual_data'
        ? 'hero_illustration'
        : raw?.cutoutPrompt
          ? 'editorial_backdrop'
          : undefined);

  const cutoutPrompt = raw?.cutoutPrompt
    ? String(raw.cutoutPrompt).slice(0, 220)
    : isVisualHeroMod
      ? `Editorial cinematic visual depicting ${draft.visualIntent || draft.narration}`.slice(0, 220)
      : undefined;

  return {
    id: `scene-${idx + 1}-${Date.now().toString(36).slice(-4)}`,
    index: idx,
    beatRole: draft.beatRole,
    narration: draft.narration,
    startSec: audioSeg.startSec,
    endSec: audioSeg.endSec,
    durationSec: audioSeg.durationSec,
    moduleType: mod,
    headline,
    sublabel: raw?.sublabel ? String(raw.sublabel).trim().slice(0, 52) : undefined,
    highlightWord: raw?.highlightWord ? String(raw.highlightWord).trim().slice(0, 24) : undefined,
    moduleData:
      raw?.moduleData && typeof raw.moduleData === 'object' ? raw.moduleData : {},
    customSvg: mod === 'ai_svg_hero_stage' ? raw?.customSvg : undefined,
    cutoutPrompt,
    visualImageMode: cutoutPrompt ? inferredMode : undefined,
    camera: normalizeCamera(raw?.camera, idx),
    transitionIn,
    sfxCues: validSfx,
    wordTimings: audioSeg.wordTimings,
    qaNotes: [],
  };
}

export async function choreographMotionScenes(
  plan: ScriptPlan,
  audioSegments: SynthesizedSegmentAudio[],
  artDirection: ArtDirectionSpec
): Promise<{ scenes: SceneSpec[]; modelUsed: string }> {
  const catalogPrompt = buildCompactCatalogPrompt();

  const segmentsSummary = plan.segments.map((s, i) => ({
    index: i,
    beatRole: s.beatRole,
    durationSec: Number(audioSegments[i].durationSec.toFixed(2)),
    narration: s.narration,
    visualIntent: s.visualIntent,
    keyFactOrNumber: s.keyFactOrNumber ?? null,
  }));

  const prompt = `You are a World-Class Motion Graphics Director & Choreographer (Vox + Kurzgesagt + Apple Keynote + MagnatesMedia level).
Design a richly varied, non-slideshow 9:16 vertical motion graphics blueprint for EVERY segment below.

VIDEO CONTEXT:
- Title: "${plan.title}"
- Language for on-screen labels/headlines: ${plan.language === 'id' ? 'Indonesian (ID)' : 'English (US)'}
- Style Family: ${artDirection.styleName} (${artDirection.styleFamily}), Signature Move: ${artDirection.signatureMove}
- Preferred Transitions: ${artDirection.preferredTransitions.join(', ')}

AUDIO-LOCKED SEGMENTS:
${JSON.stringify(segmentsSummary, null, 2)}

COMPLETE 45-MODULE MOTION GRAPHICS LIBRARY (pick the most vivid visual metaphor for each beat!):
${catalogPrompt}

STRICT VISUAL RELEVANCE, MANDATORY CTA, LANGUAGE LOCK & ANTI-PPT RULES:
1. LITERAL 1-TO-1 RELEVANCE (HIGHEST PRIORITY!): A viewer watching on mute MUST immediately understand what the narrator is talking about from the visual alone!
   - NEVER use vague/abstract visuals ("glowing nebula", "futuristic energy", "abstract tech lines").
   - EVERY scene's moduleType, moduleData, headline, AND cutoutPrompt MUST LITERALLY depict the exact concrete subject, object, person/action, or numbers spoken in THAT scene's narration!
   - Example: If narration mentions "kopi hanya menunda rasa lelah", the cutoutPrompt MUST show a steaming coffee cup trying to prop up a heavy sleepy eyelid or drained battery — NOT a generic brain!
   - Example: If narration compares two numbers or items, use "versus_slam", "bar_race", or "split_visual_data" with THOSE EXACT numbers & labels from the narration!
2. MANDATORY FINAL CTA SCENE (CRITICAL!):
   - The VERY LAST scene (beatRole: "cta") MUST ALWAYS use moduleType: "cta_action_outro"!
   - Target CTA Action Mode: **${plan.ctaMode === 'subscribe' ? 'SUBSCRIBE (YouTube Shorts)' : 'FOLLOW (TikTok / Reels)'}**
   - Fill its moduleData with punchy, topic-tied localized CTA copy:
     * ctaStyle: "${plan.ctaMode}"
     * ctaButtonText: ${plan.ctaMode === 'subscribe' ? (plan.language === 'id' ? '"SUBSCRIBE SEKARANG"' : '"SUBSCRIBE NOW"') : (plan.language === 'id' ? '"FOLLOW SEKARANG"' : '"FOLLOW NOW"')}
     * ctaClickedText: ${plan.ctaMode === 'subscribe' ? '"✓ SUBSCRIBED!"' : (plan.language === 'id' ? '"✓ TERIMA KASIH!"' : '"✓ YOU ARE IN!"')}
     * actionPills: ${plan.language === 'id' ? '["♥ LIKE", "★ SIMPAN", "↗ SHARE"]' : '["♥ LIKE", "★ SAVE", "↗ SHARE"]'}
     * commentPrompt: A specific engaging question about "${plan.title}" to spark comments!
     * subNote: ${plan.language === 'id' ? '"TULIS DI KOMENTAR ↓"' : '"DROP YOUR TAKE BELOW ↓"'}
3. 100% LANGUAGE LOCK: The video language is ${plan.language === 'id' ? 'INDONESIAN (ID)' : 'ENGLISH (US)'}.
   - ${plan.language === 'id' ? 'ALL on-screen text (headline, sublabel, badgeText, pointerText, statLabel, caption, chart labels, checklist items, CTA text) MUST be crisp natural INDONESIAN! ZERO stray English filler labels.' : 'ALL on-screen text MUST be crisp native US English.'}
4. RICH AI VISUAL STORYTELLING (60–80% of scenes / 4–6 scenes total!):
   - Scene #0 (HOOK) MUST use "illustrated_story_stage" or "editorial_cutout_stage" with a literal, scroll-stopping concrete illustration of the hook's exact subject!
   - Alternate "illustrated_story_stage", "split_visual_data", and "editorial_cutout_stage" with exact data/comparison/editorial modules (bar_race, line_trend, candlestick_chart, versus_slam, newspaper_highlighter, anatomy_spotlight, isometric_stack, flowchart_network, big_counter, timeline_vertical).
5. ZERO consecutive identical moduleType.
6. SHORT CRISP LABELS: Keep "headline" ultra-punchy (2–4 words max, NO trailing period!) directly echoing the key phrase of that sentence.
7. Whenever you include "cutoutPrompt", write a HYPER-LITERAL ENGLISH visual description specifying: (a) EXACT subject/object/person, (b) EXACT action/pose/state, (c) EXACT props/environment matching that sentence (ZERO text/words inside the generated image!).
8. Vary "transitionIn" from: ${VALID_TRANSITIONS.join(', ')}.
9. Vary camera zooms/pans gently (zoomStart/End between 0.98 and 1.09).

Return ONLY valid JSON:
{
  "scenes": [
    {
      "index": 0,
      "moduleType": "one of the 44 module types",
      "headline": "2-4 punchy words",
      "sublabel": "Optional 2-3 word tag",
      "highlightWord": "Optional single word from headline",
      "moduleData": { ... exact schema matching the chosen moduleType ... },
      "customSvg": { ... ONLY when moduleType === "ai_svg_hero_stage" ... },
      "cutoutPrompt": "Vivid English visual scene/object description (NO text in image!) — include on 4-6 scenes!",
      "visualImageMode": "hero_illustration | cutout_sticker | editorial_backdrop",
      "camera": { "zoomStart": 1.0, "zoomEnd": 1.06, "panXStart": -10, "panXEnd": 10, "panYStart": 4, "panYEnd": -4, "tiltDeg": 0.5, "punchAtBeat": 0.2 },
      "transitionIn": "whip_left",
      "sfxCues": [{ "offsetRatio": 0.15, "type": "pop", "gain": 0.3 }]
    }
  ]
}`;

  const { result, modelUsed } = await callGeminiJson<RawChoreoResponse>(prompt, {
    temperature: 0.72,
  });

  const rawByIdx = new Map<number, RawChoreoScene>();
  (result.scenes ?? []).forEach((s, arrIdx) => {
    const k = typeof s.index === 'number' ? s.index : arrIdx;
    rawByIdx.set(k, s);
  });

  const scenes: SceneSpec[] = [];
  for (let i = 0; i < plan.segments.length; i++) {
    const prevMod = i > 0 ? scenes[i - 1].moduleType : undefined;
    scenes.push(
      sanitizeScene(rawByIdx.get(i), i, plan, audioSegments[i], artDirection, prevMod)
    );
  }

  const isId = plan.language === 'id';
  // Guarantee visual richness: ensure at least the Hook (#0) and >= 50% of scenes carry AI illustrations!
  const withVisualCount = scenes.filter((s) => Boolean(s.cutoutPrompt)).length;
  if (scenes[0] && !scenes[0].cutoutPrompt) {
    scenes[0].moduleType = 'illustrated_story_stage';
    scenes[0].visualImageMode = 'hero_illustration';
    scenes[0].cutoutPrompt = `Literal concrete editorial scene clearly illustrating: ${plan.segments[0].visualIntent || plan.segments[0].narration}`;
    scenes[0].moduleData = {
      badgeText: scenes[0].sublabel || (isId ? 'FAKTA UTAMA' : 'KEY HOOK'),
      statValue: plan.segments[0].keyFactOrNumber || '',
      statLabel: scenes[0].headline,
      pointerText: scenes[0].headline,
    };
  }
  if (withVisualCount < Math.min(4, Math.ceil(scenes.length * 0.6))) {
    for (let i = 1; i < scenes.length; i++) {
      const curCount = scenes.filter((s) => Boolean(s.cutoutPrompt)).length;
      if (curCount >= Math.min(5, Math.ceil(scenes.length * 0.65))) break;
      if (!scenes[i].cutoutPrompt && i % 2 === 0) {
        const seg = plan.segments[i];
        scenes[i].cutoutPrompt = `Literal concrete editorial illustration showing: ${seg.visualIntent || seg.narration}`;
        if (
          scenes[i].moduleType === 'kinetic_slam_headline' ||
          scenes[i].moduleType === 'stat_spotlight_ring' ||
          scenes[i].moduleType === 'quote_manifesto'
        ) {
          scenes[i].moduleType = i % 4 === 0 ? 'split_visual_data' : 'illustrated_story_stage';
          scenes[i].visualImageMode = 'hero_illustration';
          scenes[i].moduleData =
            scenes[i].moduleType === 'split_visual_data'
              ? {
                  metricValue: seg.keyFactOrNumber || scenes[i].headline.slice(0, 10),
                  metricLabel: scenes[i].headline,
                  barPct: 78,
                  barCaption: scenes[i].sublabel || (isId ? 'POIN PENTING' : 'KEY INSIGHT'),
                }
              : {
                  badgeText: scenes[i].sublabel || (isId ? 'VISUALISASI' : 'VISUAL'),
                  statValue: seg.keyFactOrNumber || '',
                  pointerText: scenes[i].headline,
                };
        } else {
          scenes[i].visualImageMode = 'editorial_backdrop';
        }
      }
    }
  }

  // Hard guarantee: the FINAL scene is ALWAYS a punchy animated CTA Outro matching ctaMode (follow / subscribe)!
  const lastScene = scenes[scenes.length - 1];
  const isSub = plan.ctaMode === 'subscribe';
  if (lastScene) {
    lastScene.beatRole = 'cta';
    const defaultBtn = isSub
      ? isId
        ? 'SUBSCRIBE SEKARANG'
        : 'SUBSCRIBE NOW'
      : isId
        ? 'FOLLOW SEKARANG'
        : 'FOLLOW NOW';
    const defaultClicked = isSub
      ? '✓ SUBSCRIBED!'
      : isId
        ? '✓ TERIMA KASIH!'
        : '✓ YOU’RE IN!';

    if (lastScene.moduleType !== 'cta_action_outro') {
      lastScene.moduleType = 'cta_action_outro';
      lastScene.headline = isSub
        ? isId
          ? 'Like & Subscribe Sekarang'
          : 'Like & Subscribe Now'
        : isId
          ? 'Simpan & Follow Sekarang'
          : 'Save & Follow Now';
      lastScene.sublabel = isId ? 'JANGAN LEWATKAN' : 'DON’T MISS OUT';
      lastScene.highlightWord = isSub ? 'Subscribe' : 'Follow';
      lastScene.moduleData = {
        ctaStyle: plan.ctaMode,
        ctaButtonText: defaultBtn,
        ctaClickedText: defaultClicked,
        actionPills: isId
          ? ['♥ LIKE', '★ SIMPAN', '↗ SHARE']
          : ['♥ LIKE', '★ SAVE', '↗ SHARE'],
        commentPrompt: isId
          ? 'Menurut kamu paling relate yang mana?'
          : 'Which part surprised you most?',
        subNote: isId ? 'TULIS DI KOMENTAR ↓' : 'DROP YOUR TAKE BELOW ↓',
      };
      lastScene.sfxCues = defaultSfxForModule('cta_action_outro');
    } else {
      const d = lastScene.moduleData;
      d.ctaStyle = plan.ctaMode;
      // Enforce chosen Follow vs Subscribe verb cleanly even if AI wrote the other one
      const rawBtn = String(d.ctaButtonText || '').toUpperCase();
      if (!rawBtn || (isSub && !rawBtn.includes('SUB')) || (!isSub && rawBtn.includes('SUB'))) {
        d.ctaButtonText = defaultBtn;
      }
      if (!d.ctaClickedText || isSub) d.ctaClickedText = defaultClicked;
      if (!Array.isArray(d.actionPills) || d.actionPills.length === 0) {
        d.actionPills = isId
          ? ['♥ LIKE', '★ SIMPAN', '↗ SHARE']
          : ['♥ LIKE', '★ SAVE', '↗ SHARE'];
      }
      if (!d.subNote) d.subNote = isId ? 'TULIS DI KOMENTAR ↓' : 'DROP YOUR TAKE BELOW ↓';
    }
  }

  return { scenes, modelUsed };
}

/**
 * Remodels a SINGLE scene's motion graphics choreography (keeping exact narration & TTS timing locked!).
 */
export async function remodelSingleScene(
  project: ShortMakerProject,
  sceneIndex: number,
  userInstruction?: string
): Promise<{ updatedScene: SceneSpec; modelUsed: string }> {
  const target = project.scenes[sceneIndex];
  if (!target) {
    throw new Error(`Adegan #${sceneIndex + 1} tidak ditemukan.`);
  }

  const prevMod = sceneIndex > 0 ? project.scenes[sceneIndex - 1].moduleType : null;
  const nextMod =
    sceneIndex < project.scenes.length - 1 ? project.scenes[sceneIndex + 1].moduleType : null;

  const catalogPrompt = buildCompactCatalogPrompt();
  const prompt = `You are a Senior Motion Graphics Director remodeling ONE specific scene inside an existing vertical 9:16 video.

VIDEO TITLE: "${project.title}"
LANGUAGE: ${project.language === 'id' ? 'Indonesian (ID)' : 'English (US)'}
STYLE FAMILY: ${project.artDirection.styleName} (${project.artDirection.styleFamily})

TARGET SCENE (#${sceneIndex + 1} of ${project.scenes.length}):
- Exact Narration (DO NOT CHANGE): "${target.narration}"
- Duration: ${target.durationSec.toFixed(2)}s
- Current moduleType (AVOID repeating unless user explicitly asks for it): ${target.moduleType}
- Neighbor modules to avoid duplicating: prev=${prevMod ?? 'none'}, next=${nextMod ?? 'none'}
- USER REMODEL INSTRUCTION: ${userInstruction?.trim() ? `"${userInstruction.trim()}"` : '"Make this scene significantly more dynamic, visually striking, and accurately matched to the narration using a fresh module type."'}

42-MODULE CATALOG:
${catalogPrompt}

Return ONLY valid JSON for the single remodeled scene:
{
  "moduleType": "chosen moduleType",
  "headline": "2-5 punchy words",
  "sublabel": "Optional short tag",
  "highlightWord": "Optional single word",
  "moduleData": { ... exact schema for moduleType ... },
  "customSvg": { ... ONLY if ai_svg_hero_stage ... },
  "cutoutPrompt": "ONLY if editorial_cutout_stage",
  "camera": { "zoomStart": 1.0, "zoomEnd": 1.08, "panXStart": -14, "panXEnd": 14, "panYStart": 6, "panYEnd": -6, "tiltDeg": 0.8, "punchAtBeat": 0.22 },
  "transitionIn": "one of ${VALID_TRANSITIONS.join(', ')}",
  "sfxCues": [{ "offsetRatio": 0.14, "type": "pop", "gain": 0.32 }]
}`;

  const { result, modelUsed } = await callGeminiJson<RawChoreoScene>(prompt, {
    temperature: 0.78,
  });

  const nextModule: ModuleType =
    result.moduleType && VALID_MODULE_SET.has(result.moduleType)
      ? (result.moduleType as ModuleType)
      : target.moduleType === 'bar_race'
        ? 'flowchart_network'
        : 'bar_race';

  const rawTrans = result.transitionIn as TransitionType | undefined;
  const updatedScene: SceneSpec = {
    ...target,
    id: `scene-${sceneIndex + 1}-r${Date.now().toString(36).slice(-4)}`,
    moduleType: nextModule,
    headline: String(result.headline || target.headline).trim().slice(0, 44),
    sublabel: result.sublabel ? String(result.sublabel).trim().slice(0, 52) : undefined,
    highlightWord: result.highlightWord ? String(result.highlightWord).trim().slice(0, 24) : undefined,
    moduleData:
      result.moduleData && typeof result.moduleData === 'object' ? result.moduleData : {},
    customSvg: nextModule === 'ai_svg_hero_stage' ? result.customSvg : undefined,
    cutoutPrompt: result.cutoutPrompt
      ? String(result.cutoutPrompt).slice(0, 220)
      : nextModule === 'editorial_cutout_stage' ||
          nextModule === 'illustrated_story_stage' ||
          nextModule === 'split_visual_data'
        ? `Cinematic editorial illustration depicting: ${userInstruction?.trim() || target.narration}`.slice(0, 220)
        : undefined,
    visualImageMode:
      result.visualImageMode ??
      (nextModule === 'editorial_cutout_stage'
        ? 'cutout_sticker'
        : nextModule === 'illustrated_story_stage' || nextModule === 'split_visual_data'
          ? 'hero_illustration'
          : result.cutoutPrompt
            ? 'editorial_backdrop'
            : undefined),
    cutoutImageDataUrl: undefined,
    camera: normalizeCamera(result.camera, sceneIndex + 1),
    transitionIn:
      rawTrans && VALID_TRANSITIONS.includes(rawTrans) ? rawTrans : target.transitionIn,
    sfxCues:
      Array.isArray(result.sfxCues) && result.sfxCues.length > 0
        ? result.sfxCues.slice(0, 5)
        : defaultSfxForModule(nextModule),
    qaNotes: ['Remodeled by AI Director'],
  };

  return { updatedScene, modelUsed };
}
