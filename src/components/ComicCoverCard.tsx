import { useState } from 'react';
import type { ArtStyle, Character, ComicCover, Genre } from '../types/comic';
import { renderPanelIllustrationUrl } from '../lib/comicArtRenderer';
import { BookOpen } from 'lucide-react';

interface ComicCoverCardProps {
  cover: ComicCover;
  characters: Character[];
  artStyle: ArtStyle;
  genre: Genre;
  projectId: string;
  compact?: boolean;
  onClick?: () => void;
}

export function ComicCoverCard({
  cover,
  characters,
  artStyle,
  genre,
  projectId,
  compact = false,
  onClick,
}: ComicCoverCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const src =
    cover.imageUrl && !imgFailed
      ? cover.imageUrl
      : renderPanelIllustrationUrl(cover.sceneSpec, characters, artStyle, 600, 800, `cover_${projectId}`);

  const accent = cover.accentColor || '#D93829';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      className={`relative aspect-[3/4] w-full overflow-hidden bg-zinc-900 select-none ${
        onClick ? 'cursor-pointer transition-transform duration-200 hover:-translate-y-0.5' : ''
      } ${compact ? 'border border-zinc-900/15' : 'border-2 border-zinc-900 paper-shadow'}`}
    >
      <img
        src={src}
        alt={`${cover.title} comic book cover`}
        referrerPolicy="no-referrer"
        onError={() => {
          if (cover.imageUrl) setImgFailed(true);
        }}
        className="absolute inset-0 h-full w-full object-cover"
      />

      {!src && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900 p-6 text-center text-zinc-200">
          <BookOpen className="mb-3 h-8 w-8 opacity-60" />
          <p className="font-display text-lg font-bold">{cover.title}</p>
        </div>
      )}

      {/* Top gradient scrim for title contrast */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/80 via-black/35 to-transparent" />
      {/* Bottom gradient scrim for tagline & credit */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

      {/* Cover Typography */}
      <div className={`absolute inset-x-0 top-0 flex flex-col ${compact ? 'p-3.5' : 'p-6 sm:p-8'}`}>
        <div className={`flex items-center gap-2 ${compact ? 'mb-1.5' : 'mb-3'}`}>
          <span
            className={`${compact ? 'h-1.5 w-6' : 'h-2 w-10'} inline-block shrink-0`}
            style={{ backgroundColor: accent }}
          />
          <span
            className={`font-mono font-medium text-zinc-100/95 tracking-wide ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          >
            {cover.issueNumber || '#01'} · {genre}
          </span>
        </div>

        {cover.titleStyle === 'manga-band' ? (
          <div className="inline-block bg-zinc-950/85 px-3 py-1.5 border border-white/20 max-w-[92%]">
            <h3
              className={`font-display font-extrabold leading-[0.95] tracking-tight text-white ${
                compact ? 'text-lg' : 'text-3xl sm:text-4xl'
              }`}
              style={{ textWrap: 'balance' }}
            >
              {cover.title}
            </h3>
          </div>
        ) : cover.titleStyle === 'classic-banner' ? (
          <div
            className="inline-block px-3 py-1.5 max-w-[92%]"
            style={{ backgroundColor: accent, boxShadow: '4px 4px 0 #18181B' }}
          >
            <h3
              className={`font-display font-extrabold leading-[0.95] tracking-tight text-white ${
                compact ? 'text-lg' : 'text-3xl sm:text-4xl'
              }`}
              style={{ textWrap: 'balance' }}
            >
              {cover.title}
            </h3>
          </div>
        ) : (
          <h3
            className={`font-display font-extrabold leading-[0.94] tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] ${
              compact ? 'text-xl' : 'text-3xl sm:text-5xl'
            } ${cover.titleStyle === 'editorial-serif' ? 'italic font-bold' : ''}`}
            style={{ textWrap: 'balance' }}
          >
            {cover.title}
          </h3>
        )}

        {cover.subtitle && (
          <p
            className={`mt-1.5 font-semibold text-amber-200 drop-shadow ${
              compact ? 'text-[11px] truncate' : 'text-sm sm:text-base'
            }`}
          >
            {cover.subtitle}
          </p>
        )}
      </div>

      {/* Bottom tagline & author */}
      <div className={`absolute inset-x-0 bottom-0 ${compact ? 'p-3.5' : 'p-6 sm:p-8'}`}>
        {cover.tagline && !compact && (
          <p className="mb-2 max-w-[90%] text-sm sm:text-base font-medium leading-snug text-white/95 drop-shadow">
            {cover.tagline}
          </p>
        )}
        <p
          className={`font-mono font-medium text-zinc-200/85 ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {cover.author || 'Inkframe Studio'}
        </p>
      </div>
    </div>
  );
}
