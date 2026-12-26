import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import type { ComicProject } from '../types/comic';

interface VoiceAssistantViewProps {
  project: ComicProject;
  generatingComic?: boolean;
  onCreateComicFromVoice?: (params: any) => void;
  authorName?: string;
}

interface NarrationLine {
  id: string;
  section: string;
  label: string;
  text: string;
}

function getLanguageDisplayName(langTag: string): string {
  const base = langTag.split('-')[0] || langTag;
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'language' });
    return names.of(base) ?? langTag;
  } catch {
    return langTag;
  }
}

function buildNarrationLines(
  project: ComicProject,
  scope: 'all' | 'chapter' | 'page',
  selectedId: string
): NarrationLine[] {
  const lines: NarrationLine[] = [];

  if (scope === 'all') {
    lines.push({
      id: 'cover_title',
      section: 'Cover',
      label: 'Title',
      text: project.cover.title || project.title,
    });
    if (project.cover.tagline?.trim()) {
      lines.push({
        id: 'cover_tagline',
        section: 'Cover',
        label: 'Tagline',
        text: project.cover.tagline,
      });
    }
  }

  const targetPages =
    scope === 'page'
      ? project.pages.filter((p) => p.id === selectedId)
      : scope === 'chapter'
        ? project.pages.filter((p) => p.chapterId === selectedId)
        : project.pages;

  let lastChapterId = '';
  for (const page of targetPages) {
    if (page.chapterId !== lastChapterId) {
      const chap = project.chapters.find((c) => c.id === page.chapterId);
      if (chap) {
        lines.push({
          id: `chap_${chap.id}`,
          section: `Chapter ${chap.number}`,
          label: `Chapter ${chap.number}`,
          text: chap.title,
        });
        if (chap.summary?.trim() && scope !== 'page') {
          lines.push({
            id: `chap_sum_${chap.id}`,
            section: `Chapter ${chap.number}`,
            label: 'Summary',
            text: chap.summary,
          });
        }
      }
      lastChapterId = page.chapterId;
    }

    if (page.sceneTitle?.trim()) {
      lines.push({
        id: `pg_title_${page.id}`,
        section: `Page ${page.pageNumber}`,
        label: `Page ${page.pageNumber}`,
        text: page.sceneTitle,
      });
    }

    for (let i = 0; i < page.panels.length; i++) {
      const panel = page.panels[i];
      const panelLabel = `Page ${page.pageNumber} · Panel ${i + 1}`;
      if (panel.narration.trim()) {
        lines.push({
          id: `nar_${panel.id}`,
          section: panelLabel,
          label: 'Narration',
          text: panel.narration,
        });
      }
      for (const bubble of panel.bubbles) {
        if (bubble.text.trim()) {
          lines.push({
            id: `bub_${bubble.id}`,
            section: panelLabel,
            label: bubble.speakerName || 'Dialogue',
            text: bubble.text,
          });
        }
      }
      if (panel.sfx.trim()) {
        lines.push({
          id: `sfx_${panel.id}`,
          section: panelLabel,
          label: 'Sound Effect',
          text: panel.sfx,
        });
      }
    }
  }

  return lines;
}

export function VoiceAssistantView({ project }: VoiceAssistantViewProps) {
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [scope, setScope] = useState<'all' | 'chapter' | 'page'>('all');
  const [selectedChapterId, setSelectedChapterId] = useState(project.chapters[0]?.id ?? '');
  const [selectedPageId, setSelectedPageId] = useState(project.pages[0]?.id ?? '');

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedLang, setSelectedLang] = useState<string>('all');
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [rate, setRate] = useState<number>(1);

  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const stoppedRef = useRef(false);
  const queueRef = useRef<NarrationLine[]>([]);

  const targetId = scope === 'chapter' ? selectedChapterId : scope === 'page' ? selectedPageId : '';
  const lines = useMemo(
    () => buildNarrationLines(project, scope, targetId),
    [project, scope, targetId]
  );

  // Build available language options dynamically from browser speech synthesis voices
  const languageOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const v of voices) {
      const code = (v.lang || 'en').split('-')[0].toLowerCase();
      if (!map.has(code)) {
        map.set(code, getLanguageDisplayName(code));
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, label]) => ({ code, label }));
  }, [voices]);

  const filteredVoices = useMemo(() => {
    if (selectedLang === 'all') return voices;
    return voices.filter((v) => (v.lang || '').toLowerCase().startsWith(selectedLang.toLowerCase()));
  }, [voices, selectedLang]);

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        const preferred = list.find((v) => v.lang.toLowerCase().startsWith('en')) ?? list[0];
        setSelectedVoiceUri(preferred.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      stoppedRef.current = true;
      window.speechSynthesis.cancel();
    };
  }, [ttsSupported, selectedVoiceUri]);

  // Keep selected voice valid when language filter changes
  useEffect(() => {
    if (filteredVoices.length === 0) return;
    if (!filteredVoices.some((v) => v.voiceURI === selectedVoiceUri)) {
      setSelectedVoiceUri(filteredVoices[0].voiceURI);
    }
  }, [filteredVoices, selectedVoiceUri]);

  // Stop narration when switching projects or scope
  useEffect(() => {
    stoppedRef.current = true;
    if (ttsSupported) window.speechSynthesis.cancel();
    setStatus('idle');
    setActiveIndex(-1);
  }, [project.id, scope, selectedChapterId, selectedPageId, ttsSupported]);

  const handleStop = () => {
    stoppedRef.current = true;
    if (ttsSupported) window.speechSynthesis.cancel();
    setStatus('idle');
    setActiveIndex(-1);
  };

  const startFromIndex = (startIdx: number) => {
    if (!ttsSupported || lines.length === 0) return;
    stoppedRef.current = true;
    window.speechSynthesis.cancel();

    stoppedRef.current = false;
    queueRef.current = lines;
    setStatus('playing');

    const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceUri);

    const speakStep = (idx: number) => {
      if (stoppedRef.current || idx >= queueRef.current.length) {
        setStatus('idle');
        setActiveIndex(-1);
        return;
      }
      setActiveIndex(idx);
      const item = queueRef.current[idx];
      // Reads the exact original text verbatim without modifying story content
      const utterance = new SpeechSynthesisUtterance(item.text);
      utterance.rate = rate;
      if (chosenVoice) {
        utterance.voice = chosenVoice;
        utterance.lang = chosenVoice.lang;
      } else if (selectedLang !== 'all') {
        utterance.lang = selectedLang;
      }
      utterance.onend = () => speakStep(idx + 1);
      utterance.onerror = () => speakStep(idx + 1);
      window.speechSynthesis.speak(utterance);
    };

    window.setTimeout(() => speakStep(startIdx), 30);
  };

  const handlePause = () => {
    if (!ttsSupported || status !== 'playing') return;
    window.speechSynthesis.pause();
    setStatus('paused');
  };

  const handleResume = () => {
    if (!ttsSupported || status !== 'paused') return;
    window.speechSynthesis.resume();
    setStatus('playing');
  };

  const activeLine = activeIndex >= 0 ? lines[activeIndex] : null;

  return (
    <div className="mx-auto max-w-[1160px] px-6 py-8 sm:py-10">
      <div className="mb-8 border-b border-[#E4E2DC] pb-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-zinc-900">
          Voice Narration Assistant
        </h1>
        <p className="mt-1.5 text-sm text-zinc-600">
          Listen to <span className="font-semibold text-zinc-900">{project.title}</span> read aloud across chapters, pages, and dialogues. Original story text is never modified.
        </p>
      </div>

      {!ttsSupported ? (
        <div className="border border-[#E4E2DC] bg-white p-8 text-center text-sm text-zinc-600">
          Speech synthesis narration is not supported in this browser.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Playback & Voice Controls */}
          <section className="space-y-6 lg:col-span-5">
            <div className="border border-[#E4E2DC] bg-white p-6 paper-shadow space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Narration Controls
                </h2>
                <Volume2 className="h-5 w-5 text-zinc-400" />
              </div>

              {/* Scope Picker */}
              <div>
                <span className="block text-xs font-semibold text-zinc-700 mb-2">
                  What to narrate
                </span>
                <div className="grid grid-cols-3 border border-[#D6D3CB] bg-[#F7F6F2] p-0.5">
                  {(
                    [
                      ['all', 'Full Comic'],
                      ['chapter', 'Chapter'],
                      ['page', 'Page'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setScope(id)}
                      className={`py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        scope === id
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {scope === 'chapter' && (
                  <select
                    aria-label="Select chapter"
                    value={selectedChapterId}
                    onChange={(e) => setSelectedChapterId(e.target.value)}
                    className="mt-2.5 h-10 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  >
                    {project.chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Chapter {c.number}: {c.title}
                      </option>
                    ))}
                  </select>
                )}

                {scope === 'page' && (
                  <select
                    aria-label="Select page"
                    value={selectedPageId}
                    onChange={(e) => setSelectedPageId(e.target.value)}
                    className="mt-2.5 h-10 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  >
                    {project.pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        Page {p.pageNumber}: {p.sceneTitle}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Language, Voice & Speed */}
              <div className="space-y-3 border-t border-[#E4E2DC] pt-4">
                <div>
                  <label htmlFor="narrate-lang" className="block text-xs font-semibold text-zinc-700">
                    Language
                  </label>
                  <select
                    id="narrate-lang"
                    value={selectedLang}
                    onChange={(e) => setSelectedLang(e.target.value)}
                    className="mt-1 h-10 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  >
                    <option value="all">All available languages</option>
                    {languageOptions.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="narrate-voice" className="block text-xs font-semibold text-zinc-700">
                    Voice
                  </label>
                  <select
                    id="narrate-voice"
                    value={selectedVoiceUri}
                    onChange={(e) => setSelectedVoiceUri(e.target.value)}
                    className="mt-1 h-10 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3 text-sm text-zinc-900 focus:border-[#D93829] focus:outline-none"
                  >
                    {filteredVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="narrate-speed" className="flex justify-between text-xs font-semibold text-zinc-700">
                    <span>Narration speed</span>
                    <span className="font-mono tabular-nums">{rate.toFixed(2)}×</span>
                  </label>
                  <input
                    id="narrate-speed"
                    type="range"
                    min={0.75}
                    max={1.5}
                    step={0.05}
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    className="mt-2 w-full accent-[#D93829]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-500 tabular-nums">
                    <span>0.75×</span>
                    <span>1.00×</span>
                    <span>1.25×</span>
                    <span>1.50×</span>
                  </div>
                </div>
              </div>

              {/* Explicit Play / Pause / Resume / Stop Buttons */}
              <div className="grid grid-cols-2 gap-2.5 border-t border-[#E4E2DC] pt-4">
                <button
                  type="button"
                  onClick={() => startFromIndex(0)}
                  disabled={lines.length === 0}
                  className="inline-flex h-10 items-center justify-center gap-2 bg-[#D93829] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  Play
                </button>

                <button
                  type="button"
                  onClick={handleStop}
                  disabled={status === 'idle'}
                  className="inline-flex h-10 items-center justify-center gap-2 border border-[#D6D3CB] bg-white px-4 text-sm font-semibold text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-40 whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </button>

                <button
                  type="button"
                  onClick={handlePause}
                  disabled={status !== 'playing'}
                  className="inline-flex h-10 items-center justify-center gap-2 border border-[#D6D3CB] bg-white px-4 text-sm font-semibold text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-40 whitespace-nowrap"
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </button>

                <button
                  type="button"
                  onClick={handleResume}
                  disabled={status !== 'paused'}
                  className="inline-flex h-10 items-center justify-center gap-2 border border-[#D6D3CB] bg-white px-4 text-sm font-semibold text-zinc-800 transition-colors hover:border-zinc-900 disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  Resume
                </button>
              </div>

              {activeLine && (
                <div className="border border-[#E4E2DC] bg-[#FDF2F1] p-3.5">
                  <p className="font-mono text-[10px] font-semibold text-[#B92B1E]">
                    {status === 'paused' ? 'Paused' : 'Reading'} · {activeLine.section} ·{' '}
                    {activeLine.label}
                  </p>
                  <p className="mt-1 text-sm font-medium leading-relaxed text-zinc-900">
                    {activeLine.text}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Right: Read-Only Original Comic Script Transcript */}
          <section className="lg:col-span-7">
            <div className="border border-[#E4E2DC] bg-white p-6">
              <div className="mb-4 flex items-baseline justify-between gap-3 border-b border-[#E4E2DC] pb-3">
                <h2 className="font-display text-lg font-bold text-zinc-900">
                  Original Story Script
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {lines.length} {lines.length === 1 ? 'line' : 'lines'} · Click any line to play
                </span>
              </div>

              {lines.length === 0 ? (
                <p className="py-10 text-center text-sm text-zinc-500">
                  No story text found in the selected section yet.
                </p>
              ) : (
                <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
                  {lines.map((line, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={line.id}
                        type="button"
                        onClick={() => startFromIndex(idx)}
                        className={`block w-full border px-4 py-3 text-left transition-colors ${
                          isActive
                            ? 'border-[#D93829] bg-[#FDF2F1] text-zinc-950'
                            : 'border-[#E4E2DC] bg-[#FAFAF8] text-zinc-800 hover:border-zinc-400 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                          <span className="font-semibold text-zinc-700">{line.label}</span>
                          <span className="font-mono">{line.section}</span>
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-zinc-900">{line.text}</p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
