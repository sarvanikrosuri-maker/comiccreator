import { useState } from 'react';
import { Loader2, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import type {
  AccessoryType,
  Character,
  CharacterVisualDNA,
  ComicProject,
  HairStyle,
  OutfitStyle,
} from '../types/comic';
import { renderCharacterPortraitUrl } from '../lib/comicArtRenderer';
import { generateNewCharacter } from '../lib/api';

interface CharactersViewProps {
  project: ComicProject;
  onUpdateProject: (updater: (prev: ComicProject) => ComicProject) => void;
}

const HAIR_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'bob', label: 'Bob Cut' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'curly', label: 'Curly' },
  { id: 'short-neat', label: 'Short Neat' },
  { id: 'swept', label: 'Side Swept' },
  { id: 'bald-elder', label: 'Elder Fringe' },
];

const OUTFIT_OPTIONS: { id: OutfitStyle; label: string }[] = [
  { id: 'windbreaker', label: 'Windbreaker' },
  { id: 'kimono', label: 'Kimono Coat' },
  { id: 'trenchcoat', label: 'Trenchcoat' },
  { id: 'armor', label: 'Armor' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'uniform', label: 'Uniform' },
  { id: 'cloak', label: 'Cloak' },
  { id: 'suit', label: 'Tailored Suit' },
];

const ACCESSORY_OPTIONS: { id: AccessoryType; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'goggles', label: 'Goggles' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'scarf', label: 'Scarf' },
  { id: 'lantern', label: 'Lantern' },
  { id: 'hat', label: 'Hat' },
  { id: 'headset', label: 'Headset' },
  { id: 'necklace', label: 'Necklace' },
];

export function CharactersView({ project, onUpdateProject }: CharactersViewProps) {
  const [selectedId, setSelectedId] = useState<string>(project.characters[0]?.id ?? '');
  const [concept, setConcept] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = project.characters.find((c) => c.id === selectedId) ?? project.characters[0];

  const updateChar = (id: string, updater: (c: Character) => Character) => {
    onUpdateProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === id ? updater(c) : c)),
    }));
  };

  const updateDNA = (id: string, patch: Partial<CharacterVisualDNA>) => {
    updateChar(id, (c) => ({
      ...c,
      visualDNA: { ...c.visualDNA, ...patch },
    }));
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generating) return;
    setGenerating(true);
    setError(null);
    try {
      const char = await generateNewCharacter({
        projectTitle: project.title,
        genre: project.genre,
        artStyle: project.artStyle,
        existingCharacters: project.characters,
        concept: concept.trim() || 'An intriguing rival or ally who drives the plot forward.',
      });
      onUpdateProject((prev) => ({
        ...prev,
        characters: [...prev.characters, char],
      }));
      setSelectedId(char.id);
      setConcept('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate character.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddManual = () => {
    const id = `char_${Date.now().toString(36)}`;
    const next: Character = {
      id,
      name: 'New Character',
      role: 'Ally',
      description: 'Add backstory, goals, and key relationships.',
      personality: 'Thoughtful, quick-witted.',
      visualLocked: true,
      visualDNA: {
        skinTone: '#DFB08C',
        hairStyle: 'swept',
        hairColor: '#27272A',
        eyeColor: '#2563EB',
        outfitStyle: 'trenchcoat',
        outfitPrimary: '#1D4ED8',
        outfitSecondary: '#1E293B',
        accessory: 'scarf',
        accessoryColor: '#F59E0B',
        build: 'athletic',
      },
    };
    onUpdateProject((prev) => ({ ...prev, characters: [...prev.characters, next] }));
    setSelectedId(id);
  };

  const handleDelete = (id: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== id),
      pages: prev.pages.map((pg) => ({
        ...pg,
        panels: pg.panels.map((pnl) => ({
          ...pnl,
          sceneSpec: {
            ...pnl.sceneSpec,
            characters: pnl.sceneSpec.characters.filter((cc) => cc.characterId !== id),
          },
        })),
      })),
    }));
    const remaining = project.characters.filter((c) => c.id !== id);
    setSelectedId(remaining[0]?.id ?? '');
  };

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E2DC] pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-zinc-900">
            Characters &amp; Consistency Sheet
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600">
            Updates to a character&rsquo;s appearance propagate across every procedural panel in{' '}
            <span className="font-semibold text-zinc-900">{project.title}</span>.
          </p>
        </div>

        <form onSubmit={handleGenerate} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder="Describe a new character..."
            className="h-10 w-60 border border-[#D6D3CB] bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:outline-none"
          />
          <button
            type="submit"
            disabled={generating}
            className="inline-flex h-10 items-center gap-2 bg-[#D93829] px-4 text-sm font-semibold text-white hover:bg-[#B92B1E] disabled:opacity-50 whitespace-nowrap"
          >
            {generating && <Loader2 className="h-4 w-4 animate-spin" />}
            {generating ? 'Generating...' : 'Generate Character'}
          </button>
          <button
            type="button"
            onClick={handleAddManual}
            className="inline-flex h-10 items-center gap-1.5 border border-[#D6D3CB] bg-white px-3.5 text-sm font-semibold text-zinc-800 hover:border-zinc-900 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Manual
          </button>
        </form>
      </div>

      {error && <p className="mb-4 text-sm font-medium text-red-700">{error}</p>}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Character Roster Grid */}
        <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7 content-start">
          {project.characters.map((ch) => {
            const portrait = renderCharacterPortraitUrl(ch, project.artStyle);
            const active = selected?.id === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedId(ch.id)}
                className={`flex flex-col border bg-white text-left transition-colors ${
                  active
                    ? 'border-[#D93829] ring-1 ring-[#D93829]'
                    : 'border-[#E4E2DC] hover:border-zinc-400'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                  <img
                    src={portrait}
                    alt={`${ch.name} character portrait`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-zinc-900">{ch.name}</h3>
                      <p className="text-xs text-zinc-500">
                        {ch.role} · {ch.visualLocked ? 'Appearance locked' : 'Unlocked'}
                      </p>
                    </div>
                    <span
                      className="mt-1 h-4 w-4 shrink-0 border border-zinc-400"
                      style={{ backgroundColor: ch.visualDNA.outfitPrimary }}
                      title="Signature outfit color"
                    />
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-600">
                    {ch.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Character Inspector */}
        {selected && (
          <div className="border border-[#E4E2DC] bg-white p-6 lg:col-span-5 self-start paper-shadow space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-zinc-900">{selected.name}</h2>
                <p className="text-xs text-zinc-500">
                  Visual appearance applies consistently across chapters
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateChar(selected.id, (c) => ({ ...c, visualLocked: !c.visualLocked }))
                  }
                  title={selected.visualLocked ? 'Unlock appearance' : 'Lock appearance'}
                  className="flex h-8 w-8 items-center justify-center border border-[#E4E2DC] text-zinc-700 hover:border-zinc-900"
                >
                  {selected.visualLocked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                </button>
                {project.characters.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDelete(selected.id)}
                    title="Delete character"
                    className="flex h-8 w-8 items-center justify-center border border-[#E4E2DC] text-zinc-500 hover:border-red-300 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Name</label>
                <input
                  type="text"
                  value={selected.name}
                  onChange={(e) => updateChar(selected.id, (c) => ({ ...c, name: e.target.value }))}
                  className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700">Role</label>
                <input
                  type="text"
                  value={selected.role}
                  onChange={(e) => updateChar(selected.id, (c) => ({ ...c, role: e.target.value }))}
                  className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Description</label>
              <textarea
                rows={2}
                value={selected.description}
                onChange={(e) =>
                  updateChar(selected.id, (c) => ({ ...c, description: e.target.value }))
                }
                className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs leading-relaxed text-zinc-900 focus:border-[#D93829] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700">Personality</label>
              <input
                type="text"
                value={selected.personality}
                onChange={(e) =>
                  updateChar(selected.id, (c) => ({ ...c, personality: e.target.value }))
                }
                className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 py-1.5 text-xs text-zinc-900 focus:border-[#D93829] focus:outline-none"
              />
            </div>

            <div className="border-t border-[#E4E2DC] pt-4 space-y-3">
              <h3 className="text-xs font-bold text-zinc-900">Visual Design Sheet</h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600">Hair style</label>
                  <select
                    value={selected.visualDNA.hairStyle}
                    onChange={(e) =>
                      updateDNA(selected.id, { hairStyle: e.target.value as HairStyle })
                    }
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-zinc-900"
                  >
                    {HAIR_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600">Outfit</label>
                  <select
                    value={selected.visualDNA.outfitStyle}
                    onChange={(e) =>
                      updateDNA(selected.id, { outfitStyle: e.target.value as OutfitStyle })
                    }
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-zinc-900"
                  >
                    {OUTFIT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600">Accessory</label>
                  <select
                    value={selected.visualDNA.accessory}
                    onChange={(e) =>
                      updateDNA(selected.id, { accessory: e.target.value as AccessoryType })
                    }
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2.5 py-1.5 text-xs text-zinc-900"
                  >
                    {ACCESSORY_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600">Build</label>
                  <select
                    value={selected.visualDNA.build}
                    onChange={(e) =>
                      updateDNA(selected.id, {
                        build: e.target.value as CharacterVisualDNA['build'],
                      })
                    }
                    className="mt-1 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2.5 py-1.5 text-xs capitalize text-zinc-900"
                  >
                    <option value="slender">Slender</option>
                    <option value="athletic">Athletic</option>
                    <option value="broad">Broad</option>
                    <option value="elder">Elder</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {(
                  [
                    ['skinTone', 'Skin'],
                    ['hairColor', 'Hair'],
                    ['eyeColor', 'Eyes'],
                    ['outfitPrimary', 'Outfit 1'],
                    ['outfitSecondary', 'Outfit 2'],
                    ['accessoryColor', 'Accessory'],
                  ] as [keyof CharacterVisualDNA, string][]
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-semibold text-zinc-600">{label}</label>
                    <input
                      type="color"
                      value={String(selected.visualDNA[key])}
                      onChange={(e) => updateDNA(selected.id, { [key]: e.target.value })}
                      className="mt-1 h-8 w-full cursor-pointer border border-[#D6D3CB] bg-white p-0.5"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
