import React, { useState, useEffect } from 'react';
import {
  X,
  Sun,
  Moon,
  Monitor,
  Sparkles,
  Volume2,
  Brain,
  ShieldCheck,
  Server,
  Trash2,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  getConfiguredBackendUrl,
  setConfiguredBackendUrl,
  buildApiUrl,
  isHtmlResponse,
} from '../lib/api';
import type {
  AppLanguage,
  CreativityPreset,
  MemoryFact,
  NeuksSettings,
  ResponseLength,
  ThemePreference,
} from '../lib/workspaceStore';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: NeuksSettings;
  onUpdateSettings: (partial: Partial<NeuksSettings>) => void;
  onThemeChange: (pref: ThemePreference) => void;
  memoryFacts: MemoryFact[];
  onAddMemory: (text: string) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemory: () => void;
  onClearWorkspace: () => void;
  onClearAllConversations: () => void;
  isGuest: boolean;
}

type TabKey = 'umum' | 'ai' | 'suara' | 'memori' | 'privasi' | 'backend';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onThemeChange,
  memoryFacts,
  onAddMemory,
  onDeleteMemory,
  onClearMemory,
  onClearWorkspace,
  onClearAllConversations,
  isGuest,
}) => {
  const [tab, setTab] = useState<TabKey>('umum');
  const [newMemory, setNewMemory] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [backendUrl, setBackendUrl] = useState(() => getConfiguredBackendUrl());
  const [backendStatus, setBackendStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [backendMessage, setBackendMessage] = useState('');
  const [confirmClearChats, setConfirmClearChats] = useState(false);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.speechSynthesis) return;
    const load = () => setVoices(window.speechSynthesis.getVoices() || []);
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }, [isOpen]);

  if (!isOpen) return null;

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'umum', label: 'Umum', icon: <Sun className="w-3.5 h-3.5" /> },
    { key: 'ai', label: 'Model & Gaya', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { key: 'suara', label: 'Suara', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { key: 'memori', label: 'Memori', icon: <Brain className="w-3.5 h-3.5" /> },
    { key: 'privasi', label: 'Privasi', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { key: 'backend', label: 'Server', icon: <Server className="w-3.5 h-3.5" /> },
  ];

  const handleTestBackend = async () => {
    setBackendStatus('testing');
    setBackendMessage('');
    try {
      const target = backendUrl.trim().replace(/\/+$/, '');
      const url = target ? `${target}/api/health` : buildApiUrl('/api/health');
      const res = await fetch(url, { method: 'GET' });
      const raw = await res.text();
      if (isHtmlResponse(raw, res.headers.get('content-type'))) {
        throw new Error('Server mengembalikan halaman HTML, bukan JSON API.');
      }
      const data = raw ? JSON.parse(raw) : {};
      if (!res.ok || !data.ok) throw new Error(data.message || `HTTP ${res.status}`);
      setBackendStatus('ok');
      setBackendMessage(`Terhubung ke ${data.app || 'Neuks AI'} (${data.hasGeminiKey ? 'API aktif' : 'Key belum diatur'}).`);
    } catch (err: any) {
      setBackendStatus('error');
      setBackendMessage(err?.message || 'Gagal menghubungi server API.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Neuks AI"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-2xl bg-surface border border-text-secondary/15 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-text-secondary/12 shrink-0">
          <div>
            <h2 className="text-sm font-bold text-text-main">Pengaturan</h2>
            <p className="text-[11px] text-text-secondary">Tema, perilaku AI, suara, memori & privasi</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center cursor-pointer"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Horizontal Tab Strip */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-text-secondary/10 overflow-x-auto no-scrollbar shrink-0">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`h-9 px-3.5 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                tab === t.key
                  ? 'bg-accent text-bg'
                  : 'bg-panel text-text-secondary hover:text-text-main'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
          {tab === 'umum' && (
            <>
              <div className="space-y-2.5">
                <label className="text-xs font-bold text-text-main">Tema Tampilan</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'dark', label: 'Gelap', icon: <Moon className="w-4 h-4" /> },
                      { key: 'light', label: 'Terang', icon: <Sun className="w-4 h-4" /> },
                      { key: 'system', label: 'Sistem', icon: <Monitor className="w-4 h-4" /> },
                    ] as Array<{ key: ThemePreference; label: string; icon: React.ReactNode }>
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ themePreference: item.key });
                        onThemeChange(item.key);
                      }}
                      className={`h-20 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        settings.themePreference === item.key
                          ? 'bg-card border-text-main/50 text-text-main'
                          : 'bg-panel border-text-secondary/12 text-text-secondary hover:text-text-main'
                      }`}
                    >
                      {item.icon}
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-bold text-text-main">Bahasa Aplikasi & Jawaban AI</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'id', label: 'Bahasa Indonesia' },
                      { key: 'en', label: 'English' },
                    ] as Array<{ key: AppLanguage; label: string }>
                  ).map((lang) => (
                    <button
                      key={lang.key}
                      type="button"
                      onClick={() => onUpdateSettings({ language: lang.key })}
                      className={`h-11 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        settings.language === lang.key
                          ? 'bg-accent text-bg border-accent'
                          : 'bg-panel text-text-secondary border-text-secondary/12 hover:text-text-main'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-panel border border-text-secondary/12 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-text-main">Neuks AI by Sanzz</div>
                  <div className="text-text-secondary">Dikembangkan oleh Sandi Prayoga</div>
                </div>
                <span className="text-text-secondary font-mono">v4.0</span>
              </div>
            </>
          )}

          {tab === 'ai' && (
            <>
              <div className="space-y-2">
                <label className="text-xs font-bold text-text-main">Mesin Penalaran Neuks AI</label>
                <div className="space-y-2">
                  {[
                    {
                      id: 'auto',
                      name: 'Neuks Auto (Direkomendasikan)',
                      desc: 'Memilih kecepatan dan kedalaman terbaik secara otomatis.',
                    },
                    {
                      id: 'gemini-helium',
                      name: 'Neuks Core',
                      desc: 'Seimbang untuk obrolan, coding, riset, edukasi & multimodal.',
                    },
                    {
                      id: 'gemini-4-hydrogen',
                      name: 'Neuks Deep Think',
                      desc: 'Penalaran mendalam untuk arsitektur kode & pemecahan masalah kompleks.',
                    },
                    {
                      id: 'gemini-3.5-flash-lite',
                      name: 'Neuks Lite',
                      desc: 'Sangat cepat & hemat untuk tanya-jawab singkat.',
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ model: m.id })}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                        settings.model === m.id
                          ? 'bg-card border-text-main/45'
                          : 'bg-panel border-text-secondary/12 hover:bg-card'
                      }`}
                    >
                      <div className="text-xs font-bold text-text-main">{m.name}</div>
                      <div className="text-[11px] text-text-secondary mt-0.5">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-text-main">Gaya Penalaran & Kreativitas</label>
                <div className="grid grid-cols-3 gap-1.5 bg-panel p-1 rounded-xl">
                  {(
                    [
                      { key: 'fokus', label: 'Fokus' },
                      { key: 'seimbang', label: 'Seimbang' },
                      { key: 'kreatif', label: 'Kreatif' },
                    ] as Array<{ key: CreativityPreset; label: string }>
                  ).map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => onUpdateSettings({ creativity: c.key })}
                      className={`py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        settings.creativity === c.key ? 'bg-accent text-bg' : 'text-text-secondary hover:text-text-main'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-text-main">Panjang Jawaban</label>
                <div className="grid grid-cols-3 gap-1.5 bg-panel p-1 rounded-xl">
                  {(
                    [
                      { key: 'ringkas', label: 'Ringkas' },
                      { key: 'seimbang', label: 'Seimbang' },
                      { key: 'mendalam', label: 'Mendalam' },
                    ] as Array<{ key: ResponseLength; label: string }>
                  ).map((len) => (
                    <button
                      key={len.key}
                      type="button"
                      onClick={() => onUpdateSettings({ responseLength: len.key })}
                      className={`py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        settings.responseLength === len.key ? 'bg-accent text-bg' : 'text-text-secondary hover:text-text-main'
                      }`}
                    >
                      {len.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'suara' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-main">
                  Kecepatan Bicara ({settings.voiceRate.toFixed(1)}x)
                </label>
                <input
                  type="range"
                  min={0.7}
                  max={1.6}
                  step={0.1}
                  value={settings.voiceRate}
                  onChange={(e) => onUpdateSettings({ voiceRate: Number(e.target.value) })}
                  className="w-full accent-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-main">
                  Nada Suara ({settings.voicePitch.toFixed(1)})
                </label>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.1}
                  value={settings.voicePitch}
                  onChange={(e) => onUpdateSettings({ voicePitch: Number(e.target.value) })}
                  className="w-full accent-blue-500"
                />
              </div>

              {voices.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-text-main">Pilihan Suara Perangkat</label>
                  <select
                    value={settings.voiceName}
                    onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value="">Otomatis (Sesuai Bahasa)</option>
                    {voices.slice(0, 40).map((v) => (
                      <option key={`${v.name}-${v.lang}`} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-center justify-between p-4 rounded-2xl bg-panel border border-text-secondary/12 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-text-main">Bacakan Balasan Otomatis</div>
                  <div className="text-[11px] text-text-secondary">Bacakan jawaban AI setelah streaming selesai</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoSpeak}
                  onChange={(e) => onUpdateSettings({ autoSpeak: e.target.checked })}
                  className="w-4 h-4 accent-blue-500"
                />
              </label>
            </div>
          )}

          {tab === 'memori' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between p-4 rounded-2xl bg-panel border border-text-secondary/12 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-text-main">Aktifkan Memori Preferensi</div>
                  <div className="text-[11px] text-text-secondary">
                    Sertakan fakta yang Anda simpan agar jawaban lebih relevan
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.memoryEnabled}
                  onChange={(e) => onUpdateSettings({ memoryEnabled: e.target.checked })}
                  className="w-4 h-4 accent-blue-500"
                />
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMemory}
                  onChange={(e) => setNewMemory(e.target.value)}
                  placeholder="Tambah fakta/preferensi baru..."
                  className="flex-1 h-10 px-3.5 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                />
                <button
                  type="button"
                  disabled={!newMemory.trim()}
                  onClick={() => {
                    onAddMemory(newMemory.trim());
                    setNewMemory('');
                  }}
                  className="h-10 px-4 rounded-full bg-accent text-bg text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>

              {memoryFacts.length === 0 ? (
                <p className="text-xs text-text-secondary text-center py-6">Belum ada memori tersimpan.</p>
              ) : (
                <div className="space-y-2">
                  {memoryFacts.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-panel border border-text-secondary/12 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs text-text-main">{m.text}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(m.id)}
                        className="text-rose-400 cursor-pointer shrink-0"
                        title="Hapus"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={onClearMemory}
                    className="text-xs text-rose-400 hover:underline cursor-pointer"
                  >
                    Hapus semua memori
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'privasi' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-1.5 text-xs text-text-secondary leading-relaxed">
                <div className="font-semibold text-text-main">Penyimpanan Data</div>
                <p>
                  {isGuest
                    ? 'Anda sedang berada dalam Mode Tamu. Riwayat obrolan disimpan lokal di browser ini. Masuk dengan akun Google/Email untuk sinkronisasi cloud.'
                    : 'Riwayat obrolan akun Anda disinkronkan melalui Firebase Firestore sesuai aturan keamanan akun pribadi. Permintaan AI ke server dikirim dengan penyimpanan server dimatikan (stateless).'}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onClearWorkspace}
                  className="w-full h-11 px-4 rounded-xl bg-panel hover:bg-card border border-text-secondary/15 text-xs font-semibold text-text-main text-left flex items-center justify-between cursor-pointer"
                >
                  <span>Bersihkan Koleksi, Notebook, Jadwal & Riwayat Kuis Lokal</span>
                  <Trash2 className="w-4 h-4 text-rose-400" />
                </button>

                {!confirmClearChats ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearChats(true)}
                    className="w-full h-11 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-400 text-left flex items-center justify-between cursor-pointer"
                  >
                    <span>Hapus Seluruh Riwayat Percakapan</span>
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2">
                    <span className="text-xs text-rose-300">Yakin hapus semua percakapan?</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearChats(false)}
                        className="h-8 px-3 rounded-full bg-panel text-text-main text-xs cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllConversations();
                          setConfirmClearChats(false);
                        }}
                        className="h-8 px-3 rounded-full bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Ya, Hapus
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'backend' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-main">URL Backend API (Opsional)</label>
                <p className="text-[11px] text-text-secondary">
                  Biarkan kosong jika frontend dan server berjalan bersama (AI Studio / Cloud Run). Isi URL server HTTPS jika Anda meng-host frontend statis seperti EdgeOne.
                </p>
                <input
                  type="url"
                  value={backendUrl}
                  onChange={(e) => setBackendUrl(e.target.value)}
                  placeholder="https://nama-service.run.app"
                  className="w-full h-11 px-3.5 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none font-mono"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfiguredBackendUrl(backendUrl.trim());
                    setBackendStatus('ok');
                    setBackendMessage(
                      backendUrl.trim()
                        ? 'URL Backend berhasil disimpan.'
                        : 'Menggunakan server bawaan (same-origin).'
                    );
                  }}
                  className="h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={handleTestBackend}
                  disabled={backendStatus === 'testing'}
                  className="h-9 px-4 rounded-full bg-panel hover:bg-card text-text-main text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {backendStatus === 'testing' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Uji Koneksi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBackendUrl('');
                    setConfiguredBackendUrl('');
                    setBackendStatus('idle');
                    setBackendMessage('');
                  }}
                  className="h-9 px-4 rounded-full bg-panel hover:bg-card text-text-secondary text-xs cursor-pointer"
                >
                  Reset
                </button>
              </div>

              {backendMessage && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                    backendStatus === 'error'
                      ? 'bg-rose-500/10 border border-rose-500/25 text-rose-400'
                      : 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-400'
                  }`}
                >
                  {backendStatus === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{backendMessage}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
