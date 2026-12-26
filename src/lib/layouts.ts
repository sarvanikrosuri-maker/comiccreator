import type { PageLayoutId, PaperTone, ArtStyle, Genre } from '../types/comic';

export interface LayoutSlot {
  gridColumn: string;
  gridRow: string;
  aspectHint: string;
}

export interface PageLayoutPreset {
  id: PageLayoutId;
  label: string;
  description: string;
  gridTemplateColumns: string;
  gridTemplateRows: string;
  recommendedPanels: number;
  slots: LayoutSlot[];
}

export const PAGE_LAYOUTS: PageLayoutPreset[] = [
  {
    id: 'classic-2x2',
    label: 'Classic 2×2',
    description: 'Balanced four-panel storytelling grid',
    gridTemplateColumns: '1fr 1fr',
    gridTemplateRows: '1fr 1fr',
    recommendedPanels: 4,
    slots: [
      { gridColumn: '1 / 2', gridRow: '1 / 2', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '1 / 2', aspectHint: '4:3' },
      { gridColumn: '1 / 2', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '2 / 3', aspectHint: '4:3' },
    ],
  },
  {
    id: 'hero-top',
    label: 'Hero Top',
    description: 'Wide establishing panel above two beats and a finale',
    gridTemplateColumns: '1fr 1fr',
    gridTemplateRows: '1.15fr 1fr 0.95fr',
    recommendedPanels: 4,
    slots: [
      { gridColumn: '1 / 3', gridRow: '1 / 2', aspectHint: '16:9' },
      { gridColumn: '1 / 2', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '1 / 3', gridRow: '3 / 4', aspectHint: '16:9' },
    ],
  },
  {
    id: 'wide-strips',
    label: 'Wide Strips',
    description: 'Cinematic widescreen horizontal story bands',
    gridTemplateColumns: '1fr',
    gridTemplateRows: 'repeat(3, 1fr)',
    recommendedPanels: 3,
    slots: [
      { gridColumn: '1 / 2', gridRow: '1 / 2', aspectHint: '16:9' },
      { gridColumn: '1 / 2', gridRow: '2 / 3', aspectHint: '16:9' },
      { gridColumn: '1 / 2', gridRow: '3 / 4', aspectHint: '16:9' },
    ],
  },
  {
    id: 'manga-split',
    label: 'Dynamic Split',
    description: 'Tall dramatic column paired with stacked reaction panels',
    gridTemplateColumns: '1.15fr 1fr',
    gridTemplateRows: '1fr 1fr 1fr',
    recommendedPanels: 4,
    slots: [
      { gridColumn: '1 / 2', gridRow: '1 / 3', aspectHint: '3:4' },
      { gridColumn: '2 / 3', gridRow: '1 / 2', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '1 / 3', gridRow: '3 / 4', aspectHint: '16:9' },
    ],
  },
  {
    id: 'grid-2x3',
    label: 'Action 2×3',
    description: 'Fast-paced six-panel sequence grid',
    gridTemplateColumns: '1fr 1fr',
    gridTemplateRows: 'repeat(3, 1fr)',
    recommendedPanels: 6,
    slots: [
      { gridColumn: '1 / 2', gridRow: '1 / 2', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '1 / 2', aspectHint: '4:3' },
      { gridColumn: '1 / 2', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '2 / 3', aspectHint: '4:3' },
      { gridColumn: '1 / 2', gridRow: '3 / 4', aspectHint: '4:3' },
      { gridColumn: '2 / 3', gridRow: '3 / 4', aspectHint: '4:3' },
    ],
  },
  {
    id: 'splash-full',
    label: 'Full Splash',
    description: 'Single dramatic full-page illustration',
    gridTemplateColumns: '1fr',
    gridTemplateRows: '1fr',
    recommendedPanels: 1,
    slots: [{ gridColumn: '1 / 2', gridRow: '1 / 2', aspectHint: '3:4' }],
  },
];

export const LAYOUT_MAP: Record<PageLayoutId, PageLayoutPreset> = Object.fromEntries(
  PAGE_LAYOUTS.map((l) => [l.id, l])
) as Record<PageLayoutId, PageLayoutPreset>;

export const PAPER_TONE_STYLES: Record<
  PaperTone,
  { label: string; bg: string; border: string; text: string; captionBg: string; captionText: string }
> = {
  white: {
    label: 'Crisp White',
    bg: '#FFFFFF',
    border: '#18181B',
    text: '#18181B',
    captionBg: '#FEF9C3',
    captionText: '#18181B',
  },
  cream: {
    label: 'Archival Cream',
    bg: '#F7F1E3',
    border: '#27231E',
    text: '#27231E',
    captionBg: '#EFE2C6',
    captionText: '#27231E',
  },
  newsprint: {
    label: 'Newsprint',
    bg: '#EAE7DF',
    border: '#1F1E1B',
    text: '#1F1E1B',
    captionBg: '#F9F7F1',
    captionText: '#1F1E1B',
  },
  noir: {
    label: 'Noir Slate',
    bg: '#18181B',
    border: '#F4F4F5',
    text: '#F4F4F5',
    captionBg: '#27272A',
    captionText: '#FAFAFA',
  },
};

export const ART_STYLES: { id: ArtStyle; label: string; summary: string }[] = [
  {
    id: 'graphic-novel',
    label: 'Graphic Novel',
    summary: 'Heavy ink outlines, chiaroscuro shadows, and halftone grain',
  },
  {
    id: 'anime',
    label: 'Anime',
    summary: 'Luminous gradient skies, sharp tapered lines, and dynamic speed streaks',
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    summary: 'Bold rounded contours, punchy flat colors, and playful pop framing',
  },
];

export const GENRES: Genre[] = [
  'Adventure',
  'Sci-Fi',
  'Education',
  'Mystery',
  'Fantasy',
  'Superhero',
  'Slice of Life',
  'Horror',
  'Cyberpunk',
];

export function getSlotStyle(layoutId: PageLayoutId, index: number, total: number): LayoutSlot {
  const preset = LAYOUT_MAP[layoutId] ?? PAGE_LAYOUTS[0];
  if (index < preset.slots.length) {
    return preset.slots[index];
  }
  const spanFull = total % 2 === 1 && index === total - 1;
  return {
    gridColumn: spanFull ? '1 / -1' : 'auto',
    gridRow: 'auto',
    aspectHint: '4:3',
  };
}
