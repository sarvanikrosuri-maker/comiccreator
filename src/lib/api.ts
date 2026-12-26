import type {
  AuthUser,
  Character,
  ComicCover,
  ComicPanel,
  ComicProject,
  Genre,
  ArtStyle,
  PanelSceneSpec,
  VoiceStoryDraft,
} from '../types/comic';

// Auth token is held strictly in JS memory (never written to localStorage/sessionStorage).
let memoryAuthToken: string | null = null;

// Backend API URL
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  return headers;
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow(res);
  setAuthToken(data.token);
  return { user: data.user as AuthUser, token: data.token as string };
}

export async function loginUser(params: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow(res);
  setAuthToken(data.token);
  return { user: data.user as AuthUser, token: data.token as string };
}

export async function logoutUser(): Promise<void> {
  if (!memoryAuthToken) return;
  try {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: authHeaders(),
    });
  } finally {
    setAuthToken(null);
  }
}

export async function generateComicProject(params: {
  prompt: string;
  genre: Genre;
  artStyle: ArtStyle;
  chapterCount: number;
  pagesPerChapter: number;
  authorName: string;
}): Promise<ComicProject> {
  const res = await fetch(`${API_BASE_URL}/api/comic/generate`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow(res);
  return data.project as ComicProject;
}

export async function regeneratePanelArt(params: {
  panel: ComicPanel;
  characters: Character[];
  artStyle: ArtStyle;
  genre: Genre;
  userPrompt: string;
}): Promise<{ artPrompt: string; sfx: string; sfxColor: string; sceneSpec: PanelSceneSpec }> {
  const res = await fetch(`${API_BASE_URL}/api/comic/regenerate-panel-art`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function regenerateCoverDesign(params: {
  projectTitle: string;
  logline: string;
  genre: Genre;
  artStyle: ArtStyle;
  characters: Character[];
  customPrompt: string;
}): Promise<{ tagline: string; accentColor: string; artPrompt: string; sceneSpec: PanelSceneSpec }> {
  const res = await fetch(`${API_BASE_URL}/api/comic/regenerate-cover`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function generateNewCharacter(params: {
  projectTitle: string;
  genre: Genre;
  artStyle: ArtStyle;
  existingCharacters: Character[];
  concept: string;
}): Promise<Character> {
  const res = await fetch(`${API_BASE_URL}/api/comic/generate-character`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow(res);
  return data.character as Character;
}

export async function rewritePanelDialogue(params: {
  panel: ComicPanel;
  characters: Character[];
  genre: Genre;
  instruction: string;
}): Promise<{ narration: string; sfx: string; bubbles: ComicPanel['bubbles'] }> {
  const res = await fetch(`${API_BASE_URL}/api/comic/rewrite-dialogue`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function generateVoiceStoryDraft(params: {
  transcript: string;
  genre: Genre;
}): Promise<VoiceStoryDraft> {
  const res = await fetch(`${API_BASE_URL}/api/comic/voice-story`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow(res);
  return data.draft as VoiceStoryDraft;
}

export async function sendScriptChatMessage(params: {
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  panel: ComicPanel;
  pageTitle: string;
  projectTitle: string;
  genre: Genre;
  characters: Character[];
}): Promise<{
  reply: string;
  scriptText: string;
  narration: string;
  sfx: string;
  bubbles: ComicPanel['bubbles'];
}> {
  const res = await fetch(`${API_BASE_URL}/api/comic/script-chat`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export type CoverPatch = Partial<ComicCover>;