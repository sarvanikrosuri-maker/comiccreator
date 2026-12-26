import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  FileDown,
  FileJson,
  Loader2,
} from 'lucide-react';
import type { ComicProject } from '../types/comic';
import { ComicCoverCard } from './ComicCoverCard';
import { ComicPageCanvas } from './ComicPageCanvas';
import { downloadPageAsPng, exportAllPagesAsZip, exportComicAsPdf } from '../lib/exportComic';
import { exportProjectJson } from '../lib/storage';

interface PreviewViewProps {
  project: ComicProject;
  onMovePage?: (pageId: string, direction: -1 | 1) => void;
}

export function PreviewView({ project, onMovePage }: PreviewViewProps) {
  // Index 0 = Cover, 1..N = interior pages
  const totalSlots = 1 + project.pages.length;
  const [index, setIndex] = useState(0);
  const [spreadMode, setSpreadMode] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setIndex((i) => Math.min(totalSlots - 1, i + (spreadMode ? 2 : 1)));
      } else if (e.key === 'ArrowLeft') {
        setIndex((i) => Math.max(0, i - (spreadMode ? 2 : 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [totalSlots, spreadMode]);

  const currentTarget = index === 0 ? 'cover' : project.pages[index - 1]?.id ?? 'cover';

  const runExport = async (fn: () => Promise<void>) => {
    setExportError(null);
    try {
      await fn();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportStatus(null);
    }
  };

  const renderSlot = (slotIdx: number) => {
    if (slotIdx === 0) {
      return (
        <ComicCoverCard
          cover={project.cover}
          characters={project.characters}
          artStyle={project.artStyle}
          genre={project.genre}
          projectId={project.id}
        />
      );
    }
    const page = project.pages[slotIdx - 1];
    if (!page) return null;
    return (
      <ComicPageCanvas
        page={page}
        projectTitle={project.title}
        characters={project.characters}
        artStyle={project.artStyle}
        interactive={false}
      />
    );
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 sm:py-10">
      {/* Reader Header & Export Actions */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E2DC] pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-zinc-900">
            {project.title}
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            {project.genre} · {project.pages.length} interior{' '}
            {project.pages.length === 1 ? 'page' : 'pages'} · Use arrow keys to turn pages
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center border border-[#D6D3CB] bg-[#F7F6F2] p-0.5 mr-1">
            <button
              type="button"
              onClick={() => setSpreadMode(false)}
              className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                !spreadMode ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Single Page
            </button>
            <button
              type="button"
              onClick={() => setSpreadMode(true)}
              disabled={totalSlots < 2}
              className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-40 ${
                spreadMode ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
              }`}
            >
              Spread
            </button>
          </div>

          <button
            type="button"
            disabled={Boolean(exportStatus)}
            onClick={() =>
              runExport(() =>
                downloadPageAsPng(project, currentTarget)
              )
            }
            className="inline-flex h-9 items-center gap-1.5 border border-[#D6D3CB] bg-white px-3 text-xs font-semibold text-zinc-800 hover:border-zinc-900 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Current PNG
          </button>

          <button
            type="button"
            disabled={Boolean(exportStatus)}
            onClick={() =>
              runExport(() => exportAllPagesAsZip(project, (msg) => setExportStatus(msg)))
            }
            className="inline-flex h-9 items-center gap-1.5 border border-[#D6D3CB] bg-white px-3 text-xs font-semibold text-zinc-800 hover:border-zinc-900 disabled:opacity-50 whitespace-nowrap"
          >
            <FileArchive className="h-3.5 w-3.5" />
            All Pages ZIP
          </button>

          <button
            type="button"
            disabled={Boolean(exportStatus)}
            onClick={() => exportProjectJson(project)}
            className="inline-flex h-9 items-center gap-1.5 border border-[#D6D3CB] bg-white px-3 text-xs font-semibold text-zinc-800 hover:border-zinc-900 whitespace-nowrap"
          >
            <FileJson className="h-3.5 w-3.5" />
            Backup JSON
          </button>

          <button
            type="button"
            disabled={Boolean(exportStatus)}
            onClick={() =>
              runExport(() => exportComicAsPdf(project, (msg) => setExportStatus(msg)))
            }
            className="inline-flex h-9 items-center gap-1.5 bg-[#D93829] px-4 text-xs font-semibold text-white hover:bg-[#B92B1E] disabled:opacity-50 whitespace-nowrap"
          >
            {exportStatus ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            {exportStatus || 'Export PDF'}
          </button>
        </div>
      </div>

      {exportError && (
        <div className="mb-6 border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {exportError}
        </div>
      )}

      {/* Main Reader Stage */}
      <div className="flex items-center justify-center gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(0, i - (spreadMode ? 2 : 1)))}
          disabled={index === 0}
          aria-label="Previous page"
          className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#D6D3CB] bg-white text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div
          className={`grid w-full gap-5 ${
            spreadMode && index + 1 < totalSlots
              ? 'max-w-[1040px] grid-cols-1 md:grid-cols-2'
              : 'max-w-[540px] grid-cols-1'
          }`}
        >
          {renderSlot(index)}
          {spreadMode && index + 1 < totalSlots && renderSlot(index + 1)}
        </div>

        <button
          type="button"
          onClick={() => setIndex((i) => Math.min(totalSlots - 1, i + (spreadMode ? 2 : 1)))}
          disabled={spreadMode ? index + 2 >= totalSlots : index >= totalSlots - 1}
          aria-label="Next page"
          className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#D6D3CB] bg-white text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom Page Jump & Arrange Strip */}
      <div className="mt-8 flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setIndex(0)}
            className={`border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
              index === 0
                ? 'border-[#D93829] bg-[#D93829] text-white'
                : 'border-[#D6D3CB] bg-white text-zinc-700 hover:border-zinc-900'
            }`}
          >
            Cover
          </button>
          {project.pages.map((pg, i) => {
            const active = index === i + 1 || (spreadMode && index + 1 === i + 1);
            return (
              <button
                key={pg.id}
                type="button"
                onClick={() => setIndex(i + 1)}
                className={`border px-3 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                  active
                    ? 'border-[#D93829] bg-[#D93829] text-white'
                    : 'border-[#D6D3CB] bg-white text-zinc-700 hover:border-zinc-900'
                }`}
              >
                {pg.pageNumber}
              </button>
            );
          })}
        </div>

        {onMovePage && index > 0 && project.pages.length > 1 && (
          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <span>Arrange Page {index}:</span>
            <button
              type="button"
              disabled={index <= 1}
              onClick={() => {
                const pg = project.pages[index - 1];
                if (!pg) return;
                onMovePage(pg.id, -1);
                setIndex((i) => Math.max(1, i - 1));
              }}
              className="border border-[#D6D3CB] bg-white px-2.5 py-1 font-medium text-zinc-800 hover:border-zinc-900 disabled:opacity-40"
            >
              Move Earlier
            </button>
            <button
              type="button"
              disabled={index >= project.pages.length}
              onClick={() => {
                const pg = project.pages[index - 1];
                if (!pg) return;
                onMovePage(pg.id, 1);
                setIndex((i) => Math.min(project.pages.length, i + 1));
              }}
              className="border border-[#D6D3CB] bg-white px-2.5 py-1 font-medium text-zinc-800 hover:border-zinc-900 disabled:opacity-40"
            >
              Move Later
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
