import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ImagePlus,
  Loader2,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  AccessoryType,
  ArtStyle,
  BubbleStyle,
  CameraAngle,
  CharacterExpression,
  CharacterPose,
  ComicCover,
  ComicPage,
  ComicPanel,
  ComicProject,
  CoverTitleStyle,
  EnvironmentPreset,
  LightingMood,
  PageLayoutId,
  PaperTone,
  PropType,
  WeatherEffect,
} from '../types/comic';
import { ART_STYLES, PAGE_LAYOUTS, PAPER_TONE_STYLES } from '../lib/layouts';
import { ComicCoverCard } from './ComicCoverCard';
import { ComicPageCanvas } from './ComicPageCanvas';
import { VoiceScriptChat } from './VoiceScriptChat';
import { regenerateCoverDesign, regeneratePanelArt, rewritePanelDialogue } from '../lib/api';

interface StudioViewProps {
  project: ComicProject;
  saveLabel: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateProject: (updater: (prev: ComicProject) => ComicProject) => void;
  onSaveNow: () => void;
  onOpenPreview: () => void;
}

type InspectorTab = 'panel' | 'dialogue' | 'art' | 'page';

const ENVIRONMENTS: { id: EnvironmentPreset; label: string }[] = [
  { id: 'city-rooftop', label: 'City Rooftop' },
  { id: 'rainy-alley', label: 'Rainy Alley' },
  { id: 'clocktower', label: 'Clocktower' },
  { id: 'ancient-library', label: 'Ancient Library' },
  { id: 'forest-path', label: 'Forest Path' },
  { id: 'mountain-peak', label: 'Mountain Peak' },
  { id: 'space-station', label: 'Space Station' },
  { id: 'lab-interior', label: 'Lab Interior' },
  { id: 'coffee-shop', label: 'Coffee Shop' },
  { id: 'harbor-docks', label: 'Harbor Docks' },
  { id: 'school-courtyard', label: 'School Courtyard' },
  { id: 'desert-ruins', label: 'Desert Ruins' },
];

const LIGHTING: { id: LightingMood; label: string }[] = [
  { id: 'daylight', label: 'Daylight' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'neon-night', label: 'Neon Night' },
  { id: 'moonlit', label: 'Moonlit' },
  { id: 'stormy', label: 'Stormy' },
  { id: 'foggy-dawn', label: 'Foggy Dawn' },
  { id: 'warm-interior', label: 'Warm Interior' },
  { id: 'action-flash', label: 'Action Flash' },
];

const CAMERAS: { id: CameraAngle; label: string }[] = [
  { id: 'establishing-wide', label: 'Establishing Wide' },
  { id: 'medium-shot', label: 'Medium Shot' },
  { id: 'close-up', label: 'Close-Up' },
  { id: 'low-angle', label: 'Low Angle' },
  { id: 'high-angle', label: 'High Angle' },
  { id: 'dutch-tilt', label: 'Dutch Tilt' },
  { id: 'over-shoulder', label: 'Over Shoulder' },
];

const WEATHERS: WeatherEffect[] = ['none', 'rain', 'snow', 'embers', 'petals', 'dust'];
const PROPS: PropType[] = ['none', 'lantern', 'compass', 'book', 'sword', 'hologram', 'umbrella', 'key'];
const POSES: CharacterPose[] = [
  'standing',
  'running',
  'pointing',
  'thinking',
  'holding-item',
  'action-leap',
  'looking-up',
  'sitting',
];
const EXPRESSIONS: CharacterExpression[] = [
  'determined',
  'surprised',
  'smiling',
  'worried',
  'calm',
  'angry',
  'curious',
];
const COVER_STYLES: { id: CoverTitleStyle; label: string }[] = [
  { id: 'bold-stacked', label: 'Bold Stacked' },
  { id: 'editorial-serif', label: 'Editorial Italic' },
  { id: 'manga-band', label: 'Manga Band' },
  { id: 'classic-banner', label: 'Classic Banner' },
];

function LayoutGlyph({ layoutId }: { layoutId: PageLayoutId }) {
  const preset = PAGE_LAYOUTS.find((l) => l.id === layoutId)!;
  return (
    <div
      className="grid h-10 w-8 gap-[2px] border border-zinc-400 bg-zinc-200 p-[2px]"
      style={{
        gridTemplateColumns: preset.gridTemplateColumns,
        gridTemplateRows: preset.gridTemplateRows,
      }}
    >
      {preset.slots.map((slot, idx) => (
        <div
          key={idx}
          className="bg-white"
          style={{ gridColumn: slot.gridColumn, gridRow: slot.gridRow }}
        />
      ))}
    </div>
  );
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function StudioView({
  project,
  saveLabel,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUpdateProject,
  onSaveNow,
  onOpenPreview,
}: StudioViewProps) {
  const [selectedPageId, setSelectedPageId] = useState<string>(
    project.pages[0]?.id ?? 'cover'
  );
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(
    project.pages[0]?.panels[0]?.id ?? null
  );
  const [selectedBubbleId, setSelectedBubbleId] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>('panel');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialogueInstruction, setDialogueInstruction] = useState('');
  const [coverPrompt, setCoverPrompt] = useState(project.cover.artPrompt);

  const panelUploadRef = useRef<HTMLInputElement>(null);
  const coverUploadRef = useRef<HTMLInputElement>(null);

  const isCover = selectedPageId === 'cover';
  const currentPage: ComicPage | undefined = isCover
    ? undefined
    : project.pages.find((p) => p.id === selectedPageId) ?? project.pages[0];
  const currentPanel: ComicPanel | undefined = currentPage?.panels.find(
    (pnl) => pnl.id === selectedPanelId
  ) ?? currentPage?.panels[0];

  const updateCurrentPage = (updater: (page: ComicPage) => ComicPage) => {
    if (!currentPage) return;
    onUpdateProject((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => (p.id === currentPage.id ? updater(p) : p)),
    }));
  };

  const updateCurrentPanel = (updater: (panel: ComicPanel) => ComicPanel) => {
    if (!currentPage || !currentPanel) return;
    updateCurrentPage((pg) => ({
      ...pg,
      panels: pg.panels.map((pnl) => (pnl.id === currentPanel.id ? updater(pnl) : pnl)),
    }));
  };

  const updateCover = (patch: Partial<ComicCover>) => {
    onUpdateProject((prev) => ({
      ...prev,
      cover: { ...prev.cover, ...patch },
    }));
  };

  const handleAddChapter = () => {
    const newChapId = makeId('chap');
    const newPageId = makeId('pg');
    const newPanelId = makeId('pnl');
    const nextNum = project.chapters.length + 1;
    const nextPageNum = project.pages.length + 1;
    onUpdateProject((prev) => ({
      ...prev,
      chapters: [
        ...prev.chapters,
        { id: newChapId, number: nextNum, title: `Chapter ${nextNum}`, summary: '' },
      ],
      pages: [
        ...prev.pages,
        {
          id: newPageId,
          chapterId: newChapId,
          pageNumber: nextPageNum,
          sceneTitle: `Chapter ${nextNum} · Opening Scene`,
          layout: 'classic-2x2',
          gutter: 12,
          borderWidth: 2,
          paperTone: prev.pages[0]?.paperTone ?? 'white',
          showPageNumber: true,
          panels: [
            {
              id: newPanelId,
              title: 'Opening Beat',
              description: 'Establish the new setting and mood.',
              artPrompt: 'Wide atmospheric establishing shot introducing the next chapter.',
              narration: '',
              narrationPosition: 'top',
              sfx: '',
              sfxColor: '#D93829',
              sfxX: 76,
              sfxY: 72,
              bubbles: [],
              imageSource: 'procedural',
              imageFit: 'cover',
              sceneSpec: {
                environment: 'city-rooftop',
                lighting: 'sunset',
                cameraAngle: 'establishing-wide',
                skyTop: '#1E293B',
                skyBottom: '#D97757',
                accentGlow: '#F59E0B',
                weather: 'none',
                speedLines: false,
                halftoneIntensity: 0.28,
                prop: 'none',
                focalDetail: 'New chapter opening vista',
                characters: prev.characters[0]
                  ? [
                      {
                        characterId: prev.characters[0].id,
                        position: 'center',
                        pose: 'standing',
                        expression: 'determined',
                        facing: 'right',
                        scale: 1,
                      },
                    ]
                  : [],
              },
            },
          ],
        },
      ],
    }));
    setSelectedPageId(newPageId);
    setSelectedPanelId(newPanelId);
  };

  const handleAddPage = (chapterId: string) => {
    const newPageId = makeId('pg');
    const newPanelId = makeId('pnl');
    const nextNum = project.pages.length + 1;
    onUpdateProject((prev) => ({
      ...prev,
      pages: [
        ...prev.pages,
        {
          id: newPageId,
          chapterId,
          pageNumber: nextNum,
          sceneTitle: `Scene ${nextNum}`,
          layout: 'classic-2x2',
          gutter: 12,
          borderWidth: 2,
          paperTone: prev.pages[0]?.paperTone ?? 'white',
          showPageNumber: true,
          panels: [
            {
              id: newPanelId,
              title: 'New Panel',
              description: 'Describe the action taking place in this frame.',
              artPrompt: 'Expressive comic frame continuing the scene.',
              narration: '',
              narrationPosition: 'top',
              sfx: '',
              sfxColor: '#D93829',
              sfxX: 76,
              sfxY: 72,
              bubbles: [],
              imageSource: 'procedural',
              imageFit: 'cover',
              sceneSpec: {
                environment: 'rainy-alley',
                lighting: 'moonlit',
                cameraAngle: 'medium-shot',
                skyTop: '#0F172A',
                skyBottom: '#334155',
                accentGlow: '#F59E0B',
                weather: 'none',
                speedLines: false,
                halftoneIntensity: 0.25,
                prop: 'none',
                focalDetail: 'Scene continuation',
                characters: prev.characters[0]
                  ? [
                      {
                        characterId: prev.characters[0].id,
                        position: 'center',
                        pose: 'standing',
                        expression: 'curious',
                        facing: 'right',
                        scale: 1,
                      },
                    ]
                  : [],
              },
            },
          ],
        },
      ],
    }));
    setSelectedPageId(newPageId);
    setSelectedPanelId(newPanelId);
  };

  const handleAddPanel = () => {
    if (!currentPage) return;
    const newId = makeId('pnl');
    const newPanel: ComicPanel = {
      id: newId,
      title: `Panel ${currentPage.panels.length + 1}`,
      description: 'New story moment.',
      artPrompt: 'Dynamic comic panel continuing the action.',
      narration: '',
      narrationPosition: 'top',
      sfx: '',
      sfxColor: '#D93829',
      sfxX: 76,
      sfxY: 72,
      bubbles: [],
      imageSource: 'procedural',
      imageFit: 'cover',
      sceneSpec: {
        environment: currentPage.panels[0]?.sceneSpec.environment ?? 'city-rooftop',
        lighting: currentPage.panels[0]?.sceneSpec.lighting ?? 'sunset',
        cameraAngle: 'medium-shot',
        skyTop: currentPage.panels[0]?.sceneSpec.skyTop ?? '#1E293B',
        skyBottom: currentPage.panels[0]?.sceneSpec.skyBottom ?? '#D97757',
        accentGlow: '#F59E0B',
        weather: 'none',
        speedLines: false,
        halftoneIntensity: 0.25,
        prop: 'none',
        focalDetail: 'Next beat',
        characters: project.characters[0]
          ? [
              {
                characterId: project.characters[0].id,
                position: 'center',
                pose: 'standing',
                expression: 'determined',
                facing: 'right',
                scale: 1,
              },
            ]
          : [],
      },
    };
    updateCurrentPage((pg) => ({ ...pg, panels: [...pg.panels, newPanel] }));
    setSelectedPanelId(newId);
  };

  const handleMovePanel = (panelId: string, dir: -1 | 1) => {
    if (!currentPage) return;
    const idx = currentPage.panels.findIndex((p) => p.id === panelId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= currentPage.panels.length) return;
    updateCurrentPage((pg) => {
      const next = [...pg.panels];
      const [moved] = next.splice(idx, 1);
      next.splice(nextIdx, 0, moved);
      return { ...pg, panels: next };
    });
  };

  const handleDeletePanel = (panelId: string) => {
    if (!currentPage || currentPage.panels.length <= 1) return;
    updateCurrentPage((pg) => ({
      ...pg,
      panels: pg.panels.filter((p) => p.id !== panelId),
    }));
    const remaining = currentPage.panels.filter((p) => p.id !== panelId);
    setSelectedPanelId(remaining[0]?.id ?? null);
  };

  const handleRegeneratePanelArt = async () => {
    if (!currentPanel) return;
    setBusyAction('panel-art');
    setActionError(null);
    try {
      const result = await regeneratePanelArt({
        panel: currentPanel,
        characters: project.characters,
        artStyle: project.artStyle,
        genre: project.genre,
        userPrompt: currentPanel.artPrompt,
      });
      updateCurrentPanel((pnl) => ({
        ...pnl,
        artPrompt: result.artPrompt,
        sfx: result.sfx,
        sfxColor: result.sfxColor,
        sceneSpec: result.sceneSpec,
        imageUrl: undefined,
        imageSource: 'procedural',
      }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not regenerate artwork.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRewriteDialogue = async () => {
    if (!currentPanel) return;
    setBusyAction('dialogue');
    setActionError(null);
    try {
      const result = await rewritePanelDialogue({
        panel: currentPanel,
        characters: project.characters,
        genre: project.genre,
        instruction: dialogueInstruction.trim() || 'Make it sharper and more dramatic.',
      });
      updateCurrentPanel((pnl) => ({
        ...pnl,
        narration: result.narration,
        sfx: result.sfx || pnl.sfx,
        bubbles: result.bubbles,
      }));
      setDialogueInstruction('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not rewrite dialogue.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateCover = async () => {
    setBusyAction('cover');
    setActionError(null);
    try {
      const result = await regenerateCoverDesign({
        projectTitle: project.cover.title || project.title,
        logline: project.logline,
        genre: project.genre,
        artStyle: project.artStyle,
        characters: project.characters,
        customPrompt: coverPrompt,
      });
      updateCover({
        tagline: result.tagline || project.cover.tagline,
        accentColor: result.accentColor,
        artPrompt: result.artPrompt,
        sceneSpec: result.sceneSpec,
        imageUrl: undefined,
        imageSource: 'procedural',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not regenerate cover.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImageUpload = (file: File, target: 'panel' | 'cover') => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      if (target === 'cover') {
        updateCover({ imageUrl: dataUrl, imageSource: 'uploaded' });
      } else {
        updateCurrentPanel((pnl) => ({ ...pnl, imageUrl: dataUrl, imageSource: 'uploaded' }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleCharacterInPanel = (characterId: string) => {
    if (!currentPanel) return;
    const exists = currentPanel.sceneSpec.characters.some((c) => c.characterId === characterId);
    updateCurrentPanel((pnl) => {
      if (exists) {
        return {
          ...pnl,
          sceneSpec: {
            ...pnl.sceneSpec,
            characters: pnl.sceneSpec.characters.filter((c) => c.characterId !== characterId),
          },
        };
      }
      const nextPos = pnl.sceneSpec.characters.length === 0 ? 'center' : pnl.sceneSpec.characters.length === 1 ? 'right' : 'left';
      return {
        ...pnl,
        sceneSpec: {
          ...pnl.sceneSpec,
          characters: [
            ...pnl.sceneSpec.characters,
            {
              characterId,
              position: nextPos,
              pose: 'standing',
              expression: 'determined',
              facing: nextPos === 'right' ? 'left' : 'right',
              scale: 1,
            },
          ],
        },
      };
    });
  };

  const handleAddBubble = () => {
    if (!currentPanel) return;
    const defaultChar = project.characters[0];
    const id = makeId('bub');
    updateCurrentPanel((pnl) => ({
      ...pnl,
      bubbles: [
        ...pnl.bubbles,
        {
          id,
          characterId: defaultChar?.id,
          speakerName: defaultChar?.name ?? 'Speaker',
          text: 'New line of dialogue...',
          style: 'speech',
          x: 50,
          y: 26,
          tailDirection: 'bottom-left',
          widthPct: 44,
        },
      ],
    }));
    setSelectedBubbleId(id);
  };

  const moveBubble = (panelId: string, bubbleId: string, x: number, y: number) => {
    if (!currentPage) return;
    updateCurrentPage((pg) => ({
      ...pg,
      panels: pg.panels.map((pnl) =>
        pnl.id !== panelId
          ? pnl
          : {
              ...pnl,
              bubbles: pnl.bubbles.map((b) => (b.id === bubbleId ? { ...b, x, y } : b)),
            }
      ),
    }));
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen flex-col bg-[#F7F6F2]">
      {/* Compact Studio Toolbar */}
      <div className="border-b border-[#E4E2DC] bg-white px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <input
              type="text"
              value={project.title}
              aria-label="Comic title"
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  title: e.target.value,
                  cover: { ...prev.cover, title: e.target.value },
                }))
              }
              className="w-44 sm:w-64 truncate border border-transparent bg-transparent px-1.5 py-1 font-display text-base font-bold text-zinc-900 hover:border-[#E4E2DC] focus:border-[#D93829] focus:bg-[#FAFAF8] focus:outline-none"
            />
            <span className="hidden text-xs text-zinc-500 sm:inline whitespace-nowrap">
              {project.genre} · {saveLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Art style segmented switch */}
            <div className="flex items-center border border-[#D6D3CB] bg-[#F7F6F2] p-0.5">
              {ART_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() =>
                    onUpdateProject((prev) => ({ ...prev, artStyle: style.id as ArtStyle }))
                  }
                  className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    project.artStyle === style.id
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {style.label}
                </button>
              ))}
            </div>

            <div className="flex items-center border-l border-[#E4E2DC] pl-2">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo"
                aria-label="Undo"
                className="flex h-8 w-8 items-center justify-center text-zinc-600 hover:bg-zinc-100 disabled:opacity-35"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo"
                aria-label="Redo"
                className="flex h-8 w-8 items-center justify-center text-zinc-600 hover:bg-zinc-100 disabled:opacity-35"
              >
                <Redo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onSaveNow}
                title="Save project"
                className="ml-1 inline-flex h-8 items-center gap-1.5 border border-[#D6D3CB] bg-white px-2.5 text-xs font-semibold text-zinc-800 hover:border-zinc-900 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenPreview}
              className="inline-flex h-8 items-center gap-1.5 bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-700 whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Preview &amp; Export
            </button>
          </div>
        </div>
      </div>

      {/* 3-Pane Studio Workspace */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 lg:grid-cols-[248px_minmax(0,1fr)_328px]">
        {/* Left Outline Rail */}
        <aside className="border-b border-[#E4E2DC] bg-white p-4 lg:border-b-0 lg:border-r overflow-y-auto max-h-[300px] lg:max-h-[calc(100vh-118px)]">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-500">Book Outline</h2>
            <button
              type="button"
              onClick={handleAddChapter}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#D93829] hover:underline whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Chapter
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedPageId('cover');
              setSelectedPanelId(null);
            }}
            className={`mb-4 flex w-full items-center justify-between border px-3 py-2 text-left text-sm font-semibold transition-colors ${
              isCover
                ? 'border-[#D93829] bg-[#FDF2F1] text-zinc-900'
                : 'border-[#E4E2DC] bg-[#FAFAF8] text-zinc-700 hover:border-zinc-400'
            }`}
          >
            <span>Front Cover</span>
            <span className="font-mono text-[11px] text-zinc-500">{project.cover.issueNumber}</span>
          </button>

          <div className="space-y-4">
            {project.chapters.map((chapter) => {
              const chapPages = project.pages.filter((pg) => pg.chapterId === chapter.id);
              return (
                <div key={chapter.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-zinc-900">
                      Ch. {chapter.number}: {chapter.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddPage(chapter.id)}
                      title="Add page"
                      className="text-zinc-400 hover:text-[#D93829]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {chapPages.map((pg) => {
                      const active = !isCover && currentPage?.id === pg.id;
                      return (
                        <div key={pg.id} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPageId(pg.id);
                              setSelectedPanelId(pg.panels[0]?.id ?? null);
                              setSelectedBubbleId(null);
                            }}
                            className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                              active
                                ? 'bg-zinc-900 text-white'
                                : 'text-zinc-700 hover:bg-zinc-100'
                            }`}
                          >
                            <span className="truncate">Page {pg.pageNumber} · {pg.sceneTitle}</span>
                            <span className="font-mono text-[10px] opacity-70 tabular-nums">
                              {pg.panels.length}p
                            </span>
                          </button>

                          {active && (
                            <div className="ml-2 space-y-0.5 border-l border-[#E4E2DC] pl-2 pt-0.5">
                              {pg.panels.map((pnl, idx) => (
                                <div
                                  key={pnl.id}
                                  className={`flex items-center justify-between gap-1 px-1.5 py-1 text-xs ${
                                    currentPanel?.id === pnl.id
                                      ? 'bg-[#FDF2F1] font-semibold text-[#B92B1E]'
                                      : 'text-zinc-600 hover:bg-zinc-100'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPanelId(pnl.id)}
                                    className="min-w-0 flex-1 truncate text-left"
                                  >
                                    {idx + 1}. {pnl.title}
                                  </button>
                                  <div className="flex shrink-0 items-center">
                                    <button
                                      type="button"
                                      onClick={() => handleMovePanel(pnl.id, -1)}
                                      disabled={idx === 0}
                                      aria-label="Move panel up"
                                      className="p-0.5 text-zinc-400 hover:text-zinc-900 disabled:opacity-25"
                                    >
                                      <ArrowUp className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMovePanel(pnl.id, 1)}
                                      disabled={idx === pg.panels.length - 1}
                                      aria-label="Move panel down"
                                      className="p-0.5 text-zinc-400 hover:text-zinc-900 disabled:opacity-25"
                                    >
                                      <ArrowDown className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={handleAddPanel}
                                className="mt-1 flex w-full items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-zinc-500 hover:text-[#D93829]"
                              >
                                <Plus className="h-3 w-3" />
                                Add Panel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Live Comic Board */}
        <main className="flex flex-col items-center justify-start px-4 py-6 sm:px-8 sm:py-8 overflow-y-auto">
          <div className="w-full max-w-[560px]">
            {isCover ? (
              <div>
                <ComicCoverCard
                  cover={project.cover}
                  characters={project.characters}
                  artStyle={project.artStyle}
                  genre={project.genre}
                  projectId={project.id}
                />
                <p className="mt-3 text-center text-xs text-zinc-500">
                  Cover preview · Edit title, style, or regenerate artwork in the right inspector
                </p>
              </div>
            ) : currentPage ? (
              <div>
                <ComicPageCanvas
                  page={currentPage}
                  projectTitle={project.title}
                  characters={project.characters}
                  artStyle={project.artStyle}
                  selectedPanelId={currentPanel?.id}
                  selectedBubbleId={selectedBubbleId}
                  onSelectPanel={(id) => {
                    setSelectedPanelId(id);
                    setSelectedBubbleId(null);
                  }}
                  onSelectBubble={(pnlId, bubId) => {
                    setSelectedPanelId(pnlId);
                    setSelectedBubbleId(bubId);
                    setTab('dialogue');
                  }}
                  onMoveBubble={moveBubble}
                />
                <p className="mt-3 text-center text-xs text-zinc-500">
                  Click any panel to edit · Drag speech bubbles to reposition them directly on the page
                </p>
              </div>
            ) : null}
          </div>
        </main>

        {/* Right Contextual Inspector */}
        <aside className="border-t border-[#E4E2DC] bg-white lg:border-t-0 lg:border-l overflow-y-auto lg:max-h-[calc(100vh-118px)]">
          {isCover ? (
            <div className="p-5 space-y-5">
              <div>
                <h3 className="font-display text-base font-bold text-zinc-900">Cover Designer</h3>
                <p className="text-xs text-zinc-500">Customize typography, credits, and artwork.</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700">Cover title</label>
                  <input
                    type="text"
                    value={project.cover.title}
                    onChange={(e) => updateCover({ title: e.target.value })}
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2 text-sm text-zinc-900 focus:border-[#D93829] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">Subtitle</label>
                    <input
                      type="text"
                      value={project.cover.subtitle}
                      onChange={(e) => updateCover({ subtitle: e.target.value })}
                      className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">Issue</label>
                    <input
                      type="text"
                      value={project.cover.issueNumber}
                      onChange={(e) => updateCover({ issueNumber: e.target.value })}
                      className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm font-mono text-zinc-900 focus:border-[#D93829] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700">Tagline</label>
                  <textarea
                    rows={2}
                    value={project.cover.tagline}
                    onChange={(e) => updateCover({ tagline: e.target.value })}
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">Author</label>
                    <input
                      type="text"
                      value={project.cover.author}
                      onChange={(e) => updateCover({ author: e.target.value })}
                      className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700">Accent color</label>
                    <input
                      type="color"
                      value={project.cover.accentColor}
                      onChange={(e) => updateCover({ accentColor: e.target.value })}
                      className="mt-1 h-[34px] w-full cursor-pointer border border-[#D6D3CB] bg-white p-0.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700">Title style</label>
                  <select
                    value={project.cover.titleStyle}
                    onChange={(e) => updateCover({ titleStyle: e.target.value as CoverTitleStyle })}
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  >
                    {COVER_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t border-[#E4E2DC] pt-4 space-y-3">
                <label className="block text-xs font-semibold text-zinc-700">
                  Cover art direction
                </label>
                <textarea
                  rows={3}
                  value={coverPrompt}
                  onChange={(e) => setCoverPrompt(e.target.value)}
                  className="w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2 text-xs leading-relaxed text-zinc-900 focus:border-[#D93829] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleRegenerateCover}
                  disabled={busyAction === 'cover'}
                  className="flex w-full items-center justify-center gap-2 bg-[#D93829] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B92B1E] disabled:opacity-50"
                >
                  {busyAction === 'cover' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {busyAction === 'cover' ? 'Redesigning...' : 'Regenerate Cover'}
                </button>

                <input
                  ref={coverUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload(f, 'cover');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => coverUploadRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 border border-[#D6D3CB] bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-zinc-900"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Upload Cover Image
                </button>
              </div>

              {actionError && <p className="text-xs font-medium text-red-700">{actionError}</p>}
            </div>
          ) : currentPage && currentPanel ? (
            <div className="flex flex-col">
              {/* Inspector Tabs */}
              <div className="grid grid-cols-4 border-b border-[#E4E2DC]">
                {(['panel', 'dialogue', 'art', 'page'] as InspectorTab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`py-3 text-xs font-semibold capitalize transition-colors ${
                      tab === t
                        ? 'border-b-2 border-[#D93829] text-zinc-900'
                        : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="space-y-4 p-5">
                {tab === 'panel' && (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-zinc-900">Panel Details</h3>
                      {currentPage.panels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeletePanel(currentPanel.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">Title</label>
                      <input
                        type="text"
                        value={currentPanel.title}
                        onChange={(e) =>
                          updateCurrentPanel((p) => ({ ...p, title: e.target.value }))
                        }
                        className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Action description
                      </label>
                      <textarea
                        rows={2}
                        value={currentPanel.description}
                        onChange={(e) =>
                          updateCurrentPanel((p) => ({ ...p, description: e.target.value }))
                        }
                        className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs leading-relaxed text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Camera</label>
                        <select
                          value={currentPanel.sceneSpec.cameraAngle}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: {
                                ...p.sceneSpec,
                                cameraAngle: e.target.value as CameraAngle,
                              },
                            }))
                          }
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        >
                          {CAMERAS.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Lighting</label>
                        <select
                          value={currentPanel.sceneSpec.lighting}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: {
                                ...p.sceneSpec,
                                lighting: e.target.value as LightingMood,
                              },
                            }))
                          }
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        >
                          {LIGHTING.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Setting</label>
                        <select
                          value={currentPanel.sceneSpec.environment}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: {
                                ...p.sceneSpec,
                                environment: e.target.value as EnvironmentPreset,
                              },
                            }))
                          }
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        >
                          {ENVIRONMENTS.map((env) => (
                            <option key={env.id} value={env.id}>
                              {env.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Weather</label>
                        <select
                          value={currentPanel.sceneSpec.weather}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: {
                                ...p.sceneSpec,
                                weather: e.target.value as WeatherEffect,
                              },
                            }))
                          }
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2 py-1.5 text-xs capitalize text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        >
                          {WEATHERS.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Prop</label>
                        <select
                          value={currentPanel.sceneSpec.prop}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: { ...p.sceneSpec, prop: e.target.value as PropType },
                            }))
                          }
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2 py-1.5 text-xs capitalize text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        >
                          {PROPS.map((pr) => (
                            <option key={pr} value={pr}>
                              {pr}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="mt-5 flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                        <input
                          type="checkbox"
                          checked={currentPanel.sceneSpec.speedLines}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: { ...p.sceneSpec, speedLines: e.target.checked },
                            }))
                          }
                          className="accent-[#D93829]"
                        />
                        Speed lines
                      </label>
                    </div>

                    {/* Characters in panel */}
                    <div className="border-t border-[#E4E2DC] pt-4">
                      <span className="block text-xs font-semibold text-zinc-700 mb-2">
                        Characters in scene
                      </span>
                      <div className="space-y-2.5">
                        {project.characters.map((ch) => {
                          const placement = currentPanel.sceneSpec.characters.find(
                            (c) => c.characterId === ch.id
                          );
                          return (
                            <div
                              key={ch.id}
                              className="border border-[#E4E2DC] bg-[#FAFAF8] p-2.5"
                            >
                              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-zinc-900">
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(placement)}
                                    onChange={() => handleToggleCharacterInPanel(ch.id)}
                                    className="accent-[#D93829]"
                                  />
                                  {ch.name}
                                </span>
                                <span
                                  className="h-3 w-3 border border-zinc-400"
                                  style={{ backgroundColor: ch.visualDNA.outfitPrimary }}
                                />
                              </label>
                              {placement && (
                                <div className="mt-2 grid grid-cols-2 gap-1.5">
                                  <select
                                    value={placement.pose}
                                    onChange={(e) =>
                                      updateCurrentPanel((p) => ({
                                        ...p,
                                        sceneSpec: {
                                          ...p.sceneSpec,
                                          characters: p.sceneSpec.characters.map((c) =>
                                            c.characterId === ch.id
                                              ? { ...c, pose: e.target.value as CharacterPose }
                                              : c
                                          ),
                                        },
                                      }))
                                    }
                                    className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px] capitalize"
                                  >
                                    {POSES.map((po) => (
                                      <option key={po} value={po}>
                                        {po}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={placement.expression}
                                    onChange={(e) =>
                                      updateCurrentPanel((p) => ({
                                        ...p,
                                        sceneSpec: {
                                          ...p.sceneSpec,
                                          characters: p.sceneSpec.characters.map((c) =>
                                            c.characterId === ch.id
                                              ? {
                                                  ...c,
                                                  expression: e.target.value as CharacterExpression,
                                                }
                                              : c
                                          ),
                                        },
                                      }))
                                    }
                                    className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px] capitalize"
                                  >
                                    {EXPRESSIONS.map((ex) => (
                                      <option key={ex} value={ex}>
                                        {ex}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={placement.position}
                                    onChange={(e) =>
                                      updateCurrentPanel((p) => ({
                                        ...p,
                                        sceneSpec: {
                                          ...p.sceneSpec,
                                          characters: p.sceneSpec.characters.map((c) =>
                                            c.characterId === ch.id
                                              ? {
                                                  ...c,
                                                  position: e.target.value as
                                                    | 'left'
                                                    | 'center'
                                                    | 'right',
                                                }
                                              : c
                                          ),
                                        },
                                      }))
                                    }
                                    className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px] capitalize"
                                  >
                                    <option value="left">Left</option>
                                    <option value="center">Center</option>
                                    <option value="right">Right</option>
                                  </select>
                                  <select
                                    value={placement.facing}
                                    onChange={(e) =>
                                      updateCurrentPanel((p) => ({
                                        ...p,
                                        sceneSpec: {
                                          ...p.sceneSpec,
                                          characters: p.sceneSpec.characters.map((c) =>
                                            c.characterId === ch.id
                                              ? {
                                                  ...c,
                                                  facing: e.target.value as 'left' | 'right',
                                                }
                                              : c
                                          ),
                                        },
                                      }))
                                    }
                                    className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px]"
                                  >
                                    <option value="right">Face Right</option>
                                    <option value="left">Face Left</option>
                                  </select>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {tab === 'dialogue' && (
                  <>
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-zinc-700">
                          Narration caption
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              narrationPosition:
                                p.narrationPosition === 'top' ? 'bottom' : 'top',
                            }))
                          }
                          className="text-[11px] font-medium text-[#D93829] hover:underline"
                        >
                          Move to {currentPanel.narrationPosition === 'top' ? 'bottom' : 'top'}
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={currentPanel.narration}
                        onChange={(e) =>
                          updateCurrentPanel((p) => ({ ...p, narration: e.target.value }))
                        }
                        placeholder="Optional narrator box..."
                        className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-[1fr_44px] gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">
                          Sound effect (SFX)
                        </label>
                        <input
                          type="text"
                          value={currentPanel.sfx}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({ ...p, sfx: e.target.value }))
                          }
                          placeholder="WHOOSH!"
                          className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs font-display font-bold uppercase text-zinc-900 focus:border-[#D93829] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700">Color</label>
                        <input
                          type="color"
                          value={currentPanel.sfxColor}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({ ...p, sfxColor: e.target.value }))
                          }
                          className="mt-1 h-[32px] w-full cursor-pointer border border-[#D6D3CB] p-0.5"
                        />
                      </div>
                    </div>

                    <div className="border-t border-[#E4E2DC] pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-700">Speech bubbles</span>
                        <button
                          type="button"
                          onClick={handleAddBubble}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D93829] hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Bubble
                        </button>
                      </div>

                      <div className="space-y-3">
                        {currentPanel.bubbles.map((b, bi) => (
                          <div
                            key={b.id}
                            className={`border p-2.5 space-y-2 ${
                              selectedBubbleId === b.id
                                ? 'border-[#D93829] bg-[#FDF2F1]/50'
                                : 'border-[#E4E2DC] bg-[#FAFAF8]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[10px] font-semibold text-zinc-500">
                                Bubble {bi + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCurrentPanel((p) => ({
                                    ...p,
                                    bubbles: p.bubbles.filter((x) => x.id !== b.id),
                                  }))
                                }
                                className="text-zinc-400 hover:text-red-600"
                                aria-label="Remove speech bubble"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={b.text}
                              onChange={(e) =>
                                updateCurrentPanel((p) => ({
                                  ...p,
                                  bubbles: p.bubbles.map((x) =>
                                    x.id === b.id ? { ...x, text: e.target.value } : x
                                  ),
                                }))
                              }
                              className="w-full border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                            />
                            <div className="grid grid-cols-2 gap-1.5">
                              <select
                                value={b.style}
                                onChange={(e) =>
                                  updateCurrentPanel((p) => ({
                                    ...p,
                                    bubbles: p.bubbles.map((x) =>
                                      x.id === b.id
                                        ? { ...x, style: e.target.value as BubbleStyle }
                                        : x
                                    ),
                                  }))
                                }
                                className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px] capitalize"
                              >
                                <option value="speech">Speech</option>
                                <option value="thought">Thought</option>
                                <option value="shout">Shout</option>
                                <option value="whisper">Whisper</option>
                              </select>
                              <select
                                value={b.tailDirection}
                                onChange={(e) =>
                                  updateCurrentPanel((p) => ({
                                    ...p,
                                    bubbles: p.bubbles.map((x) =>
                                      x.id === b.id
                                        ? {
                                            ...x,
                                            tailDirection: e.target.value as typeof b.tailDirection,
                                          }
                                        : x
                                    ),
                                  }))
                                }
                                className="border border-[#D6D3CB] bg-white px-1.5 py-1 text-[11px]"
                              >
                                <option value="bottom-left">Tail Bottom-L</option>
                                <option value="bottom-right">Tail Bottom-R</option>
                                <option value="top-left">Tail Top-L</option>
                                <option value="top-right">Tail Top-R</option>
                                <option value="none">No Tail</option>
                              </select>
                            </div>
                          </div>
                        ))}
                        {currentPanel.bubbles.length === 0 && (
                          <p className="text-xs text-zinc-500">
                            No bubbles in this panel yet. Click &ldquo;Add Bubble&rdquo; to add dialogue.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-[#E4E2DC] pt-3 space-y-2">
                      <label className="block text-xs font-semibold text-zinc-700">
                        Rewrite dialogue with AI
                      </label>
                      <input
                        type="text"
                        value={dialogueInstruction}
                        onChange={(e) => setDialogueInstruction(e.target.value)}
                        placeholder="e.g., Make it funnier or more suspenseful"
                        className="w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleRewriteDialogue}
                        disabled={busyAction === 'dialogue'}
                        className="flex w-full items-center justify-center gap-2 bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
                      >
                        {busyAction === 'dialogue' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {busyAction === 'dialogue' ? 'Rewriting...' : 'Rewrite Dialogue'}
                      </button>
                    </div>

                    <VoiceScriptChat
                      projectTitle={project.title}
                      pageTitle={currentPage.sceneTitle}
                      genre={project.genre}
                      panel={currentPanel}
                      characters={project.characters}
                      onApplyScript={(patch) =>
                        updateCurrentPanel((p) => ({
                          ...p,
                          narration: patch.narration,
                          sfx: patch.sfx,
                          bubbles: patch.bubbles.length > 0 ? patch.bubbles : p.bubbles,
                        }))
                      }
                    />
                  </>
                )}

                {tab === 'art' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Visual art prompt
                      </label>
                      <textarea
                        rows={4}
                        value={currentPanel.artPrompt}
                        onChange={(e) =>
                          updateCurrentPanel((p) => ({ ...p, artPrompt: e.target.value }))
                        }
                        className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2 text-xs leading-relaxed text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleRegeneratePanelArt}
                      disabled={busyAction === 'panel-art'}
                      className="flex w-full items-center justify-center gap-2 bg-[#D93829] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B92B1E] disabled:opacity-50"
                    >
                      {busyAction === 'panel-art' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {busyAction === 'panel-art'
                        ? 'Regenerating composition...'
                        : 'Regenerate Panel Art'}
                    </button>

                    <div className="border-t border-[#E4E2DC] pt-4 space-y-2.5">
                      <input
                        ref={panelUploadRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImageUpload(f, 'panel');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => panelUploadRef.current?.click()}
                        className="flex w-full items-center justify-center gap-2 border border-[#D6D3CB] bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:border-zinc-900"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        Upload Custom Artwork
                      </button>

                      {currentPanel.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              imageUrl: undefined,
                              imageSource: 'procedural',
                            }))
                          }
                          className="flex w-full items-center justify-center gap-2 text-xs font-medium text-zinc-600 hover:text-[#D93829]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Use Consistent Character Vector Art
                        </button>
                      )}
                    </div>

                    <div className="border-t border-[#E4E2DC] pt-4 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600">
                            Sky Top
                          </label>
                          <input
                            type="color"
                            value={currentPanel.sceneSpec.skyTop}
                            onChange={(e) =>
                              updateCurrentPanel((p) => ({
                                ...p,
                                imageUrl: undefined,
                                sceneSpec: { ...p.sceneSpec, skyTop: e.target.value },
                              }))
                            }
                            className="mt-1 h-8 w-full cursor-pointer border border-[#D6D3CB] p-0.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600">
                            Horizon
                          </label>
                          <input
                            type="color"
                            value={currentPanel.sceneSpec.skyBottom}
                            onChange={(e) =>
                              updateCurrentPanel((p) => ({
                                ...p,
                                imageUrl: undefined,
                                sceneSpec: { ...p.sceneSpec, skyBottom: e.target.value },
                              }))
                            }
                            className="mt-1 h-8 w-full cursor-pointer border border-[#D6D3CB] p-0.5"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-zinc-600">
                            Key Light
                          </label>
                          <input
                            type="color"
                            value={currentPanel.sceneSpec.accentGlow}
                            onChange={(e) =>
                              updateCurrentPanel((p) => ({
                                ...p,
                                imageUrl: undefined,
                                sceneSpec: { ...p.sceneSpec, accentGlow: e.target.value },
                              }))
                            }
                            className="mt-1 h-8 w-full cursor-pointer border border-[#D6D3CB] p-0.5"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="flex justify-between text-xs font-semibold text-zinc-700">
                          <span>Halftone grain</span>
                          <span className="font-mono tabular-nums">
                            {Math.round(currentPanel.sceneSpec.halftoneIntensity * 100)}%
                          </span>
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={currentPanel.sceneSpec.halftoneIntensity}
                          onChange={(e) =>
                            updateCurrentPanel((p) => ({
                              ...p,
                              sceneSpec: {
                                ...p.sceneSpec,
                                halftoneIntensity: Number(e.target.value),
                              },
                            }))
                          }
                          className="mt-1 w-full accent-[#D93829]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {tab === 'page' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-zinc-700">
                        Scene heading
                      </label>
                      <input
                        type="text"
                        value={currentPage.sceneTitle}
                        onChange={(e) =>
                          updateCurrentPage((pg) => ({ ...pg, sceneTitle: e.target.value }))
                        }
                        className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-zinc-700 mb-2">
                        Page layout
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {PAGE_LAYOUTS.map((layout) => {
                          const active = currentPage.layout === layout.id;
                          return (
                            <button
                              key={layout.id}
                              type="button"
                              onClick={() =>
                                updateCurrentPage((pg) => ({ ...pg, layout: layout.id }))
                              }
                              className={`flex items-center gap-2.5 border p-2 text-left transition-colors ${
                                active
                                  ? 'border-[#D93829] bg-[#FDF2F1]'
                                  : 'border-[#E4E2DC] bg-white hover:border-zinc-400'
                              }`}
                            >
                              <LayoutGlyph layoutId={layout.id} />
                              <span className="text-[11px] font-semibold leading-tight text-zinc-900">
                                {layout.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-zinc-700 mb-2">
                        Paper tone
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(PAPER_TONE_STYLES) as PaperTone[]).map((toneKey) => {
                          const tone = PAPER_TONE_STYLES[toneKey];
                          const active = currentPage.paperTone === toneKey;
                          return (
                            <button
                              key={toneKey}
                              type="button"
                              onClick={() =>
                                updateCurrentPage((pg) => ({ ...pg, paperTone: toneKey }))
                              }
                              className={`flex items-center gap-2 border px-2.5 py-2 text-xs font-medium ${
                                active
                                  ? 'border-[#D93829] bg-[#FDF2F1] text-zinc-900'
                                  : 'border-[#E4E2DC] bg-white text-zinc-700 hover:border-zinc-400'
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 shrink-0 border border-zinc-400"
                                style={{ backgroundColor: tone.bg }}
                              />
                              <span className="truncate">{tone.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="flex justify-between text-xs font-semibold text-zinc-700">
                        <span>Panel gutter</span>
                        <span className="font-mono tabular-nums">{currentPage.gutter}px</span>
                      </label>
                      <input
                        type="range"
                        min={4}
                        max={24}
                        value={currentPage.gutter}
                        onChange={(e) =>
                          updateCurrentPage((pg) => ({ ...pg, gutter: Number(e.target.value) }))
                        }
                        className="mt-1 w-full accent-[#D93829]"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-xs font-semibold text-zinc-700">
                        <span>Border thickness</span>
                        <span className="font-mono tabular-nums">{currentPage.borderWidth}px</span>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={currentPage.borderWidth}
                        onChange={(e) =>
                          updateCurrentPage((pg) => ({
                            ...pg,
                            borderWidth: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full accent-[#D93829]"
                      />
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-800">
                      <input
                        type="checkbox"
                        checked={currentPage.showPageNumber}
                        onChange={(e) =>
                          updateCurrentPage((pg) => ({ ...pg, showPageNumber: e.target.checked }))
                        }
                        className="accent-[#D93829]"
                      />
                      Show page number footer
                    </label>
                  </>
                )}

                {actionError && <p className="text-xs font-medium text-red-700">{actionError}</p>}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
