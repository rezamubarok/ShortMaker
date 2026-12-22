import type { ModuleCategory, ModuleType } from '../types/motion';

export interface ModuleMeta {
  type: ModuleType;
  label: string;
  category: ModuleCategory;
  bestFor: string;
  payloadHint: string;
}

export const MODULE_CATALOG: ModuleMeta[] = [
  // 1. Data & Charts (7)
  {
    type: 'bar_race',
    label: 'Animated Bar Race',
    category: 'data_charts',
    bestFor: 'Comparing 3-5 ranked numerical values or growth across items',
    payloadHint: '{ items: [{ label, value, unit?, highlight? }], maxVal? }',
  },
  {
    type: 'line_trend',
    label: 'Line Trend Curve',
    category: 'data_charts',
    bestFor: 'Growth trajectory, exponential curve, drop/spike over time',
    payloadHint: '{ points: [{ label, value }], calloutIndex?, calloutText?, unit? }',
  },
  {
    type: 'donut_gauge',
    label: 'Radial Donut Gauge',
    category: 'data_charts',
    bestFor: 'Single dramatic percentage, score, or share of total (e.g. 78%)',
    payloadHint: '{ percent: 0..100, centerLabel, subtitle?, secondaryPercent?, secondaryLabel? }',
  },
  {
    type: 'big_counter',
    label: 'Big Metric Counter',
    category: 'data_charts',
    bestFor: 'Shocking big number reveal with rapid rolling counter & delta badge',
    payloadHint: '{ from: number, to: number, prefix?, suffix?, deltaText?, caption? }',
  },
  {
    type: 'progress_stack',
    label: 'Energy / Progress Bars',
    category: 'data_charts',
    bestFor: 'Showing 3-4 depleting or filling metrics (energy, focus, speed, cost)',
    payloadHint: '{ bars: [{ label, fromPct, toPct, status?: "good"|"warn"|"bad" }] }',
  },
  {
    type: 'funnel_breakdown',
    label: 'Funnel Breakdown',
    category: 'data_charts',
    bestFor: 'Conversion drop-off, filtering stages, narrowing down from 100% to 5%',
    payloadHint: '{ stages: [{ label, valueText, widthPct }] }',
  },
  {
    type: 'quadrant_matrix',
    label: '2x2 Quadrant Matrix',
    category: 'data_charts',
    bestFor: 'Positioning concepts along 2 axes (effort vs impact, risk vs reward)',
    payloadHint: '{ xLabel, yLabel, dots: [{ label, x: 0..1, y: 0..1, hero? }] }',
  },

  // 2. Financial & Trading (4)
  {
    type: 'candlestick_chart',
    label: 'Candlestick Chart',
    category: 'finance',
    bestFor: 'Market rally, crash, stock/crypto price action, breakout signal',
    payloadHint: '{ ticker, changeText, candles: [{ o, h, l, c }], trend?: "up"|"down"|"volatile" }',
  },
  {
    type: 'money_flow',
    label: 'Money / Value Flow',
    category: 'finance',
    bestFor: 'Showing cash/value flowing from source to destination streams',
    payloadHint: '{ sourceLabel, amountText, targets: [{ label, shareText, pct }] }',
  },
  {
    type: 'multiplier_calc',
    label: 'Compound Multiplier',
    category: 'finance',
    bestFor: 'Compound interest, ROI multiplication (Input x Factor = Outcome)',
    payloadHint: '{ baseText, factorText, resultText, yearsLabel?, subNote? }',
  },
  {
    type: 'portfolio_pie',
    label: 'Allocation Pie Slices',
    category: 'finance',
    bestFor: 'Budget split, revenue streams, market share pie breakdown',
    payloadHint: '{ slices: [{ label, pct }] }',
  },

  // 3. Comparison & Structure (6)
  {
    type: 'versus_slam',
    label: 'Versus Split Slam',
    category: 'comparison',
    bestFor: 'Direct A vs B battle with animated divider slam & winner badge',
    payloadHint: '{ leftTitle, leftStat, leftPoints: [str], rightTitle, rightStat, rightPoints: [str], winner?: "left"|"right" }',
  },
  {
    type: 'ranked_leaderboard',
    label: 'Top-N Leaderboard',
    category: 'comparison',
    bestFor: 'Top 3-5 listicle items, rankings, step-by-step countdown reveal',
    payloadHint: '{ rows: [{ rank, title, tag, scorePct? }] }',
  },
  {
    type: 'timeline_vertical',
    label: 'Vertical Timeline',
    category: 'comparison',
    bestFor: 'Chronology, history milestones, step 1->2->3 progression',
    payloadHint: '{ events: [{ yearOrStep, title, detail? }] }',
  },
  {
    type: 'balance_scale',
    label: 'Tilting Balance Scale',
    category: 'comparison',
    bestFor: 'Weighing pros vs cons, unfair trade-offs, heavy vs light impact',
    payloadHint: '{ leftLabel, leftWeight: 1..10, rightLabel, rightWeight: 1..10, verdict? }',
  },
  {
    type: 'before_after_slider',
    label: 'Before / After Morph',
    category: 'comparison',
    bestFor: 'Transformation, old way vs new way, dramatic upgrade reveal',
    payloadHint: '{ beforeTitle, beforeMetric, afterTitle, afterMetric, badge? }',
  },
  {
    type: 'venn_orbit',
    label: 'Venn / Orbit Intersection',
    category: 'comparison',
    bestFor: 'Sweet spot where 2 or 3 forces overlap to create a breakthrough',
    payloadHint: '{ circles: [str, str, str?], centerLabel }',
  },

  // 4. Diagrams & Systems (5)
  {
    type: 'flowchart_network',
    label: 'Flowchart Node Pulse',
    category: 'diagrams',
    bestFor: 'Cause-and-effect system, AI pipeline, step-to-step signal flow',
    payloadHint: '{ nodes: [{ id, label, accent? }], edges: [[fromIdx, toIdx]] }',
  },
  {
    type: 'cycle_wheel',
    label: 'Feedback Loop Wheel',
    category: 'diagrams',
    bestFor: 'Habit loop, vicious cycle, flywheel effect, recurring 3-5 stages',
    payloadHint: '{ centerText, steps: [str] }',
  },
  {
    type: 'anatomy_spotlight',
    label: 'Anatomy Callout Lens',
    category: 'diagrams',
    bestFor: 'Zooming into parts of an object/concept with glowing pointer lines',
    payloadHint: '{ coreLabel, iconKind?: "brain"|"chip"|"heart"|"globe"|"shield"|"rocket", callouts: [{ label, value? }] }',
  },
  {
    type: 'geo_radar_ping',
    label: 'Radar / Global Ping',
    category: 'diagrams',
    bestFor: 'Global impact, regional expansion, radar detection, network reach',
    payloadHint: '{ radarLabel, pings: [{ label, x: 0.15..0.85, y: 0.2..0.8, active? }] }',
  },
  {
    type: 'hierarchy_pyramid',
    label: 'Hierarchy Pyramid',
    category: 'diagrams',
    bestFor: 'Maslow-style tiers, foundation-to-peak priority stack (3-4 tiers)',
    payloadHint: '{ tiers: [{ label, sub? }], highlightTop?: boolean }',
  },

  // 5. UI, Tech & Pseudo-3D (6)
  {
    type: 'tilted_phone_mockup',
    label: '3D Tilted Phone UI',
    category: 'ui_3d',
    bestFor: 'App showcase, mobile UX reveal, product feature demo with tap ripple',
    payloadHint: '{ appName, screenTitle, metricBig, cards: [{ title, value }], ctaText? }',
  },
  {
    type: 'isometric_stack',
    label: 'Isometric 3D Layers',
    category: 'ui_3d',
    bestFor: 'Tech stack, multi-layer architecture, hidden layers beneath the surface',
    payloadHint: '{ layers: [{ label, tag? }] }',
  },
  {
    type: 'chat_cascade',
    label: 'Notification / Chat Stack',
    category: 'ui_3d',
    bestFor: 'Incoming pings, user pain-point messages, viral social alerts',
    payloadHint: '{ messages: [{ sender, text, isRight?, badge? }] }',
  },
  {
    type: 'search_spotlight',
    label: 'Searchbar Spotlight',
    category: 'ui_3d',
    bestFor: 'Typing a burning question into a search bar + instant answer cards',
    payloadHint: '{ query, results: [{ title, tag }] }',
  },
  {
    type: 'social_alert_card',
    label: 'Viral Post / Stat Card',
    category: 'ui_3d',
    bestFor: 'Social proof, breaking alert, viral post engagement counter',
    payloadHint: '{ handle, postText, likesText, sharesText, tag? }',
  },
  {
    type: 'code_terminal',
    label: 'Live Code Terminal',
    category: 'ui_3d',
    bestFor: 'Tech/AI breakdown, algorithm logic, automated command output',
    payloadHint: '{ title, lines: [str], statusText? }',
  },

  // 6. Editorial, Vox & Paper Collage (4)
  {
    type: 'newspaper_highlighter',
    label: 'Vox Headline Highlighter',
    category: 'editorial_vox',
    bestFor: 'Investigative quote, shocking study finding with animated yellow marker',
    payloadHint: '{ masthead, dateText, excerpt, highlightPhrase, sourceTag? }',
  },
  {
    type: 'paper_collage_pinboard',
    label: 'Pinboard Red-String',
    category: 'editorial_vox',
    bestFor: 'Connecting 3 clues/facts with pinned polaroid notes & red string',
    payloadHint: '{ notes: [{ title, body, tag? }] }',
  },
  {
    type: 'evidence_stamp_card',
    label: 'Evidence Stamp Reveal',
    category: 'editorial_vox',
    bestFor: 'Myth-busting ("FALSE", "PROVEN", "TRAP") with heavy ink stamp slam',
    payloadHint: '{ claimText, stampText, stampColor?: "danger"|"success"|"accent", footnote? }',
  },
  {
    type: 'quote_manifesto',
    label: 'Editorial Quote Card',
    category: 'editorial_vox',
    bestFor: 'Memorable principle, expert insight, mic-drop closing statement',
    payloadHint: '{ quote, author? }',
  },

  // 7. Flat-Vector Expressive Characters (4)
  {
    type: 'flat_character_react',
    label: 'Expressive Character',
    category: 'characters',
    bestFor: 'Human emotion/relatable struggle (tired, shocked, excited, thinking)',
    payloadHint: '{ mood: "happy"|"shocked"|"thinking"|"stressed"|"confident", speechBubble?, label?, accessory?: "bulb"|"bolt"|"clock"|"heart"|"money" }',
  },
  {
    type: 'character_vs_character',
    label: 'Two Characters Contrast',
    category: 'characters',
    bestFor: 'Comparing two personas (e.g. Age 20 saver vs Age 30 saver, Beginner vs Pro)',
    payloadHint: '{ leftName, leftMood, leftStat, rightName, rightMood, rightStat }',
  },
  {
    type: 'character_with_prop',
    label: 'Character + Animated Prop',
    category: 'characters',
    bestFor: 'Explaining human interaction with phone, brain, rocket, clock, or money',
    payloadHint: '{ mood, prop: "phone"|"brain"|"clock"|"money"|"rocket"|"chart", calloutText }',
  },
  {
    type: 'crowd_silhouette_ratio',
    label: 'Crowd Ratio Highlight',
    category: 'characters',
    bestFor: 'Population statistics ("Only 1 in 10 people...", "8 out of 10 users...")',
    payloadHint: '{ totalIcons: 10|12|20, highlightedCount: number, ratioText, caption }',
  },

  // 8. Kinetic Typography & Hero Visuals (6)
  {
    type: 'kinetic_slam_headline',
    label: 'Kinetic Slam Type',
    category: 'kinetic_hero',
    bestFor: 'Explosive opening hook or punchy 3-5 word mic-drop statement',
    payloadHint: '{ lines: [str], accentLineIndex?, kicker? }',
  },
  {
    type: 'word_wheel_morph',
    label: 'Slot-Machine Word Wheel',
    category: 'kinetic_hero',
    bestFor: 'Rapidly cycling wrong assumptions before locking onto the real answer',
    payloadHint: '{ prefix, spinningWords: [str], finalWord, suffix? }',
  },
  {
    type: 'stat_spotlight_ring',
    label: 'Hero Stat Spotlight',
    category: 'kinetic_hero',
    bestFor: 'Single huge hero stat surrounded by pulsing orbital rings & mini tags',
    payloadHint: '{ bigValue, label, orbitTags: [str] }',
  },
  {
    type: 'checklist_stamp',
    label: 'Animated Checklist',
    category: 'kinetic_hero',
    bestFor: '3-4 rapid takeaways, dos & donts with animated checkmarks / cross-outs',
    payloadHint: '{ items: [{ text, checked: boolean }] }',
  },
  {
    type: 'ai_svg_hero_stage',
    label: 'AI Custom Vector SVG',
    category: 'kinetic_hero',
    bestFor: 'Bespoke animated multi-path vector illustration drawn by AI for unique metaphors',
    payloadHint: '{ caption?, badge? } + scene.customSvg primitives',
  },
  {
    type: 'editorial_cutout_stage',
    label: 'AI Die-Cut Sticker',
    category: 'kinetic_hero',
    bestFor: 'Floating transparent AI-generated object/character sticker with white die-cut outline & animated callouts',
    payloadHint: '{ stickerTag?, calloutLeft?, calloutRight? } + scene.cutoutPrompt (visualImageMode: "cutout_sticker")',
  },
  {
    type: 'illustrated_story_stage',
    label: 'AI Cinematic Illustration',
    category: 'kinetic_hero',
    bestFor: 'Full bespoke AI editorial scene illustration inside animated motion frame with HUD stat badge & glowing callout pointers (ideal for Hooks, storytelling, metaphors)',
    payloadHint: '{ badgeText?, statValue?, statLabel?, pointerText?, caption? } + scene.cutoutPrompt (visualImageMode: "hero_illustration")',
  },
  {
    type: 'split_visual_data',
    label: 'AI Visual + Live Data',
    category: 'kinetic_hero',
    bestFor: 'Bespoke AI scene illustration on top paired with live animated metric counter & glowing progress/comparison bar underneath',
    payloadHint: '{ metricValue, metricLabel, barPct: 10..100, barCaption?, status?: "good"|"warn"|"bad" } + scene.cutoutPrompt (visualImageMode: "hero_illustration")',
  },
  {
    type: 'cta_action_outro',
    label: 'Animated CTA Outro',
    category: 'kinetic_hero',
    bestFor: 'MANDATORY final beat high-converting social CTA with animated cursor tap, ripple shockwave, particle burst, Like/Save/Follow pills, and comment prompt',
    payloadHint: '{ ctaButtonText, ctaClickedText?, actionPills: [str, str, str], commentPrompt?, subNote? }',
  },
];

export const MODULE_MAP: Record<ModuleType, ModuleMeta> = MODULE_CATALOG.reduce(
  (acc, meta) => {
    acc[meta.type] = meta;
    return acc;
  },
  {} as Record<ModuleType, ModuleMeta>
);

export const ALL_MODULE_TYPES: ModuleType[] = MODULE_CATALOG.map((m) => m.type);

export function buildCompactCatalogPrompt(): string {
  return MODULE_CATALOG.map(
    (m) => `- ${m.type} [${m.category}]: ${m.bestFor}. Data: ${m.payloadHint}`
  ).join('\n');
}
