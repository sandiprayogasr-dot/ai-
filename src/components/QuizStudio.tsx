import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  GraduationCap,
  Loader2,
  CheckCircle2,
  XCircle,
  RotateCcw,
  History,
  ArrowRight,
  BookOpen,
  Clock,
  Shuffle,
  TrendingDown,
} from 'lucide-react';
import { getApiCandidates, isHtmlResponse } from '../lib/api';
import {
  newId,
  type NotebookItem,
  type QuizAttempt,
  type QuizDifficulty,
  type QuizModeType,
  type QuizQuestion,
  type QuizQuestionType,
  type AppLanguage,
} from '../lib/workspaceStore';

interface QuizStudioProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  notebooks: NotebookItem[];
  initialSourceText?: string;
  initialTopic?: string;
  history: QuizAttempt[];
  onSaveAttempt: (attempt: QuizAttempt) => void;
  onClearHistory: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const EDUCATION_LEVELS = [
  'PAUD / TK',
  'SD / MI',
  'SMP / MTs',
  'SMA / MA',
  'SMK',
  'Perguruan Tinggi',
  'Umum / Mandiri',
];
const QUICK_SUBJECTS = [
  'Matematika',
  'Fisika',
  'Kimia',
  'Biologi',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Informatika',
  'RPL / Pemrograman',
  'TKJ / Jaringan',
  'Sejarah',
  'Ekonomi',
  'PPKn',
  'Agama',
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const QuizStudio: React.FC<QuizStudioProps> = ({
  isOpen,
  onClose,
  language,
  notebooks,
  initialSourceText = '',
  initialTopic = '',
  history,
  onSaveAttempt,
  onClearHistory,
}) => {
  const [view, setView] = useState<'setup' | 'playing' | 'result' | 'history'>('setup');
  const [level, setLevel] = useState('SMA / MA');
  const [subject, setSubject] = useState('Matematika');
  const [topic, setTopic] = useState(initialTopic);
  const [sourceText, setSourceText] = useState(initialSourceText);
  const [selectedNotebookId, setSelectedNotebookId] = useState('');
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('menengah');
  const [quizMode, setQuizMode] = useState<QuizModeType>('latihan');
  const [selectedTypes, setSelectedTypes] = useState<QuizQuestionType[]>(['mcq']);
  const [randomize, setRandomize] = useState(true);
  const [timerMinutes, setTimerMinutes] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [quizTitle, setQuizTitle] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number | string>>({});
  const [finalScore, setFinalScore] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (isOpen) {
      if (initialTopic) setTopic(initialTopic);
      if (initialSourceText) setSourceText(initialSourceText);
      if (initialTopic || initialSourceText) setView('setup');
    }
  }, [isOpen, initialSourceText, initialTopic]);

  // Countdown timer during active quiz
  useEffect(() => {
    if (view !== 'playing' || timerMinutes <= 0 || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [view, timerMinutes, secondsLeft]);

  const weaknessStats = useMemo(() => {
    const byTag: Record<string, { total: number; correct: number }> = {};
    questions.forEach((q, idx) => {
      const tag = q.topicTag || 'Umum';
      if (!byTag[tag]) byTag[tag] = { total: 0, correct: 0 };
      byTag[tag].total += 1;
      const ans = answers[idx];
      const qType = q.type || 'mcq';
      const isOk =
        qType === 'short'
          ? String(ans || '').trim().toLowerCase() === String(q.answerText || '').trim().toLowerCase() &&
            String(ans || '').trim().length > 0
          : qType === 'essay'
          ? String(ans || '').trim().length >= 8
          : ans === q.correctIndex;
      if (isOk) byTag[tag].correct += 1;
    });
    return Object.entries(byTag)
      .map(([tag, st]) => ({ tag, ...st, pct: Math.round((st.correct / Math.max(1, st.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct);
  }, [questions, answers]);

  if (!isOpen) return null;

  const toggleType = (t: QuizQuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((x) => x !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const handleSelectNotebook = (nbId: string) => {
    setSelectedNotebookId(nbId);
    const nb = notebooks.find((n) => n.id === nbId);
    if (nb) {
      setTopic(nb.title);
      setSourceText(nb.content);
    }
  };

  const handleGenerate = async () => {
    if (!topic.trim() && !subject.trim() && !sourceText.trim()) {
      setError('Masukkan mata pelajaran, topik, atau pilih catatan Notebook.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const candidates = getApiCandidates('/api/quiz/generate');
      let lastErr: Error | null = null;
      let data: any = null;

      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              level,
              subject: subject.trim(),
              topic: topic.trim(),
              sourceText: sourceText.trim(),
              count,
              difficulty,
              types: selectedTypes,
              language,
            }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) {
            throw new Error('Endpoint kuis mengembalikan HTML.');
          }
          const parsed = raw ? JSON.parse(raw) : {};
          if (!res.ok) throw new Error(parsed.message || `HTTP ${res.status}`);
          data = parsed;
          lastErr = null;
          break;
        } catch (err: any) {
          lastErr = err instanceof Error ? err : new Error(String(err));
        }
      }

      if (lastErr || !data?.questions?.length) {
        throw lastErr || new Error('Soal kuis belum tersedia. Coba lagi.');
      }

      let prepared: QuizQuestion[] = data.questions;
      if (randomize) {
        prepared = shuffleArray(prepared).map((q) => {
          if ((q.type || 'mcq') === 'mcq' && q.options.length > 1) {
            const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
            const shuffled = shuffleArray(indexed);
            return {
              ...q,
              options: shuffled.map((x) => x.text),
              correctIndex: shuffled.findIndex((x) => x.isCorrect),
            };
          }
          return q;
        });
      }

      setQuizTitle(data.title || topic || subject || 'Kuis Neuks AI');
      setQuestions(prepared);
      setAnswers({});
      setCurrentIdx(0);
      setSecondsLeft(timerMinutes > 0 ? timerMinutes * 60 : 0);
      setView('playing');
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat kuis. Periksa koneksi lalu coba ulang.');
    } finally {
      setLoading(false);
    }
  };

  const evaluateQuestion = (q: QuizQuestion, ans: number | string | undefined): boolean => {
    const qType = q.type || 'mcq';
    if (qType === 'short') {
      const a = String(ans || '').trim().toLowerCase();
      const target = String(q.answerText || '').trim().toLowerCase();
      return Boolean(a && target && (a === target || target.includes(a) || a.includes(target)));
    }
    if (qType === 'essay') {
      return String(ans || '').trim().length >= 8;
    }
    return ans === q.correctIndex;
  };

  const handleFinish = () => {
    let score = 0;
    questions.forEach((q, idx) => {
      if (evaluateQuestion(q, answers[idx])) score++;
    });
    setFinalScore(score);
    onSaveAttempt({
      id: newId('quiz'),
      title: quizTitle,
      subject,
      level,
      difficulty,
      mode: quizMode,
      score,
      total: questions.length,
      questions,
      answers,
      createdAt: Date.now(),
    });
    setView('result');
  };

  const q = questions[currentIdx];
  const qType = q?.type || 'mcq';
  const showInstantFeedback = quizMode === 'latihan' || quizMode === 'belajar';
  const answeredCurrent = answers[currentIdx] !== undefined && String(answers[currentIdx]).length > 0;
  const formatTimer = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kuis Pintar & Semua Mata Pelajaran"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl bg-surface border border-text-secondary/15 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-text-secondary/12 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-panel flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-text-main" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-text-main truncate">Kuis Pintar & Tutor Edukasi</h2>
              <p className="text-[11px] text-text-secondary truncate">
                {view === 'playing'
                  ? `${quizTitle} • Soal ${currentIdx + 1}/${questions.length}`
                  : 'PAUD sampai Perguruan Tinggi • Semua Mata Pelajaran'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {view === 'playing' && timerMinutes > 0 && (
              <span className="h-8 px-2.5 rounded-full bg-panel text-xs font-mono text-text-main flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                {formatTimer(secondsLeft)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setView(view === 'history' ? 'setup' : 'history')}
              className={`h-9 px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                view === 'history' ? 'bg-accent text-bg' : 'bg-panel text-text-secondary hover:text-text-main'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Riwayat</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin">
          {view === 'setup' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-text-main">Jenjang Pendidikan</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    {EDUCATION_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-text-main">Mata Pelajaran / Jurusan</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Contoh: Fisika, Bahasa Arab, RPL, Akuntansi..."
                    className="w-full h-10 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUBJECTS.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-medium cursor-pointer ${
                      subject === sub ? 'bg-accent text-bg' : 'bg-panel text-text-secondary hover:text-text-main'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-main">Topik Spesifik (opsional)</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Contoh: Persamaan Kuadrat, Hukum Newton, Algoritma Sorting..."
                  className="w-full h-10 px-3.5 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                />
              </div>

              {notebooks.length > 0 && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-text-main flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" /> Ambil dari Notebook (opsional)
                  </label>
                  <select
                    value={selectedNotebookId}
                    onChange={(e) => handleSelectNotebook(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value="">-- Pilih catatan Notebook --</option>
                    {notebooks.map((nb) => (
                      <option key={nb.id} value={nb.id}>
                        {nb.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-text-main">Materi / Catatan Sumber (opsional)</label>
                <textarea
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  rows={2}
                  placeholder="Tempel ringkasan pelajaran jika ingin soal dibuat dari materi khusus..."
                  className="w-full p-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none resize-y"
                />
              </div>

              {/* Question Types */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-text-secondary">Jenis Soal</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'mcq', label: 'Pilihan Ganda' },
                      { key: 'boolean', label: 'Benar / Salah' },
                      { key: 'short', label: 'Isian Singkat' },
                      { key: 'essay', label: 'Esai' },
                    ] as Array<{ key: QuizQuestionType; label: string }>
                  ).map((item) => {
                    const active = selectedTypes.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleType(item.key)}
                        className={`h-9 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                          active
                            ? 'bg-accent text-bg border-accent'
                            : 'bg-panel text-text-secondary border-text-secondary/12'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty, Count, Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-text-secondary">Kesulitan</label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value="mudah">Mudah</option>
                    <option value="menengah">Menengah</option>
                    <option value="sulit">Sulit</option>
                    <option value="olimpiade">Olimpiade</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-text-secondary">Jumlah Soal (3–30)</label>
                  <select
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    {[5, 10, 15, 20, 30].map((n) => (
                      <option key={n} value={n}>
                        {n} soal
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-text-secondary">Mode Kuis</label>
                  <select
                    value={quizMode}
                    onChange={(e) => setQuizMode(e.target.value as QuizModeType)}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value="latihan">Mode Latihan</option>
                    <option value="belajar">Mode Belajar + Pembahasan</option>
                    <option value="ujian">Mode Ujian</option>
                    <option value="simulasi">Simulasi Ujian</option>
                    <option value="evaluasi">Mode Evaluasi</option>
                  </select>
                </div>
              </div>

              {/* Options: Shuffle & Timer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={randomize}
                    onChange={(e) => setRandomize(e.target.checked)}
                    className="accent-blue-500"
                  />
                  <Shuffle className="w-3.5 h-3.5" /> Acak soal & opsi
                </label>

                <div className="flex items-center gap-2 text-xs text-text-secondary">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Timer:</span>
                  <select
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(Number(e.target.value))}
                    className="h-8 px-2.5 rounded-lg bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value={0}>Tanpa Timer</option>
                    <option value={5}>5 menit</option>
                    <option value={15}>15 menit</option>
                    <option value={30}>30 menit</option>
                    <option value={60}>60 menit</option>
                  </select>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="w-full h-12 rounded-full bg-accent text-bg font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyusun {count} soal {subject}...
                  </>
                ) : (
                  <>
                    Mulai Kuis
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </>
          )}

          {view === 'playing' && q && (
            <div className="space-y-4">
              <div className="h-1.5 w-full bg-panel rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-400 to-violet-400 transition-all duration-300"
                  style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-text-secondary">
                <span className="capitalize">
                  {qType === 'mcq'
                    ? 'Pilihan Ganda'
                    : qType === 'boolean'
                    ? 'Benar / Salah'
                    : qType === 'short'
                    ? 'Isian Singkat'
                    : 'Esai'}
                </span>
                <span>{q.topicTag || subject}</span>
              </div>

              <h3 className="text-base font-semibold text-text-main leading-relaxed">
                {currentIdx + 1}. {q.question}
              </h3>

              {(qType === 'mcq' || qType === 'boolean') && (
                <div className="space-y-2.5">
                  {q.options.map((opt, idx) => {
                    const selected = answers[currentIdx] === idx;
                    const reveal = showInstantFeedback && answeredCurrent;
                    const isRight = idx === q.correctIndex;
                    let cls = 'bg-panel border-text-secondary/15 text-text-main hover:bg-card';
                    if (reveal) {
                      if (isRight) cls = 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300';
                      else if (selected && !isRight) cls = 'bg-rose-500/15 border-rose-500/50 text-rose-300';
                    } else if (selected) {
                      cls = 'bg-accent text-bg border-accent';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (showInstantFeedback && answeredCurrent) return;
                          setAnswers((prev) => ({ ...prev, [currentIdx]: idx }));
                        }}
                        className={`w-full min-h-[48px] px-4 py-3 rounded-2xl border text-left text-sm flex items-start gap-3 cursor-pointer ${cls}`}
                      >
                        {qType === 'mcq' && <span className="font-bold shrink-0">{OPTION_LETTERS[idx]}.</span>}
                        <span className="flex-1 leading-snug">{opt}</span>
                        {reveal && isRight && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />}
                        {reveal && selected && !isRight && <XCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {qType === 'short' && (
                <input
                  type="text"
                  value={String(answers[currentIdx] || '')}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [currentIdx]: e.target.value }))}
                  placeholder="Ketik jawaban singkat Anda..."
                  className="w-full h-11 px-4 rounded-2xl bg-panel border border-text-secondary/20 text-sm text-text-main outline-none"
                />
              )}

              {qType === 'essay' && (
                <textarea
                  value={String(answers[currentIdx] || '')}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [currentIdx]: e.target.value }))}
                  rows={4}
                  placeholder="Tuliskan penjelasan lengkap Anda di sini..."
                  className="w-full p-4 rounded-2xl bg-panel border border-text-secondary/20 text-sm text-text-main outline-none resize-y"
                />
              )}

              {showInstantFeedback && answeredCurrent && (
                <div className="p-3.5 rounded-2xl bg-panel border border-text-secondary/15 text-xs text-text-secondary leading-relaxed space-y-1">
                  {q.answerText && (qType === 'short' || qType === 'essay') && (
                    <div>
                      <span className="font-semibold text-emerald-400">Kunci / Poin Jawaban: </span>
                      {q.answerText}
                    </div>
                  )}
                  <div>
                    <span className="font-semibold text-text-main">Pembahasan: </span>
                    {q.explanation}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="h-10 px-4 rounded-full bg-panel text-text-main text-xs font-medium disabled:opacity-30 cursor-pointer"
                >
                  Sebelumnya
                </button>
                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => i + 1)}
                    className="h-10 px-5 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer"
                  >
                    Soal Berikutnya
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="h-10 px-5 rounded-full bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Selesai & Evaluasi
                  </button>
                )}
              </div>
            </div>
          )}

          {view === 'result' && (
            <div className="space-y-4">
              <div className="text-center p-6 rounded-3xl bg-panel border border-text-secondary/12 space-y-1.5">
                <div className="text-4xl font-extrabold text-text-main tabular-nums">
                  {Math.round((finalScore / Math.max(1, questions.length)) * 100)}
                </div>
                <div className="text-sm font-semibold text-text-main">
                  Skor {finalScore} dari {questions.length} soal
                </div>
                <p className="text-xs text-text-secondary capitalize">
                  {level} • {subject} • {difficulty} • Mode {quizMode}
                </p>
              </div>

              {/* Evaluasi Kelemahan Belajar */}
              {weaknessStats.length > 0 && (
                <div className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-2.5">
                  <div className="text-xs font-bold text-text-main flex items-center gap-1.5">
                    <TrendingDown className="w-4 h-4 text-amber-400" />
                    Evaluasi Penguasaan Per Topik
                  </div>
                  <div className="space-y-2">
                    {weaknessStats.map((st) => (
                      <div key={st.tag} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-text-main font-medium">{st.tag}</span>
                          <span className={st.pct < 60 ? 'text-rose-400' : 'text-emerald-400'}>
                            {st.correct}/{st.total} ({st.pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface overflow-hidden">
                          <div
                            className={`h-full ${st.pct < 60 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                            style={{ width: `${st.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {questions.map((item, idx) => {
                  const ok = evaluateQuestion(item, answers[idx]);
                  return (
                    <div key={idx} className="p-3.5 rounded-2xl bg-panel border border-text-secondary/12 space-y-1">
                      <div className="flex items-start gap-2">
                        {ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <p className="text-xs font-semibold text-text-main">
                          {idx + 1}. {item.question}
                        </p>
                      </div>
                      {(item.type || 'mcq') === 'mcq' || item.type === 'boolean' ? (
                        <p className="text-[11px] text-emerald-400 pl-6">
                          Benar: {item.options[item.correctIndex]}
                        </p>
                      ) : (
                        item.answerText && (
                          <p className="text-[11px] text-emerald-400 pl-6">
                            Kunci jawaban: {item.answerText}
                          </p>
                        )
                      )}
                      {item.explanation && (
                        <p className="text-[11px] text-text-secondary pl-6 leading-relaxed">
                          {item.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnswers({});
                    setCurrentIdx(0);
                    setView('playing');
                  }}
                  className="flex-1 h-11 rounded-full bg-panel text-text-main text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Ulangi
                </button>
                <button
                  type="button"
                  onClick={() => setView('setup')}
                  className="flex-1 h-11 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer"
                >
                  Kuis Baru
                </button>
              </div>
            </div>
          )}

          {view === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Riwayat Nilai</h3>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                  >
                    Hapus semua
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <div className="text-center py-12 text-xs text-text-secondary">
                  Belum ada riwayat kuis tersimpan.
                </div>
              ) : (
                history.map((att) => (
                  <div
                    key={att.id}
                    className="p-4 rounded-2xl bg-panel border border-text-secondary/12 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-main truncate">{att.title}</p>
                      <p className="text-[11px] text-text-secondary capitalize">
                        {att.level || 'Umum'} • {att.subject || 'Umum'} • {att.difficulty} • {att.mode}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-bold text-text-main tabular-nums">
                        {Math.round((att.score / Math.max(1, att.total)) * 100)}
                      </div>
                      <div className="text-[10px] text-text-secondary">
                        {att.score}/{att.total}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
