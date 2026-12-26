import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, Mic, MicOff, RefreshCw, Send } from 'lucide-react';
import type {
  Character,
  ComicPanel,
  Genre,
  ScriptChatMessage,
  ScriptChatResult,
} from '../types/comic';
import { sendScriptChatMessage } from '../lib/api';

interface VoiceScriptChatProps {
  projectTitle: string;
  pageTitle: string;
  genre: Genre;
  panel: ComicPanel;
  characters: Character[];
  onApplyScript: (patch: {
    narration: string;
    sfx: string;
    bubbles: ComicPanel['bubbles'];
  }) => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceScriptChat({
  projectTitle,
  pageTitle,
  genre,
  panel,
  characters,
  onApplyScript,
}: VoiceScriptChatProps) {
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [micPermission, setMicPermission] = useState<'unknown' | 'prompt' | 'granted' | 'denied'>('unknown');
  const [interimText, setInterimText] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ScriptChatMessage[]>([]);
  const [lastPrompt, setLastPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draftResult, setDraftResult] = useState<ScriptChatResult | null>(null);
  const [editableScriptText, setEditableScriptText] = useState('');
  const [editableNarration, setEditableNarration] = useState('');
  const [editableSfx, setEditableSfx] = useState('');
  const [appliedNotice, setAppliedNotice] = useState(false);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    let statusObj: PermissionStatus | null = null;
    const handleChange = () => {
      if (!mountedRef.current || !statusObj) return;
      const next = statusObj.state;
      setMicPermission(next);
      if (next === 'granted') {
        setMicError(null);
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (!mountedRef.current) return;
          statusObj = status;
          setMicPermission(status.state);
          status.addEventListener('change', handleChange);
        })
        .catch(() => {
          // Permissions API query for microphone is unsupported in some browsers/iframes
        });
    }

    return () => {
      mountedRef.current = false;
      if (statusObj) {
        statusObj.removeEventListener('change', handleChange);
      }
    };
  }, []);

  // Stop listening cleanly when switching panels or unmounting
  useEffect(() => {
    setMessages([]);
    setDraftResult(null);
    setEditableScriptText('');
    setEditableNarration('');
    setEditableSfx('');
    setError(null);
    setAppliedNotice(false);
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop errors if recognition already ended
      }
    };
  }, [panel.id]);

  const stopStreamTracks = (stream: MediaStream | null) => {
    stream?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore track teardown errors
      }
    });
  };

  const requestMicrophonePermission = async (): Promise<boolean> => {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setMicError('Microphone access requires a secure HTTPS connection. Please open the published HTTPS URL or type below.');
      return false;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      // Fall back to SpeechRecognition triggering its own prompt when getUserMedia is unavailable
      return true;
    }

    setRequestingMic(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stopStreamTracks(stream);
        return false;
      }
      setMicPermission('granted');
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;
      const errName = err instanceof DOMException || err instanceof Error ? err.name : '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        setMicPermission('denied');
        setMicError('Microphone access was denied.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicError('No microphone was found on this device. Connect a mic or type your instructions below.');
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        setMicError('Your microphone is currently in use by another app or tab. Close it and try again.');
      } else {
        setMicError('Could not access the microphone. Check your browser permissions or type below.');
      }
      return false;
    } finally {
      stopStreamTracks(stream);
      if (mountedRef.current) {
        setRequestingMic(false);
      }
    }
  };

  const toggleMic = async () => {
    if (requestingMic) return;
    setMicError(null);

    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
      setInterimText('');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError('Speech-to-text dictation is not supported in this browser. Try Chrome or Edge, or type your instructions below.');
      return;
    }

    // Explicitly request browser microphone permission before starting recognition
    const granted = await requestMicrophonePermission();
    if (!granted || !mountedRef.current) return;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';

      rec.onresult = (event: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript ?? '';
          if (event.results[i].isFinal) {
            finalChunk += piece + ' ';
          } else {
            interimChunk += piece;
          }
        }
        if (finalChunk.trim()) {
          setInput((prev) => `${prev}${prev ? ' ' : ''}${finalChunk.trim()}`);
        }
        setInterimText(interimChunk);
      };

      rec.onerror = (event: any) => {
        const code = String(event?.error || '');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicPermission('denied');
          setMicError('Microphone access was denied.');
        } else if (code === 'audio-capture') {
          setMicError('No working microphone was detected. Check your input device and try again.');
        } else if (code === 'no-speech') {
          setMicError('No speech was detected. Click the mic and speak clearly, or type below.');
        } else if (code === 'network') {
          setMicError('Speech recognition needs an internet connection. Check your connection or type below.');
        } else if (code !== 'aborted') {
          setMicError(`Voice input paused (${code || 'error'}).`);
        }
        setListening(false);
        setInterimText('');
      };

      rec.onend = () => {
        setListening(false);
        setInterimText('');
      };

      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setMicError('Could not start voice recording. Try again or type your instructions below.');
      setListening(false);
    }
  };

  const submitMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || busy) return;

    if (listening) {
      recRef.current?.stop();
      setListening(false);
      setInterimText('');
    }

    setBusy(true);
    setError(null);
    setAppliedNotice(false);
    setLastPrompt(prompt);

    const userMsg: ScriptChatMessage = {
      id: `scu_${Date.now()}`,
      role: 'user',
      text: prompt,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');

    try {
      const result = await sendScriptChatMessage({
        message: prompt,
        history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        panel,
        pageTitle,
        projectTitle,
        genre,
        characters,
      });

      const assistantMsg: ScriptChatMessage = {
        id: `sca_${Date.now()}`,
        role: 'assistant',
        text: result.reply,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setDraftResult(result);
      setEditableScriptText(result.scriptText);
      setEditableNarration(result.narration);
      setEditableSfx(result.sfx);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate script.');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = () => {
    if (!draftResult) return;
    onApplyScript({
      narration: editableNarration,
      sfx: editableSfx,
      bubbles: draftResult.bubbles,
    });
    setAppliedNotice(true);
    window.setTimeout(() => setAppliedNotice(false), 2200);
  };

  return (
    <div className="border-t border-[#E4E2DC] pt-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-zinc-900">Voice Script Chat</h4>
          <p className="text-[11px] leading-snug text-zinc-500">
            Speak or type scene ideas and dialogue instructions to develop this panel&rsquo;s script.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={requestingMic}
          title={
            requestingMic
              ? 'Requesting microphone permission...'
              : listening
                ? 'Stop microphone'
                : 'Speak instruction'
          }
          aria-label={
            requestingMic
              ? 'Requesting microphone permission'
              : listening
                ? 'Stop microphone'
                : 'Speak instruction'
          }
          className={`flex h-8 w-8 shrink-0 items-center justify-center border transition-colors disabled:opacity-60 ${
            listening
              ? 'border-[#D93829] bg-[#D93829] text-white'
              : micPermission === 'denied'
                ? 'border-amber-600 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-[#D6D3CB] bg-white text-zinc-700 hover:border-zinc-900'
          }`}
        >
          {requestingMic ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : listening ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {requestingMic && (
        <div className="flex items-center gap-2 border border-[#E4E2DC] bg-[#FAFAF8] px-2.5 py-1.5 text-[11px] text-zinc-700">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin text-zinc-500" />
          <span>Waiting for browser microphone permission...</span>
        </div>
      )}

      {listening && (
        <div className="flex items-center gap-2 border border-[#D93829]/30 bg-[#FDF2F1] px-2.5 py-1.5 text-[11px] text-zinc-800">
          <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
            <span className="h-1.5 w-0.5 bg-[#D93829] animate-pulse" />
            <span className="h-3 w-0.5 bg-[#D93829] animate-pulse" />
            <span className="h-2 w-0.5 bg-[#D93829] animate-pulse" />
          </span>
          <span className="truncate">{interimText || 'Listening... speak your script idea'}</span>
        </div>
      )}

      {!speechSupported && !micError && (
        <p className="text-[11px] text-zinc-500">
          Voice dictation isn&rsquo;t available in this browser — type your instructions below.
        </p>
      )}

      {micPermission === 'denied' && (
        <div
          role="alert"
          className="space-y-2 border border-amber-300 bg-amber-50/90 p-2.5 text-[11px] leading-relaxed text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
            <div className="space-y-1">
              <p className="font-semibold">Microphone access is blocked</p>
              <p className="text-amber-900">
                To use voice input, enable the microphone for this site:
              </p>
              <ol className="list-decimal space-y-0.5 pl-4 text-amber-900">
                <li>Click the site info / lock icon in your browser address bar.</li>
                <li>Find <strong>Microphone</strong> and change it to <strong>Allow</strong>.</li>
                <li>Reload the page or click retry below. You can also type your script instructions anytime.</li>
              </ol>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void toggleMic()}
            className="inline-flex items-center gap-1 border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            <RefreshCw className="h-3 w-3" />
            Retry microphone
          </button>
        </div>
      )}

      {micError && micPermission !== 'denied' && (
        <p role="alert" className="text-[11px] text-amber-800">
          {micError}
        </p>
      )}

      {/* Conversation History */}
      {messages.length > 0 && (
        <div className="max-h-40 space-y-2 overflow-y-auto border border-[#E4E2DC] bg-[#FAFAF8] p-2.5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`text-[11px] leading-relaxed ${
                m.role === 'user' ? 'text-zinc-900 font-medium' : 'text-zinc-600'
              }`}
            >
              <span className="font-semibold text-zinc-500">
                {m.role === 'user' ? 'You: ' : 'Script AI: '}
              </span>
              {m.text}
            </div>
          ))}
        </div>
      )}

      {/* Voice / Text Input Composer */}
      <div className="space-y-2">
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submitMessage();
            }
          }}
          placeholder="Speak via mic or type: 'Have Mina whisper a warning while thunder cracks outside...'"
          className="w-full border border-[#D6D3CB] bg-[#FAFAF8] px-2.5 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => submitMessage()}
            disabled={!input.trim() || busy}
            className="flex flex-1 items-center justify-center gap-1.5 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            {busy ? 'Developing...' : 'Send to Script AI'}
          </button>
          {lastPrompt && (
            <button
              type="button"
              onClick={() => submitMessage(lastPrompt)}
              disabled={busy}
              title="Regenerate script"
              aria-label="Regenerate script"
              className="flex h-[30px] w-[30px] shrink-0 items-center justify-center border border-[#D6D3CB] bg-white text-zinc-700 hover:border-zinc-900 disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-[11px] font-medium text-red-700">{error}</p>}

      {/* Editable Generated Script Output */}
      {draftResult && (
        <div className="space-y-2 border border-[#E4E2DC] bg-[#FAFAF8] p-3">
          <label className="block text-[11px] font-semibold text-zinc-700">
            Generated script (editable)
          </label>
          <textarea
            rows={4}
            value={editableScriptText}
            onChange={(e) => setEditableScriptText(e.target.value)}
            className="w-full border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-zinc-900 focus:border-[#D93829] focus:outline-none"
          />

          <div className="grid grid-cols-[1fr_88px] gap-1.5">
            <input
              type="text"
              value={editableNarration}
              onChange={(e) => setEditableNarration(e.target.value)}
              placeholder="Caption narration"
              className="border border-[#D6D3CB] bg-white px-2 py-1 text-[11px] text-zinc-900 focus:border-[#D93829] focus:outline-none"
            />
            <input
              type="text"
              value={editableSfx}
              onChange={(e) => setEditableSfx(e.target.value)}
              placeholder="SFX"
              className="border border-[#D6D3CB] bg-white px-2 py-1 text-[11px] font-display font-bold uppercase text-zinc-900 focus:border-[#D93829] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleApply}
              className="flex flex-1 items-center justify-center gap-1.5 bg-[#D93829] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B92B1E]"
            >
              {appliedNotice ? <Check className="h-3.5 w-3.5" /> : null}
              {appliedNotice ? 'Applied to Panel' : 'Apply to Panel'}
            </button>
            <button
              type="button"
              onClick={() => submitMessage(lastPrompt || 'Offer an alternative take on this scene.')}
              disabled={busy}
              className="border border-[#D6D3CB] bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:border-zinc-900 disabled:opacity-40"
            >
              Regenerate
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
