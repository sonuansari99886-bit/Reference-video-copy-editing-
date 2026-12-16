import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Clapperboard,
  FolderOpen,
  Grid,
  HardDrive,
  Home,
  Layers,
  MessageSquare,
  Mic,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import type { MediaAsset, Project, ReferenceBlueprint, StudioSettings } from './engine/types';
import { createBlankProject } from './engine/timelineMath';
import {
  markTutorialCompleted,
  toggleTutorialCompleted,
  type TutorialAvailability,
  type TutorialPracticeTarget,
} from './engine/tutorials';
import {
  deleteServerProject,
  fetchCapabilities,
  fetchSamples,
  fetchServerProjects,
  fetchTutorialManifest,
  saveServerProject,
  type MasterTutorialInfo,
  type ServerCapabilities,
} from './utils/api';
import { BUNDLED_SAMPLE_ASSETS } from './utils/localMedia';
import {
  applyCustomFontFace,
  createProjectSnapshot,
  createSeedProject,
  exportProjectJsonFile,
  isOnboardingDone,
  loadCompletedTutorials,
  loadCustomFonts,
  loadProjects,
  loadSavedTemplates,
  loadStudioSettings,
  markOnboardingDone,
  restoreProjectSnapshot,
  saveCompletedTutorials,
  saveProjects,
  saveStudioSettings,
  saveTemplates,
} from './utils/storage';
import { BrandLogo } from './components/BrandLogo';
import { OnboardingModal } from './components/OnboardingModal';
import { HomeDashboard } from './components/HomeDashboard';
import { AIStudioFlow, type AIStudioWizardTab } from './components/AIStudioFlow';
import { TimelineEditor, type EditorInspectorTab } from './components/TimelineEditor';
import { MotionGraphicsStudio } from './components/MotionGraphicsStudio';
import { DocumentaryStudio } from './components/DocumentaryStudio';
import { TypographyStudio } from './components/TypographyStudio';
import { AiChatStudio } from './components/AiChatStudio';
import { AudioStudio } from './components/AudioStudio';
import { LibraryView } from './components/LibraryView';
import { MediaLibraryView } from './components/MediaLibraryView';
import { SettingsView } from './components/SettingsView';
import { TutorialCenter } from './components/TutorialCenter';
import { ExportModal } from './components/ExportModal';

export type AppScreen =
  | 'home'
  | 'ai-studio'
  | 'editor'
  | 'motion'
  | 'documentary'
  | 'typography'
  | 'chat'
  | 'audio'
  | 'library'
  | 'media'
  | 'help'
  | 'settings';

const PROJECT_SCREENS = new Set<AppScreen>([
  'ai-studio',
  'editor',
  'motion',
  'documentary',
  'typography',
  'chat',
  'audio',
  'media',
]);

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
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | undefined>(undefined);
  const [templates, setTemplates] = useState<ReferenceBlueprint[]>(() => loadSavedTemplates());
  const [settings, setSettings] = useState<StudioSettings>(() => loadStudioSettings());
  const [samples, setSamples] = useState<MediaAsset[]>([]);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);

  // Header Menus
  const [showStudiosMenu, setShowStudiosMenu] = useState(false);
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);
  const studiosMenuRef = useRef<HTMLDivElement>(null);

  // Tutorial System State
  const [selectedTutorialId, setSelectedTutorialId] = useState<string>('tut-01');
  const [completedTutorialIds, setCompletedTutorialIds] = useState<string[]>(() =>
    loadCompletedTutorials(),
  );
  const [tutorialAvailability, setTutorialAvailability] = useState<
    Record<string, TutorialAvailability>
  >({});
  const [masterTutorial, setMasterTutorial] = useState<MasterTutorialInfo | undefined>(undefined);

  // Deep-link target tabs & key counter
  const [aiStudioTab, setAiStudioTab] = useState<AIStudioWizardTab>('reference');
  const [editorInspectorTab, setEditorInspectorTab] = useState<EditorInspectorTab>('transform');
  const [navKey, setNavKey] = useState(0);

  // Sync Tailwind dark class on root <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme !== 'light');
  }, [settings.theme]);

  // Close desktop studios dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (studiosMenuRef.current && !studiosMenuRef.current.contains(e.target as Node)) {
        setShowStudiosMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Re-register any custom uploaded font faces stored locally
  useEffect(() => {
    const customFonts = loadCustomFonts();
    customFonts.forEach((f) => {
      applyCustomFontFace(f.family, f.url).catch(() => undefined);
    });
  }, []);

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
      .then((manifest) => {
        setTutorialAvailability(manifest.items || {});
        if (manifest.masterTutorial) setMasterTutorial(manifest.masterTutorial);
      })
      .catch(() => undefined);

    fetchServerProjects()
      .then((serverList) => {
        if (!Array.isArray(serverList) || serverList.length === 0) return;
        setProjects((prev) => {
          const map = new Map(prev.map((p) => [p.id, p]));
          for (const srv of serverList) {
            const local = map.get(srv.id);
            if (!local || new Date(srv.updatedAt).getTime() > new Date(local.updatedAt).getTime()) {
              map.set(srv.id, srv);
            }
          }
          return Array.from(map.values());
        });
      })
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

  useEffect(() => {
    refreshBackendData();
  }, []);

  // Auto-save projects locally and debounce sync to server
  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  useEffect(() => {
    if (projects.length > 0) {
      saveProjects(projects);
      setLastAutoSavedAt(new Date().toISOString());
    }
  }, [projects]);

  useEffect(() => {
    if (!activeProject) return;
    const timer = window.setTimeout(() => {
      saveServerProject(activeProject).catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeProject]);

  // Persist tutorial completion progress
  useEffect(() => {
    saveCompletedTutorials(completedTutorialIds);
  }, [completedTutorialIds]);

  const updateActiveProject = (updater: (prev: Project) => Project) => {
    if (!activeProject) return;
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? updater(p) : p)),
    );
  };

  const replaceActiveProject = (nextProject: Project) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === nextProject.id);
      return exists
        ? prev.map((p) => (p.id === nextProject.id ? nextProject : p))
        : [nextProject, ...prev];
    });
    setActiveProjectId(nextProject.id);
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
    setShowStudiosMenu(false);
    setShowMobileDrawer(false);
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
    deleteServerProject(id).catch(() => undefined);
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      saveProjects(next);
      if (activeProjectId === id) {
        setActiveProjectId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleSaveSnapshot = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? createProjectSnapshot(p) : p)),
    );
  };

  const handleRestoreSnapshot = (projectId: string, snapshotId: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        return restoreProjectSnapshot(p, snapshotId) || p;
      }),
    );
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
    const sourceSamples = samples.length > 0 ? samples : BUNDLED_SAMPLE_ASSETS;
    const seed = createSeedProject(sourceSamples);
    setProjects([seed]);
    setActiveProjectId(seed.id);
    saveProjects([seed]);
  };

  const navigateTo = (nextScreen: AppScreen) => {
    setShowStudiosMenu(false);
    setShowMobileDrawer(false);
    if (PROJECT_SCREENS.has(nextScreen) && !activeProject) {
      handleCreateProject(nextScreen);
    } else {
      setScreen(nextScreen);
    }
  };

  const toggleTheme = () => {
    const nextTheme: StudioSettings['theme'] = settings.theme === 'light' ? 'dark' : 'light';
    const next = { ...settings, theme: nextTheme };
    setSettings(next);
    saveStudioSettings(next);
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
      navigateTo('ai-studio');
      return;
    }

    if (target.screen === 'editor') {
      setEditorInspectorTab(target.editorInspectorTab || 'transform');
      navigateTo('editor');
      if (target.openExport) {
        setShowExportModal(true);
      }
      return;
    }

    navigateTo(target.screen);
  };

  const allStudioLinks: Array<{
    id: AppScreen;
    label: string;
    desc: string;
    icon: typeof Sparkles;
  }> = [
    { id: 'motion', label: 'Motion Graphics', desc: 'Titles, lower thirds & overlays', icon: Sparkles },
    { id: 'documentary', label: 'Documentary Maker', desc: 'Historical timeline & chapters', icon: Clapperboard },
    { id: 'typography', label: 'Typography Studio', desc: 'Hindi/English & custom fonts', icon: Type },
    { id: 'audio', label: 'Audio & Voice Studio', desc: 'Mic, cleanup, SFX & TTS', icon: Mic },
    { id: 'media', label: 'Media & Storage', desc: 'Chunked uploads & disk quota', icon: HardDrive },
    { id: 'library', label: 'My Projects', desc: 'Snapshots & recovery files', icon: FolderOpen },
    { id: 'settings', label: 'Studio Settings', desc: 'Theme, export defaults & server', icon: Settings },
  ];

  const isStudioMenuScreen = ['motion', 'documentary', 'typography', 'audio', 'media', 'library', 'settings'].includes(screen);

  return (
    <div className="min-h-screen rc-canvas flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-16 rc-surface border-t-0 border-x-0 border-b px-4 sm:px-6 flex items-center justify-between gap-4">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            navigateTo('home');
          }}
          className="shrink-0"
          aria-label="ReferenceCut AI Home"
        >
          <BrandLogo size="sm" />
        </a>

        <nav className="hidden md:flex items-center gap-5 text-sm font-medium rc-text-muted">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'ai-studio', label: 'AI Studio' },
              { id: 'editor', label: 'Editor' },
              { id: 'chat', label: 'AI Chat' },
              { id: 'help', label: 'Tutorials' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`whitespace-nowrap shrink-0 py-1.5 transition-colors border-b-2 ${
                screen === item.id
                  ? 'rc-text font-semibold border-blue-500'
                  : 'border-transparent hover:text-blue-500'
              }`}
            >
              {item.label}
            </button>
          ))}

          {/* Studios Dropdown */}
          <div className="relative" ref={studiosMenuRef}>
            <button
              type="button"
              onClick={() => setShowStudiosMenu((v) => !v)}
              aria-expanded={showStudiosMenu}
              className={`whitespace-nowrap shrink-0 py-1.5 flex items-center gap-1 transition-colors border-b-2 ${
                isStudioMenuScreen
                  ? 'rc-text font-semibold border-blue-500'
                  : 'border-transparent hover:text-blue-500'
              }`}
            >
              Studios
              <ChevronDown className="w-4 h-4" />
            </button>

            {showStudiosMenu && (
              <div className="absolute left-0 top-full mt-2 w-72 rounded-2xl rc-surface shadow-2xl p-2 z-50 space-y-1">
                {allStudioLinks.map((item) => {
                  const Icon = item.icon;
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-3 transition-colors ${
                        active ? 'bg-blue-600/15 text-blue-500' : 'hover:bg-blue-500/10 rc-text'
                      }`}
                    >
                      <Icon className="w-4 h-4 mt-0.5 text-blue-500 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold">{item.label}</div>
                        <div className="text-[11px] rc-text-muted">{item.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={settings.theme === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme'}
            title={settings.theme === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme'}
            className="w-10 h-10 rounded-xl rc-btn-secondary flex items-center justify-center shrink-0"
          >
            {settings.theme === 'light' ? (
              <Moon className="w-4 h-4 text-slate-700" />
            ) : (
              <Sun className="w-4 h-4 text-amber-400" />
            )}
          </button>

          {activeProject &&
          ['editor', 'motion', 'documentary', 'typography', 'chat', 'audio'].includes(screen) ? (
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
            onOpenStudioScreen={(target) => navigateTo(target)}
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

        {screen === 'motion' && activeProject && (
          <MotionGraphicsStudio
            project={activeProject}
            onAddClipToTimeline={replaceActiveProject}
            onOpenEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'documentary' && activeProject && (
          <DocumentaryStudio
            project={activeProject}
            sampleAssets={samples.length > 0 ? samples : BUNDLED_SAMPLE_ASSETS}
            onBuildDocumentaryProject={(docProject) => {
              replaceActiveProject(docProject);
              setScreen('editor');
            }}
          />
        )}

        {screen === 'typography' && activeProject && (
          <TypographyStudio
            project={activeProject}
            onUpdateProject={replaceActiveProject}
            onOpenEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'chat' && activeProject && (
          <AiChatStudio
            project={activeProject}
            onUpdateProject={replaceActiveProject}
            onOpenEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'audio' && activeProject && (
          <AudioStudio
            project={activeProject}
            sampleAssets={samples.length > 0 ? samples : BUNDLED_SAMPLE_ASSETS}
            onUpdateProject={replaceActiveProject}
            onOpenEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'media' && activeProject && (
          <MediaLibraryView
            project={activeProject}
            onUpdateProject={replaceActiveProject}
            onOpenEditor={() => setScreen('editor')}
          />
        )}

        {screen === 'library' && (
          <LibraryView
            projects={projects}
            lastAutoSavedAt={lastAutoSavedAt}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setScreen('editor');
            }}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onSaveSnapshot={handleSaveSnapshot}
            onRestoreSnapshot={handleRestoreSnapshot}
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
            masterTutorial={masterTutorial}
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

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 rc-surface border-x-0 border-b-0 border-t grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'ai-studio', label: 'AI Studio', icon: Wand2 },
            { id: 'editor', label: 'Editor', icon: Layers },
            { id: 'chat', label: 'AI Chat', icon: MessageSquare },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateTo(tab.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-blue-500 font-semibold' : 'rc-text-muted'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowMobileDrawer((v) => !v)}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            showMobileDrawer || isStudioMenuScreen || screen === 'help'
              ? 'text-blue-500 font-semibold'
              : 'rc-text-muted'
          }`}
        >
          <Grid className="w-5 h-5" aria-hidden="true" />
          <span>Studios</span>
        </button>
      </nav>

      {/* Mobile "All Studios" Sheet */}
      {showMobileDrawer && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="All ReferenceCut AI Studios"
        >
          <div className="w-full rounded-t-3xl rc-surface p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold rc-text">All Studio Tools</h2>
              <button
                type="button"
                aria-label="Close Studios Menu"
                onClick={() => setShowMobileDrawer(false)}
                className="w-9 h-9 rounded-lg rc-btn-secondary flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                ...allStudioLinks,
                { id: 'help' as AppScreen, label: 'Tutorials', desc: '18-ch Masterclass + 24 Hindi', icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`p-3 rounded-xl border text-left space-y-1 ${
                      active ? 'bg-blue-600/15 border-blue-500' : 'rc-elevated'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-blue-500" />
                    <div className="text-xs font-semibold rc-text">{item.label}</div>
                    <div className="text-[11px] rc-text-muted line-clamp-1">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
