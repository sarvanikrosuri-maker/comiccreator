import type { ComicProject } from '../types/comic';

const DB_NAME = 'inkframe_studio_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const FALLBACK_KEY = 'inkframe_projects_v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadAllProjects(ownerId?: string): Promise<ComicProject[]> {
  let list: ComicProject[] = [];
  try {
    const db = await openDB();
    list = await new Promise<ComicProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as ComicProject[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ComicProject[];
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch {
      list = [];
    }
  }
  const filtered = ownerId ? list.filter((p) => !p.ownerId || p.ownerId === ownerId) : list;
  filtered.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return filtered;
}

export async function saveProject(project: ComicProject): Promise<void> {
  const updated: ComicProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(updated);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const existing = await loadAllProjects();
      const idx = existing.findIndex((p) => p.id === updated.id);
      if (idx >= 0) existing[idx] = updated;
      else existing.unshift(updated);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(existing));
    } catch {
      // Storage quota exhausted in fallback mode
    }
  }
}

export async function deleteProject(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const existing = await loadAllProjects();
      const next = existing.filter((p) => p.id !== id);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(next));
    } catch {
      // Ignore fallback deletion errors
    }
  }
}

export function exportProjectJson(project: ComicProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'comic-project';
  a.href = url;
  a.download = `${safeName}.inkframe.json`;
  a.click();
  URL.revokeObjectURL(url);
}
