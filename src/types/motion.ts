export type LanguageCode = 'id' | 'en';

export type CtaPlatformMode = 'follow' | 'subscribe';

export type DurationPreset = 'quick' | 'standard' | 'deep';

export type ExportFps = 30 | 60;

export type StyleFamilyId =
  | 'editorial_paper'
  | 'dark_keynote'
  | 'poster_colorblock'
  | 'flat_vibrant'
  | 'grainy_gradient'
  | 'clean_saas'
  | 'brutalist_mono'
  | 'retro_analog';

export type BackgroundMotionType =
  | 'editorial_paper_grain'
  | 'dark_keynote'
  | 'poster_colorblock'
  | 'flat_vibrant_shapes'
  | 'grainy_blobs'
  | 'clean_saas'
  | 'brutalist_mono'
  | 'retro_analog';

export type TransitionType =
  | 'whip_left'
  | 'whip_right'
  | 'whip_up'
  | 'whip_down'
  | 'push_through'
  | 'pull_reveal'
  | 'color_curtain'
  | 'split_shutter'
  | 'iris_circle'
  | 'diagonal_wipe'
  | 'parallax_slide'
  | 'hard_punch';

export type SfxType =
  | 'whoosh'
  | 'pop'
  | 'tick'
  | 'impact'
  | 'riser'
  | 'marker'
  | 'shutter'
  | 'chime'
  | 'type_click';

export type ModuleCategory =
  | 'data_charts'
  | 'finance'
  | 'comparison'
  | 'diagrams'
  | 'ui_3d'
  | 'editorial_vox'
  | 'characters'
  | 'kinetic_hero';

export type ModuleType =
  // 1. Data & Charts (7)
  | 'bar_race'
  | 'line_trend'
  | 'donut_gauge'
  | 'big_counter'
  | 'progress_stack'
  | 'funnel_breakdown'
  | 'quadrant_matrix'
  // 2. Financial & Trading (4)
  | 'candlestick_chart'
  | 'money_flow'
  | 'multiplier_calc'
  | 'portfolio_pie'
  // 3. Comparison & Structure (6)
  | 'versus_slam'
  | 'ranked_leaderboard'
  | 'timeline_vertical'
  | 'balance_scale'
  | 'before_after_slider'
  | 'venn_orbit'
  // 4. Diagrams & Systems (5)
  | 'flowchart_network'
  | 'cycle_wheel'
  | 'anatomy_spotlight'
  | 'geo_radar_ping'
  | 'hierarchy_pyramid'
  // 5. UI, Tech & Pseudo-3D (6)
  | 'tilted_phone_mockup'
  | 'isometric_stack'
  | 'chat_cascade'
  | 'search_spotlight'
  | 'social_alert_card'
  | 'code_terminal'
  // 6. Editorial, Vox & Paper Collage (4)
  | 'newspaper_highlighter'
  | 'paper_collage_pinboard'
  | 'evidence_stamp_card'
  | 'quote_manifesto'
  // 7. Flat-Vector Expressive Characters (4)
  | 'flat_character_react'
  | 'character_vs_character'
  | 'character_with_prop'
  | 'crowd_silhouette_ratio'
  // 8. Kinetic Typography & Hero Visuals (9)
  | 'kinetic_slam_headline'
  | 'word_wheel_morph'
  | 'stat_spotlight_ring'
  | 'checklist_stamp'
  | 'ai_svg_hero_stage'
  | 'editorial_cutout_stage'
  | 'illustrated_story_stage'
  | 'split_visual_data'
  | 'cta_action_outro';

export interface ArtDirectionSpec {
  styleFamily: StyleFamilyId;
  styleName: string;
  moodKeywords: string[];
  isDarkTheme: boolean;
  palette: {
    bgBase: string;
    bgSecondary: string;
    surface: string;
    surfaceBorder: string;
    primary: string;
    secondary: string;
    accent: string;
    danger: string;
    success: string;
    textPrimary: string;
    textMuted: string;
    captionFill: string;
    captionActiveFill: string;
    captionActiveBg: string;
    captionStroke: string;
  };
  fonts: {
    display: string;
    body: string;
    mono: string;
    handwriting: string;
  };
  backgroundMotion: BackgroundMotionType;
  preferredTransitions: TransitionType[];
  signatureMove: string;
}

export interface CameraRigSpec {
  zoomStart: number;
  zoomEnd: number;
  panXStart: number;
  panXEnd: number;
  panYStart: number;
  panYEnd: number;
  tiltDeg?: number;
  punchAtBeat?: number; // 0..1 normalized scene time for subtle beat shake/punch
}

export interface SfxCue {
  offsetRatio: number; // 0..1 within scene duration
  type: SfxType;
  gain?: number; // 0.1..1.0
}

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
  emphasis?: boolean;
}

export interface SvgPrimitive {
  kind: 'path' | 'circle' | 'rect' | 'line' | 'polygon' | 'ellipse';
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: Array<[number, number]>;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  drawOrder?: number; // 0..1 stagger order
}

export interface CustomSvgSpec {
  viewBoxWidth: number;
  viewBoxHeight: number;
  title?: string;
  primitives: SvgPrimitive[];
}

export interface SceneSpec {
  id: string;
  index: number;
  beatRole: 'hook' | 'context' | 'escalation' | 'proof' | 'twist' | 'payoff' | 'cta';
  narration: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  moduleType: ModuleType;
  headline: string;
  sublabel?: string;
  highlightWord?: string;
  moduleData: Record<string, unknown>;
  customSvg?: CustomSvgSpec;
  cutoutPrompt?: string;
  visualImageMode?: 'cutout_sticker' | 'hero_illustration' | 'editorial_backdrop';
  cutoutImageDataUrl?: string;
  camera: CameraRigSpec;
  transitionIn: TransitionType;
  sfxCues: SfxCue[];
  wordTimings: WordTiming[];
  qaNotes?: string[];
}

export interface ScriptSegmentDraft {
  index: number;
  beatRole: SceneSpec['beatRole'];
  narration: string;
  visualIntent: string;
  keyFactOrNumber?: string;
  emphasisWords?: string[];
}

export interface ScriptPlan {
  topic: string;
  language: LanguageCode;
  ctaMode: CtaPlatformMode;
  durationPreset: DurationPreset;
  title: string;
  narrativeTone: string;
  ttsVoiceName: string;
  ttsStyleInstruction: string;
  speakingRateHint: number; // 0.95..1.18
  segments: ScriptSegmentDraft[];
}

export interface QaSummary {
  mechanicalFixes: string[];
  semanticFixes: string[];
  visionFixes: string[];
  visionScore?: number;
  contactSheetDataUrl?: string;
}

export interface ShortMakerProject {
  id: string;
  createdAt: number;
  prompt: string;
  language: LanguageCode;
  ctaMode?: CtaPlatformMode;
  durationPreset: DurationPreset;
  title: string;
  narrativeTone: string;
  ttsVoiceName: string;
  artDirection: ArtDirectionSpec;
  scenes: SceneSpec[];
  totalDurationSec: number;
  qaSummary: QaSummary;
  audioBuffer?: AudioBuffer;
  unifiedPcmCache?: Float32Array; // Single unbroken TTS track for 100% consistent voice across scenes & remodels
  segmentPcmCache?: Float32Array[];
  modelLog: string[];
}

export type PipelineStageId =
  | 'script'
  | 'art_direction'
  | 'audio_sync'
  | 'choreography'
  | 'cutouts'
  | 'qa_critic';

export interface PipelineStageState {
  id: PipelineStageId;
  label: string;
  status: 'pending' | 'running' | 'done' | 'skipped' | 'error';
  detail?: string;
}

export interface AssetCache {
  images: Map<string, HTMLImageElement>;
}
