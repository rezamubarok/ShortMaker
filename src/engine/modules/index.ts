import type { ModuleType } from '../../types/motion';
import {
  renderCharacterVsCharacter,
  renderCharacterWithProp,
  renderCrowdSilhouetteRatio,
  renderFlatCharacterReact,
} from './characterModules';
import {
  renderBalanceScale,
  renderBeforeAfterSlider,
  renderRankedLeaderboard,
  renderTimelineVertical,
  renderVennOrbit,
  renderVersusSlam,
} from './comparisonModules';
import {
  renderBarRace,
  renderBigCounter,
  renderDonutGauge,
  renderFunnelBreakdown,
  renderLineTrend,
  renderProgressStack,
  renderQuadrantMatrix,
} from './dataChartsModules';
import {
  renderAnatomySpotlight,
  renderCycleWheel,
  renderFlowchartNetwork,
  renderGeoRadarPing,
  renderHierarchyPyramid,
} from './diagramModules';
import {
  renderEvidenceStampCard,
  renderNewspaperHighlighter,
  renderPaperCollagePinboard,
  renderQuoteManifesto,
} from './editorialVoxModules';
import {
  renderCandlestickChart,
  renderMoneyFlow,
  renderMultiplierCalc,
  renderPortfolioPie,
} from './financeModules';
import {
  renderAiSvgHeroStage,
  renderChecklistStamp,
  renderCtaActionOutro,
  renderEditorialCutoutStage,
  renderIllustratedStoryStage,
  renderKineticSlamHeadline,
  renderSplitVisualData,
  renderStatSpotlightRing,
  renderWordWheelMorph,
} from './kineticHeroModules';
import type { ModuleRendererFn } from './types';
import {
  renderChatCascade,
  renderCodeTerminal,
  renderIsometricStack,
  renderSearchSpotlight,
  renderSocialAlertCard,
  renderTiltedPhoneMockup,
} from './uiAnd3dModules';

export const MODULE_RENDERERS: Record<ModuleType, ModuleRendererFn> = {
  // 1. Data & Charts (7)
  bar_race: renderBarRace,
  line_trend: renderLineTrend,
  donut_gauge: renderDonutGauge,
  big_counter: renderBigCounter,
  progress_stack: renderProgressStack,
  funnel_breakdown: renderFunnelBreakdown,
  quadrant_matrix: renderQuadrantMatrix,

  // 2. Finance & Trading (4)
  candlestick_chart: renderCandlestickChart,
  money_flow: renderMoneyFlow,
  multiplier_calc: renderMultiplierCalc,
  portfolio_pie: renderPortfolioPie,

  // 3. Comparison & Structure (6)
  versus_slam: renderVersusSlam,
  ranked_leaderboard: renderRankedLeaderboard,
  timeline_vertical: renderTimelineVertical,
  balance_scale: renderBalanceScale,
  before_after_slider: renderBeforeAfterSlider,
  venn_orbit: renderVennOrbit,

  // 4. Diagrams & Systems (5)
  flowchart_network: renderFlowchartNetwork,
  cycle_wheel: renderCycleWheel,
  anatomy_spotlight: renderAnatomySpotlight,
  geo_radar_ping: renderGeoRadarPing,
  hierarchy_pyramid: renderHierarchyPyramid,

  // 5. UI, Tech & Pseudo-3D (6)
  tilted_phone_mockup: renderTiltedPhoneMockup,
  isometric_stack: renderIsometricStack,
  chat_cascade: renderChatCascade,
  search_spotlight: renderSearchSpotlight,
  social_alert_card: renderSocialAlertCard,
  code_terminal: renderCodeTerminal,

  // 6. Editorial, Vox & Paper Collage (4)
  newspaper_highlighter: renderNewspaperHighlighter,
  paper_collage_pinboard: renderPaperCollagePinboard,
  evidence_stamp_card: renderEvidenceStampCard,
  quote_manifesto: renderQuoteManifesto,

  // 7. Flat-Vector Expressive Characters (4)
  flat_character_react: renderFlatCharacterReact,
  character_vs_character: renderCharacterVsCharacter,
  character_with_prop: renderCharacterWithProp,
  crowd_silhouette_ratio: renderCrowdSilhouetteRatio,

  // 8. Kinetic Typography & Hero Visuals (9)
  kinetic_slam_headline: renderKineticSlamHeadline,
  word_wheel_morph: renderWordWheelMorph,
  stat_spotlight_ring: renderStatSpotlightRing,
  checklist_stamp: renderChecklistStamp,
  ai_svg_hero_stage: renderAiSvgHeroStage,
  editorial_cutout_stage: renderEditorialCutoutStage,
  illustrated_story_stage: renderIllustratedStoryStage,
  split_visual_data: renderSplitVisualData,
  cta_action_outro: renderCtaActionOutro,
};
