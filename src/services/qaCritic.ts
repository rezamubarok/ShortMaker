import { ALL_MODULE_TYPES } from '../config/moduleCatalog';
import { APP_CONFIG } from '../config/appConfig';
import type {
  ArtDirectionSpec,
  ModuleType,
  QaSummary,
  SceneSpec,
  ShortMakerProject,
  TransitionType,
} from '../types/motion';
import { callGeminiJson } from './geminiClient';

const VALID_MODULE_SET = new Set<string>(ALL_MODULE_TYPES);

const ALL_TRANSITIONS: TransitionType[] = [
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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Layer 1 Auto-QA: Deterministic Mechanical Anti-PPT & Layout Validator.
 * Automatically repairs duplicate consecutive modules/transitions, headline bloat,
 * contrast violations, missing moduleData fields, and static camera holds.
 */
export function runMechanicalQaValidator(
  scenes: SceneSpec[],
  artDirection: ArtDirectionSpec
): { scenes: SceneSpec[]; artDirection: ArtDirectionSpec; fixes: string[] } {
  const fixes: string[] = [];
  const nextArt: ArtDirectionSpec = {
    ...artDirection,
    palette: { ...artDirection.palette },
  };

  // 1. Verify primary text contrast against bgBase (WCAG AA >= 4.5)
  if (contrastRatio(nextArt.palette.textPrimary, nextArt.palette.bgBase) < 4.5) {
    nextArt.palette.textPrimary = nextArt.isDarkTheme ? '#F8FAFC' : '#0F172A';
    fixes.push('Fixed textPrimary contrast to meet WCAG >= 4.5:1 against background');
  }

  const fallbackPool: ModuleType[] = [
    'bar_race',
    'flowchart_network',
    'donut_gauge',
    'flat_character_react',
    'versus_slam',
    'newspaper_highlighter',
    'tilted_phone_mockup',
    'timeline_vertical',
    'big_counter',
    'isometric_stack',
  ];

  const nextScenes = scenes.map((scene, idx) => {
    const s: SceneSpec = {
      ...scene,
      camera: { ...scene.camera },
      moduleData: { ...(scene.moduleData || {}) },
      qaNotes: [...(scene.qaNotes || [])],
    };

    // 2. Enforce valid moduleType
    if (!VALID_MODULE_SET.has(s.moduleType)) {
      s.moduleType = fallbackPool[idx % fallbackPool.length];
      fixes.push(`Scene ${idx + 1}: replaced invalid module with ${s.moduleType}`);
    }

    // 3. Enforce ZERO consecutive identical modules (Anti-PPT rule)
    if (idx > 0 && s.moduleType === scenes[idx - 1].moduleType) {
      const replacement =
        fallbackPool.find((m) => m !== scenes[idx - 1].moduleType && m !== scenes[idx + 1]?.moduleType) ||
        'stat_spotlight_ring';
      fixes.push(`Scene ${idx + 1}: swapped duplicate module ${s.moduleType} -> ${replacement}`);
      s.moduleType = replacement;
    }

    // 4. Enforce transition variety (no 3 identical transitions in a row)
    if (
      idx >= 2 &&
      s.transitionIn === scenes[idx - 1].transitionIn &&
      s.transitionIn === scenes[idx - 2].transitionIn
    ) {
      const alt = ALL_TRANSITIONS.find((t) => t !== s.transitionIn) || 'push_through';
      fixes.push(`Scene ${idx + 1}: varied transition ${s.transitionIn} -> ${alt}`);
      s.transitionIn = alt;
    }

    // 5. Enforce punchy headline cap (no wall-of-text PPT headers, strip trailing period)
    const words = s.headline.replace(/\.+$/, '').trim().split(/\s+/).filter(Boolean);
    if (words.length > 6) {
      s.headline = words.slice(0, 5).join(' ');
      fixes.push(`Scene ${idx + 1}: trimmed verbose headline to 5 words`);
    } else {
      s.headline = words.join(' ');
    }

    // 6. Enforce live camera motion (no dead static holds)
    const zoomDelta = Math.abs(s.camera.zoomEnd - s.camera.zoomStart);
    const panDelta =
      Math.abs(s.camera.panXEnd - s.camera.panXStart) +
      Math.abs(s.camera.panYEnd - s.camera.panYStart);
    if (zoomDelta < 0.025 && panDelta < 8) {
      s.camera.zoomStart = 0.99;
      s.camera.zoomEnd = 1.06;
      s.camera.panXStart = idx % 2 === 0 ? -12 : 12;
      s.camera.panXEnd = idx % 2 === 0 ? 12 : -12;
      fixes.push(`Scene ${idx + 1}: injected continuous camera drift (anti-static hold)`);
    }

    // 7. Ensure dedicated AI image stages have an image; otherwise downgrade cleanly
    if (
      (s.moduleType === 'editorial_cutout_stage' || s.moduleType === 'illustrated_story_stage') &&
      !s.cutoutImageDataUrl
    ) {
      s.moduleType = 'stat_spotlight_ring';
      s.moduleData = {
        bigValue: s.headline.slice(0, 14),
        label: s.sublabel || s.narration.slice(0, 44),
        orbitTags: ['KEY POINT', 'VISUAL', 'FOCUS'],
      };
      fixes.push(`Scene ${idx + 1}: fallback from missing visual image to stat_spotlight_ring`);
    }

    return s;
  });

  return { scenes: nextScenes, artDirection: nextArt, fixes };
}

interface SemanticPatchResponse {
  issuesFound: number;
  patches: Array<{
    sceneIndex: number;
    reason: string;
    headline?: string;
    sublabel?: string;
    moduleDataPatch?: Record<string, unknown>;
  }>;
}

/**
 * Layer 2 Auto-QA: Semantic VO-to-Visual Alignment Audit.
 * Verifies numbers, facts, language naturalness (EN/ID), and visual-narration alignment.
 */
export async function runSemanticAlignmentAudit(
  project: Pick<ShortMakerProject, 'title' | 'language' | 'scenes'>
): Promise<{ scenes: SceneSpec[]; fixes: string[]; modelUsed: string }> {
  const payload = project.scenes.map((s) => ({
    sceneIndex: s.index,
    narration: s.narration,
    moduleType: s.moduleType,
    headline: s.headline,
    sublabel: s.sublabel,
    moduleData: s.moduleData,
  }));

  const prompt = `You are a strict Fact-Checker & Motion Graphics Relevance Supervisor.
Audit every scene below for:
1. LITERAL VISUAL-TO-NARRATION RELEVANCE: Do the on-screen headline, stat values, chart labels, comparison items, and visual metaphors DIRECTLY match what the exact spoken "narration" says? If a scene shows generic/unrelated text, patch it immediately to mirror the narration's exact numbers and subject!
2. STRICT 100% LANGUAGE LOCK: All on-screen text MUST be crisp, natural ${project.language === 'id' ? 'Indonesian (ID) — replace ANY stray English filler like "WATCH THIS", "VISUAL STORY", "KEY IMPACT", "WINNER", "FEATURED" with natural Indonesian!' : 'English (US)'} with zero typos, zero placeholder words, and short punchy labels (headline <= 4 words).

SCENES TO AUDIT:
${JSON.stringify(payload, null, 2)}

Only return patches for scenes that have a relevance mismatch, stray wrong-language label, typo, placeholder, or bloated text. If everything is accurate, return empty patches [].

Return ONLY valid JSON:
{
  "issuesFound": 0,
  "patches": [
    {
      "sceneIndex": 0,
      "reason": "Short explanation of fix",
      "headline": "Optional improved short headline (<=4 words)",
      "sublabel": "Optional improved short sublabel in ${project.language === 'id' ? 'Indonesian' : 'English'}",
      "moduleDataPatch": { "optional keys to merge into moduleData" }
    }
  ]
}`;

  try {
    const { result, modelUsed } = await callGeminiJson<SemanticPatchResponse>(prompt, {
      temperature: 0.25,
    });

    const fixes: string[] = [];
    const updated = project.scenes.map((s) => ({ ...s, moduleData: { ...s.moduleData } }));

    for (const patch of result.patches ?? []) {
      const target = updated[patch.sceneIndex];
      if (!target) continue;
      if (patch.headline) target.headline = String(patch.headline).trim().slice(0, 44);
      if (patch.sublabel) target.sublabel = String(patch.sublabel).trim().slice(0, 52);
      if (patch.moduleDataPatch && typeof patch.moduleDataPatch === 'object') {
        target.moduleData = { ...target.moduleData, ...patch.moduleDataPatch };
      }
      const note = `Scene ${patch.sceneIndex + 1}: ${patch.reason}`;
      fixes.push(note);
      target.qaNotes = [...(target.qaNotes || []), `Semantic fix: ${patch.reason}`];
    }

    return { scenes: updated, fixes, modelUsed };
  } catch {
    return { scenes: project.scenes, fixes: [], modelUsed: 'semantic-skipped' };
  }
}

interface VisionCriticResponse {
  overallScore: number; // 1..10
  patches: Array<{
    sceneIndex: number;
    issue: string;
    headline?: string;
    sublabel?: string;
    switchModuleType?: string;
    moduleDataPatch?: Record<string, unknown>;
  }>;
}

/**
 * Layer 3 Auto-QA: Visual Vision-Critic Pass.
 * Inspects a rendered Contact Sheet PNG of all scene midpoints via Gemini Vision
 * to catch text clipping, overlapping elements, low contrast, or dull visual layouts and auto-patch them!
 */
export async function runVisionCriticAudit(
  project: Pick<ShortMakerProject, 'title' | 'language' | 'scenes' | 'artDirection'>,
  contactSheetDataUrl: string | null
): Promise<{ scenes: SceneSpec[]; fixes: string[]; score?: number; modelUsed: string }> {
  if (!contactSheetDataUrl || !contactSheetDataUrl.startsWith('data:image/')) {
    return { scenes: project.scenes, fixes: [], modelUsed: 'vision-skipped' };
  }

  const base64Data = contactSheetDataUrl.split(',')[1];
  if (!base64Data) {
    return { scenes: project.scenes, fixes: [], modelUsed: 'vision-skipped' };
  }

  const sceneBrief = project.scenes.map((s) => ({
    sceneIndex: s.index,
    badge: `#${s.index + 1}`,
    moduleType: s.moduleType,
    headline: s.headline,
    narration: s.narration,
  }));

  const prompt = `You are a Principal Motion Design Director visually inspecting a 9:16 video Contact Sheet.
Each tile shows the midpoint frame of a scene labeled "#1", "#2", etc.
The upper 65% holds the motion graphics visual; the lower-middle band holds Bold Karaoke Captions.

SCENES METADATA:
${JSON.stringify(sceneBrief, null, 2)}

INSPECT EVERY TILE CAREFULLY FOR:
1. Any text clipped at edges or overlapping graphics/captions.
2. Any tile that looks empty, sparse, or like a boring plain text slide.
3. Any headline that is too long or unreadable against its background.

Rate overall visual quality 1-10 and emit surgical patches ONLY for tiles that genuinely need improvement.
Return ONLY valid JSON:
{
  "overallScore": 8.5,
  "patches": [
    {
      "sceneIndex": 0,
      "issue": "Concise visual defect found",
      "headline": "Optional shorter punchier headline (<=4 words)",
      "sublabel": "Optional concise sublabel",
      "switchModuleType": "Optional stronger moduleType if tile looks empty",
      "moduleDataPatch": { "optional concise data fix" }
    }
  ]
}`;

  try {
    const { result, modelUsed } = await callGeminiJson<VisionCriticResponse>(prompt, {
      temperature: 0.25,
      models: APP_CONFIG.models.vision,
      imageBase64: {
        mimeType: 'image/png',
        data: base64Data,
      },
    });

    const fixes: string[] = [];
    const updated = project.scenes.map((s) => ({ ...s, moduleData: { ...s.moduleData } }));

    for (const patch of (result.patches ?? []).slice(0, 4)) {
      const target = updated[patch.sceneIndex];
      if (!target) continue;
      if (patch.headline) target.headline = String(patch.headline).trim().slice(0, 38);
      if (patch.sublabel) target.sublabel = String(patch.sublabel).trim().slice(0, 44);
      if (patch.switchModuleType && VALID_MODULE_SET.has(patch.switchModuleType)) {
        target.moduleType = patch.switchModuleType as ModuleType;
      }
      if (patch.moduleDataPatch && typeof patch.moduleDataPatch === 'object') {
        target.moduleData = { ...target.moduleData, ...patch.moduleDataPatch };
      }
      fixes.push(`Scene ${patch.sceneIndex + 1}: ${patch.issue}`);
      target.qaNotes = [...(target.qaNotes || []), `Vision QA: ${patch.issue}`];
    }

    return {
      scenes: updated,
      fixes,
      score: typeof result.overallScore === 'number' ? result.overallScore : undefined,
      modelUsed,
    };
  } catch {
    return { scenes: project.scenes, fixes: [], modelUsed: 'vision-fallback' };
  }
}

export function createEmptyQaSummary(): QaSummary {
  return {
    mechanicalFixes: [],
    semanticFixes: [],
    visionFixes: [],
  };
}
