export type ThemePreference = 'dark' | 'light' | 'system';
export type AiMode = 'chat' | 'thinking' | 'coding' | 'research' | 'study' | 'creative' | 'voice';
export type TaskMode = 'obrolan' | 'tugas';
export type CreativityPreset = 'fokus' | 'seimbang' | 'kreatif';
export type ResponseLength = 'ringkas' | 'seimbang' | 'mendalam';
export type AppLanguage = 'id' | 'en';

export interface NeuksSettings {
  themePreference: ThemePreference;
  model: string;
  creativity: CreativityPreset;
  responseLength: ResponseLength;
  language: AppLanguage;
  voiceRate: number;
  voicePitch: number;
  voiceName: string;
  autoSpeak: boolean;
  memoryEnabled: boolean;
  activePersonaId: string;
  privacyNoLocalStore: boolean;
}

export interface MemoryFact {
  id: string;
  text: string;
  createdAt: number;
}

export interface CollectionItem {
  id: string;
  title: string;
  content: string;
  role: 'user' | 'assistant';
  mode?: AiMode;
  createdAt: number;
  sources?: Array<{ url: string; title?: string }>;
}

export interface NotebookItem {
  id: string;
  title: string;
  content: string;
  summary?: string;
  updatedAt: number;
  createdAt: number;
}

export interface ScheduleItem {
  id: string;
  title: string;
  prompt: string;
  mode: AiMode;
  frequency: 'sekali' | 'harian' | 'mingguan';
  time: string;
  active: boolean;
  lastRunAt?: number;
  createdAt: number;
}

export interface PersonaPreset {
  id: string;
  name: string;
  description: string;
  instruction: string;
  isDefault?: boolean;
}

export type QuizQuestionType = 'mcq' | 'boolean' | 'short' | 'essay';
export type QuizDifficulty = 'mudah' | 'menengah' | 'sulit' | 'olimpiade';
export type QuizModeType = 'latihan' | 'ujian' | 'simulasi' | 'belajar' | 'evaluasi';

export interface QuizQuestion {
  type?: QuizQuestionType;
  topicTag?: string;
  question: string;
  options: string[];
  correctIndex: number;
  answerText?: string;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  title: string;
  subject?: string;
  level?: string;
  difficulty: QuizDifficulty;
  mode: QuizModeType;
  score: number;
  total: number;
  questions: QuizQuestion[];
  answers: Record<number, number | string>;
  createdAt: number;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  url: string;
  createdAt: number;
}

export const DEFAULT_PERSONAS: PersonaPreset[] = [
  {
    id: 'default',
    name: 'Neuks Standar',
    description: 'Asisten serba bisa, akurat, ramah, dan terstruktur.',
    instruction: '',
    isDefault: true,
  },
  {
    id: 'engineer',
    name: 'Arsitek & Coder Senior',
    description: 'Fokus kode production-ready, debugging, dan arsitektur.',
    instruction:
      'Bertindak sebagai Staff Software Engineer yang sangat teliti. Prioritaskan solusi bersih, tipe kuat, penanganan error lengkap, dan penjelasan arsitektur singkat.',
    isDefault: true,
  },
  {
    id: 'tutor',
    name: 'Tutor Pribadi',
    description: 'Menjelaskan konsep rumit dengan analogi sederhana.',
    instruction:
      'Bertindak sebagai guru/tutor sabar. Pecah topik menjadi langkah mudah, beri contoh sehari-hari, dan cek pemahaman dengan 1 pertanyaan singkat di akhir.',
    isDefault: true,
  },
  {
    id: 'concise',
    name: 'Eksekutif Ringkas',
    description: 'Jawaban super padat, poin inti, tanpa basa-basi.',
    instruction:
      'Berikan jawaban paling padat dan langsung ke poin utama. Gunakan bullet pendek dan hindari pendahuluan panjang.',
    isDefault: true,
  },
];

export const DEFAULT_SETTINGS: NeuksSettings = {
  themePreference: 'dark',
  model: 'auto',
  creativity: 'seimbang',
  responseLength: 'seimbang',
  language: 'id',
  voiceRate: 1.0,
  voicePitch: 1.0,
  voiceName: '',
  autoSpeak: false,
  memoryEnabled: true,
  activePersonaId: 'default',
  privacyNoLocalStore: false,
};

function makeKey(uid: string | undefined, slice: string): string {
  return `neuks_ws_${uid || 'anon'}_${slice}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors on constrained mobile browsers
  }
}

export function loadSettings(uid?: string): NeuksSettings {
  const stored = readJson<Partial<NeuksSettings>>(makeKey(uid, 'settings'), {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(uid: string | undefined, settings: NeuksSettings): void {
  writeJson(makeKey(uid, 'settings'), settings);
}

export function loadMemory(uid?: string): MemoryFact[] {
  return readJson<MemoryFact[]>(makeKey(uid, 'memory'), []);
}

export function saveMemory(uid: string | undefined, items: MemoryFact[]): void {
  writeJson(makeKey(uid, 'memory'), items);
}

export function loadCollections(uid?: string): CollectionItem[] {
  return readJson<CollectionItem[]>(makeKey(uid, 'collections'), []);
}

export function saveCollections(uid: string | undefined, items: CollectionItem[]): void {
  writeJson(makeKey(uid, 'collections'), items);
}

export function loadNotebooks(uid?: string): NotebookItem[] {
  return readJson<NotebookItem[]>(makeKey(uid, 'notebooks'), []);
}

export function saveNotebooks(uid: string | undefined, items: NotebookItem[]): void {
  writeJson(makeKey(uid, 'notebooks'), items);
}

export function loadSchedules(uid?: string): ScheduleItem[] {
  return readJson<ScheduleItem[]>(makeKey(uid, 'schedules'), []);
}

export function saveSchedules(uid: string | undefined, items: ScheduleItem[]): void {
  writeJson(makeKey(uid, 'schedules'), items);
}

export function loadPersonas(uid?: string): PersonaPreset[] {
  const custom = readJson<PersonaPreset[]>(makeKey(uid, 'personas'), []);
  return [...DEFAULT_PERSONAS, ...custom.filter((p) => !p.isDefault)];
}

export function saveCustomPersonas(uid: string | undefined, allPersonas: PersonaPreset[]): void {
  writeJson(
    makeKey(uid, 'personas'),
    allPersonas.filter((p) => !p.isDefault)
  );
}

export function loadQuizHistory(uid?: string): QuizAttempt[] {
  return readJson<QuizAttempt[]>(makeKey(uid, 'quiz_history'), []);
}

export function saveQuizHistory(uid: string | undefined, items: QuizAttempt[]): void {
  writeJson(makeKey(uid, 'quiz_history'), items.slice(0, 30));
}

export function loadGeneratedImages(uid?: string): GeneratedImageItem[] {
  return readJson<GeneratedImageItem[]>(makeKey(uid, 'images'), []);
}

export function saveGeneratedImages(uid: string | undefined, items: GeneratedImageItem[]): void {
  writeJson(makeKey(uid, 'images'), items.slice(0, 24));
}

export function loadProjects<T>(uid?: string): T[] {
  return readJson<T[]>(makeKey(uid, 'projects'), []);
}

export function saveProjects<T>(uid: string | undefined, items: T[]): void {
  writeJson(makeKey(uid, 'projects'), items.slice(0, 20));
}

export function clearAllWorkspaceData(uid?: string): void {
  const slices = [
    'memory',
    'collections',
    'notebooks',
    'schedules',
    'personas',
    'quiz_history',
    'images',
    'projects',
  ];
  for (const slice of slices) {
    try {
      localStorage.removeItem(makeKey(uid, slice));
    } catch {
      // ignore
    }
  }
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
