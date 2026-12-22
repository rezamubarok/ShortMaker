import React, { useState } from 'react';
import { PipelineStepper } from './components/PipelineStepper';
import { PreviewPlayer } from './components/PreviewPlayer';
import { PromptComposer } from './components/PromptComposer';
import { SceneStripRemodel } from './components/SceneStripRemodel';
import { StudioHeader } from './components/StudioHeader';
import {
  createInitialPipelineStages,
  executeSceneRemodel,
  runAutoPilotPipeline,
} from './services/pipelineOrchestrator';
import type {
  AssetCache,
  CtaPlatformMode,
  DurationPreset,
  LanguageCode,
  PipelineStageState,
  ShortMakerProject,
  StyleFamilyId,
} from './types/motion';

type StudioView = 'compose' | 'generating' | 'studio';

export const App: React.FC = () => {
  const [view, setView] = useState<StudioView>('compose');
  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState<LanguageCode>('id');
  const [ctaMode, setCtaMode] = useState<CtaPlatformMode>('follow');
  const [durationPreset, setDurationPreset] = useState<DurationPreset>('standard');
  const [styleOverride, setStyleOverride] = useState<StyleFamilyId | 'auto'>('auto');

  const [stages, setStages] = useState<PipelineStageState[]>(() => createInitialPipelineStages());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [project, setProject] = useState<ShortMakerProject | null>(null);
  const [assets, setAssets] = useState<AssetCache>({ images: new Map() });
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [selectedSceneIdx, setSelectedSceneIdx] = useState(0);
  const [isRemodeling, setIsRemodeling] = useState(false);

  const handleGenerate = async () => {
    setErrorMsg(null);
    setStages(createInitialPipelineStages());
    setView('generating');

    try {
      const res = await runAutoPilotPipeline({
        prompt: prompt.trim(),
        language,
        ctaMode,
        durationPreset,
        styleOverride,
        onStageUpdate: (nextStages) => setStages(nextStages),
      });
      setProject(res.project);
      setAssets(res.assets);
      setCurrentTimeSec(0.5);
      setSelectedSceneIdx(0);
      setView('studio');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat generate video.');
      setView('compose');
    }
  };

  const handleSelectScene = (idx: number) => {
    setSelectedSceneIdx(idx);
    if (project && project.scenes[idx]) {
      // Jump to visual action midpoint of selected scene for instant inspection
      const sc = project.scenes[idx];
      setCurrentTimeSec(Number((sc.startSec + sc.durationSec * 0.45).toFixed(2)));
    }
  };

  const handleRemodelScene = async (sceneIndex: number, instruction: string) => {
    if (!project || isRemodeling) return;
    setIsRemodeling(true);
    try {
      const res = await executeSceneRemodel(project, sceneIndex, instruction);
      setProject(res.project);
      setAssets(res.assets);
      const sc = res.project.scenes[sceneIndex];
      if (sc) {
        setCurrentTimeSec(Number((sc.startSec + sc.durationSec * 0.48).toFixed(2)));
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Gagal remodel adegan.');
    } finally {
      setIsRemodeling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090f] text-slate-100">
      <StudioHeader
        showNewButton={view === 'studio'}
        onNewProject={() => {
          setView('compose');
          setErrorMsg(null);
        }}
      />

      {view === 'compose' && (
        <PromptComposer
          prompt={prompt}
          onPromptChange={setPrompt}
          language={language}
          onLanguageChange={setLanguage}
          ctaMode={ctaMode}
          onCtaModeChange={setCtaMode}
          durationPreset={durationPreset}
          onDurationChange={setDurationPreset}
          styleOverride={styleOverride}
          onStyleChange={setStyleOverride}
          onGenerate={handleGenerate}
          isGenerating={false}
          errorMessage={errorMsg}
        />
      )}

      {view === 'generating' && <PipelineStepper stages={stages} prompt={prompt} />}

      {view === 'studio' && project && (
        <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[400px_1fr]">
          <div>
            <PreviewPlayer
              project={project}
              assets={assets}
              currentTimeSec={currentTimeSec}
              onTimeChange={setCurrentTimeSec}
              onActiveSceneChange={(idx) => setSelectedSceneIdx(idx)}
            />
          </div>
          <div>
            <SceneStripRemodel
              project={project}
              selectedSceneIndex={selectedSceneIdx}
              onSelectScene={handleSelectScene}
              onRemodelScene={handleRemodelScene}
              isRemodeling={isRemodeling}
            />
          </div>
        </main>
      )}
    </div>
  );
};

export default App;
