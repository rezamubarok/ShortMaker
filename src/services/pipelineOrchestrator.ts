import { renderContactSheet } from '../engine/masterRenderer';
import { deriveModuleSfxCues } from '../engine/sfxChoreographer';
import type {
  AssetCache,
  CtaPlatformMode,
  DurationPreset,
  LanguageCode,
  PipelineStageId,
  PipelineStageState,
  ShortMakerProject,
  StyleFamilyId,
} from '../types/motion';
import { renderFinalAudioMix, synthesizeAllSegmentsAudio } from './audioEngine';
import { generateSingleCutoutImage, populateOptionalCutouts } from './cutoutGenerator';
import { choreographMotionScenes, remodelSingleScene } from './motionChoreographer';
import {
  runMechanicalQaValidator,
  runSemanticAlignmentAudit,
  runVisionCriticAudit,
} from './qaCritic';
import { generateArtDirection, generateScriptPlan } from './scriptGenerator';

export function createInitialPipelineStages(): PipelineStageState[] {
  return [
    { id: 'script', label: '1. Scriptwriter & Tone (ID/EN)', status: 'pending' },
    { id: 'art_direction', label: '2. Art Director & Anti-Repetition', status: 'pending' },
    { id: 'audio_sync', label: '3. Audio-First TTS & Word Sync', status: 'pending' },
    { id: 'choreography', label: '4. Motion Choreographer (45 Modul + CTA)', status: 'pending' },
    { id: 'cutouts', label: '5. Generate Ilustrasi Visual AI & SFX Mix', status: 'pending' },
    { id: 'qa_critic', label: '6. 3-Layer Auto-QA & Vision Critic', status: 'pending' },
  ];
}

export async function preloadProjectAssets(project: ShortMakerProject): Promise<AssetCache> {
  const cache: AssetCache = { images: new Map() };
  if (typeof Image === 'undefined') return cache;

  const tasks: Promise<void>[] = [];
  for (const scene of project.scenes) {
    if (scene.cutoutImageDataUrl) {
      const url = scene.cutoutImageDataUrl;
      tasks.push(
        new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            cache.images.set(scene.id, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        })
      );
    }
  }
  await Promise.all(tasks);
  return cache;
}

export interface RunPipelineOptions {
  prompt: string;
  language: LanguageCode;
  ctaMode: CtaPlatformMode;
  durationPreset: DurationPreset;
  styleOverride: StyleFamilyId | 'auto';
  onStageUpdate?: (stages: PipelineStageState[]) => void;
}

export async function runAutoPilotPipeline(
  options: RunPipelineOptions
): Promise<{ project: ShortMakerProject; assets: AssetCache }> {
  const stages = createInitialPipelineStages();
  const modelLog: string[] = [];

  const updateStage = (
    id: PipelineStageId,
    status: PipelineStageState['status'],
    detail?: string
  ) => {
    const item = stages.find((s) => s.id === id);
    if (item) {
      item.status = status;
      if (detail !== undefined) item.detail = detail;
    }
    options.onStageUpdate?.(stages.map((s) => ({ ...s })));
  };

  // Wait for custom web fonts to be ready before any canvas render / contact sheet
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready.catch(() => undefined);
  }

  // STAGE 1: Scriptwriter
  updateStage('script', 'running', 'Merancang hook, alur cerita & CTA natural...');
  const { plan, modelUsed: scriptModel } = await generateScriptPlan(
    options.prompt,
    options.language,
    options.durationPreset,
    options.ctaMode
  );
  modelLog.push(`script:${scriptModel}`);
  updateStage(
    'script',
    'done',
    `${plan.segments.length} beat · ${plan.narrativeTone} · Suara ${plan.ttsVoiceName}`
  );

  // STAGE 2: Art Director (Anti-Repetition)
  updateStage('art_direction', 'running', 'Memilih gaya sinematik, palet & tipografi...');
  const { artDirection, modelUsed: artModel } = await generateArtDirection(
    plan,
    options.styleOverride
  );
  modelLog.push(`art:${artModel}`);
  updateStage('art_direction', 'done', `${artDirection.styleName}`);

  // STAGE 3: Audio-First SINGLE UNIFIED Gemini TTS + Silence-Valley Sync
  updateStage('audio_sync', 'running', `Sintesis suara narator tunggal (${plan.ttsVoiceName})...`);
  const audioSynth = await synthesizeAllSegmentsAudio(plan, (done, total) => {
    if (done >= total) {
      updateStage('audio_sync', 'running', 'Menyinkronkan jeda kalimat & karaoke kata...');
    }
  });
  modelLog.push(`tts:${audioSynth.modelUsed}`);
  updateStage(
    'audio_sync',
    'done',
    `1 suara konsisten (${plan.ttsVoiceName}) · ${audioSynth.totalDurationSec.toFixed(1)} dtk`
  );

  // STAGE 4: Motion Choreographer (42+ Modules)
  updateStage('choreography', 'running', 'Menyusun koreografi modul, kamera & transisi...');
  const { scenes: rawScenes, modelUsed: choreoModel } = await choreographMotionScenes(
    plan,
    audioSynth.segments,
    artDirection
  );
  modelLog.push(`choreo:${choreoModel}`);
  const uniqueMods = new Set(rawScenes.map((s) => s.moduleType)).size;
  updateStage('choreography', 'done', `${uniqueMods} modul unik lintas ${rawScenes.length} adegan`);

  // STAGE 5: Bespoke AI Illustrations / Die-Cut Stickers + Broadcast SFX Mix (No BGM)
  updateStage('cutouts', 'running', 'Menyiapkan ilustrasi visual AI untuk tiap adegan...');
  const cutoutRes = await populateOptionalCutouts(rawScenes, artDirection, (done, total) => {
    updateStage('cutouts', 'running', `Generate ilustrasi visual AI ${done}/${total}...`);
  });
  if (cutoutRes.generatedCount > 0) {
    modelLog.push(`visuals:${cutoutRes.modelUsed}x${cutoutRes.generatedCount}`);
  }

  const segmentPcms = audioSynth.segments.map((s) => s.pcm24k);

  // STAGE 6: Full 3-Layer Auto-QA (Mechanical -> Semantic -> Vision Critic)
  updateStage('qa_critic', 'running', 'Layer 1/3: Mechanical Anti-PPT & contrast audit...');
  const mech = runMechanicalQaValidator(rawScenes, artDirection);

  updateStage('qa_critic', 'running', 'Layer 2/3: Audit kesesuaian data & narasi...');
  const semantic = await runSemanticAlignmentAudit({
    title: plan.title,
    language: plan.language,
    scenes: mech.scenes,
  });
  modelLog.push(`qa-semantic:${semantic.modelUsed}`);

  let finalScenes = semantic.scenes;
  const draftProject: ShortMakerProject = {
    id: `sm-${Date.now().toString(36)}`,
    createdAt: Date.now(),
    prompt: options.prompt,
    language: options.language,
    ctaMode: options.ctaMode,
    durationPreset: options.durationPreset,
    title: plan.title,
    narrativeTone: plan.narrativeTone,
    ttsVoiceName: plan.ttsVoiceName,
    artDirection: mech.artDirection,
    scenes: finalScenes,
    totalDurationSec: audioSynth.totalDurationSec,
    qaSummary: {
      mechanicalFixes: mech.fixes,
      semanticFixes: semantic.fixes,
      visionFixes: [],
    },
    unifiedPcmCache: audioSynth.unifiedPcm24k,
    segmentPcmCache: segmentPcms,
    modelLog,
  };

  let assets = await preloadProjectAssets(draftProject);

  updateStage('qa_critic', 'running', 'Layer 3/3: Gemini Vision audit contact sheet...');
  const contactSheetDataUrl = renderContactSheet(draftProject, assets);
  const vision = await runVisionCriticAudit(draftProject, contactSheetDataUrl);
  modelLog.push(`qa-vision:${vision.modelUsed}`);

  if (vision.fixes.length > 0) {
    const postMech = runMechanicalQaValidator(vision.scenes, draftProject.artDirection);
    finalScenes = postMech.scenes;
    draftProject.artDirection = postMech.artDirection;
  } else {
    finalScenes = vision.scenes;
  }

  // Refresh deterministic frame-exact SFX cues after all 3 QA layers finalized moduleType & moduleData!
  finalScenes = finalScenes.map((sc) => ({
    ...sc,
    sfxCues: deriveModuleSfxCues(sc),
  }));

  // Final deterministic 48kHz stereo audio mix (SINGLE unbroken VO + peak-aligned studio SFX, ZERO BGM)
  const audioBuffer = await renderFinalAudioMix(
    finalScenes,
    audioSynth.unifiedPcm24k,
    audioSynth.totalDurationSec
  );

  draftProject.scenes = finalScenes;
  draftProject.audioBuffer = audioBuffer;
  draftProject.qaSummary = {
    mechanicalFixes: mech.fixes,
    semanticFixes: semantic.fixes,
    visionFixes: vision.fixes,
    visionScore: vision.score,
    contactSheetDataUrl: contactSheetDataUrl ?? undefined,
  };

  assets = await preloadProjectAssets(draftProject);

  const totalFixes =
    mech.fixes.length + semantic.fixes.length + vision.fixes.length;
  updateStage(
    'qa_critic',
    'done',
    `Skor visual ${vision.score ? `${vision.score.toFixed(1)}/10` : 'Lolos'} · ${totalFixes} auto-fix`
  );
  updateStage(
    'cutouts',
    'done',
    cutoutRes.generatedCount > 0
      ? `${cutoutRes.generatedCount}/${cutoutRes.attemptedCount} ilustrasi visual AI (${cutoutRes.modelUsed}) + SFX`
      : 'Pure vector + SFX prosedural ter-mix'
  );

  return { project: draftProject, assets };
}

/**
 * Remodels a single scene on the fly while preserving exact audio & neighboring scenes.
 */
export async function executeSceneRemodel(
  project: ShortMakerProject,
  sceneIndex: number,
  instruction?: string
): Promise<{ project: ShortMakerProject; assets: AssetCache }> {
  const { updatedScene, modelUsed } = await remodelSingleScene(project, sceneIndex, instruction);

  if (updatedScene.cutoutPrompt) {
    const mode =
      updatedScene.visualImageMode ??
      (updatedScene.moduleType === 'editorial_cutout_stage'
        ? 'cutout_sticker'
        : updatedScene.moduleType === 'illustrated_story_stage' ||
            updatedScene.moduleType === 'split_visual_data'
          ? 'hero_illustration'
          : 'editorial_backdrop');
    const res = await generateSingleCutoutImage(updatedScene.cutoutPrompt, project.artDirection, mode);
    if (res.dataUrl) {
      updatedScene.cutoutImageDataUrl = res.dataUrl;
    } else if (
      updatedScene.moduleType === 'editorial_cutout_stage' ||
      updatedScene.moduleType === 'illustrated_story_stage'
    ) {
      updatedScene.moduleType = 'stat_spotlight_ring';
      updatedScene.moduleData = {
        bigValue: updatedScene.headline.slice(0, 14),
        label: updatedScene.sublabel || updatedScene.narration.slice(0, 42),
        orbitTags: ['KEY FACT', 'REMODELED', 'FOCUS'],
      };
    }
  }

  const nextScenes = project.scenes.map((s, i) => (i === sceneIndex ? updatedScene : s));
  const mech = runMechanicalQaValidator(nextScenes, project.artDirection);
  const syncedScenes = mech.scenes.map((sc) => ({
    ...sc,
    sfxCues: deriveModuleSfxCues(sc),
  }));

  // Re-mix peak-aligned studio SFX with cached unified TTS PCM so voice stays 100% identical!
  let nextAudio = project.audioBuffer;
  if (project.unifiedPcmCache && project.unifiedPcmCache.length > 0) {
    nextAudio = await renderFinalAudioMix(
      syncedScenes,
      project.unifiedPcmCache,
      project.totalDurationSec
    );
  } else if (project.segmentPcmCache && project.segmentPcmCache.length === syncedScenes.length) {
    nextAudio = await renderFinalAudioMix(
      syncedScenes,
      project.segmentPcmCache,
      project.totalDurationSec
    );
  }

  const nextProject: ShortMakerProject = {
    ...project,
    artDirection: mech.artDirection,
    scenes: syncedScenes,
    audioBuffer: nextAudio,
    modelLog: [...project.modelLog, `remodel#${sceneIndex + 1}:${modelUsed}`],
  };

  const assets = await preloadProjectAssets(nextProject);
  return { project: nextProject, assets };
}
