export type ArtStyle = 'cartoon' | 'anime' | 'graphic-novel';

export type Genre =
  | 'Sci-Fi'
  | 'Fantasy'
  | 'Mystery'
  | 'Superhero'
  | 'Adventure'
  | 'Education'
  | 'Slice of Life'
  | 'Horror'
  | 'Cyberpunk';

export type PageLayoutId =
  | 'classic-2x2'
  | 'hero-top'
  | 'wide-strips'
  | 'manga-split'
  | 'grid-2x3'
  | 'splash-full';

export type PaperTone = 'white' | 'cream' | 'newsprint' | 'noir';

export type CameraAngle =
  | 'establishing-wide'
  | 'medium-shot'
  | 'close-up'
  | 'low-angle'
  | 'high-angle'
  | 'dutch-tilt'
  | 'over-shoulder';

export type LightingMood =
  | 'daylight'
  | 'sunset'
  | 'neon-night'
  | 'moonlit'
  | 'stormy'
  | 'foggy-dawn'
  | 'warm-interior'
  | 'action-flash';

export type EnvironmentPreset =
  | 'city-rooftop'
  | 'rainy-alley'
  | 'ancient-library'
  | 'forest-path'
  | 'space-station'
  | 'clocktower'
  | 'coffee-shop'
  | 'harbor-docks'
  | 'mountain-peak'
  | 'lab-interior'
  | 'school-courtyard'
  | 'desert-ruins';

export type CharacterPose =
  | 'standing'
  | 'running'
  | 'pointing'
  | 'thinking'
  | 'holding-item'
  | 'action-leap'
  | 'looking-up'
  | 'sitting';

export type CharacterExpression =
  | 'determined'
  | 'surprised'
  | 'smiling'
  | 'worried'
  | 'calm'
  | 'angry'
  | 'curious';

export type BubbleStyle = 'speech' | 'thought' | 'shout' | 'whisper';

export type HairStyle =
  | 'bob'
  | 'spiky'
  | 'long'
  | 'bun'
  | 'curly'
  | 'short-neat'
  | 'swept'
  | 'bald-elder';

export type OutfitStyle =
  | 'windbreaker'
  | 'kimono'
  | 'trenchcoat'
  | 'armor'
  | 'hoodie'
  | 'uniform'
  | 'cloak'
  | 'suit';

export type AccessoryType =
  | 'goggles'
  | 'glasses'
  | 'scarf'
  | 'lantern'
  | 'hat'
  | 'headset'
  | 'necklace'
  | 'none';

export type WeatherEffect = 'none' | 'rain' | 'snow' | 'embers' | 'petals' | 'dust';

export type PropType =
  | 'none'
  | 'lantern'
  | 'compass'
  | 'book'
  | 'sword'
  | 'hologram'
  | 'umbrella'
  | 'key';

export interface CharacterVisualDNA {
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeColor: string;
  outfitStyle: OutfitStyle;
  outfitPrimary: string;
  outfitSecondary: string;
  accessory: AccessoryType;
  accessoryColor: string;
  build: 'slender' | 'athletic' | 'broad' | 'elder';
}

export interface Character {
  id: string;
  name: string;
  role: string;
  description: string;
  personality: string;
  visualLocked: boolean;
  visualDNA: CharacterVisualDNA;
}

export interface SpeechBubble {
  id: string;
  characterId?: string;
  speakerName: string;
  text: string;
  style: BubbleStyle;
  x: number; // percentage 5-95
  y: number; // percentage 5-95
  tailDirection: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'none';
  widthPct: number; // percentage 24-62
}

export interface PanelCharacterPlacement {
  characterId: string;
  position: 'left' | 'center' | 'right';
  pose: CharacterPose;
  expression: CharacterExpression;
  facing: 'left' | 'right';
  scale: number; // 0.8 to 1.25
}

export interface PanelSceneSpec {
  environment: EnvironmentPreset;
  lighting: LightingMood;
  cameraAngle: CameraAngle;
  skyTop: string;
  skyBottom: string;
  accentGlow: string;
  weather: WeatherEffect;
  speedLines: boolean;
  halftoneIntensity: number; // 0 to 1
  prop: PropType;
  focalDetail: string;
  characters: PanelCharacterPlacement[];
}

export interface ComicPanel {
  id: string;
  title: string;
  description: string;
  artPrompt: string;
  narration: string;
  narrationPosition: 'top' | 'bottom';
  sfx: string;
  sfxColor: string;
  sfxX: number;
  sfxY: number;
  bubbles: SpeechBubble[];
  sceneSpec: PanelSceneSpec;
  imageUrl?: string;
  imageSource?: 'showcase' | 'uploaded' | 'procedural';
  imageFit?: 'cover' | 'contain';
}

export interface ComicPage {
  id: string;
  chapterId: string;
  pageNumber: number;
  sceneTitle: string;
  layout: PageLayoutId;
  gutter: number; // px (4-24)
  borderWidth: number; // px (1-6)
  paperTone: PaperTone;
  showPageNumber: boolean;
  panels: ComicPanel[];
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  summary: string;
}

export type CoverTitleStyle = 'bold-stacked' | 'editorial-serif' | 'manga-band' | 'classic-banner';

export interface ComicCover {
  title: string;
  subtitle: string;
  tagline: string;
  issueNumber: string;
  author: string;
  titleStyle: CoverTitleStyle;
  accentColor: string;
  imageUrl?: string;
  imageSource?: 'showcase' | 'uploaded' | 'procedural';
  sceneSpec: PanelSceneSpec;
  artPrompt: string;
}

export interface ComicProject {
  id: string;
  ownerId?: string;
  title: string;
  logline: string;
  prompt: string;
  genre: Genre;
  artStyle: ArtStyle;
  createdAt: string;
  updatedAt: string;
  cover: ComicCover;
  characters: Character[];
  chapters: Chapter[];
  pages: ComicPage[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface VoiceStoryDraft {
  title: string;
  genre: Genre;
  logline: string;
  refinedPrompt: string;
  scenes: {
    sceneTitle: string;
    narration: string;
    dialogue: { speaker: string; line: string }[];
    sfx: string;
  }[];
  narrationScript: string;
}

export interface ScriptChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export interface ScriptChatResult {
  reply: string;
  scriptText: string;
  narration: string;
  sfx: string;
  bubbles: SpeechBubble[];
}

export type WorkspaceView = 'projects' | 'studio' | 'characters' | 'preview' | 'voice';
