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
    cutoutPrompt:
      mod === 'editorial_cutout_stage' && raw?.cutoutPrompt
        ? String(raw.cutoutPrompt).slice(0, 160)
        : undefined,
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

COMPLETE 42-MODULE MOTION GRAPHICS LIBRARY (pick the most accurate visual metaphor for each beat!):
${catalogPrompt}

STRICT ANTI-PPT & QUALITY RULES:
1. ZERO consecutive identical moduleType. Maximize visual variety across the video (mix charts, diagrams, characters, UI/editorial mockups, comparisons, kinetic hero, AI SVG, and optionally 1-2 editorial_cutout_stage).
2. ACCURACY FIRST: Every number, chart label, comparison side, timeline event, and character mood in moduleData MUST directly match what the narration says in that exact segment! Never use generic placeholder text like "Item 1", "Feature A", or "Lorem".
3. SHORT CRISP LABELS: Keep "headline" punchy (2–5 words max, NO trailing period!). Remember Bold Karaoke Captions already sit at the bottom — the upper 65% stage is for VISUAL STORYTELLING, not walls of text.
4. If you choose "ai_svg_hero_stage", provide a clean "customSvg" object with viewBoxWidth: 400, viewBoxHeight: 400, and 4–9 geometric primitives (path/circle/rect/line/polygon) using semantic fill/stroke tokens ("primary", "secondary", "accent", "text", "surface") and drawOrder 0..1.
5. If you choose "editorial_cutout_stage" (at most 1–2 scenes in the video!), include a vivid English "cutoutPrompt" describing a single iconic physical object/subject to illustrate (no text in image).
6. Vary "transitionIn" from: ${VALID_TRANSITIONS.join(', ')}.
7. Vary camera zooms/pans gently (zoomStart/End between 0.97 and 1.12) so the world breathes and pushes into subjects dynamically.

Return ONLY valid JSON:
{
  "scenes": [
    {
      "index": 0,
      "moduleType": "one of the 42 module types",
      "headline": "2-5 punchy words",
      "sublabel": "Optional 2-4 word tag",
      "highlightWord": "Optional single word from headline",
      "moduleData": { ... exact schema matching the chosen moduleType ... },
      "customSvg": { ... ONLY when moduleType === "ai_svg_hero_stage" ... },
      "cutoutPrompt": "ONLY when moduleType === editorial_cutout_stage",
      "camera": { "zoomStart": 1.0, "zoomEnd": 1.07, "panXStart": -12, "panXEnd": 12, "panYStart": 6, "panYEnd": -6, "tiltDeg": 0.6, "punchAtBeat": 0.2 },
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
    cutoutPrompt:
      nextModule === 'editorial_cutout_stage' && result.cutoutPrompt
        ? String(result.cutoutPrompt).slice(0, 160)
        : undefined,
    cutoutImageDataUrl:
      nextModule === 'editorial_cutout_stage' ? undefined : undefined,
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
