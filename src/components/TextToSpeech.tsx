import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Square,
  Sliders,
  Settings,
  Trash2,
  X,
  Sparkles,
  Mic,
  Languages,
} from 'lucide-react';
import { motion } from 'motion/react';

interface TTSProp {
  onBack: () => void;
  theme: string;
}

interface TTSHistoryItem {
  id: string;
  text: string;
  voiceName: string;
  lang: string;
  speed: number;
  pitch: number;
  timestamp: string;
}

const TEXT_PRESETS = [
  {
    label: 'Sambutan Selamat Datang',
    text: 'Selamat datang di Studio Suara Neuks AI by Sanzz. Saya siap membantu produktivitas harian Anda dengan suara yang jelas dan natural.',
  },
  {
    label: 'Notifikasi Render Selesai',
    text: 'Proses kompilasi video telah selesai. File siap diputar dan diunduh ke perangkat Anda.',
  },
  {
    label: 'Kutipan Kreativitas',
    text: 'Teknologi terbaik adalah teknologi yang menyederhanakan pekerjaan rumit dan membuka ruang lebih luas untuk berkarya.',
  },
  {
    label: 'Penutup Presentasi',
    text: 'Terima kasih atas perhatian Anda. Mari lanjutkan kolaborasi dan bangun solusi berdampak berikutnya.',
  },
];

export default function TextToSpeech({ onBack }: TTSProp) {
  const [text, setText] = useState<string>(
    'Halo! Selamat datang di Studio Suara Neuks AI by Sanzz. Ketik kalimat apa saja di sini lalu tekan tombol Mulai Bicara untuk mendengarkannya.'
  );
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [pitch, setPitch] = useState<number>(1.0);
  const [rate, setRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [history, setHistory] = useState<TTSHistoryItem[]>([]);
  const [activeVisualId, setActiveVisualId] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);

  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const loadVoices = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices().filter((v) => v.name);
      const sorted = [...voices].sort((a, b) => {
        const aIndo = a.lang.startsWith('id') ? 1 : 0;
        const bIndo = b.lang.startsWith('id') ? 1 : 0;
        if (aIndo !== bIndo) return bIndo - aIndo;
        return a.name.localeCompare(b.name);
      });

      setAvailableVoices(sorted);

      setSelectedVoice((prev) => {
        if (prev && sorted.some((v) => v.name === prev.name)) return prev;
        return sorted.find((v) => v.lang.startsWith('id')) || sorted[0] || null;
      });
    }
  };

  useEffect(() => {
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    try {
      const saved = localStorage.getItem('nexus_tts_history');
      if (saved) setHistory(JSON.parse(saved));
    } catch (e) {
      console.error('Failed to load TTS history', e);
    }

    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isPlaying && !isPaused) {
      interval = setInterval(() => {
        setActiveVisualId((prev) => (prev + 1) % 18);
      }, 80);
    } else {
      setActiveVisualId(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlaying, isPaused]);

  const handleSpeak = () => {
    if (!text.trim()) {
      setNotice('Masukkan teks terlebih dahulu sebelum memutar suara.');
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setNotice('Browser Anda belum mendukung fitur Web Speech Synthesis.');
      return;
    }

    setNotice(null);
    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    if (selectedVoice) u.voice = selectedVoice;
    u.pitch = pitch;
    u.rate = rate;
    u.volume = volume;

    u.onstart = () => {
      setIsPlaying(true);
      setIsPaused(false);
    };

    u.onend = () => {
      setIsPlaying(false);
      setIsPaused(false);
    };

    u.onerror = () => {
      setIsPlaying(false);
      setIsPaused(false);
    };

    currentUtteranceRef.current = u;
    window.speechSynthesis.speak(u);

    const newHistory: TTSHistoryItem = {
      id: `tts_${Date.now()}`,
      text: text.slice(0, 140) + (text.length > 140 ? '...' : ''),
      voiceName: selectedVoice?.name || 'System Default',
      lang: selectedVoice?.lang || 'id-ID',
      speed: rate,
      pitch: pitch,
      timestamp: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }),
    };

    setHistory((prev) => {
      const updated = [newHistory, ...prev].slice(0, 24);
      try {
        localStorage.setItem('nexus_tts_history', JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to save TTS history', e);
      }
      return updated;
    });
  };

  const handlePauseResume = () => {
    if (!('speechSynthesis' in window) || !isPlaying) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const handleStop = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setIsPlaying(false);
    setIsPaused(false);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => {
      const updated = prev.filter((h) => h.id !== id);
      try {
        localStorage.setItem('nexus_tts_history', JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to update TTS history', e);
      }
      return updated;
    });
  };

  return (
    <div className="fixed inset-0 bg-bg z-50 overflow-y-auto flex flex-col md:flex-row min-w-0 transition-colors duration-200">
      {/* Control Panel (Left) */}
      <div className="w-full md:w-[440px] lg:w-[460px] border-b md:border-b-0 md:border-r border-text-secondary/15 flex flex-col bg-surface p-5 shrink-0">
        <div className="flex items-center justify-between border-b border-text-secondary/10 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-accent rounded-xl flex items-center justify-center text-bg">
              <Mic size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-text-main tracking-tight">Studio Suara (TTS)</h3>
              <p className="text-xs text-text-secondary">Sintesis Teks ke Ucapan</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 border border-text-secondary/15 hover:bg-panel rounded-xl text-text-secondary hover:text-text-main transition-colors cursor-pointer text-xs font-semibold flex items-center gap-1.5"
          >
            <X size={14} />
            <span>Kembali</span>
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto pr-1 scrollbar-thin">
          {notice && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-600 dark:text-amber-400">
              {notice}
            </div>
          )}

          {/* Text Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                <Languages size={14} className="text-accent" />
                Teks untuk Dibacakan
              </label>
              <button
                type="button"
                onClick={() => setText('')}
                className="text-xs text-rose-500 hover:underline font-medium cursor-pointer"
              >
                Kosongkan
              </button>
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ketik kalimat atau paragraf yang ingin diubah menjadi suara..."
              className="w-full bg-bg border border-text-secondary/20 rounded-xl px-3.5 py-3 text-text-main text-xs font-medium placeholder:text-text-secondary/45 outline-none focus:border-accent min-h-[130px] resize-none leading-relaxed"
            />
          </div>

          {/* Template Presets */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-text-secondary">Template Cepat</span>
            <div className="grid grid-cols-2 gap-2">
              {TEXT_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setText(p.text)}
                  className="p-2.5 border border-text-secondary/15 hover:border-accent/50 rounded-xl bg-panel text-xs font-medium text-text-secondary hover:text-text-main text-left truncate cursor-pointer transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
              <Settings size={14} className="text-accent" />
              Pilih Suara ({availableVoices.length} tersedia)
            </label>

            <select
              value={selectedVoice?.name || ''}
              onChange={(e) => {
                const voice = availableVoices.find((v) => v.name === e.target.value);
                if (voice) setSelectedVoice(voice);
              }}
              className="w-full bg-bg border border-text-secondary/20 rounded-xl px-3 py-2.5 text-text-main text-xs font-medium outline-none cursor-pointer focus:border-accent"
            >
              {availableVoices.length === 0 ? (
                <option value="">Suara Bawaan Browser</option>
              ) : (
                availableVoices.map((v, i) => (
                  <option key={i} value={v.name}>
                    {v.name.replace('Google', '').trim()} ({v.lang})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Sliders */}
          <div className="bg-panel border border-text-secondary/10 rounded-2xl p-4 space-y-4">
            <h4 className="text-xs font-bold text-text-main flex items-center gap-1.5 border-b border-text-secondary/10 pb-2.5">
              <Sliders size={13} className="text-accent" />
              Pengaturan Vokal
            </h4>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Kecepatan Bicara</span>
                <span className="font-mono font-semibold text-text-main">{rate.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={rate}
                onChange={(e) => setRate(parseFloat(e.target.value))}
                className="w-full accent-accent bg-surface h-1.5 cursor-pointer rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Tinggi Nada (Pitch)</span>
                <span className="font-mono font-semibold text-text-main">{pitch.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={pitch}
                onChange={(e) => setPitch(parseFloat(e.target.value))}
                className="w-full accent-accent bg-surface h-1.5 cursor-pointer rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-secondary">
                <span>Volume Audio</span>
                <span className="font-mono font-semibold text-text-main">{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-full accent-accent bg-surface h-1.5 cursor-pointer rounded-lg"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-1">
            {!isPlaying ? (
              <button
                type="button"
                onClick={handleSpeak}
                className="w-full flex items-center justify-center gap-2 bg-accent text-bg hover:opacity-90 font-semibold py-3.5 px-6 rounded-xl transition-all cursor-pointer text-xs shadow-sm"
              >
                <Sparkles size={15} />
                <span>Mulai Sintesis Suara</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePauseResume}
                  className="flex items-center justify-center gap-1.5 bg-panel text-text-main hover:bg-card border border-text-secondary/15 font-semibold py-3 px-4 rounded-xl transition-all cursor-pointer text-xs"
                >
                  {isPaused ? <Play size={14} /> : <Pause size={14} />}
                  <span>{isPaused ? 'Lanjutkan' : 'Jeda'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  className="flex items-center justify-center gap-1.5 bg-rose-600 text-white hover:bg-rose-700 font-semibold py-3 px-4 rounded-xl transition-all cursor-pointer text-xs"
                >
                  <Square size={13} fill="currentColor" />
                  <span>Hentikan</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Output Visualizer Area (Right Panel) */}
      <div className="flex-1 flex flex-col min-w-0 bg-bg">
        <div className="h-14 border-b border-text-secondary/15 flex items-center px-6 justify-between bg-surface/60 backdrop-blur-md sticky top-0 z-10">
          <span className="text-xs font-semibold text-text-main">Pratinjau Gelombang Suara</span>
          <span className="text-xs font-mono text-text-secondary">
            {isPlaying ? (isPaused ? 'Dijeda' : 'Sedang Membacakan') : 'Siap'}
          </span>
        </div>

        <div className="flex-1 flex flex-col justify-center items-center p-6 md:p-10">
          <div className="text-center w-full max-w-lg mb-6">
            <h3 className="text-lg font-bold text-text-main tracking-tight mb-1">Visualizer Vokal</h3>
            <p className="text-xs text-text-secondary mb-6">
              Frekuensi suara otomatis bergerak saat audio dibacakan.
            </p>

            <div className="h-44 bg-surface border border-text-secondary/15 rounded-3xl flex items-center justify-center gap-1.5 px-10 relative overflow-hidden shadow-md">
              {[...Array(18)].map((_, i) => {
                const stepOffset = Math.abs(i - 9);
                let height = 10;
                if (isPlaying && !isPaused) {
                  const multiplier = Math.sin((activeVisualId + i) * 0.7) * 0.5 + 0.55;
                  height = 14 + multiplier * (76 - stepOffset * 3.5);
                }

                return (
                  <motion.div
                    key={i}
                    animate={{ height: `${height}px` }}
                    transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                    style={{ width: '5px', borderRadius: '999px' }}
                    className={
                      isPlaying && !isPaused ? 'bg-accent' : 'bg-text-secondary/20'
                    }
                  />
                );
              })}

              <div className="absolute bottom-3.5 left-5 right-5 flex items-center justify-between text-[11px] font-mono text-text-secondary">
                <span className="truncate">{selectedVoice?.name.slice(0, 24).trim() || 'Default'}</span>
                <span>{selectedVoice?.lang || 'id-ID'}</span>
              </div>
            </div>
          </div>

          <div className="w-full max-w-lg p-5 bg-surface border border-text-secondary/15 rounded-2xl">
            <p className="text-[11px] font-mono text-text-secondary mb-1.5">Teks Aktif</p>
            <p className="text-xs text-text-main leading-relaxed">
              {text || 'Tidak ada teks untuk diproses.'}
            </p>
          </div>
        </div>

        {history.length > 0 && (
          <div className="border-t border-text-secondary/15 bg-surface/60 p-4 shrink-0">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-xs font-semibold text-text-secondary">Riwayat Sintesis ({history.length})</span>
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  localStorage.removeItem('nexus_tts_history');
                }}
                className="text-xs text-rose-500 hover:underline font-medium cursor-pointer"
              >
                Hapus Semua
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto py-1 scrollbar-thin">
              {history.map((h) => (
                <div
                  key={h.id}
                  onClick={() => setText(h.text)}
                  className="w-56 bg-surface border border-text-secondary/15 hover:border-accent/50 rounded-xl p-3 shrink-0 cursor-pointer transition-all flex flex-col gap-2 relative group justify-between"
                >
                  <p className="text-xs text-text-main font-medium line-clamp-2 leading-relaxed pr-5">
                    "{h.text}"
                  </p>
                  <div className="flex items-center justify-between pt-1.5 border-t border-text-secondary/10 font-mono text-[10px] text-text-secondary">
                    <span className="truncate max-w-[115px] font-semibold text-text-main">
                      {h.voiceName.replace('Google', '').trim()}
                    </span>
                    <span>
                      {h.speed}x · {h.pitch}x
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteHistory(h.id);
                    }}
                    className="absolute top-2.5 right-2 p-1 text-text-secondary hover:text-rose-500 rounded-md opacity-70 sm:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    title="Hapus"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
