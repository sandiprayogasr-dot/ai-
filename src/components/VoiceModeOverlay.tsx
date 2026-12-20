import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Volume2, VolumeX, X, Send, Loader2, Square } from 'lucide-react';
import { NeuksLogo } from './NeuksLogo';
import { getApiCandidates, isHtmlResponse } from '../lib/api';
import type { NeuksSettings } from '../lib/workspaceStore';

interface VoiceModeOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  settings: NeuksSettings;
  memoryFacts: string[];
  personaPrompt?: string;
  onExchangeComplete?: (userText: string, aiText: string) => void;
}

type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export const VoiceModeOverlay: React.FC<VoiceModeOverlayProps> = ({
  isOpen,
  onClose,
  settings,
  memoryFacts,
  personaPrompt,
  onExchangeComplete,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [transcript, setTranscript] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);

  const recognitionRef = useRef<any>(null);
  const abortRef = useRef<AbortController | null>(null);
  const turnHistoryRef = useRef<Array<{ role: 'user' | 'model'; content: string }>>([]);

  const stopSpeaking = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      stopSpeaking();
      abortRef.current?.abort();
      setVoiceState('idle');
      setErrorMsg('');
      return;
    }

    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    setSpeechSupported(Boolean(SpeechRec));
    setTranscript('');
    setAiReply('');
    setErrorMsg('');
  }, [isOpen, stopListening, stopSpeaking]);

  const speakText = useCallback(
    (text: string) => {
      if (muted || typeof window === 'undefined' || !window.speechSynthesis) {
        setVoiceState('idle');
        return;
      }
      stopSpeaking();
      const cleaned = text
        .replace(/```[\s\S]*?```/g, 'Kode ditampilkan di layar obrolan.')
        .replace(/[*#_`>~]/g, '')
        .trim();
      if (!cleaned) {
        setVoiceState('idle');
        return;
      }

      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = settings.language === 'en' ? 'en-US' : 'id-ID';
      utter.rate = Math.min(2, Math.max(0.6, settings.voiceRate || 1));
      utter.pitch = Math.min(1.8, Math.max(0.6, settings.voicePitch || 1));

      if (settings.voiceName) {
        const match = window.speechSynthesis
          .getVoices()
          .find((v) => v.name === settings.voiceName);
        if (match) utter.voice = match;
      } else {
        const langPrefix = settings.language === 'en' ? 'en' : 'id';
        const match = window.speechSynthesis
          .getVoices()
          .find((v) => v.lang.toLowerCase().startsWith(langPrefix));
        if (match) utter.voice = match;
      }

      utter.onstart = () => setVoiceState('speaking');
      utter.onend = () => setVoiceState('idle');
      utter.onerror = () => setVoiceState('idle');

      setVoiceState('speaking');
      window.speechSynthesis.speak(utter);
    },
    [muted, settings, stopSpeaking]
  );

  const sendVoiceTurn = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      stopListening();
      stopSpeaking();
      setTranscript(clean);
      setErrorMsg('');
      setVoiceState('thinking');

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const payload = {
          message: clean,
          history: turnHistoryRef.current.slice(-10),
          mode: 'voice',
          taskMode: 'obrolan',
          creativity: settings.creativity,
          responseLength: 'ringkas',
          language: settings.language,
          memoryItems: settings.memoryEnabled ? memoryFacts : [],
          personaPrompt,
          customModel: settings.model,
        };

        const candidates = getApiCandidates('/api/chat');
        let lastErr: Error | null = null;
        let resultText = '';

        for (const url of candidates) {
          try {
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              signal: controller.signal,
            });
            const raw = await res.text();
            if (isHtmlResponse(raw, res.headers.get('content-type'))) {
              throw new Error('Server API mengembalikan HTML.');
            }
            const data = raw ? JSON.parse(raw) : {};
            if (!res.ok) {
              throw new Error(data.message || `HTTP ${res.status}`);
            }
            resultText = String(data.text || '').trim();
            lastErr = null;
            break;
          } catch (err: any) {
            if (err?.name === 'AbortError') return;
            lastErr = err instanceof Error ? err : new Error(String(err));
          }
        }

        if (lastErr) throw lastErr;
        if (!resultText) {
          resultText = settings.language === 'en' ? 'I did not catch a response.' : 'Maaf, belum ada balasan.';
        }

        turnHistoryRef.current = [
          ...turnHistoryRef.current,
          { role: 'user' as const, content: clean },
          { role: 'model' as const, content: resultText },
        ].slice(-12);

        setAiReply(resultText);
        onExchangeComplete?.(clean, resultText);
        speakText(resultText);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setErrorMsg(err?.message || 'Gagal memproses percakapan suara.');
        setVoiceState('error');
      }
    },
    [
      memoryFacts,
      onExchangeComplete,
      personaPrompt,
      settings,
      speakText,
      stopListening,
      stopSpeaking,
    ]
  );

  const startListening = () => {
    setErrorMsg('');
    stopSpeaking();
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
      setErrorMsg('Browser ini tidak mendukung dikte suara otomatis. Gunakan kolom teks di bawah.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = settings.language === 'en' ? 'en-US' : 'id-ID';
      rec.interimResults = true;
      rec.continuous = false;

      let finalText = '';
      rec.onstart = () => {
        setVoiceState('listening');
        setTranscript('');
      };
      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        setTranscript((finalText + interim).trim());
      };
      rec.onerror = (event: any) => {
        if (event.error === 'no-speech') {
          setVoiceState('idle');
          setErrorMsg('Tidak ada suara terdeteksi. Coba bicara lebih dekat ke mikrofon.');
          return;
        }
        setErrorMsg(
          event.error === 'not-allowed'
            ? 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser Anda.'
            : `Gangguan mikrofon: ${event.error}`
        );
        setVoiceState('error');
      };
      rec.onend = () => {
        recognitionRef.current = null;
        if (finalText.trim()) {
          void sendVoiceTurn(finalText.trim());
        } else {
          setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setErrorMsg('Gagal mengaktifkan mikrofon.');
      setVoiceState('error');
    }
  };

  if (!isOpen) return null;

  const statusLabel: Record<VoiceState, string> = {
    idle: settings.language === 'en' ? 'Tap mic to speak' : 'Ketuk mikrofon untuk mulai bicara',
    listening: settings.language === 'en' ? 'Listening...' : 'Mendengarkan...',
    thinking: settings.language === 'en' ? 'Neuks AI is thinking...' : 'Neuks AI sedang berpikir...',
    speaking: settings.language === 'en' ? 'Speaking...' : 'Menjawab dengan suara...',
    error: settings.language === 'en' ? 'Try again' : 'Terjadi kendala',
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-bg/98 backdrop-blur-xl flex flex-col justify-between p-5 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Mode Suara Neuks AI"
    >
      {/* Top */}
      <div className="flex items-center justify-between max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <NeuksLogo size={26} />
          <span className="text-sm font-semibold text-text-main tracking-tight">Mode Suara</span>
        </div>
        <button
          type="button"
          onClick={() => {
            stopListening();
            stopSpeaking();
            abortRef.current?.abort();
            onClose();
          }}
          className="w-11 h-11 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup mode suara"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Orb & Transcript */}
      <div className="flex-1 flex flex-col items-center justify-center max-w-xl w-full mx-auto text-center gap-7 px-2">
        <div className="relative flex items-center justify-center">
          <div
            className={`w-36 h-36 sm:w-44 sm:h-44 rounded-full neuks-orb-glow opacity-35 blur-2xl transition-transform duration-500 ${
              voiceState === 'listening' || voiceState === 'speaking' ? 'scale-125' : 'scale-100'
            }`}
          />
          <div className="absolute w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-surface border border-text-secondary/15 flex items-center justify-center shadow-2xl">
            {voiceState === 'thinking' ? (
              <Loader2 className="w-9 h-9 text-text-main animate-spin" />
            ) : voiceState === 'listening' || voiceState === 'speaking' ? (
              <div className="flex items-center gap-1.5 h-10">
                {[0, 0.15, 0.3, 0.12, 0.25].map((delay, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 h-8 rounded-full bg-gradient-to-b from-blue-400 to-violet-400 neuks-voice-bar"
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
              </div>
            ) : (
              <NeuksLogo size={56} animated />
            )}
          </div>
        </div>

        <div className="space-y-2.5 min-h-[110px] w-full">
          <p className="text-xs font-medium text-text-secondary tracking-wide uppercase">
            {statusLabel[voiceState]}
          </p>
          {transcript && (
            <p className="text-sm text-text-secondary italic line-clamp-2">“{transcript}”</p>
          )}
          {aiReply && (
            <p className="text-base sm:text-lg font-medium text-text-main leading-relaxed max-h-40 overflow-y-auto scrollbar-thin px-1">
              {aiReply}
            </p>
          )}
          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="max-w-xl w-full mx-auto space-y-4">
        {!speechSupported && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualInput.trim()) return;
              const val = manualInput;
              setManualInput('');
              void sendVoiceTurn(val);
            }}
            className="flex items-center gap-2 bg-panel border border-text-secondary/15 rounded-full p-1.5 pl-4"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Ketik pesan untuk dijawab suara..."
              className="flex-1 bg-transparent text-sm text-text-main placeholder:text-text-secondary/60 outline-none"
            />
            <button
              type="submit"
              disabled={!manualInput.trim() || voiceState === 'thinking'}
              className="w-10 h-10 rounded-full bg-accent text-bg flex items-center justify-center cursor-pointer disabled:opacity-40"
              aria-label="Kirim"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => {
              if (!muted) stopSpeaking();
              setMuted((m) => !m);
            }}
            className="w-12 h-12 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center transition-colors cursor-pointer"
            title={muted ? 'Aktifkan suara' : 'Bisukan suara'}
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          {voiceState === 'listening' ? (
            <button
              type="button"
              onClick={stopListening}
              className="w-16 h-16 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg hover:bg-rose-400 transition-transform active:scale-95 cursor-pointer"
              aria-label="Berhenti mendengarkan"
            >
              <Square className="w-6 h-6 fill-current" />
            </button>
          ) : voiceState === 'speaking' ? (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setVoiceState('idle');
              }}
              className="w-16 h-16 rounded-full bg-accent text-bg flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
              aria-label="Hentikan suara"
            >
              <MicOff className="w-6 h-6" />
            </button>
          ) : (
            <button
              type="button"
              disabled={voiceState === 'thinking'}
              onClick={startListening}
              className="w-16 h-16 rounded-full bg-accent text-bg flex items-center justify-center shadow-lg hover:opacity-90 transition-transform active:scale-95 cursor-pointer disabled:opacity-40"
              aria-label="Mulai bicara"
            >
              <Mic className="w-7 h-7" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopListening();
              stopSpeaking();
              abortRef.current?.abort();
              onClose();
            }}
            className="w-12 h-12 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center transition-colors cursor-pointer"
            title="Selesai"
            aria-label="Selesai mode suara"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
