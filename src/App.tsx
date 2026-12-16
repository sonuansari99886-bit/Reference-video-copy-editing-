import { useEffect, useState } from 'react';
import { BookOpen, FolderOpen, Home, Layers, Wand2 } from 'lucide-react';
import type { MediaAsset, Project, ReferenceBlueprint, StudioSettings } from './engine/types';
import { createBlankProject } from './engine/timelineMath';
import {
  markTutorialCompleted,
  toggleTutorialCompleted,
  type TutorialAvailability,
  type TutorialPracticeTarget,
} from './engine/tutorials';
import {
  fetchCapabilities,
  fetchSamples,
  fetchTutorialManifest,
  type ServerCapabilities,
} from './utils/api';
import { BUNDLED_SAMPLE_ASSETS } from './utils/localMedia';
import {
  createSeedProject,
  exportProjectJsonFile,
  isOnboardingDone,
  loadCompletedTutorials,
  loadProjects,
  loadSavedTemplates,
  loadStudioSettings,
  markOnboardingDone,
  saveCompletedTutorials,
  saveProjects,
  saveStudioSettings,
  saveTemplates,
} from './utils/storage';
import { OnboardingModal } from './components/OnboardingModal';
import { HomeDashboard } from './components/HomeDashboard';
import { AIStudioFlow, type AIStudioWizardTab } from './components/AIStudioFlow';
import { TimelineEditor, type EditorInspectorTab } from './components/TimelineEditor';
import { LibraryView } from './components/LibraryView';
import { SettingsView } from './components/SettingsView';
import { TutorialCenter } from './components/TutorialCenter';
import { ExportModal } from './components/ExportModal';

type AppScreen = 'home' | 'ai-studio' | 'editor' | 'library' | 'help' | 'settings';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return !isOnboardingDone();
  });

  const [projects, setProjects] = useState<Project[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    const existing = loadProjects();
    return existing[0]?.id || null;
  });
  const [templates, setTemplates] = useState<ReferenceBlueprint[]>(() => loadSavedTemplates());
  const [settings, setSettings] = useState<StudioSettings>(() => loadStudioSettings());
  const [samples, setSamples] = useState<MediaAsset[]>([]);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);

  // Tutorial System State
  const [selectedTutorialId, setSelectedTutorialId] = useState<string>('tut-01');
  const [completedTutorialIds, setCompletedTutorialIds] = useState<string[]>(() =>
    loadCompletedTutorials(),
  );
  const [tutorialAvailability, setTutorialAvailability] = useState<
    Record<string, TutorialAvailability>
  >({});

  // Deep-link target tabs & key counter
  const [aiStudioTab, setAiStudioTab] = useState<AIStudioWizardTab>('reference');
  const [editorInspectorTab, setEditorInspectorTab] = useState<EditorInspectorTab>('transform');
  const [navKey, setNavKey] = useState(0);

  const refreshBackendData = () => {
    fetchCapabilities()
      .then(setCapabilities)
      .catch(() =>
        setCapabilities({
          ok: false,
          ffmpegAvailable: false,
          geminiConfigured: false,
          pexelsConfigured: false,
          pixabayConfigured: false,
        }),
      );

    fetchTutorialManifest()
      .then((manifest) => setTutorialAvailability(manifest.items || {}))
      .catch(() => undefined);

    fetchSamples()
      .then((fetchedSamples) => {
        if (!Array.isArray(fetchedSamples)) return;
        setSamples(fetchedSamples);
        setProjects((prev) => {
          if (prev.length > 0) return prev;
          const seed = createSeedProject(fetchedSamples);
          saveProjects([seed]);
          setActiveProjectId(seed.id);
          return [seed];
        });
      })
      .catch(() => {
        setSamples((prev) => {
          const next = prev.length > 0 ? prev : BUNDLED_SAMPLE_ASSETS;
          setProjects((pPrev) => {
            if (pPrev.length > 0) return pPrev;
            const seed = createSeedProject(next);
            saveProjects([seed]);
            setActiveProjectId(seed.id);
            return [seed];
          });
          return next;
        });
      });
  };

  // Load server capabilities, tutorial recordings manifest, and real sample MP4 assets on boot
  useEffect(() => {
    refreshBackendData();
  }, []);

  // Auto-save projects on change
  useEffect(() => {
    if (projects.length > 0) {
      saveProjects(projects);
    }
  }, [projects]);

  // Persist tutorial completion progress
  useEffect(() => {
    saveCompletedTutorials(completedTutorialIds);
  }, [completedTutorialIds]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const updateActiveProject = (updater: (prev: Project) => Project) => {
    if (!activeProject) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? updater(p) : p)),
    );
  };

  const handleCreateProject = (targetScreen: AppScreen, blueprint?: ReferenceBlueprint) => {
    const next = createBlankProject(
      blueprint ? `${blueprint.name} Project` : `Untitled Edit ${projects.length + 1}`,
      settings.defaultAspectRatio,
    );
    next.resolution = settings.defaultResolution;
    next.fps = settings.defaultFps;
    if (blueprint) next.referenceBlueprint = blueprint;

    setProjects((prev) => [next, ...prev]);
    setActiveProjectId(next.id);
    setScreen(targetScreen);
  };

  const handleRenameProject = (id: string, name: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p)),
    );
  };

  const handleDuplicateProject = (id: string) => {
    const source = projects.find((p) => p.id === id);
    if (!source) return;
    const copy: Project = {
      ...source,
      id: `proj-${Date.now()}`,
      name: `${source.name} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [copy, ...prev]);
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveProjects(next);
      if (activeProjectId === id) {
        setActiveProjectId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Project;
      if (!parsed.id || !Array.isArray(parsed.tracks)) return;
      const imported: Project = {
        ...parsed,
        id: `proj-imp-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => [imported, ...prev]);
      setActiveProjectId(imported.id);
      setScreen('editor');
    } catch {
      // Ignore invalid JSON file
    }
  };

  const handleSaveTemplate = (bp: ReferenceBlueprint) => {
    setTemplates((prev) => {
      const next = [bp, ...prev.filter((t) => t.id !== bp.id)];
      saveTemplates(next);
      return next;
    });
  };

  const handleResetDemo = () => {
    if (samples.length === 0) return;
    const seed = createSeedProject(samples);
    setProjects([seed]);
    setActiveProjectId(seed.id);
    saveProjects([seed]);
  };

  const ensureWorkingProject = (nextScreen: AppScreen) => {
    if (!activeProject) {
      handleCreateProject(nextScreen);
    } else {
      setScreen(nextScreen);
    }
  };

  const handleOpenTutorials = (lessonId?: string) => {
    if (lessonId) setSelectedTutorialId(lessonId);
    setScreen('help');
  };

  const handlePracticeNow = (target: TutorialPracticeTarget) => {
    setNavKey((k) => k + 1);
    if (target.openOnboarding) {
      setScreen('home');
      setShowOnboarding(true);
      return;
    }

    if (target.screen === 'ai-studio') {
      setAiStudioTab(target.aiStudioTab || 'reference');
      ensureWorkingProject('ai-studio');
      return;
    }

    if (target.screen === 'editor') {
      setEditorInspectorTab(target.editorInspectorTab || 'transform');
      ensureWorkingProject('editor');
      if (target.openExport) {
        setShowExportModal(true);
      }
      return;
    }

    setScreen(target.screen);
  };

  return (
    <div className="min-h-screen bg-[#0B0C10] text-[#F1F3F8] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#0B0C10]/90 backdrop-blur-md border-b border-[#222634] px-4 sm:px-6 flex items-center justify-between gap-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            setScreen('home');
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          ReferenceCut AI
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'ai-studio', label: 'AI Studio' },
              { id: 'editor', label: 'Editor' },
              { id: 'library', label: 'Library' },
              { id: 'help', label: 'Tutorials' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === 'ai-studio' || item.id === 'editor'
                  ? ensureWorkingProject(item.id)
                  : setScreen(item.id)
              }
              className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                screen === item.id
                  ? 'text-white border-blue-500'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          {screen === 'editor' && activeProject ? (
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
            >
              Export Video
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleCreateProject('ai-studio')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
            >
              New Project
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0">
        {screen === 'home' && (
          <HomeDashboard
            projects={projects}
            templates={templates}
            completedTutorialIds={completedTutorialIds}
            tutorialAvailability={tutorialAvailability}
            onNewAiProject={() => {
              setAiStudioTab('reference');
              setNavKey((k) => k + 1);
              handleCreateProject('ai-studio');
            }}
            onImportReference={() => {
              setAiStudioTab('reference');
              setNavKey((k) => k + 1);
              handleCreateProject('ai-studio');
            }}
            onStartManualProject={() => {
              setEditorInspectorTab('transform');
              setNavKey((k) => k + 1);
              handleCreateProject('editor');
            }}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setScreen('editor');
            }}
            onRenameProject={handleRenameProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onExportProjectFile={exportProjectJsonFile}
            onImportProjectFile={handleImportProjectFile}
            onUseTemplate={(tpl) => {
              setAiStudioTab('reference');
              setNavKey((k) => k + 1);
              handleCreateProject('ai-studio', tpl);
            }}
            onOpenTutorials={handleOpenTutorials}
            onPracticeFromTutorial={handlePracticeNow}
            onOpenSettings={() => setScreen('settings')}
          />
        )}

        {screen === 'ai-studio' && activeProject && (
          <AIStudioFlow
            project={activeProject}
            samples={samples}
            templates={templates}
            capabilities={capabilities}
            initialTab={aiStudioTab}
            navigationKey={navKey}
            onUpdateProject={updateActiveProject}
            onSaveTemplate={handleSaveTemplate}
            onOpenTimelineEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'editor' && activeProject && (
          <TimelineEditor
            project={activeProject}
            samples={samples}
            initialInspectorTab={editorInspectorTab}
            navigationKey={navKey}
            onUpdateProject={updateActiveProject}
            onOpenExport={() => setShowExportModal(true)}
            onOpenAiStudio={() => setScreen('ai-studio')}
          />
        )}

        {screen === 'library' && (
          <LibraryView
            projects={projects}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setScreen('editor');
            }}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onExportProjectFile={exportProjectJsonFile}
            onCreateProject={() => handleCreateProject('ai-studio')}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            settings={settings}
            capabilities={capabilities}
            onSaveSettings={(next) => {
              setSettings(next);
              saveStudioSettings(next);
            }}
            onResetAllProjects={handleResetDemo}
            onBackendChanged={refreshBackendData}
          />
        )}

        {screen === 'help' && (
          <TutorialCenter
            selectedLessonId={selectedTutorialId}
            onSelectLessonId={setSelectedTutorialId}
            completedIds={completedTutorialIds}
            availabilityMap={tutorialAvailability}
            onToggleCompleted={(id) =>
              setCompletedTutorialIds((prev) => toggleTutorialCompleted(prev, id))
            }
            onMarkCompleted={(id) =>
              setCompletedTutorialIds((prev) => markTutorialCompleted(prev, id))
            }
            onPracticeNow={handlePracticeNow}
            onReplayOnboarding={() => setShowOnboarding(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 64px height, <15% viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#12141B]/95 backdrop-blur-md border-t border-[#262A38] grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'ai-studio', label: 'AI Studio', icon: Wand2 },
            { id: 'editor', label: 'Editor', icon: Layers },
            { id: 'help', label: 'Tutorials', icon: BookOpen },
            { id: 'library', label: 'Library', icon: FolderOpen },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                tab.id === 'ai-studio' || tab.id === 'editor'
                  ? ensureWorkingProject(tab.id)
                  : setScreen(tab.id)
              }
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-blue-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Onboarding & Export Modals */}
      {showOnboarding && (
        <OnboardingModal
          onComplete={() => {
            markOnboardingDone();
            setShowOnboarding(false);
          }}
        />
      )}

      {showExportModal && activeProject && (
        <ExportModal
          project={activeProject}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
}
