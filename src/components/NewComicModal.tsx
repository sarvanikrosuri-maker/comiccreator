import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { ArtStyle, Genre } from '../types/comic';
import { ART_STYLES, GENRES } from '../lib/layouts';

interface NewComicModalProps {
  open: boolean;
  initialPrompt?: string;
  generating: boolean;
  error?: string | null;
  onClose: () => void;
  onGenerate: (params: {
    prompt: string;
    genre: Genre;
    artStyle: ArtStyle;
    chapterCount: number;
    pagesPerChapter: number;
    authorName: string;
  }) => void;
}

const PROMPT_STARTERS = [
  'A shy clockmaker apprentice discovers a pocket watch that rewinds five minutes whenever she tells the truth.',
  'Two rival rooftop botanists must protect the last blooming cedar tree above a smog-covered floating city.',
  'A stray cat wearing a tiny brass compass leads a detective through hidden library passages at midnight.',
];

export function NewComicModal({
  open,
  initialPrompt = '',
  generating,
  error,
  onClose,
  onGenerate,
}: NewComicModalProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [genre, setGenre] = useState<Genre>('Sci-Fi');
  const [artStyle, setArtStyle] = useState<ArtStyle>('graphic-novel');
  const [chapterCount, setChapterCount] = useState(2);
  const [pagesPerChapter, setPagesPerChapter] = useState(1);
  const [authorName, setAuthorName] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || generating) return;
    onGenerate({
      prompt: prompt.trim(),
      genre,
      artStyle,
      chapterCount,
      pagesPerChapter,
      authorName: authorName.trim() || 'Studio Author',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Create new comic book"
    >
      <div className="relative w-full max-w-2xl border border-[#E4E2DC] bg-white p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900">
              Create a new comic book
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Describe your story idea and we will generate the plot, consistent characters, chapters, dialogues, cover, and illustrated panels.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={generating}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="comic-prompt" className="block text-sm font-semibold text-zinc-900">
              Story idea
            </label>
            <textarea
              id="comic-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              required
              placeholder="A courier on a rain-soaked mountain train realizes the sealed parcel is ticking backwards..."
              className="mt-1.5 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
              <span>Try:</span>
              {PROMPT_STARTERS.map((starter, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(starter)}
                  className="text-left underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-[#D93829] hover:decoration-[#D93829]"
                >
                  Idea {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="comic-genre" className="block text-sm font-semibold text-zinc-900">
                Genre
              </label>
              <select
                id="comic-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value as Genre)}
                className="mt-1.5 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2.5 text-sm text-zinc-900 focus:border-[#D93829] focus:bg-white focus:outline-none"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="comic-author" className="block text-sm font-semibold text-zinc-900">
                Author credit
              </label>
              <input
                id="comic-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Your name or studio"
                className="mt-1.5 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold text-zinc-900">Art style</span>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
              {ART_STYLES.map((style) => {
                const active = artStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => setArtStyle(style.id)}
                    className={`border px-3.5 py-3 text-left transition-colors ${
                      active
                        ? 'border-[#D93829] bg-[#FDF2F1] text-zinc-900'
                        : 'border-[#E4E2DC] bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    <div className="text-sm font-semibold whitespace-nowrap">{style.label}</div>
                    <p className="mt-0.5 text-xs leading-snug text-zinc-500">{style.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="chapter-count" className="block text-sm font-semibold text-zinc-900">
                Chapters
              </label>
              <select
                id="chapter-count"
                value={chapterCount}
                onChange={(e) => setChapterCount(Number(e.target.value))}
                className="mt-1.5 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2.5 text-sm text-zinc-900 tabular-nums focus:border-[#D93829] focus:outline-none"
              >
                <option value={1}>1 chapter</option>
                <option value={2}>2 chapters</option>
                <option value={3}>3 chapters</option>
              </select>
            </div>
            <div>
              <label htmlFor="pages-per-chapter" className="block text-sm font-semibold text-zinc-900">
                Pages per chapter
              </label>
              <select
                id="pages-per-chapter"
                value={pagesPerChapter}
                onChange={(e) => setPagesPerChapter(Number(e.target.value))}
                className="mt-1.5 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-2.5 text-sm text-zinc-900 tabular-nums focus:border-[#D93829] focus:outline-none"
              >
                <option value={1}>1 page ({chapterCount} total)</option>
                <option value={2}>2 pages ({chapterCount * 2} total)</option>
              </select>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-zinc-500">
            Illustrations are generated as crisp, consistent vector comic artwork matching your character sheets and art style. You can also upload custom images for any cover or panel.
          </p>

          {error && (
            <div className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E2DC] pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className="px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-900 disabled:opacity-40 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!prompt.trim() || generating}
              className="inline-flex items-center gap-2 bg-[#D93829] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:opacity-50 whitespace-nowrap"
            >
              {generating && <Loader2 className="h-4 w-4 animate-spin" />}
              {generating ? 'Creating comic...' : 'Generate Comic'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
