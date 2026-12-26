import { useRef, useState } from 'react';
import type { ArtStyle, Character, ComicPage, ComicPanel, SpeechBubble } from '../types/comic';
import { LAYOUT_MAP, PAPER_TONE_STYLES, getSlotStyle } from '../lib/layouts';
import { renderPanelIllustrationUrl } from '../lib/comicArtRenderer';

interface ComicPageCanvasProps {
  page: ComicPage;
  projectTitle: string;
  characters: Character[];
  artStyle: ArtStyle;
  selectedPanelId?: string | null;
  selectedBubbleId?: string | null;
  interactive?: boolean;
  onSelectPanel?: (panelId: string) => void;
  onSelectBubble?: (panelId: string, bubbleId: string) => void;
  onMoveBubble?: (panelId: string, bubbleId: string, x: number, y: number) => void;
}

export function ComicPageCanvas({
  page,
  projectTitle,
  characters,
  artStyle,
  selectedPanelId,
  selectedBubbleId,
  interactive = true,
  onSelectPanel,
  onSelectBubble,
  onMoveBubble,
}: ComicPageCanvasProps) {
  const tone = PAPER_TONE_STYLES[page.paperTone] ?? PAPER_TONE_STYLES.white;
  const preset = LAYOUT_MAP[page.layout];
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const dragRef = useRef<{
    panelId: string;
    bubbleId: string;
    rect: DOMRect;
  } | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || !onMoveBubble) return;
    const x = ((e.clientX - active.rect.left) / active.rect.width) * 100;
    const y = ((e.clientY - active.rect.top) / active.rect.height) * 100;
    onMoveBubble(
      active.panelId,
      active.bubbleId,
      Math.round(Math.min(86, Math.max(14, x))),
      Math.round(Math.min(84, Math.max(14, y)))
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const renderTail = (bubble: SpeechBubble) => {
    if (bubble.tailDirection === 'none' || bubble.style === 'thought') return null;
    const isRight = bubble.tailDirection.includes('right');
    const isTop = bubble.tailDirection.includes('top');
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-2.5 w-2.5 rotate-45 bg-white"
        style={{
          borderColor: '#18181B',
          borderRightWidth: isRight && !isTop ? 2 : 0,
          borderBottomWidth: !isTop ? 2 : 0,
          borderLeftWidth: !isRight && isTop ? 2 : 0,
          borderTopWidth: isTop ? 2 : 0,
          bottom: isTop ? undefined : -5,
          top: isTop ? -5 : undefined,
          left: isRight ? undefined : 14,
          right: isRight ? 14 : undefined,
        }}
      />
    );
  };

  const renderPanelContent = (panel: ComicPanel, index: number) => {
    const slot = getSlotStyle(page.layout, index, page.panels.length);
    const isSelected = interactive && selectedPanelId === panel.id;
    const showUploaded = panel.imageUrl && !failedImages[panel.id];
    const imgSrc = showUploaded
      ? panel.imageUrl!
      : renderPanelIllustrationUrl(panel.sceneSpec, characters, artStyle, 820, 560, panel.id);

    return (
      <div
        key={panel.id}
        data-panel-id={panel.id}
        onClick={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          onSelectPanel?.(panel.id);
        }}
        style={{
          gridColumn: slot.gridColumn,
          gridRow: slot.gridRow,
          borderWidth: page.borderWidth,
          borderColor: isSelected ? '#D93829' : tone.border,
          borderStyle: 'solid',
        }}
        className={`group relative overflow-hidden bg-zinc-900 min-h-[110px] transition-shadow ${
          interactive ? 'cursor-pointer' : ''
        } ${isSelected ? 'ring-2 ring-[#D93829] ring-offset-1 ring-offset-transparent' : ''}`}
      >
        {/* Artwork Layer */}
        <img
          src={imgSrc}
          alt={panel.title || `Panel ${index + 1}`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => {
            if (panel.imageUrl) {
              setFailedImages((prev) => ({ ...prev, [panel.id]: true }));
            }
          }}
          className={`h-full w-full ${panel.imageFit === 'contain' ? 'object-contain bg-zinc-950' : 'object-cover'}`}
        />

        {/* Narration Box */}
        {panel.narration.trim() && (
          <div
            className={`pointer-events-none absolute left-2.5 right-2.5 z-10 flex ${
              panel.narrationPosition === 'bottom' ? 'bottom-2.5' : 'top-2.5'
            }`}
          >
            <div
              style={{
                backgroundColor: tone.captionBg,
                color: tone.captionText,
                borderColor: tone.border,
              }}
              className="max-w-[92%] border-2 px-2.5 py-1 text-[11px] sm:text-xs font-semibold leading-snug shadow-[2px_2px_0_rgba(24,24,27,0.4)]"
            >
              {panel.narration}
            </div>
          </div>
        )}

        {/* Speech Bubbles (Draggable in studio mode) */}
        {panel.bubbles.map((bubble) => {
          const isBubSelected = interactive && selectedBubbleId === bubble.id;
          return (
            <div
              key={bubble.id}
              onPointerDown={(e) => {
                if (!interactive || !onMoveBubble) return;
                e.stopPropagation();
                onSelectPanel?.(panel.id);
                onSelectBubble?.(panel.id, bubble.id);
                const parentEl = (e.currentTarget.closest('[data-panel-id]') as HTMLElement) || null;
                if (parentEl) {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  dragRef.current = {
                    panelId: panel.id,
                    bubbleId: bubble.id,
                    rect: parentEl.getBoundingClientRect(),
                  };
                }
              }}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onSelectPanel?.(panel.id);
                onSelectBubble?.(panel.id, bubble.id);
              }}
              style={{
                left: `${bubble.x}%`,
                top: `${bubble.y}%`,
                maxWidth: `${Math.max(28, bubble.widthPct || 44)}%`,
                transform: 'translate(-50%, -50%)',
                borderStyle: bubble.style === 'thought' || bubble.style === 'whisper' ? 'dashed' : 'solid',
              }}
              className={`absolute z-20 bg-white px-2.5 py-1.5 text-center text-[10px] sm:text-[11px] leading-tight text-zinc-900 shadow-[2px_2px_0_rgba(24,24,27,0.3)] ${
                bubble.style === 'shout'
                  ? 'rounded-md border-[2.5px] border-zinc-950 font-display font-extrabold tracking-tight'
                  : 'rounded-2xl border-2 border-zinc-900 font-semibold'
              } ${interactive ? 'cursor-grab active:cursor-grabbing' : ''} ${
                isBubSelected ? 'ring-2 ring-[#D93829]' : ''
              }`}
            >
              {bubble.text || '...'}
              {renderTail(bubble)}
            </div>
          );
        })}

        {/* SFX Lettering */}
        {panel.sfx.trim() && (
          <div
            style={{
              left: `${panel.sfxX}%`,
              top: `${panel.sfxY}%`,
              color: panel.sfxColor || '#F59E0B',
              transform: 'translate(-50%, -50%) rotate(-8deg)',
              textShadow:
                '-2px -2px 0 #18181B, 2px -2px 0 #18181B, -2px 2px 0 #18181B, 2px 2px 0 #18181B, 0 4px 10px rgba(0,0,0,0.45)',
            }}
            className="pointer-events-none absolute z-10 font-display text-lg sm:text-2xl font-extrabold tracking-tight whitespace-nowrap"
          >
            {panel.sfx.toUpperCase()}
          </div>
        )}

        {/* Quiet panel index corner visible on hover in Studio */}
        {interactive && (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-10 bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
            {index + 1}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ backgroundColor: tone.bg, color: tone.text }}
      className="relative flex aspect-[3/4] w-full flex-col overflow-hidden border border-zinc-900/15 p-5 sm:p-6 paper-shadow select-none"
    >
      {/* Page Running Header */}
      <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-current/15 pb-2">
        <span className="truncate text-xs font-semibold opacity-75">
          {page.sceneTitle || `Page ${page.pageNumber}`}
        </span>
        <span className="shrink-0 font-mono text-[11px] font-medium opacity-60">
          {projectTitle}
        </span>
      </div>

      {/* Comic Panel Grid */}
      <div
        className="grid flex-1 min-h-0"
        style={{
          gridTemplateColumns: preset.gridTemplateColumns,
          gridTemplateRows: page.panels.length > preset.slots.length ? undefined : preset.gridTemplateRows,
          gridAutoRows: page.panels.length > preset.slots.length ? '1fr' : undefined,
          gap: `${page.gutter}px`,
        }}
      >
        {page.panels.map((panel, idx) => renderPanelContent(panel, idx))}
      </div>

      {/* Page Footer Number */}
      {page.showPageNumber && (
        <div className="mt-3 flex justify-center">
          <span className="font-mono text-[11px] font-medium tabular-nums opacity-60">
            {page.pageNumber}
          </span>
        </div>
      )}
    </div>
  );
}
