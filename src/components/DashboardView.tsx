import { useRef, useState } from 'react';
import { Copy, Download, Loader2, Trash2, Upload } from 'lucide-react';
import type { ArtStyle, ComicProject, Genre } from '../types/comic';
import { ART_STYLES, GENRES } from '../lib/layouts';
import { ComicCoverCard } from './ComicCoverCard';

interface DashboardViewProps {
  projects: ComicProject[];
  activeProjectId: string;
  generating: boolean;
  genError: string | null;
  onQuickGenerate: (params: {
    prompt: string;
    genre: Genre;
    artStyle: ArtStyle;
    chapterCount: number;
    pagesPerChapter: number;
    authorName: string;
  }) => void;
  onOpenProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: (project: ComicProject) => void;
  onImportJson: (file: File) => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}

export function DashboardView({
  projects,
  activeProjectId,
  generating,
  genError,
  onQuickGenerate,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
  onExportJson,
  onImportJson,
}: DashboardViewProps) {
  const [prompt, setPrompt] = useState('');
  const [genre, setGenre] = useState<Genre>('Sci-Fi');
  const [artStyle, setArtStyle] = useState<ArtStyle>('graphic-novel');
  const fileRef = useRef<HTMLInputElement>(null);

  const featured = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const totalPanels = projects.reduce(
    (sum, p) => sum + p.pages.reduce((ps, pg) => ps + pg.panels.length, 0),
    0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || generating) return;
    onQuickGenerate({
      prompt: prompt.trim(),
      genre,
      artStyle,
      chapterCount: 2,
      pagesPerChapter: 1,
      authorName: 'Inkframe Studio',
    });
  };

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-10 sm:py-14">
      {/* Split Editorial Hero */}
      <section className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#D93829]">
              AI Comic Creation Studio
            </p>
            <h1
              className="mt-3 font-display text-4xl font-extrabold leading-[1.03] tracking-tight text-zinc-900 sm:text-5xl lg:text-[54px]"
              style={{ textWrap: 'balance' }}
            >
              Turn any story idea into an illustrated comic book.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600">
              Write a prompt, pick a genre and visual style, and Inkframe builds your storyline, consistent cast, chapters, speech bubbles, cover art, and print-ready pages.
            </p>

            {/* Direct Prompt Composer */}
            <form
              onSubmit={handleSubmit}
              className="mt-8 border border-[#E4E2DC] bg-white p-5 paper-shadow"
            >
              <label htmlFor="hero-story-prompt" className="block text-sm font-semibold text-zinc-900">
                Describe your comic story
              </label>
              <textarea
                id="hero-story-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Example: A young archivist finds a brass lantern that reveals hidden staircases in an ancient coastal city during a midnight fog..."
                className="mt-2 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3.5 py-2.5 text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Story genre"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as Genre)}
                    className="h-10 border border-[#D6D3CB] bg-[#FAFAF8] px-3 text-sm font-medium text-zinc-800 focus:border-[#D93829] focus:outline-none"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center border border-[#D6D3CB] bg-[#F7F6F2] p-0.5">
                    {ART_STYLES.map((style) => {
                      const active = artStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setArtStyle(style.id)}
                          className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs'
                              : 'text-zinc-600 hover:text-zinc-900'
                          }`}
                        >
                          {style.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!prompt.trim() || generating}
                  className="inline-flex h-10 items-center gap-2 bg-[#D93829] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {generating && <Loader2 className="h-4 w-4 animate-spin" />}
                  {generating ? 'Generating...' : 'Generate Comic'}
                </button>
              </div>

              {genError && (
                <p className="mt-3 text-sm font-medium text-red-700">{genError}</p>
              )}
            </form>
          </div>
        </div>

        {/* Right Showcase Cover */}
        <div className="flex flex-col justify-center lg:col-span-5">
          {featured && (
            <div className="mx-auto w-full max-w-[360px] lg:max-w-[400px]">
              <ComicCoverCard
                cover={featured.cover}
                characters={featured.characters}
                artStyle={featured.artStyle}
                genre={featured.genre}
                projectId={featured.id}
                onClick={() => onOpenProject(featured.id)}
              />
              <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
                <span>
                  Featured · {featured.title}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenProject(featured.id)}
                  className="font-semibold text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:text-[#D93829] hover:decoration-[#D93829] whitespace-nowrap"
                >
                  Open in Studio
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Quiet Stats Strip below Hero */}
      <div className="mt-12 grid grid-cols-2 gap-6 border-y border-[#E4E2DC] py-5 sm:grid-cols-4">
        <div>
          <div className="font-display text-2xl font-bold tabular-nums text-zinc-900">
            {projects.length}
          </div>
          <div className="text-xs text-zinc-500">Saved projects</div>
        </div>
        <div>
          <div className="font-display text-2xl font-bold tabular-nums text-zinc-900">
            {totalPanels}
          </div>
          <div className="text-xs text-zinc-500">Illustrated panels</div>
        </div>
        <div>
          <div className="font-display text-2xl font-bold tabular-nums text-zinc-900">3</div>
          <div className="text-xs text-zinc-500">Visual art styles</div>
        </div>
        <div>
          <div className="font-display text-2xl font-bold tabular-nums text-zinc-900">6</div>
          <div className="text-xs text-zinc-500">Customizable layouts</div>
        </div>
      </div>

      {/* Saved Projects Library */}
      <section className="mt-14">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900">
              Saved Projects
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Every project autosaves locally in your browser. Export JSON backups anytime.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 border border-[#D6D3CB] bg-white px-4 py-2 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-900 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              Import Backup
            </button>
          </div>
        </div>

        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const panelCount = project.pages.reduce((s, p) => s + p.panels.length, 0);
            const styleLabel =
              ART_STYLES.find((s) => s.id === project.artStyle)?.label ?? project.artStyle;
            return (
              <article key={project.id} className="flex flex-col">
                <ComicCoverCard
                  cover={project.cover}
                  characters={project.characters}
                  artStyle={project.artStyle}
                  genre={project.genre}
                  projectId={project.id}
                  compact
                  onClick={() => onOpenProject(project.id)}
                />
                <div className="mt-3.5 flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      onClick={() => onOpenProject(project.id)}
                      className="cursor-pointer font-display text-lg font-bold tracking-tight text-zinc-900 hover:text-[#D93829]"
                    >
                      {project.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {project.genre} · {styleLabel} · {project.pages.length}{' '}
                    {project.pages.length === 1 ? 'page' : 'pages'} · {panelCount} panels
                  </p>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-600">
                    {project.logline}
                  </p>
                  <div className="mt-auto flex items-center justify-between border-t border-[#E4E2DC] pt-3.5 mt-4">
                    <span className="text-xs text-zinc-500">
                      Updated {formatDate(project.updatedAt)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(project.id)}
                        title="Duplicate project"
                        aria-label={`Duplicate ${project.title}`}
                        className="flex h-8 w-8 items-center justify-center text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportJson(project)}
                        title="Export JSON backup"
                        aria-label={`Export ${project.title} JSON`}
                        className="flex h-8 w-8 items-center justify-center text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(project.id)}
                          title="Delete project"
                          aria-label={`Delete ${project.title}`}
                          className="flex h-8 w-8 items-center justify-center text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
