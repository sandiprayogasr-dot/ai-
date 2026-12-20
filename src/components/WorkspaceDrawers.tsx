import React, { useState } from 'react';
import {
  X,
  Bookmark,
  Trash2,
  Copy,
  Check,
  Image as ImageIcon,
  CalendarClock,
  SlidersHorizontal,
  BookOpen,
  Plus,
  Play,
  Sparkles,
  Loader2,
  GraduationCap,
  Send,
  Upload,
  Download,
  Video,
} from 'lucide-react';
import { getApiCandidates, isHtmlResponse } from '../lib/api';
import {
  newId,
  type AiMode,
  type CollectionItem,
  type GeneratedImageItem,
  type MemoryFact,
  type NotebookItem,
  type PersonaPreset,
  type ScheduleItem,
} from '../lib/workspaceStore';

export type WorkspacePanelType =
  | null
  | 'collections'
  | 'images'
  | 'schedules'
  | 'customize'
  | 'notebooks';

interface WorkspaceDrawersProps {
  activePanel: WorkspacePanelType;
  onClose: () => void;
  collections: CollectionItem[];
  onDeleteCollection: (id: string) => void;
  onSendPromptToChat: (prompt: string, mode?: AiMode, notebookContext?: string) => void;
  images: GeneratedImageItem[];
  onAddImage: (item: GeneratedImageItem) => void;
  onDeleteImage: (id: string) => void;
  onOpenImageUploadInChat: () => void;
  onAnimateImageInVideo?: (imageUrl: string, prompt: string) => void;
  schedules: ScheduleItem[];
  onSaveSchedules: (items: ScheduleItem[]) => void;
  personas: PersonaPreset[];
  activePersonaId: string;
  onSelectPersona: (id: string) => void;
  onSavePersonas: (items: PersonaPreset[]) => void;
  memoryFacts: MemoryFact[];
  onSaveMemory: (items: MemoryFact[]) => void;
  notebooks: NotebookItem[];
  onSaveNotebooks: (items: NotebookItem[]) => void;
  openNewNotebookInitially?: boolean;
  onOpenQuizFromNotebook: (title: string, content: string) => void;
}

export const WorkspaceDrawers: React.FC<WorkspaceDrawersProps> = ({
  activePanel,
  onClose,
  collections,
  onDeleteCollection,
  onSendPromptToChat,
  images,
  onAddImage,
  onDeleteImage,
  onOpenImageUploadInChat,
  onAnimateImageInVideo,
  schedules,
  onSaveSchedules,
  personas,
  activePersonaId,
  onSelectPersona,
  onSavePersonas,
  memoryFacts,
  onSaveMemory,
  notebooks,
  onSaveNotebooks,
  openNewNotebookInitially = false,
  onOpenQuizFromNotebook,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgAspect, setImgAspect] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [imgGenerating, setImgGenerating] = useState(false);
  const [imgEnhancing, setImgEnhancing] = useState(false);
  const [imgGenErr, setImgGenErr] = useState('');
  const [imgError, setImgError] = useState<Record<string, boolean>>({});

  // Schedules form
  const [schTitle, setSchTitle] = useState('');
  const [schPrompt, setSchPrompt] = useState('');
  const [schTime, setSchTime] = useState('08:00');
  const [schFreq, setSchFreq] = useState<'sekali' | 'harian' | 'mingguan'>('harian');

  // Customize form
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pInstr, setPInstr] = useState('');
  const [newFact, setNewFact] = useState('');

  // Notebook state
  const [selectedNbId, setSelectedNbId] = useState<string | null>(null);
  const [nbTitle, setNbTitle] = useState('');
  const [nbContent, setNbContent] = useState('');
  const [nbSummarizing, setNbSummarizing] = useState(false);

  React.useEffect(() => {
    if (activePanel === 'notebooks') {
      if (openNewNotebookInitially) {
        setSelectedNbId('new');
        setNbTitle('');
        setNbContent('');
      } else if (!selectedNbId && notebooks.length > 0) {
        setSelectedNbId(notebooks[0].id);
        setNbTitle(notebooks[0].title);
        setNbContent(notebooks[0].content);
      }
    }
  }, [activePanel, openNewNotebookInitially, notebooks.length]);

  if (!activePanel) return null;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const titleMap: Record<Exclude<WorkspacePanelType, null>, { title: string; subtitle: string; icon: React.ReactNode }> = {
    collections: {
      title: 'Koleksi',
      subtitle: 'Jawaban & potongan kode yang Anda simpan',
      icon: <Bookmark className="w-5 h-5" />,
    },
    images: {
      title: 'Gambar',
      subtitle: 'Buat pratinjau visual atau analisis foto di obrolan',
      icon: <ImageIcon className="w-5 h-5" />,
    },
    schedules: {
      title: 'Dijadwalkan',
      subtitle: 'Daftar prompt rutin yang bisa dijalankan satu ketuk',
      icon: <CalendarClock className="w-5 h-5" />,
    },
    customize: {
      title: 'Sesuaikan',
      subtitle: 'Persona AI khusus & memori preferensi Anda',
      icon: <SlidersHorizontal className="w-5 h-5" />,
    },
    notebooks: {
      title: 'Notebook',
      subtitle: 'Catatan belajar, ringkasan AI, dan bahan kuis',
      icon: <BookOpen className="w-5 h-5" />,
    },
  };

  const meta = titleMap[activePanel];

  const handleEnhanceImgPrompt = async () => {
    const clean = imgPrompt.trim();
    if (!clean || imgEnhancing) return;
    setImgEnhancing(true);
    setImgGenErr('');
    try {
      const candidates = getApiCandidates('/api/media/enhance-prompt');
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: clean, kind: 'image' }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
          const data = raw ? JSON.parse(raw) : {};
          if (res.ok && data.enhancedPrompt) {
            setImgPrompt(data.enhancedPrompt);
            break;
          }
        } catch {
          // try next
        }
      }
    } finally {
      setImgEnhancing(false);
    }
  };

  const handleCreateImage = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = imgPrompt.trim();
    if (!clean || imgGenerating) return;
    setImgGenerating(true);
    setImgGenErr('');
    try {
      const candidates = getApiCandidates('/api/media/generate-image');
      let generatedUrl = '';
      let lastErr = 'Layanan pembuat gambar sedang sibuk.';
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: clean, aspectRatio: imgAspect }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
          const data = raw ? JSON.parse(raw) : {};
          if (!res.ok) {
            lastErr = data?.message || `HTTP ${res.status}`;
            continue;
          }
          if (data?.dataUrl) {
            generatedUrl = data.dataUrl;
            break;
          }
        } catch (err: any) {
          lastErr = err?.message || lastErr;
        }
      }
      if (!generatedUrl) {
        throw new Error(lastErr);
      }
      onAddImage({
        id: newId('img'),
        prompt: clean,
        url: generatedUrl,
        createdAt: Date.now(),
      });
      setImgPrompt('');
    } catch (err: any) {
      setImgGenErr(err?.message || 'Gagal membuat gambar. Coba ulangi beberapa detik lagi.');
    } finally {
      setImgGenerating(false);
    }
  };

  const handleDownloadImage = (img: GeneratedImageItem) => {
    const a = document.createElement('a');
    a.href = img.url;
    const slug = img.prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'foto';
    a.download = `neuks-ai-${slug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schPrompt.trim()) return;
    const next: ScheduleItem = {
      id: newId('sch'),
      title: schTitle.trim() || schPrompt.trim().slice(0, 42),
      prompt: schPrompt.trim(),
      mode: 'chat',
      frequency: schFreq,
      time: schTime,
      active: true,
      createdAt: Date.now(),
    };
    onSaveSchedules([next, ...schedules]);
    setSchTitle('');
    setSchPrompt('');
  };

  const handleAddPersona = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !pInstr.trim()) return;
    const next: PersonaPreset = {
      id: newId('persona'),
      name: pName.trim(),
      description: pDesc.trim() || 'Instruksi kustom pengguna',
      instruction: pInstr.trim(),
    };
    onSavePersonas([...personas, next]);
    onSelectPersona(next.id);
    setPName('');
    setPDesc('');
    setPInstr('');
  };

  const handleSaveNotebook = () => {
    const cleanTitle = nbTitle.trim() || 'Catatan Tanpa Judul';
    const now = Date.now();
    if (!selectedNbId || selectedNbId === 'new') {
      const created: NotebookItem = {
        id: newId('nb'),
        title: cleanTitle,
        content: nbContent,
        createdAt: now,
        updatedAt: now,
      };
      onSaveNotebooks([created, ...notebooks]);
      setSelectedNbId(created.id);
    } else {
      onSaveNotebooks(
        notebooks.map((nb) =>
          nb.id === selectedNbId ? { ...nb, title: cleanTitle, content: nbContent, updatedAt: now } : nb
        )
      );
    }
  };

  const handleSummarizeNotebook = async () => {
    if (!nbContent.trim()) return;
    setNbSummarizing(true);
    try {
      const candidates = getApiCandidates('/api/memory/summarize');
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'summary', text: nbContent }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
          const data = raw ? JSON.parse(raw) : {};
          if (res.ok && data.summary) {
            const targetId = selectedNbId;
            if (targetId && targetId !== 'new') {
              onSaveNotebooks(
                notebooks.map((nb) =>
                  nb.id === targetId
                    ? { ...nb, title: nbTitle.trim() || nb.title, content: nbContent, summary: data.summary, updatedAt: Date.now() }
                    : nb
                )
              );
            }
            break;
          }
        } catch {
          // try next
        }
      }
    } finally {
      setNbSummarizing(false);
    }
  };

  const activeNotebook = notebooks.find((n) => n.id === selectedNbId);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-3xl bg-surface border border-text-secondary/15 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-text-secondary/12 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-panel flex items-center justify-center text-text-main shrink-0">
              {meta.icon}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-text-main">{meta.title}</h2>
              <p className="text-[11px] text-text-secondary truncate">{meta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center cursor-pointer"
            aria-label="Tutup panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 scrollbar-thin space-y-5">
          {/* KOLEKSI */}
          {activePanel === 'collections' && (
            <>
              {collections.length === 0 ? (
                <div className="text-center py-14 space-y-2">
                  <Bookmark className="w-8 h-8 text-text-secondary/40 mx-auto" />
                  <p className="text-sm font-medium text-text-main">Belum ada koleksi tersimpan</p>
                  <p className="text-xs text-text-secondary">
                    Tekan ikon bookmark pada balasan AI di obrolan untuk menyimpannya di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {collections.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-bold text-text-main truncate">{item.title}</h3>
                          <p className="text-[10px] text-text-secondary">
                            {new Date(item.createdAt).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyText(item.id, item.content)}
                            className="w-8 h-8 rounded-full hover:bg-card text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                            title="Salin"
                          >
                            {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSendPromptToChat(`Lanjutkan pembahasan ini:\n\n${item.content.slice(0, 800)}`);
                              onClose();
                            }}
                            className="w-8 h-8 rounded-full hover:bg-card text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                            title="Lanjutkan di obrolan"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCollection(item.id)}
                            className="w-8 h-8 rounded-full hover:bg-card text-rose-400 flex items-center justify-center cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-text-secondary whitespace-pre-wrap line-clamp-6 leading-relaxed">
                        {item.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* GAMBAR */}
          {activePanel === 'images' && (
            <div className="space-y-4">
              <form onSubmit={handleCreateImage} className="space-y-3 bg-panel border border-text-secondary/15 rounded-2xl p-3.5">
                <textarea
                  rows={2}
                  value={imgPrompt}
                  onChange={(e) => setImgPrompt(e.target.value)}
                  placeholder="Deskripsikan foto yang ingin dibuat tanpa watermark (mis: pantai sunset di Bali realistis sinematik)..."
                  className="w-full bg-surface border border-text-secondary/15 rounded-xl px-3.5 py-2.5 text-sm text-text-main placeholder:text-text-secondary/60 outline-none resize-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 bg-surface p-0.5 rounded-full border border-text-secondary/15">
                    {(['1:1', '16:9', '9:16'] as const).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setImgAspect(ratio)}
                        className={`h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                          imgAspect === ratio ? 'bg-accent text-bg' : 'text-text-secondary hover:text-text-main'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={!imgPrompt.trim() || imgEnhancing || imgGenerating}
                      onClick={() => void handleEnhanceImgPrompt()}
                      className="h-9 px-3 rounded-full bg-surface hover:bg-card border border-text-secondary/15 text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      {imgEnhancing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      Perbagus AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenImageUploadInChat();
                      }}
                      className="h-9 px-3 rounded-full bg-surface hover:bg-card border border-text-secondary/15 text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Analisis Foto
                    </button>
                    <button
                      type="submit"
                      disabled={!imgPrompt.trim() || imgGenerating}
                      className="h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      {imgGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                      {imgGenerating ? 'Membuat...' : 'Buat Foto'}
                    </button>
                  </div>
                </div>
              </form>

              {imgGenErr && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
                  {imgGenErr}
                </div>
              )}

              <p className="text-[11px] text-text-secondary">
                Hasil gambar dibuat tanpa watermark/logo dan siap diunduh atau langsung diubah menjadi video di <strong>Studio Video</strong>.
              </p>

              {images.length === 0 ? (
                <div className="text-center py-12 text-xs text-text-secondary">
                  Belum ada foto AI yang dibuat. Ketik deskripsi di atas untuk mencoba.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {images.map((img) => (
                    <div
                      key={img.id}
                      className="rounded-2xl overflow-hidden bg-panel border border-text-secondary/12 flex flex-col"
                    >
                      <div className="aspect-square bg-card relative flex items-center justify-center overflow-hidden">
                        {imgError[img.id] ? (
                          <div className="text-center p-4 space-y-1.5">
                            <ImageIcon className="w-6 h-6 text-text-secondary/50 mx-auto" />
                            <p className="text-[11px] text-text-secondary">Gambar gagal dimuat.</p>
                          </div>
                        ) : (
                          <img
                            src={img.url}
                            alt={img.prompt}
                            loading="lazy"
                            onError={() => setImgError((prev) => ({ ...prev, [img.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-3 space-y-2">
                        <p className="text-xs text-text-main truncate">{img.prompt}</p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadImage(img)}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-surface hover:bg-card border border-text-secondary/15 text-[11px] font-semibold text-text-main flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Unduh
                          </button>
                          {onAnimateImageInVideo && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onAnimateImageInVideo(img.url, img.prompt);
                              }}
                              className="flex-1 h-8 px-2.5 rounded-lg bg-accent text-bg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Video className="w-3 h-3" />
                              Jadikan Video
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteImage(img.id)}
                            className="w-8 h-8 rounded-lg hover:bg-card text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* DIJADWALKAN */}
          {activePanel === 'schedules' && (
            <div className="space-y-5">
              <form onSubmit={handleAddSchedule} className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-3">
                <h3 className="text-xs font-bold text-text-main">Tambah Prompt Terjadwal</h3>
                <input
                  type="text"
                  value={schTitle}
                  onChange={(e) => setSchTitle(e.target.value)}
                  placeholder="Judul singkat (mis: Ringkasan Berita Pagi)"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface border border-text-secondary/15 text-sm text-text-main outline-none"
                />
                <textarea
                  value={schPrompt}
                  onChange={(e) => setSchPrompt(e.target.value)}
                  rows={2}
                  placeholder="Prompt yang ingin dijalankan..."
                  className="w-full p-3 rounded-xl bg-surface border border-text-secondary/15 text-sm text-text-main outline-none resize-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    value={schTime}
                    onChange={(e) => setSchTime(e.target.value)}
                    className="h-9 px-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main"
                  />
                  <select
                    value={schFreq}
                    onChange={(e) => setSchFreq(e.target.value as any)}
                    className="h-9 px-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main"
                  >
                    <option value="sekali">Sekali</option>
                    <option value="harian">Harian</option>
                    <option value="mingguan">Mingguan</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!schPrompt.trim()}
                    className="ml-auto h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan
                  </button>
                </div>
              </form>

              <p className="text-[11px] text-text-secondary">
                Catatan: Di aplikasi web/browser, jadwal disimpan lokal sebagai pintasan rutin dan dapat langsung dijalankan kapan saja dengan tombol <strong>Jalankan</strong>.
              </p>

              {schedules.length === 0 ? (
                <div className="text-center py-8 text-xs text-text-secondary">Belum ada prompt terjadwal.</div>
              ) : (
                <div className="space-y-2.5">
                  {schedules.map((sch) => (
                    <div
                      key={sch.id}
                      className="p-4 rounded-2xl bg-panel border border-text-secondary/12 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-text-main truncate">{sch.title}</span>
                          <span className="text-[10px] text-text-secondary capitalize">
                            {sch.frequency} • {sch.time}
                          </span>
                        </div>
                        <p className="text-xs text-text-secondary line-clamp-2">{sch.prompt}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSaveSchedules(
                              schedules.map((s) =>
                                s.id === sch.id ? { ...s, lastRunAt: Date.now() } : s
                              )
                            );
                            onSendPromptToChat(sch.prompt, sch.mode);
                            onClose();
                          }}
                          className="h-8 px-3 rounded-full bg-accent text-bg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          Jalankan
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveSchedules(schedules.filter((s) => s.id !== sch.id))}
                          className="w-8 h-8 rounded-full hover:bg-card text-rose-400 flex items-center justify-center cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SESUAIKAN */}
          {activePanel === 'customize' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Pilih Persona Aktif</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {personas.map((p) => {
                    const active = p.id === activePersonaId;
                    return (
                      <div
                        key={p.id}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                          active
                            ? 'bg-card border-text-main/40'
                            : 'bg-panel border-text-secondary/12 hover:bg-card'
                        }`}
                        onClick={() => onSelectPersona(p.id)}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-text-main flex items-center gap-1.5">
                            {p.name}
                            {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                          </div>
                          <p className="text-[11px] text-text-secondary mt-0.5 leading-snug">{p.description}</p>
                        </div>
                        {!p.isDefault && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const next = personas.filter((item) => item.id !== p.id);
                              onSavePersonas(next);
                              if (active) onSelectPersona('default');
                            }}
                            className="w-7 h-7 rounded-full hover:bg-surface text-rose-400 flex items-center justify-center shrink-0"
                            title="Hapus persona"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={handleAddPersona} className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-2.5">
                <h3 className="text-xs font-bold text-text-main">Buat Persona Kustom</h3>
                <input
                  type="text"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Nama persona (mis: Mentor Flutter)"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface border border-text-secondary/15 text-sm text-text-main outline-none"
                />
                <input
                  type="text"
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Deskripsi singkat"
                  className="w-full h-10 px-3.5 rounded-xl bg-surface border border-text-secondary/15 text-sm text-text-main outline-none"
                />
                <textarea
                  value={pInstr}
                  onChange={(e) => setPInstr(e.target.value)}
                  rows={3}
                  placeholder="Instruksi khusus untuk cara Neuks AI berpikir dan menjawab..."
                  className="w-full p-3 rounded-xl bg-surface border border-text-secondary/15 text-sm text-text-main outline-none resize-y"
                />
                <button
                  type="submit"
                  disabled={!pName.trim() || !pInstr.trim()}
                  className="h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  Tambah & Aktifkan
                </button>
              </form>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Memori Pengguna</h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFact}
                    onChange={(e) => setNewFact(e.target.value)}
                    placeholder="Contoh: Saya suka penjelasan singkat dengan contoh TypeScript"
                    className="flex-1 h-10 px-3.5 rounded-xl bg-panel border border-text-secondary/15 text-sm text-text-main outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newFact.trim()}
                    onClick={() => {
                      onSaveMemory([{ id: newId('mem'), text: newFact.trim(), createdAt: Date.now() }, ...memoryFacts]);
                      setNewFact('');
                    }}
                    className="h-10 px-4 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer disabled:opacity-40"
                  >
                    Simpan
                  </button>
                </div>
                {memoryFacts.length > 0 && (
                  <div className="space-y-1.5">
                    {memoryFacts.map((m) => (
                      <div key={m.id} className="px-3.5 py-2.5 rounded-xl bg-panel border border-text-secondary/12 flex items-center justify-between gap-2">
                        <span className="text-xs text-text-main">{m.text}</span>
                        <button
                          type="button"
                          onClick={() => onSaveMemory(memoryFacts.filter((f) => f.id !== m.id))}
                          className="text-rose-400 hover:opacity-80 cursor-pointer"
                          title="Hapus memori"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NOTEBOOK */}
          {activePanel === 'notebooks' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* List */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNbId('new');
                    setNbTitle('');
                    setNbContent('');
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-accent text-bg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Notebook Baru
                </button>
                <div className="space-y-1 max-h-60 md:max-h-96 overflow-y-auto scrollbar-thin">
                  {notebooks.map((nb) => (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => {
                        setSelectedNbId(nb.id);
                        setNbTitle(nb.title);
                        setNbContent(nb.content);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                        selectedNbId === nb.id
                          ? 'bg-card text-text-main'
                          : 'bg-panel/60 text-text-secondary hover:bg-panel hover:text-text-main'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{nb.title}</div>
                      <div className="text-[10px] text-text-secondary/80">
                        {new Date(nb.updatedAt).toLocaleDateString('id-ID')}
                      </div>
                    </button>
                  ))}
                  {notebooks.length === 0 && (
                    <p className="text-[11px] text-text-secondary text-center py-6">
                      Belum ada catatan.
                    </p>
                  )}
                </div>
              </div>

              {/* Editor */}
              <div className="md:col-span-2 space-y-3">
                <input
                  type="text"
                  value={nbTitle}
                  onChange={(e) => setNbTitle(e.target.value)}
                  placeholder="Judul notebook..."
                  className="w-full h-11 px-4 rounded-xl bg-panel border border-text-secondary/15 text-sm font-semibold text-text-main outline-none"
                />
                <textarea
                  value={nbContent}
                  onChange={(e) => setNbContent(e.target.value)}
                  rows={8}
                  placeholder="Tulis catatan pelajaran, ringkasan dokumen, atau ide proyek di sini..."
                  className="w-full p-4 rounded-2xl bg-panel border border-text-secondary/15 text-sm text-text-main outline-none resize-y leading-relaxed"
                />

                {activeNotebook?.summary && (
                  <div className="p-3.5 rounded-2xl bg-panel border border-blue-400/25 space-y-1">
                    <div className="text-[11px] font-bold text-blue-400 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Ringkasan AI
                    </div>
                    <p className="text-xs text-text-secondary whitespace-pre-wrap leading-relaxed">
                      {activeNotebook.summary}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveNotebook}
                    className="h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    disabled={!nbContent.trim() || nbSummarizing}
                    onClick={handleSummarizeNotebook}
                    className="h-9 px-3.5 rounded-full bg-panel hover:bg-card text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    {nbSummarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Ringkas AI
                  </button>
                  <button
                    type="button"
                    disabled={!nbContent.trim()}
                    onClick={() => {
                      handleSaveNotebook();
                      onClose();
                      onOpenQuizFromNotebook(nbTitle || 'Notebook', nbContent);
                    }}
                    className="h-9 px-3.5 rounded-full bg-panel hover:bg-card text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    Buat Kuis
                  </button>
                  <button
                    type="button"
                    disabled={!nbContent.trim()}
                    onClick={() => {
                      handleSaveNotebook();
                      onSendPromptToChat(
                        `Bantu jelaskan poin utama dan berikan saran berdasarkan notebook "${nbTitle || 'Catatan'}".`,
                        'study',
                        nbContent
                      );
                      onClose();
                    }}
                    className="h-9 px-3.5 rounded-full bg-panel hover:bg-card text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Tanya di Chat
                  </button>
                  {selectedNbId && selectedNbId !== 'new' && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveNotebooks(notebooks.filter((n) => n.id !== selectedNbId));
                        setSelectedNbId(null);
                        setNbTitle('');
                        setNbContent('');
                      }}
                      className="ml-auto h-9 px-3 rounded-full text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
