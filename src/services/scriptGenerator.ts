import { APP_CONFIG, DURATION_PRESETS } from '../config/appConfig';
import {
  cloneStyleFamily,
  getRecentStyleHistory,
  recordStyleHistory,
  STYLE_FAMILIES,
  STYLE_FAMILY_LIST,
} from '../config/styleFamilies';
import type {
  ArtDirectionSpec,
  CtaPlatformMode,
  DurationPreset,
  LanguageCode,
  ScriptPlan,
  StyleFamilyId,
  TransitionType,
} from '../types/motion';
import { callGeminiJson } from './geminiClient';

interface RawScriptResponse {
  title: string;
  narrativeTone: string;
  ttsVoiceName: string;
  ttsStyleInstruction: string;
  speakingRateHint?: number;
  segments: Array<{
    beatRole: 'hook' | 'context' | 'escalation' | 'proof' | 'twist' | 'payoff' | 'cta';
    narration: string;
    visualIntent: string;
    keyFactOrNumber?: string;
    emphasisWords?: string[];
  }>;
}

export async function generateScriptPlan(
  topic: string,
  language: LanguageCode,
  durationPreset: DurationPreset,
  ctaMode: CtaPlatformMode = 'follow'
): Promise<{ plan: ScriptPlan; modelUsed: string }> {
  const preset = DURATION_PRESETS[durationPreset];
  const [minWords, maxWords] =
    language === 'id' ? preset.targetWordsId : preset.targetWordsEn;
  const ctaVerb = ctaMode === 'subscribe' ? 'Subscribe' : 'Follow';
  const ctaVerbLower = ctaMode === 'subscribe' ? 'subscribe' : 'follow';

  const langRules =
    language === 'id'
      ? `BAHASA INDONESIA NATURAL & ANTI-KAKU:
- DILARANG keras memakai pembukaan klise seperti "Halo teman-teman", "Di video kali ini kita akan membahas", atau bahasa terjemahan kaku.
- Mulai detik 0 dengan HOOK tajam yang memicu rasa penasaran (mis. fakta mengejutkan, kontradiksi, angka spesifik, atau pertanyaan relatable).
- Gunakan gaya bahasa kreator edukasi/bisnis Indonesia modern (smart-casual, padat, mengalir saat diucapkan keras, kata "kamu/kita").
- Setiap segmen 1 kalimat pendek-padat (8–15 kata) agar enak didengar dan cepat transisi visualnya.`
      : `NATIVE US ENGLISH CREATOR STYLE:
- NEVER open with clichés like "Hey guys", "Welcome back", or "In this video we'll talk about".
- Start at 0.0s with an immediate scroll-stopping HOOK (surprising stat, paradox, bold contrast, or high-stakes question).
- Write crisp, conversational, high-retention spoken English (Vox / Ali Abdaal / MagnatesMedia rhythm).
- Keep each segment tight and punchy (9–16 words) so every 3–5 seconds delivers a fresh visual payoff.`;

  const prompt = `You are an elite viral short-form video scriptwriter for TikTok, YouTube Shorts, and Reels.
Create a tightly structured, factually accurate motion-graphics script about this topic:
TOPIC: "${topic}"

REQUIREMENTS:
- Language: ${language === 'id' ? 'Indonesian (ID)' : 'English (US)'}
- Target Duration: ${preset.rangeLabel} (${preset.minSec}-${preset.maxSec} seconds)
- Segment count: strictly between ${preset.minScenes} and ${preset.maxScenes} segments
- MANDATORY FINAL CTA SEGMENT (CRITICAL!): The VERY LAST segment MUST ALWAYS have "beatRole": "cta" with a punchy, topic-tied viral Call-To-Action specifically asking viewers to **${ctaVerb}** (plus save/like/comment)!
  * ${language === 'id' ? `Contoh CTA ID natural (${ctaVerb}, jangan kaku): "Save video ini biar nggak lupa pas lagi butuh, lalu ${ctaVerbLower} sekarang buat bongkar fakta seru lainnya!" atau "Menurut kamu ini relate banget nggak? Tulis di komentar dan ${ctaVerbLower} sekarang!"` : `Example viral EN CTA (${ctaVerb}): "Save this before you forget, drop your take in the comments, and hit ${ctaVerbLower} right now for the next breakdown!"`}
- Total spoken word count across all segments: strictly between ${minWords} and ${maxWords} words
- Available Gemini TTS voices (pick the BEST match for the topic & tone): ${APP_CONFIG.tts.voices.join(', ')}
  * Kore / Aoede / Zephyr: crisp, modern, clear narrator
  * Puck: energetic, fast, playful
  * Charon / Fenrir / Orus: deep, authoritative, investigative/finance/tech
${langRules}

ACCURACY & LITERAL VISUAL RELEVANCE RULES:
- Use realistic, well-established facts, clear mechanisms, or explicitly illustrative math examples (never invent fake citations).
- Every segment MUST include a HYPER-LITERAL, CONCRETE "visualIntent" describing the EXACT physical object, person/expression, chart numbers, or real-world scene that directly illustrates what the narrator is saying in THAT exact sentence.
  * GOOD visualIntent: "Exhausted office worker rubbing tired eyes at a glowing laptop at 3:00 AM with a red battery icon at 20%"
  * GOOD visualIntent: "Bar chart comparing Rp 1.3 Miliar (Age 20) vs Rp 420 Juta (Age 30) with golden coins stacked"
  * BAD (FORBIDDEN) visualIntent: "Abstract futuristic glowing shapes" or "Cool tech background" — NEVER write vague/abstract visuals!

Return ONLY valid JSON matching this schema:
{
  "title": "Short punchy video title (max 60 chars)",
  "narrativeTone": "e.g. Investigative Smart-Casual / High-Energy Explainer / Sharp Finance Breakdown",
  "ttsVoiceName": "One of: Kore, Puck, Charon, Fenrir, Aoede, Zephyr, Orus",
  "ttsStyleInstruction": "Short speaking direction for the TTS model matching the topic mood",
  "speakingRateHint": 1.04,
  "segments": [
    {
      "beatRole": "hook | context | escalation | proof | twist | payoff | cta",
      "narration": "Spoken sentence for this scene (no stage directions, pure spoken words)",
      "visualIntent": "Exact visual metaphor/chart/diagram that visualizes this spoken sentence",
      "keyFactOrNumber": "Optional exact number or keyword like '40%' or '$3T' or '20 vs 30'",
      "emphasisWords": ["1 or 2 punchy words from narration to highlight in captions"]
    }
  ]
}`;

  const { result, modelUsed } = await callGeminiJson<RawScriptResponse>(prompt, {
    temperature: 0.72,
  });

  if (!result.segments || result.segments.length < 3) {
    throw new Error('Script AI terlalu pendek. Silakan coba generate ulang.');
  }

  const safeVoice = (APP_CONFIG.tts.voices as readonly string[]).includes(result.ttsVoiceName)
    ? result.ttsVoiceName
    : 'Kore';

  const rawSegments = result.segments.slice(0, preset.maxScenes);
  const segments = rawSegments.map((seg, idx) => ({
    index: idx,
    beatRole:
      idx === rawSegments.length - 1
        ? ('cta' as const)
        : seg.beatRole || (idx === 0 ? 'hook' : 'proof'),
    narration: String(seg.narration || '').replace(/\s+/g, ' ').trim(),
    visualIntent: String(seg.visualIntent || '').trim(),
    keyFactOrNumber: seg.keyFactOrNumber ? String(seg.keyFactOrNumber).trim() : undefined,
    emphasisWords: Array.isArray(seg.emphasisWords)
      ? seg.emphasisWords.map((w) => String(w).trim()).filter(Boolean)
      : [],
  }));

  const plan: ScriptPlan = {
    topic,
    language,
    ctaMode,
    durationPreset,
    title: (result.title || topic).slice(0, 72),
    narrativeTone: result.narrativeTone || 'Dynamic Explainer',
    ttsVoiceName: safeVoice,
    ttsStyleInstruction:
      result.ttsStyleInstruction ||
      (language === 'id'
        ? 'Bicara lugas, antusias, artikulasi jelas, ritme kreator video pendek modern.'
        : 'Speak clearly, engagingly, and with crisp modern short-form documentary pacing.'),
    speakingRateHint: Math.max(0.95, Math.min(1.15, Number(result.speakingRateHint) || 1.03)),
    segments,
  };

  return { plan, modelUsed };
}

interface RawArtDirectionResponse {
  styleFamily: StyleFamilyId;
  customPrimaryHex?: string;
  customSecondaryHex?: string;
  customAccentHex?: string;
  moodKeywords?: string[];
  signatureMove?: string;
  preferredTransitions?: TransitionType[];
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export async function generateArtDirection(
  plan: ScriptPlan,
  overrideStyle: StyleFamilyId | 'auto'
): Promise<{ artDirection: ArtDirectionSpec; modelUsed: string }> {
  const recentStyles = getRecentStyleHistory();

  if (overrideStyle !== 'auto' && overrideStyle in STYLE_FAMILIES) {
    const spec = cloneStyleFamily(overrideStyle);
    recordStyleHistory(spec.styleFamily);
    return { artDirection: spec, modelUsed: 'manual-style-preset' };
  }

  const styleListText = STYLE_FAMILY_LIST.map(
    (s) =>
      `- ${s.styleFamily} ("${s.styleName}"): ${s.isDarkTheme ? 'Dark' : 'Light'} theme, mood=[${s.moodKeywords.join(', ')}], bg=${s.backgroundMotion}`
  ).join('\n');

  const avoidText =
    recentStyles.length > 0
      ? `ANTI-REPETITION RULE: The user's most recent video(s) used: [${recentStyles.slice(-2).join(', ')}]. You MUST pick a DIFFERENT styleFamily from the last 2 so every generated video feels visually fresh!`
      : 'Pick the single most compelling, topic-authentic styleFamily.';

  const prompt = `You are a Senior Motion Graphics Art Director.
Choose the best visual direction for this short-form video:
TITLE: "${plan.title}"
TOPIC: "${plan.topic}"
TONE: "${plan.narrativeTone}"

AVAILABLE STYLE FAMILIES:
${styleListText}

${avoidText}

You may optionally refine the accent/primary/secondary hex colors so they fit the topic natively (while keeping high contrast against the family's dark/light background!).

Return ONLY valid JSON:
{
  "styleFamily": "one of the 8 styleFamily ids above",
  "customPrimaryHex": "#RRGGBB (optional high-contrast accent matching topic)",
  "customSecondaryHex": "#RRGGBB (optional)",
  "customAccentHex": "#RRGGBB (optional bright pop color)",
  "moodKeywords": ["3 short adjectives"],
  "signatureMove": "One concise sentence describing the visual motion signature"
}`;

  const { result, modelUsed } = await callGeminiJson<RawArtDirectionResponse>(prompt, {
    temperature: 0.75,
  });

  let chosenId: StyleFamilyId =
    result.styleFamily && result.styleFamily in STYLE_FAMILIES
      ? result.styleFamily
      : 'dark_keynote';

  // Hard anti-repetition enforcement against immediately previous video
  const lastUsed = recentStyles[recentStyles.length - 1];
  if (lastUsed && chosenId === lastUsed) {
    const alternatives = STYLE_FAMILY_LIST.filter((s) => !recentStyles.slice(-2).includes(s.styleFamily));
    if (alternatives.length > 0) {
      chosenId = alternatives[Math.abs(plan.title.length) % alternatives.length].styleFamily;
    }
  }

  const spec = cloneStyleFamily(chosenId);

  if (result.customPrimaryHex && HEX_RE.test(result.customPrimaryHex)) {
    spec.palette.primary = result.customPrimaryHex;
  }
  if (result.customSecondaryHex && HEX_RE.test(result.customSecondaryHex)) {
    spec.palette.secondary = result.customSecondaryHex;
  }
  if (result.customAccentHex && HEX_RE.test(result.customAccentHex)) {
    spec.palette.accent = result.customAccentHex;
  }
  if (Array.isArray(result.moodKeywords) && result.moodKeywords.length > 0) {
    spec.moodKeywords = result.moodKeywords.slice(0, 3).map(String);
  }
  if (result.signatureMove) {
    spec.signatureMove = String(result.signatureMove).slice(0, 110);
  }

  recordStyleHistory(spec.styleFamily);
  return { artDirection: spec, modelUsed };
}
