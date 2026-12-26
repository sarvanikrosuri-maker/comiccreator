/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  FolderKanban,
  LogOut,
  Menu,
  Mic,
  PenTool,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { ArtStyle, AuthUser, ComicProject, Genre, WorkspaceView } from './types/comic';
import { createSampleProject } from './lib/sampleProject';
import { deleteProject, exportProjectJson, loadAllProjects, saveProject } from './lib/storage';
import { generateComicProject, logoutUser } from './lib/api';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { StudioView } from './components/StudioView';
import { CharactersView } from './components/CharactersView';
import { PreviewView } from './components/PreviewView';
import { VoiceAssistantView } from './components/VoiceAssistantView';
import { NewComicModal } from './components/NewComicModal';

const SIDEBAR_ITEMS: { id: WorkspaceView; label: string; icon: typeof PenTool }[] = [
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'studio', label: 'Studio', icon: PenTool },
  { id: 'characters', label: 'Characters', icon: Users },
  { id: 'preview', label: 'Preview', icon: BookOpen },
  { id: 'voice', label: 'Voice Assistant', icon: Mic },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [projects, setProjects] = useState<ComicProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [view, setView] = useState<WorkspaceView>('projects');
  const [hydrated, setHydrated] = useState(false);

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [saveLabel, setSaveLabel] = useState<string>('Saved');
  const [toast, setToast] = useState<string | null>(null);

  const [past, setPast] = useState<ComicProject[]>([]);
  const [future, setFuture] = useState<ComicProject[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  // Load user-scoped saved projects after successful authentication
  useEffect(() => {
    if (!user) {
      setProjects([]);
      setActiveProjectId('');
      setHydrated(false);
      return;
    }

    let active = true;
    (async () => {
      const saved = await loadAllProjects(user.id);
      if (!active) return;
      if (saved.length > 0) {
        setProjects(saved);
        setActiveProjectId(saved[0].id);
      } else {
        const sample = createSampleProject();
        const seeded: ComicProject = {
          ...sample,
          id: `showcase_${user.id.slice(0, 8)}`,
          ownerId: user.id,
        };
        await saveProject(seeded);
        if (!active) return;
        setProjects([seeded]);
        setActiveProjectId(seeded.id);
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const scheduleAutosave = useCallback((projectToSave: ComicProject) => {
    setSaveLabel('Saving...');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await saveProject(projectToSave);
      setSaveLabel('Saved');
    }, 650);
  }, []);

  const updateActiveProject = useCallback(
    (updater: (prev: ComicProject) => ComicProject) => {
      setProjects((prevList) => {
        const current = prevList.find((p) => p.id === activeProjectId) ?? prevList[0];
        if (!current) return prevList;
        const next: ComicProject = {
          ...updater(current),
          ownerId: current.ownerId ?? user?.id,
          updatedAt: new Date().toISOString(),
        };
        setPast((h) => [...h.slice(-19), current]);
        setFuture([]);
        scheduleAutosave(next);
        return prevList.map((p) => (p.id === current.id ? next : p));
      });
    },
    [activeProjectId, scheduleAutosave, user]
  );

  const handleUndo = () => {
    if (past.length === 0 || !activeProject) return;
    const previous = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [activeProject, ...f.slice(0, 19)]);
    setProjects((list) => list.map((p) => (p.id === previous.id ? previous : p)));
    scheduleAutosave(previous);
  };

  const handleRedo = () => {
    if (future.length === 0 || !activeProject) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-19), activeProject]);
    setProjects((list) => list.map((p) => (p.id === next.id ? next : p)));
    scheduleAutosave(next);
  };

  const handleSaveNow = async () => {
    if (!activeProject) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setSaveLabel('Saving...');
    await saveProject(activeProject);
    setSaveLabel('Saved');
    showToast('Project saved locally.');
  };

  const handleGenerateComic = async (params: {
    prompt: string;
    genre: Genre;
    artStyle: ArtStyle;
    chapterCount: number;
    pagesPerChapter: number;
    authorName: string;
  }) => {
    setGenerating(true);
    setGenError(null);
    try {
      const created = await generateComicProject(params);
      const owned: ComicProject = {
        ...created,
        ownerId: user?.id,
      };
      await saveProject(owned);
      setProjects((prev) => [owned, ...prev]);
      setActiveProjectId(owned.id);
      setPast([]);
      setFuture([]);
      setNewModalOpen(false);
      setView('studio');
      setSidebarOpen(false);
      showToast(`Created "${owned.title}".`);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate comic.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenProject = (id: string) => {
    setActiveProjectId(id);
    setPast([]);
    setFuture([]);
    setView('studio');
    setSidebarOpen(false);
  };

  const handleDuplicateProject = async (id: string) => {
    const src = projects.find((p) => p.id === id);
    if (!src) return;
    const now = new Date().toISOString();
    const copy: ComicProject = {
      ...JSON.parse(JSON.stringify(src)),
      id: `comic_${Date.now().toString(36)}`,
      ownerId: user?.id,
      title: `${src.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(copy);
    setProjects((prev) => [copy, ...prev]);
    showToast(`Duplicated "${src.title}".`);
  };

  const handleDeleteProject = async (id: string) => {
    if (projects.length <= 1) return;
    await deleteProject(id);
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activeProjectId === id && next[0]) {
        setActiveProjectId(next[0].id);
      }
      return next;
    });
    showToast('Project deleted.');
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as ComicProject;
        if (!parsed.title || !Array.isArray(parsed.pages)) {
          throw new Error('Invalid comic backup file.');
        }
        const imported: ComicProject = {
          ...parsed,
          id: `comic_${Date.now().toString(36)}`,
          ownerId: user?.id,
          updatedAt: new Date().toISOString(),
        };
        await saveProject(imported);
        setProjects((prev) => [imported, ...prev]);
        setActiveProjectId(imported.id);
        setView('studio');
        showToast(`Imported "${imported.title}".`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not import file.');
      }
    };
    reader.readAsText(file);
  };

  const handleMovePage = (pageId: string, direction: -1 | 1) => {
    updateActiveProject((prev) => {
      const idx = prev.pages.findIndex((p) => p.id === pageId);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.pages.length) return prev;
      const reordered = [...prev.pages];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, moved);
      return {
        ...prev,
        pages: reordered.map((pg, i) => ({ ...pg, pageNumber: i + 1 })),
      };
    });
  };

  const handleAuthenticated = (authedUser: AuthUser) => {
    setUser(authedUser);
    setView('projects');
    setPast([]);
    setFuture([]);
    showToast(`Welcome, ${authedUser.name}.`);
  };

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
    setPast([]);
    setFuture([]);
    setSidebarOpen(false);
    setNewModalOpen(false);
  };

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="flex min-h-screen bg-[#F7F6F2] text-[#18181B]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-zinc-950/45 lg:hidden"
        />
      )}

      {/* Left-Side Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col border-r border-[#E4E2DC] bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E4E2DC] px-5">
          <button
            type="button"
            onClick={() => {
              setView('projects');
              setSidebarOpen(false);
            }}
            className="font-display text-xl font-extrabold tracking-tight text-zinc-900 whitespace-nowrap"
          >
            Inkframe
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center text-zinc-500 hover:text-zinc-900 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => {
              setGenError(null);
              setNewModalOpen(true);
              setSidebarOpen(false);
            }}
            className="flex h-10 w-full items-center justify-center gap-2 bg-[#D93829] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New Comic
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-1 px-3">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#FDF2F1] font-semibold text-[#B92B1E]'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Current Project Context */}
        {activeProject && (
          <div className="mx-4 mb-3 border-t border-[#E4E2DC] pt-3">
            <p className="text-[11px] font-medium text-zinc-500">Active comic</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-zinc-900">
              {activeProject.title}
            </p>
            <p className="truncate text-[11px] text-zinc-500">
              {activeProject.genre} · {activeProject.pages.length}{' '}
              {activeProject.pages.length === 1 ? 'page' : 'pages'}
            </p>
          </div>
        )}

        {/* Authenticated User Footer */}
        <div className="border-t border-[#E4E2DC] p-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-900">{user.name}</p>
            <p className="truncate text-xs text-zinc-500">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex h-9 w-full items-center justify-center gap-2 border border-[#D6D3CB] bg-[#FAFAF8] text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-900 hover:bg-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E4E2DC] bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation"
            className="flex h-9 w-9 items-center justify-center text-zinc-700 hover:bg-zinc-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-display text-lg font-extrabold tracking-tight text-zinc-900">
            Inkframe
          </span>
          <button
            type="button"
            onClick={() => {
              setGenError(null);
              setNewModalOpen(true);
            }}
            className="bg-[#D93829] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
          >
            New
          </button>
        </header>

        <div className="flex-1 min-w-0">
          {!hydrated ? (
            <div className="flex min-h-[60vh] items-center justify-center text-sm text-zinc-500">
              Loading your workspace...
            </div>
          ) : (
            <>
              {view === 'projects' && (
                <DashboardView
                  projects={projects}
                  activeProjectId={activeProjectId}
                  generating={generating}
                  genError={genError}
                  onQuickGenerate={handleGenerateComic}
                  onOpenProject={handleOpenProject}
                  onDuplicateProject={handleDuplicateProject}
                  onDeleteProject={handleDeleteProject}
                  onExportJson={exportProjectJson}
                  onImportJson={handleImportJson}
                />
              )}

              {view === 'studio' && activeProject && (
                <StudioView
                  key={activeProject.id}
                  project={activeProject}
                  saveLabel={saveLabel}
                  canUndo={past.length > 0}
                  canRedo={future.length > 0}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onUpdateProject={updateActiveProject}
                  onSaveNow={handleSaveNow}
                  onOpenPreview={() => setView('preview')}
                />
              )}

              {view === 'characters' && activeProject && (
                <CharactersView
                  key={activeProject.id}
                  project={activeProject}
                  onUpdateProject={updateActiveProject}
                />
              )}

              {view === 'preview' && activeProject && (
                <PreviewView
                  key={activeProject.id}
                  project={activeProject}
                  onMovePage={handleMovePage}
                />
              )}

              {view === 'voice' && activeProject && (
                <VoiceAssistantView
                  key={activeProject.id}
                  project={activeProject}
                  generatingComic={generating}
                  onCreateComicFromVoice={handleGenerateComic}
                  authorName={user.name}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* New Comic Generator Modal */}
      <NewComicModal
        open={newModalOpen}
        generating={generating}
        error={genError}
        onClose={() => !generating && setNewModalOpen(false)}
        onGenerate={handleGenerateComic}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
