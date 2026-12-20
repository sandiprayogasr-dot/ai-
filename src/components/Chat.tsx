import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth, formatFirebaseAuthError } from '../contexts/AuthContext';
import { chatService, Conversation, Message, MessageMedia } from '../services/chatService';
import {
  Plus,
  Send,
  Menu,
  LogOut,
  Trash2,
  MessageSquare,
  RotateCcw,
  X,
  Settings,
  Paperclip,
  Check,
  Copy,
  Video,
  Volume2,
  VolumeX,
  Mic,
  AlertTriangle,
  Film,
  Music,
  Image as ImageIcon,
  Square,
  Bookmark,
  CalendarClock,
  SlidersHorizontal,
  BookOpen,
  Search,
  ChevronDown,
  Share2,
  Pencil,
  Globe,
  Code2,
  Brain,
  GraduationCap,
  Sparkles,
  FileText,
  AudioLines,
  ArrowDown,
  Sun,
  Moon,
  ExternalLink,
  Loader2,
  UserPlus,
  Mail,
  Lock,
  Play,
  Package,
  Download,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import FotoToVideo from './FotoToVideo';
import TextToSpeech from './TextToSpeech';
import AudioPlayerCard from './AudioPlayerCard';
import VideoPlayerCard from './VideoPlayerCard';
import CodeBlockRenderer, { copyExactText } from './CodeBlockRenderer';
import { NeuksLogo } from './NeuksLogo';
import { VoiceModeOverlay } from './VoiceModeOverlay';
import { QuizStudio } from './QuizStudio';
import { WorkspaceDrawers, type WorkspacePanelType } from './WorkspaceDrawers';
import { SettingsModal } from './SettingsModal';
import { CodingWorkspace } from './CodingWorkspace';
import { WebToAppStudio } from './WebToAppStudio';
import {
  DEFAULT_STARTER_FILES,
  extractProjectFromMarkdown,
  type CodingProject,
} from '../lib/projectBuilder';
import { saveMediaItem } from '../lib/mediaStorage';
import { getApiCandidates, isHtmlResponse } from '../lib/api';
import {
  clearAllWorkspaceData,
  loadCollections,
  loadGeneratedImages,
  loadMemory,
  loadNotebooks,
  loadPersonas,
  loadProjects,
  loadQuizHistory,
  loadSchedules,
  loadSettings,
  newId,
  saveCollections,
  saveCustomPersonas,
  saveGeneratedImages,
  saveMemory,
  saveNotebooks,
  saveProjects,
  saveQuizHistory,
  saveSchedules,
  saveSettings,
  type AiMode,
  type CollectionItem,
  type GeneratedImageItem,
  type MemoryFact,
  type NeuksSettings,
  type NotebookItem,
  type PersonaPreset,
  type QuizAttempt,
  type ScheduleItem,
  type TaskMode,
  type ThemePreference,
} from '../lib/workspaceStore';

interface ChatProps {
  theme: 'dark-theme' | 'light-theme';
  themePreference: ThemePreference;
  toggleTheme: () => void;
  setThemePreference: (pref: ThemePreference) => void;
}

interface CitationSource {
  url: string;
  title?: string;
}

interface PendingAttachment {
  name: string;
  type: string;
  size: number;
  base64: string;
  previewUrl?: string;
  kind: 'image' | 'video' | 'audio' | 'file';
  blob?: Blob;
}

const MODE_OPTIONS: Array<{ id: AiMode; label: string; icon: React.ReactNode }> = [
  { id: 'chat', label: 'Obrolan', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { id: 'thinking', label: 'Berpikir', icon: <Brain className="w-3.5 h-3.5" /> },
  { id: 'coding', label: 'Coding', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'research', label: 'Riset', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'study', label: 'Belajar', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { id: 'creative', label: 'Kreatif', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'voice', label: 'Suara', icon: <AudioLines className="w-3.5 h-3.5" /> },
];

const MODEL_CHOICES = [
  { id: 'auto', label: 'Neuks Auto', sub: 'Otomatis cepat & pintar' },
  { id: 'gemini-helium', label: 'Neuks Core', sub: 'Seimbang & multimodal' },
  { id: 'gemini-4-hydrogen', label: 'Neuks Deep Think', sub: 'Penalaran & coding mendalam' },
  { id: 'gemini-3.5-flash-lite', label: 'Neuks Lite', sub: 'Ultra cepat & ringan' },
];

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_DOC_BYTES = 12 * 1024 * 1024;
const MAX_JSON_PAYLOAD_BYTES = 29 * 1024 * 1024;

function getGreeting(name: string, lang: 'id' | 'en'): string {
  const hour = new Date().getHours();
  const first = (name || '').split(' ')[0].trim();
  const greetName = first && first !== 'Tamu' ? `, ${first}` : '';
  if (lang === 'en') {
    if (hour < 12) return `Good morning${greetName}`;
    if (hour < 18) return `Good afternoon${greetName}`;
    return `Good evening${greetName}`;
  }
  if (hour < 11) return `Selamat pagi${greetName}`;
  if (hour < 15) return `Selamat siang${greetName}`;
  if (hour < 18) return `Selamat sore${greetName}`;
  return `Selamat malam${greetName}`;
}

function getModelShortLabel(modelId: string): string {
  const match = MODEL_CHOICES.find((m) => m.id === modelId);
  return match ? match.label : 'Neuks Auto';
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function Chat({ theme, toggleTheme, setThemePreference }: ChatProps) {
  const { user, isGuest, logout, signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const uid = user?.uid;

  // Workspace persistent state
  const [settings, setSettings] = useState<NeuksSettings>(() => loadSettings(uid));
  const [memoryFacts, setMemoryFacts] = useState<MemoryFact[]>(() => loadMemory(uid));
  const [collections, setCollections] = useState<CollectionItem[]>(() => loadCollections(uid));
  const [notebooks, setNotebooks] = useState<NotebookItem[]>(() => loadNotebooks(uid));
  const [schedules, setSchedules] = useState<ScheduleItem[]>(() => loadSchedules(uid));
  const [personas, setPersonas] = useState<PersonaPreset[]>(() => loadPersonas(uid));
  const [quizHistory, setQuizHistory] = useState<QuizAttempt[]>(() => loadQuizHistory(uid));
  const [genImages, setGenImages] = useState<GeneratedImageItem[]>(() => loadGeneratedImages(uid));

  useEffect(() => {
    setSettings(loadSettings(uid));
    setMemoryFacts(loadMemory(uid));
    setCollections(loadCollections(uid));
    setNotebooks(loadNotebooks(uid));
    setSchedules(loadSchedules(uid));
    setPersonas(loadPersonas(uid));
    setQuizHistory(loadQuizHistory(uid));
    setGenImages(loadGeneratedImages(uid));
  }, [uid]);

  const updateSettings = useCallback(
    (partial: Partial<NeuksSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        saveSettings(uid, next);
        return next;
      });
    },
    [uid]
  );

  // Studio / Drawer / Modal UI state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [studioView, setStudioView] = useState<null | 'video' | 'tts'>(null);
  const [videoSeed, setVideoSeed] = useState<{ imageUrl: string; prompt: string; imageName: string } | null>(null);
  const [workspacePanel, setWorkspacePanel] = useState<WorkspacePanelType>(null);
  const [newNotebookFlag, setNewNotebookFlag] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizInitTopic, setQuizInitTopic] = useState('');
  const [quizInitSource, setQuizInitSource] = useState('');
  const [codingOpen, setCodingOpen] = useState(false);
  const [webToAppOpen, setWebToAppOpen] = useState(false);

  // Coding Projects state (persisted per user)
  const [projects, setProjects] = useState<CodingProject[]>(() => loadProjects<CodingProject>(uid));
  const [activeProject, setActiveProject] = useState<CodingProject>(() => {
    const saved = loadProjects<CodingProject>(uid);
    if (saved.length > 0) return saved[0];
    return {
      id: 'starter_neuks',
      name: 'Proyek Web Neuks',
      description: 'Proyek awal HTML/CSS/JS siap Live Preview.',
      files: DEFAULT_STARTER_FILES,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  });

  useEffect(() => {
    const saved = loadProjects<CodingProject>(uid);
    setProjects(saved);
    if (saved.length > 0) setActiveProject(saved[0]);
  }, [uid]);

  const handleSaveProject = useCallback(
    (proj: CodingProject) => {
      setProjects((prev) => {
        const filtered = prev.filter((p) => p.id !== proj.id);
        const next = [proj, ...filtered].slice(0, 20);
        saveProjects(uid, next);
        return next;
      });
    },
    [uid]
  );

  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Guest upgrade modal
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeTab, setUpgradeTab] = useState<'register' | 'login'>('register');
  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [upgradePass, setUpgradePass] = useState('');
  const [upgradeName, setUpgradeName] = useState('');
  const [upgradeErr, setUpgradeErr] = useState('');
  const [upgradeBusy, setUpgradeBusy] = useState(false);

  // Chat state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [aiMode, setAiMode] = useState<AiMode>('chat');
  const [taskMode, setTaskMode] = useState<TaskMode>('obrolan');
  const [notebookContext, setNotebookContext] = useState<{ title: string; content: string } | null>(null);

  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingSources, setStreamingSources] = useState<CitationSource[]>([]);
  const [streamingNotice, setStreamingNotice] = useState('');
  const [streamingModelLabel, setStreamingModelLabel] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [sourcesByMsgKey, setSourcesByMsgKey] = useState<Record<string, CitationSource[]>>({});
  const [noticesByMsgKey, setNoticesByMsgKey] = useState<Record<string, string>>({});
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renamingTitle, setRenamingTitle] = useState('');
  const [extractingMemory, setExtractingMemory] = useState(false);

  // Recording / dictation state
  const [isDictating, setIsDictating] = useState(false);
  const dictationRef = useRef<any>(null);

  // Scroll refs
  const feedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sendingGuardRef = useRef(false);

  // File input refs
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Subscribe to conversations
  useEffect(() => {
    if (!uid) return;
    const unsub = chatService.subscribeToConversations(uid, (convs) => {
      setConversations(convs);
    });
    return () => unsub?.();
  }, [uid]);

  // Subscribe to active conversation messages & restore persisted citation/notice metadata
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setSourcesByMsgKey({});
      setNoticesByMsgKey({});
      return;
    }
    try {
      const rawMeta = localStorage.getItem(`neuks_meta_${uid || 'anon'}_${activeConvId}`);
      if (rawMeta) {
        const parsed = JSON.parse(rawMeta);
        setSourcesByMsgKey(parsed?.sources || {});
        setNoticesByMsgKey(parsed?.notices || {});
      } else {
        setSourcesByMsgKey({});
        setNoticesByMsgKey({});
      }
    } catch {
      setSourcesByMsgKey({});
      setNoticesByMsgKey({});
    }
    const unsub = chatService.subscribeToMessages(activeConvId, (msgs) => {
      setMessages(msgs);
    });
    return () => unsub?.();
  }, [activeConvId, uid]);

  // Persist citation/notice metadata whenever updated
  useEffect(() => {
    if (!activeConvId) return;
    if (Object.keys(sourcesByMsgKey).length === 0 && Object.keys(noticesByMsgKey).length === 0) return;
    try {
      localStorage.setItem(
        `neuks_meta_${uid || 'anon'}_${activeConvId}`,
        JSON.stringify({ sources: sourcesByMsgKey, notices: noticesByMsgKey })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [activeConvId, uid, sourcesByMsgKey, noticesByMsgKey]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // Smart auto-scroll
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior, block: 'end' });
  }, []);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distFromBottom < 180 || isStreaming) {
      scrollToBottom(isStreaming ? 'auto' : 'smooth');
    }
  }, [messages.length, streamingContent, isStreaming, scrollToBottom]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 240);
  };

  // Speak helper
  const stopSpeaking = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setSpeakingMsgId(null);
  }, []);

  const speakMessage = useCallback(
    (msgKey: string, text: string) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        showToast('Browser tidak mendukung pembacaan suara.');
        return;
      }
      if (speakingMsgId === msgKey) {
        stopSpeaking();
        return;
      }
      stopSpeaking();
      const cleaned = text
        .replace(/```[\s\S]*?```/g, 'Kode ditampilkan di layar.')
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/[*#_`>~]/g, '')
        .trim();
      if (!cleaned) return;
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = settings.language === 'en' ? 'en-US' : 'id-ID';
      utter.rate = settings.voiceRate || 1;
      utter.pitch = settings.voicePitch || 1;
      if (settings.voiceName) {
        const match = window.speechSynthesis.getVoices().find((v) => v.name === settings.voiceName);
        if (match) utter.voice = match;
      }
      utter.onend = () => setSpeakingMsgId(null);
      utter.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(msgKey);
      window.speechSynthesis.speak(utter);
    },
    [settings, showToast, speakingMsgId, stopSpeaking]
  );

  // Stop streaming
  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  };

  // Core SSE streaming executor with transient retry & same-origin fallback
  const executeStreamingRequest = useCallback(
    async (params: {
      prompt: string;
      history: Message[];
      mode: AiMode;
      task: TaskMode;
      att: PendingAttachment | null;
      nbContext?: string;
    }): Promise<{ text: string; sources: CitationSource[]; notice: string; model: string }> => {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const activePersona = personas.find((p) => p.id === settings.activePersonaId);
      const historyPayload = params.history
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-20)
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          content: m.content,
        }));

      const bodyObj: Record<string, any> = {
        message: params.prompt,
        history: historyPayload,
        customModel: settings.model,
        mode: params.mode,
        taskMode: params.task,
        creativity: settings.creativity,
        responseLength: settings.responseLength,
        language: settings.language,
        memoryItems: settings.memoryEnabled ? memoryFacts.map((m) => m.text) : [],
        personaPrompt: activePersona?.instruction || '',
        notebookContext: params.nbContext || '',
        projectContext: codingOpen
          ? {
              name: activeProject.name,
              activeFile: activeProject.files[0]?.path || '',
              filesSummary: activeProject.files
                .map((f) => `${f.path} (${f.language}, ${f.content.length} chars)`)
                .join('\n'),
            }
          : undefined,
      };

      if (params.att) {
        bodyObj.attachment = {
          name: params.att.name,
          type: params.att.type,
          base64: params.att.base64,
        };
      }

      const serialized = JSON.stringify(bodyObj);
      if (serialized.length > MAX_JSON_PAYLOAD_BYTES) {
        throw new Error(
          'Ukuran lampiran atau riwayat terlalu besar untuk dikirim sekaligus. Gunakan file di bawah 12–20 MB.'
        );
      }

      const candidates = getApiCandidates('/api/chat/stream');
      let lastError: Error | null = null;
      let response: Response | null = null;

      for (const url of candidates) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: serialized,
              signal: controller.signal,
            });
            const ct = res.headers.get('content-type') || '';
            if (!res.ok) {
              const rawErr = await res.text();
              if (isHtmlResponse(rawErr, ct)) {
                throw new Error('Server API mengembalikan HTML.');
              }
              let msg = `HTTP ${res.status}`;
              try {
                const parsed = JSON.parse(rawErr);
                msg = parsed?.message || msg;
              } catch {
                // ignore
              }
              throw new Error(msg);
            }
            if (!res.body) {
              throw new Error('Browser tidak mendukung streaming respon.');
            }
            response = res;
            lastError = null;
            break;
          } catch (err: any) {
            if (err?.name === 'AbortError') throw err;
            lastError = err instanceof Error ? err : new Error(String(err));
            if (attempt === 0) {
              console.warn(`Retrying stream request to ${url} after transient error:`, lastError.message);
              await new Promise((r) => setTimeout(r, 350));
            }
          }
        }
        if (response) break;
      }

      if (!response || !response.body) {
        throw lastError || new Error('Gagal terhubung ke server AI.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let collectedSources: CitationSource[] = [];
      let collectedNotice = '';
      let activeModel = settings.model;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEv of events) {
          const lines = rawEv.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const payload = JSON.parse(jsonStr);
              if (payload.type === 'meta' && payload.model) {
                activeModel = payload.model;
                setStreamingModelLabel(payload.model);
              } else if (payload.type === 'chunk' && payload.text) {
                fullText += payload.text;
                setStreamingContent(fullText);
              } else if (payload.type === 'sources' && Array.isArray(payload.sources)) {
                collectedSources = payload.sources;
                setStreamingSources(payload.sources);
              } else if (payload.type === 'notice' && payload.text) {
                collectedNotice = payload.text;
                setStreamingNotice(payload.text);
              } else if (payload.type === 'error') {
                throw new Error(payload.message || 'Gagal menerima jawaban AI.');
              }
            } catch (parseErr: any) {
              if (parseErr?.message && !parseErr.message.includes('JSON')) {
                throw parseErr;
              }
            }
          }
        }
      }

      return { text: fullText, sources: collectedSources, notice: collectedNotice, model: activeModel };
    },
    [memoryFacts, personas, settings]
  );

  // Send message handler
  const handleSendMessage = useCallback(
    async (opts?: {
      overridePrompt?: string;
      overrideMode?: AiMode;
      overrideNotebook?: string;
      historyOverride?: Message[];
      skipSavingUser?: boolean;
    }) => {
      if (!uid || sendingGuardRef.current || isStreaming) return;
      const text = (opts?.overridePrompt ?? input).trim();
      const currentAtt = opts?.overridePrompt ? null : attachment;
      if (!text && !currentAtt) return;

      const modeToUse = opts?.overrideMode ?? aiMode;
      const nbCtx = opts?.overrideNotebook ?? notebookContext?.content;

      sendingGuardRef.current = true;
      stopSpeaking();
      if (!opts?.overridePrompt) {
        setInput('');
        setAttachment(null);
      }

      let convId = activeConvId;
      let priorHistory = opts?.historyOverride ?? messages;

      try {
        if (!convId) {
          const convTitle = (text || currentAtt?.name || 'Obrolan Baru').slice(0, 60);
          convId = await chatService.createConversation(uid, convTitle);
          setActiveConvId(convId);
          priorHistory = [];
        }

        let mediaMeta: MessageMedia | undefined;
        if (currentAtt) {
          const mediaId = newId('media');
          if (currentAtt.blob && (currentAtt.kind === 'audio' || currentAtt.kind === 'video')) {
            try {
              await saveMediaItem(mediaId, currentAtt.blob, currentAtt.type, currentAtt.name);
            } catch {
              // ignore IndexedDB fallback error
            }
          }
          mediaMeta = {
            type: currentAtt.kind,
            name: currentAtt.name,
            size: currentAtt.size,
            mediaId,
          };
        }

        if (!opts?.skipSavingUser) {
          const displayPrompt =
            text ||
            (currentAtt?.kind === 'video'
              ? `Analisis video: ${currentAtt.name}`
              : currentAtt?.kind === 'audio'
              ? `Transkrip & tanggapi audio: ${currentAtt.name}`
              : currentAtt
              ? `Analisis lampiran: ${currentAtt.name}`
              : '');
          await chatService.addMessage(convId, 'user', displayPrompt, mediaMeta);
        }

        setIsStreaming(true);
        setStreamingContent('');
        setStreamingSources([]);
        setStreamingNotice('');
        setStreamingModelLabel(settings.model);

        const result = await executeStreamingRequest({
          prompt: text || `Analisis lampiran ${currentAtt?.name || ''}`,
          history: priorHistory,
          mode: modeToUse,
          task: taskMode,
          att: currentAtt,
          nbContext: nbCtx,
        });

        const finalReply = result.text.trim();
        if (finalReply) {
          const saved = await chatService.addMessage(convId, 'assistant', finalReply);
          const msgKey = saved.id || `${convId}_${Date.now()}`;
          if (result.sources.length > 0) {
            setSourcesByMsgKey((prev) => ({ ...prev, [msgKey]: result.sources }));
          }
          if (result.notice) {
            setNoticesByMsgKey((prev) => ({ ...prev, [msgKey]: result.notice }));
          }
          if (settings.autoSpeak) {
            speakMessage(msgKey, finalReply);
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          if (streamingContent.trim() && convId) {
            await chatService.addMessage(convId, 'assistant', streamingContent.trim());
          }
        } else {
          const errMsg = err?.message || 'Gagal terhubung ke server AI.';
          if (convId) {
            await chatService.addMessage(convId, 'system', `[SYSTEM_ERROR:STREAM] ${errMsg}`);
          } else {
            showToast(errMsg);
          }
        }
      } finally {
        setIsStreaming(false);
        setStreamingContent('');
        setStreamingSources([]);
        setStreamingNotice('');
        abortControllerRef.current = null;
        sendingGuardRef.current = false;
      }
    },
    [
      activeConvId,
      aiMode,
      attachment,
      executeStreamingRequest,
      input,
      isStreaming,
      messages,
      notebookContext,
      settings.autoSpeak,
      settings.model,
      showToast,
      speakMessage,
      stopSpeaking,
      streamingContent,
      taskMode,
      uid,
    ]
  );

  // Regenerate last AI reply
  const handleRegenerate = async (assistantIndex: number) => {
    if (!activeConvId || isStreaming) return;
    const prevUserIndex = (() => {
      for (let i = assistantIndex - 1; i >= 0; i--) {
        if (messages[i]?.role === 'user') return i;
      }
      return -1;
    })();
    if (prevUserIndex === -1) return;

    const userMsg = messages[prevUserIndex];
    const targetAssistant = messages[assistantIndex];
    if (targetAssistant?.id) {
      await chatService.deleteMessage(activeConvId, targetAssistant.id);
    }

    const historyBefore = messages.slice(0, prevUserIndex);
    await handleSendMessage({
      overridePrompt: userMsg.content,
      historyOverride: historyBefore,
      skipSavingUser: true,
    });
  };

  // Save Edit Prompt & re-run
  const handleSaveEditPrompt = async (msgIndex: number) => {
    const clean = editingText.trim();
    if (!activeConvId || !clean || isStreaming) return;
    const toRemove = messages.slice(msgIndex);
    for (const m of toRemove) {
      if (m.id) await chatService.deleteMessage(activeConvId, m.id);
    }
    const historyBefore = messages.slice(0, msgIndex);
    setEditingMsgId(null);
    setEditingText('');
    await handleSendMessage({
      overridePrompt: clean,
      historyOverride: historyBefore,
    });
  };

  // File attach handler
  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>, kind: PendingAttachment['kind']) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const maxBytes =
      kind === 'image' ? MAX_IMAGE_BYTES : kind === 'video' || kind === 'audio' ? MAX_MEDIA_BYTES : MAX_DOC_BYTES;
    if (file.size > maxBytes) {
      showToast(`Ukuran file terlalu besar (${formatBytes(file.size)}). Maksimal ${formatBytes(maxBytes)}.`);
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      setAttachment({
        name: file.name,
        type: file.type || (kind === 'file' ? 'text/plain' : `${kind}/*`),
        size: file.size,
        base64,
        previewUrl: kind === 'image' ? base64 : undefined,
        kind,
        blob: file,
      });
      setAttachMenuOpen(false);
    } catch {
      showToast('Gagal membaca file lampiran.');
    }
  };

  // Mic dictation toggle (SpeechRecognition)
  const handleToggleDictation = () => {
    if (isDictating) {
      try {
        dictationRef.current?.stop();
      } catch {
        // ignore
      }
      setIsDictating(false);
      return;
    }
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Browser tidak mendukung dikte suara. Gunakan lampiran Audio.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = settings.language === 'en' ? 'en-US' : 'id-ID';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onstart = () => setIsDictating(true);
      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setIsDictating(false);
        showToast('Mikrofon tidak dapat diakses.');
      };
      rec.onend = () => setIsDictating(false);
      dictationRef.current = rec;
      rec.start();
    } catch {
      showToast('Gagal memulai mikrofon.');
    }
  };

  // Save message to Koleksi
  const handleBookmark = (msg: Message, key: string) => {
    const title = msg.content.split('\n')[0].replace(/[#*`]/g, '').trim().slice(0, 64) || 'Jawaban Tersimpan';
    const next: CollectionItem[] = [
      {
        id: newId('col'),
        title,
        content: msg.content,
        role: msg.role === 'user' ? 'user' : 'assistant',
        mode: aiMode,
        createdAt: Date.now(),
        sources: sourcesByMsgKey[key],
      },
      ...collections,
    ];
    setCollections(next);
    saveCollections(uid, next);
    showToast('Disimpan ke Koleksi.');
  };

  // Export active conversation to Markdown file
  const handleExportConversation = useCallback(
    (convId?: string | null) => {
      const targetId = convId || activeConvId;
      if (!targetId || messages.length === 0) {
        showToast('Belum ada pesan untuk diekspor.');
        return;
      }
      const convObj = conversations.find((c) => c.id === targetId);
      const title = convObj?.title || 'Percakapan Neuks AI';
      const lines: string[] = [
        `# ${title}`,
        `> Diekspor dari Neuks AI by Sanzz pada ${new Date().toLocaleString('id-ID')}`,
        '',
      ];
      for (const m of messages) {
        const label = m.role === 'user' ? 'Pengguna' : m.role === 'assistant' ? 'Neuks AI' : 'Sistem';
        lines.push(`## ${label}`);
        lines.push(m.content || '');
        const cites = m.id ? sourcesByMsgKey[m.id] : undefined;
        if (cites && cites.length > 0) {
          lines.push('');
          lines.push('**Sumber Web:**');
          cites.forEach((c) => lines.push(`- [${c.title || c.url}](${c.url})`));
        }
        lines.push('');
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'neuks-chat'}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Percakapan diekspor sebagai Markdown (.md).');
    },
    [activeConvId, conversations, messages, showToast, sourcesByMsgKey]
  );

  // Rename conversation
  const handleCommitRename = async (convId: string) => {
    const clean = renamingTitle.trim();
    setRenamingConvId(null);
    setRenamingTitle('');
    if (!clean) return;
    try {
      await chatService.renameConversation(convId, clean);
      showToast('Judul percakapan diperbarui.');
    } catch {
      showToast('Gagal mengubah judul percakapan.');
    }
  };

  // Extract durable memory facts from active conversation using /api/memory/summarize
  const handleExtractMemoryFromChat = async () => {
    if (messages.length === 0 || extractingMemory) return;
    setExtractingMemory(true);
    try {
      const historyPayload = messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-16)
        .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', content: m.content }));
      const candidates = getApiCandidates('/api/memory/summarize');
      let extracted: string[] = [];
      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'facts', history: historyPayload, language: settings.language }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) continue;
          const data = raw ? JSON.parse(raw) : {};
          if (res.ok && Array.isArray(data.facts)) {
            extracted = data.facts;
            break;
          }
        } catch {
          // try next candidate
        }
      }
      if (extracted.length === 0) {
        showToast('Belum ada preferensi baru yang ditemukan.');
      } else {
        const existingLower = new Set(memoryFacts.map((m) => m.text.toLowerCase()));
        const additions: MemoryFact[] = extracted
          .filter((f) => !existingLower.has(f.toLowerCase()))
          .map((text) => ({ id: newId('mem'), text, createdAt: Date.now() }));
        if (additions.length === 0) {
          showToast('Semua fakta sudah ada di memori.');
        } else {
          const next = [...additions, ...memoryFacts];
          setMemoryFacts(next);
          saveMemory(uid, next);
          showToast(`${additions.length} memori baru disimpan.`);
        }
      }
    } finally {
      setExtractingMemory(false);
    }
  };

  // Share message
  const handleShare = async (text: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Neuks AI', text });
        return;
      }
    } catch {
      // fall through to copy
    }
    const ok = await copyExactText(text);
    showToast(ok ? 'Teks disalin untuk dibagikan.' : 'Gagal menyalin teks.');
  };

  // Copy message
  const handleCopyMessage = async (id: string, text: string) => {
    const ok = await copyExactText(text);
    if (ok) {
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1600);
      showToast('Jawaban disalin.');
    }
  };

  // Start new chat
  const handleNewChat = () => {
    stopSpeaking();
    handleStopStreaming();
    setActiveConvId(null);
    setMessages([]);
    setNotebookContext(null);
    setSidebarOpen(false);
    setStudioView(null);
  };

  // Filtered history
  const filteredConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => (c.title || '').toLowerCase().includes(q));
  }, [conversations, historySearch]);

  // Guest upgrade submit
  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpgradeErr('');
    setUpgradeBusy(true);
    try {
      if (upgradeTab === 'register') {
        await signUpWithEmail(upgradeEmail.trim(), upgradePass, upgradeName.trim() || 'Pengguna Neuks');
      } else {
        await signInWithEmail(upgradeEmail.trim(), upgradePass);
      }
      setUpgradeModalOpen(false);
      showToast('Berhasil masuk & menyinkronkan riwayat.');
    } catch (err: any) {
      setUpgradeErr(formatFirebaseAuthError(err));
    } finally {
      setUpgradeBusy(false);
    }
  };

  // Render markdown with CodeBlockRenderer
  const renderMarkdown = (content: string) => (
    <div className="nexus-markdown text-text-main">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const raw = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || raw.includes('\n');
            if (isBlock) {
              return <CodeBlockRenderer lang={match?.[1] || 'text'} codeContent={raw} />;
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md bg-card text-text-main font-mono text-[0.82em]"
                {...props}
              >
                {children}
              </code>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          img({ src, alt }) {
            return (
              <img
                src={src}
                alt={alt || 'Gambar AI'}
                loading="lazy"
                className="rounded-2xl max-w-full my-3 border border-text-secondary/15"
              />
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-3 rounded-xl border border-text-secondary/15">
                <table className="w-full text-xs border-collapse">{children}</table>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );

  // Full-screen studios (Video & TTS preserved intact)
  if (studioView === 'video') {
    return (
      <FotoToVideo
        onBack={() => {
          setStudioView(null);
          setVideoSeed(null);
        }}
        theme={theme}
        initialImage={videoSeed?.imageUrl || null}
        initialPrompt={videoSeed?.prompt || ''}
        initialImageName={videoSeed?.imageName || ''}
      />
    );
  }
  if (studioView === 'tts') {
    return <TextToSpeech onBack={() => setStudioView(null)} theme={theme} />;
  }

  const isEmptyHome = !activeConvId && messages.length === 0 && !isStreaming;
  const userInitial = (user?.displayName || user?.email || 'N').charAt(0).toUpperCase();
  const isDark = theme === 'dark-theme';

  const sidebarNavItems: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
    badge?: number;
  }> = [
    {
      key: 'coding-ide',
      label: 'Coding Workspace',
      icon: <Code2 className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setCodingOpen(true);
      },
    },
    {
      key: 'web-to-app',
      label: 'Web-to-App (PWA/APK)',
      icon: <Package className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setWebToAppOpen(true);
      },
    },
    {
      key: 'collections',
      label: 'Koleksi',
      icon: <Bookmark className="w-[18px] h-[18px]" />,
      badge: collections.length || undefined,
      onClick: () => {
        setSidebarOpen(false);
        setWorkspacePanel('collections');
      },
    },
    {
      key: 'images',
      label: 'Gambar',
      icon: <ImageIcon className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setWorkspacePanel('images');
      },
    },
    {
      key: 'schedules',
      label: 'Dijadwalkan',
      icon: <CalendarClock className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setWorkspacePanel('schedules');
      },
    },
    {
      key: 'customize',
      label: 'Sesuaikan',
      icon: <SlidersHorizontal className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setWorkspacePanel('customize');
      },
    },
    {
      key: 'video',
      label: 'Video',
      icon: <Video className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setStudioView('video');
      },
    },
    {
      key: 'tts',
      label: 'Teks ke Suara',
      icon: <Volume2 className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setStudioView('tts');
      },
    },
    {
      key: 'quiz',
      label: 'Kuis Pintar',
      icon: <GraduationCap className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setQuizInitTopic('');
        setQuizInitSource('');
        setQuizOpen(true);
      },
    },
    {
      key: 'notebooks',
      label: 'Notebook',
      icon: <BookOpen className="w-[18px] h-[18px]" />,
      badge: notebooks.length || undefined,
      onClick: () => {
        setSidebarOpen(false);
        setNewNotebookFlag(false);
        setWorkspacePanel('notebooks');
      },
    },
    {
      key: 'new-notebook',
      label: 'Notebook baru',
      icon: <Plus className="w-[18px] h-[18px]" />,
      onClick: () => {
        setSidebarOpen(false);
        setNewNotebookFlag(true);
        setWorkspacePanel('notebooks');
      },
    },
  ];

  return (
    <div className="h-[100dvh] w-screen bg-bg text-text-main flex overflow-hidden no-horizontal-shift relative">
      {/* Hidden File Inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'image')}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.txt,.md,.json,.js,.ts,.tsx,.jsx,.py,.java,.kt,.c,.cpp,.php,.sql,.html,.css,.csv,.xml,application/pdf,text/*"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'file')}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'video')}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => handlePickFile(e, 'audio')}
      />

      {/* Sidebar Backdrop */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/65 z-40"
          />
        )}
      </AnimatePresence>

      {/* Sliding Sidebar Navigation */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="fixed inset-y-0 left-0 z-50 w-[290px] max-w-[85vw] bg-surface border-r border-text-secondary/12 flex flex-col shadow-2xl"
          >
            {/* Sidebar Top */}
            <div className="flex items-center justify-between px-4 pt-4 pb-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <NeuksLogo size={24} />
                <span className="font-bold text-sm tracking-tight text-text-main">Neuks AI</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="w-10 h-10 rounded-full hover:bg-panel flex items-center justify-center text-text-secondary hover:text-text-main cursor-pointer"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* New Chat */}
            <div className="px-3 py-2 shrink-0">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-11 px-4 rounded-full bg-panel hover:bg-card text-text-main text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Percakapan baru</span>
              </button>
            </div>

            {/* Scrollable Nav + History */}
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5 scrollbar-thin">
              {/* Feature Navigation */}
              <nav className="space-y-0.5" aria-label="Menu utama">
                {sidebarNavItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="w-full h-10 px-3 rounded-xl hover:bg-panel text-text-main/90 hover:text-text-main text-[13px] font-medium flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="text-text-secondary shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge ? (
                      <span className="text-[11px] text-text-secondary font-mono">{item.badge}</span>
                    ) : null}
                  </button>
                ))}
              </nav>

              {/* Conversation History */}
              <div className="space-y-2 pt-2 border-t border-text-secondary/10">
                <div className="px-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                    Riwayat percakapan
                  </span>
                </div>

                <div className="relative px-1">
                  <Search className="w-3.5 h-3.5 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari riwayat..."
                    className="w-full h-9 pl-8 pr-3 rounded-full bg-panel text-xs text-text-main placeholder:text-text-secondary/60 outline-none"
                  />
                </div>

                <div className="space-y-0.5">
                  {filteredConversations.length === 0 ? (
                    <p className="text-[11px] text-text-secondary px-3 py-4 text-center">
                      {historySearch ? 'Tidak ditemukan.' : 'Belum ada percakapan.'}
                    </p>
                  ) : (
                    filteredConversations.map((conv) => {
                      const active = conv.id === activeConvId;
                      const isRenaming = renamingConvId === conv.id;
                      if (isRenaming) {
                        return (
                          <form
                            key={conv.id}
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleCommitRename(conv.id);
                            }}
                            className="h-10 px-2 rounded-xl bg-card flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renamingTitle}
                              onChange={(e) => setRenamingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setRenamingConvId(null);
                                  setRenamingTitle('');
                                }
                              }}
                              className="flex-1 min-w-0 bg-transparent text-xs text-text-main outline-none px-1"
                            />
                            <button
                              type="submit"
                              className="p-1 text-emerald-400 hover:opacity-80 cursor-pointer"
                              aria-label="Simpan judul"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingConvId(null);
                                setRenamingTitle('');
                              }}
                              className="p-1 text-text-secondary hover:text-text-main cursor-pointer"
                              aria-label="Batal ubah judul"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        );
                      }
                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            stopSpeaking();
                            setActiveConvId(conv.id);
                            setSidebarOpen(false);
                          }}
                          className={`group h-10 px-3 rounded-xl flex items-center justify-between gap-1 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-card text-text-main font-semibold'
                              : 'text-text-secondary hover:bg-panel hover:text-text-main'
                          }`}
                        >
                          <span className="truncate flex-1">{conv.title || 'Percakapan Baru'}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingConvId(conv.id);
                              setRenamingTitle(conv.title || '');
                            }}
                            className="opacity-50 group-hover:opacity-100 p-1 rounded-lg hover:text-text-main cursor-pointer"
                            title="Ubah judul"
                            aria-label="Ubah judul percakapan"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await chatService.deleteConversation(conv.id);
                              try {
                                localStorage.removeItem(`neuks_meta_${uid || 'anon'}_${conv.id}`);
                              } catch {
                                // ignore
                              }
                              if (active) setActiveConvId(null);
                            }}
                            className="opacity-50 group-hover:opacity-100 p-1 rounded-lg hover:text-rose-400 cursor-pointer"
                            title="Hapus percakapan"
                            aria-label="Hapus percakapan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Sidebar Footer */}
            <div className="p-3 border-t border-text-secondary/10 space-y-1.5 shrink-0">
              {isGuest && (
                <button
                  type="button"
                  onClick={() => {
                    setSidebarOpen(false);
                    setUpgradeModalOpen(true);
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-blue-500/12 hover:bg-blue-500/20 text-blue-400 text-xs font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Simpan Riwayat ke Akun</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full h-10 px-3 rounded-xl hover:bg-panel text-text-main text-xs font-medium flex items-center gap-2.5 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-text-secondary" />
                <span>Pengaturan</span>
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        {/* Top App Bar */}
        <header className="h-14 px-2 sm:px-4 flex items-center justify-between gap-2 shrink-0 relative z-30">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="w-11 h-11 rounded-full hover:bg-panel flex items-center justify-center text-text-main transition-colors cursor-pointer shrink-0"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isEmptyHome) handleNewChat();
              }}
              className="flex items-center gap-2 px-1.5 py-1 rounded-xl hover:bg-panel transition-colors cursor-pointer shrink-0"
            >
              <span className="font-bold text-base tracking-tight text-text-main">Neuks AI</span>
            </button>

            {/* Model Picker Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setModelMenuOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className="h-8 px-2.5 rounded-full bg-panel hover:bg-card text-text-secondary hover:text-text-main text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="hidden xs:inline">{getModelShortLabel(settings.model)}</span>
                <span className="xs:hidden">Model</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              <AnimatePresence>
                {modelMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute left-0 top-10 w-64 bg-surface border border-text-secondary/15 rounded-2xl p-1.5 shadow-2xl z-40"
                  >
                    {MODEL_CHOICES.map((m) => {
                      const active = settings.model === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            updateSettings({ model: m.id });
                            setModelMenuOpen(false);
                            showToast(`Model aktif: ${m.label}`);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                            active ? 'bg-panel' : 'hover:bg-panel/60'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-text-main">{m.label}</div>
                            <div className="text-[10.5px] text-text-secondary">{m.sub}</div>
                          </div>
                          {active && <Check className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setCodingOpen(true)}
              className="w-10 h-10 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center transition-colors cursor-pointer"
              title="Coding Workspace & Live Preview"
              aria-label="Buka Coding Workspace"
            >
              <Code2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setQuizInitTopic('');
                setQuizInitSource('');
                setQuizOpen(true);
              }}
              className="w-10 h-10 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center transition-colors cursor-pointer"
              title="Kuis Pintar"
              aria-label="Buka Kuis Pintar"
            >
              <GraduationCap className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-10 h-10 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center transition-colors cursor-pointer"
              title={isDark ? 'Mode Terang' : 'Mode Gelap'}
              aria-label={isDark ? 'Mode Terang' : 'Mode Gelap'}
            >
              {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            {/* Profile Avatar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setModelMenuOpen(false);
                }}
                className="w-9 h-9 ml-1 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-white text-xs font-bold flex items-center justify-center overflow-hidden cursor-pointer ring-1 ring-white/15"
                aria-label="Profil pengguna"
              >
                {user?.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'Profil'} className="w-full h-full object-cover" />
                ) : (
                  userInitial
                )}
              </button>

              <AnimatePresence>
                {profileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute right-0 top-11 w-60 bg-surface border border-text-secondary/15 rounded-2xl p-2 shadow-2xl z-40 space-y-1"
                  >
                    <div className="px-3 py-2 border-b border-text-secondary/10 mb-1">
                      <div className="text-xs font-bold text-text-main truncate">
                        {isGuest ? 'Pengguna Tamu' : user?.displayName || 'Pengguna'}
                      </div>
                      <div className="text-[10.5px] text-text-secondary truncate">
                        {isGuest ? 'Penyimpanan lokal browser' : user?.email}
                      </div>
                    </div>

                    {isGuest && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setUpgradeModalOpen(true);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-blue-400 hover:bg-panel flex items-center gap-2 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        Masuk / Simpan Akun
                      </button>
                    )}

                    {activeConvId && messages.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            void handleExtractMemoryFromChat();
                          }}
                          disabled={extractingMemory}
                          className="w-full px-3 py-2 rounded-xl text-left text-xs text-text-main hover:bg-panel flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {extractingMemory ? (
                            <Loader2 className="w-4 h-4 animate-spin text-text-secondary" />
                          ) : (
                            <Brain className="w-4 h-4 text-text-secondary" />
                          )}
                          Ekstrak Memori Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            handleExportConversation(activeConvId);
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left text-xs text-text-main hover:bg-panel flex items-center gap-2 cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-text-secondary" />
                          Ekspor Obrolan (.md)
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setSettingsOpen(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs text-text-main hover:bg-panel flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-text-secondary" />
                      Pengaturan
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Keluar
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="flex-1 overflow-y-auto scrollbar-thin px-3 sm:px-6"
          onClick={() => {
            if (modelMenuOpen) setModelMenuOpen(false);
            if (profileMenuOpen) setProfileMenuOpen(false);
            if (attachMenuOpen) setAttachMenuOpen(false);
          }}
        >
          {isEmptyHome ? (
            /* GEMINI-INSPIRED MINIMALIST HOME SCREEN */
            <div className="min-h-full max-w-2xl mx-auto flex flex-col items-center justify-center text-center py-8 gap-6">
              <NeuksLogo size={62} animated />
              <div className="space-y-2 px-2">
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight neuks-greeting-text">
                  {getGreeting(user?.displayName || '', settings.language)}
                </h1>
                <p className="text-lg sm:text-2xl font-medium text-text-secondary tracking-tight">
                  {settings.language === 'en'
                    ? 'Hello! What would you like to create today?'
                    : 'Halo! Apa yang ingin kamu buat hari ini?'}
                </p>
              </div>
            </div>
          ) : (
            /* CHAT CONVERSATION FEED */
            <div className="max-w-3xl mx-auto py-5 space-y-6 pb-8">
              {notebookContext && (
                <div className="px-3.5 py-2 rounded-2xl bg-panel border border-blue-400/25 flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-text-main truncate">
                    <BookOpen className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">Konteks Notebook aktif: <strong>{notebookContext.title}</strong></span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotebookContext(null)}
                    className="text-text-secondary hover:text-text-main cursor-pointer shrink-0"
                    aria-label="Hapus konteks notebook"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {messages.map((msg, idx) => {
                const msgKey = msg.id || `m_${idx}`;
                const isUser = msg.role === 'user';
                const isSystem = msg.role === 'system';

                if (isSystem) {
                  const cleanErr = msg.content.replace(/^\[[^\]]+\]\s*/, '');
                  return (
                    <div key={msgKey} className="p-4 rounded-2xl bg-panel border border-amber-500/30 text-xs text-text-secondary flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">{cleanErr}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRegenerate(idx)}
                        className="shrink-0 h-8 px-3 rounded-full bg-accent text-bg text-[11px] font-semibold cursor-pointer"
                      >
                        Ulangi
                      </button>
                    </div>
                  );
                }

                if (isUser) {
                  const isEditing = editingMsgId === msgKey;
                  return (
                    <div key={msgKey} className="flex flex-col items-end gap-1.5 group">
                      {isEditing ? (
                        <div className="w-full max-w-xl bg-panel border border-text-secondary/25 rounded-2xl p-3 space-y-2">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={3}
                            className="w-full bg-transparent text-sm text-text-main outline-none resize-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="h-8 px-3 rounded-full bg-surface text-text-secondary text-xs cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditPrompt(idx)}
                              className="h-8 px-4 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer"
                            >
                              Simpan & Kirim
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-[88%] sm:max-w-[78%] rounded-3xl rounded-tr-lg bg-panel px-4 py-3 text-sm text-text-main leading-relaxed space-y-2">
                            {msg.media?.type === 'audio' && (
                              <AudioPlayerCard
                                mediaId={msg.media.mediaId}
                                url={msg.media.url}
                                name={msg.media.name}
                                size={msg.media.size}
                                isUser
                              />
                            )}
                            {msg.media?.type === 'video' && (
                              <VideoPlayerCard
                                mediaId={msg.media.mediaId}
                                url={msg.media.url}
                                name={msg.media.name}
                                size={msg.media.size}
                                isUser
                              />
                            )}
                            {msg.media && (msg.media.type === 'image' || msg.media.type === 'file') && (
                              <div className="flex items-center gap-2 text-xs text-text-secondary bg-surface/60 px-2.5 py-1.5 rounded-xl">
                                {msg.media.type === 'image' ? (
                                  <ImageIcon className="w-3.5 h-3.5" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5" />
                                )}
                                <span className="truncate">{msg.media.name}</span>
                              </div>
                            )}
                            <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                          </div>

                          <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pr-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msgKey);
                                setEditingText(msg.content);
                              }}
                              className="w-7 h-7 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                              title="Edit prompt"
                              aria-label="Edit prompt"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msgKey, msg.content)}
                              className="w-7 h-7 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                              title="Salin"
                              aria-label="Salin prompt"
                            >
                              {copiedMsgId === msgKey ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                }

                // Assistant message (Gemini clean full-width layout with NeuksLogo avatar)
                const msgSources = sourcesByMsgKey[msgKey] || [];
                const msgNotice = noticesByMsgKey[msgKey];
                return (
                  <div key={msgKey} className="flex items-start gap-3">
                    <div className="mt-1 shrink-0">
                      <NeuksLogo size={24} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      {msgNotice && (
                        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300">
                          {msgNotice}
                        </div>
                      )}

                      {renderMarkdown(msg.content)}

                      {msgSources.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <div className="text-[11px] font-semibold text-text-secondary flex items-center gap-1.5">
                            <Globe className="w-3 h-3" />
                            Sumber Web
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msgSources.map((src, sIdx) => {
                              let label = src.title || src.url;
                              try {
                                label = src.title || new URL(src.url).hostname;
                              } catch {
                                // ignore
                              }
                              return (
                                <a
                                  key={sIdx}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-full bg-panel hover:bg-card border border-text-secondary/15 text-[11px] text-text-main flex items-center gap-1 max-w-[240px] truncate"
                                >
                                  <span className="truncate">{label}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 text-text-secondary" />
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Action Row */}
                      <div className="flex flex-wrap items-center gap-0.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msgKey, msg.content)}
                          className="h-8 px-2.5 rounded-full hover:bg-panel text-text-secondary hover:text-text-main text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Salin jawaban"
                        >
                          {copiedMsgId === msgKey ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">Salin</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => speakMessage(msgKey, msg.content)}
                          className="h-8 px-2.5 rounded-full hover:bg-panel text-text-secondary hover:text-text-main text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title={speakingMsgId === msgKey ? 'Hentikan suara' : 'Bacakan'}
                        >
                          {speakingMsgId === msgKey ? (
                            <VolumeX className="w-3.5 h-3.5 text-blue-400" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span className="hidden sm:inline">{speakingMsgId === msgKey ? 'Stop' : 'Dengar'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleBookmark(msg, msgKey)}
                          className="h-8 px-2.5 rounded-full hover:bg-panel text-text-secondary hover:text-text-main text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Simpan ke Koleksi"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Simpan</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRegenerate(idx)}
                          className="h-8 px-2.5 rounded-full hover:bg-panel text-text-secondary hover:text-text-main text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Buat ulang jawaban"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Ulangi</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShare(msg.content)}
                          className="h-8 px-2.5 rounded-full hover:bg-panel text-text-secondary hover:text-text-main text-[11px] flex items-center gap-1.5 cursor-pointer"
                          title="Bagikan"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Bagikan</span>
                        </button>

                        {/```(html|htm|css|js|javascript)/i.test(msg.content) && (
                          <button
                            type="button"
                            onClick={() => {
                              const extracted = extractProjectFromMarkdown(
                                msg.content,
                                'Preview dari Chat'
                              );
                              if (!extracted) {
                                showToast('Tidak ada kode HTML/CSS/JS yang siap dijalankan.');
                                return;
                              }
                              const proj: CodingProject = {
                                id: newId('proj'),
                                name: 'Preview dari Chat',
                                description: 'Diekstrak otomatis dari balasan Neuks AI.',
                                files: extracted,
                                createdAt: Date.now(),
                                updatedAt: Date.now(),
                              };
                              handleSaveProject(proj);
                              setActiveProject(proj);
                              setCodingOpen(true);
                            }}
                            className="h-8 px-3 rounded-full bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                            title="Jalankan Live Preview di Coding Workspace"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Jalankan Preview</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Streaming Bubble */}
              {isStreaming && (
                <div className="flex items-start gap-3">
                  <div className="mt-1 shrink-0">
                    <NeuksLogo size={24} animated />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    {streamingNotice && (
                      <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-300">
                        {streamingNotice}
                      </div>
                    )}
                    {streamingContent ? (
                      renderMarkdown(streamingContent)
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-text-secondary py-1">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {aiMode === 'research'
                            ? 'Mencari & merangkum informasi...'
                            : aiMode === 'thinking'
                            ? 'Neuks AI sedang menganalisis mendalam...'
                            : `Neuks AI (${getModelShortLabel(streamingModelLabel)}) sedang berpikir...`}
                        </span>
                      </div>
                    )}
                    {streamingSources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {streamingSources.map((s, i) => (
                          <a
                            key={i}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-full bg-panel text-[11px] text-text-secondary"
                          >
                            {s.title || s.url}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Scroll-to-bottom button */}
        {showScrollBottom && !isEmptyHome && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-36 right-5 w-10 h-10 rounded-full bg-surface border border-text-secondary/20 text-text-main shadow-xl flex items-center justify-center z-20 cursor-pointer hover:bg-panel"
            aria-label="Ke pesan terbaru"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}

        {/* Bottom Gemini-Inspired Composer Area */}
        <div className="shrink-0 px-3 sm:px-6 pb-3 sm:pb-4 pt-1 bg-gradient-to-t from-bg via-bg to-transparent">
          <div className="max-w-3xl mx-auto space-y-2.5">
            {/* Mode Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {MODE_OPTIONS.map((m) => {
                const active = aiMode === m.id && m.id !== 'voice';
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.id === 'voice') {
                        setVoiceModeOpen(true);
                        return;
                      }
                      setAiMode(m.id);
                    }}
                    className={`h-8 px-3 rounded-full text-[11.5px] font-medium whitespace-nowrap flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent text-bg'
                        : 'bg-panel/90 text-text-secondary hover:text-text-main hover:bg-card'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Attachment Preview Chip */}
            {attachment && (
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-panel border border-text-secondary/15 w-fit max-w-full">
                {attachment.previewUrl ? (
                  <img src={attachment.previewUrl} alt={attachment.name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                ) : attachment.kind === 'video' ? (
                  <Film className="w-5 h-5 text-blue-400 shrink-0" />
                ) : attachment.kind === 'audio' ? (
                  <Music className="w-5 h-5 text-violet-400 shrink-0" />
                ) : (
                  <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-text-main truncate max-w-[200px]">
                    {attachment.name}
                  </div>
                  <div className="text-[10px] text-text-secondary">{formatBytes(attachment.size)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="w-6 h-6 rounded-full hover:bg-card flex items-center justify-center text-text-secondary cursor-pointer"
                  aria-label="Hapus lampiran"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Rounded Pill Input Composer */}
            <div className="relative bg-panel border border-text-secondary/15 rounded-[28px] px-2 py-2 flex items-end gap-1 shadow-lg focus-within:border-text-main/30 transition-colors">
              {/* + Attachment Popover Trigger */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setAttachMenuOpen((v) => !v)}
                  className="w-10 h-10 rounded-full hover:bg-card text-text-main flex items-center justify-center transition-colors cursor-pointer"
                  title="Lampirkan file atau media"
                  aria-label="Tambah lampiran"
                >
                  <Plus className="w-5 h-5" />
                </button>

                <AnimatePresence>
                  {attachMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="absolute bottom-12 left-0 w-52 bg-surface border border-text-secondary/15 rounded-2xl p-1.5 shadow-2xl z-40 space-y-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="w-full h-10 px-3 rounded-xl hover:bg-panel text-xs text-text-main flex items-center gap-2.5 cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4 text-blue-400" />
                        Gambar / Screenshot
                      </button>
                      <button
                        type="button"
                        onClick={() => docInputRef.current?.click()}
                        className="w-full h-10 px-3 rounded-xl hover:bg-panel text-xs text-text-main flex items-center gap-2.5 cursor-pointer"
                      >
                        <Paperclip className="w-4 h-4 text-emerald-400" />
                        Dokumen / PDF / Kode
                      </button>
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        className="w-full h-10 px-3 rounded-xl hover:bg-panel text-xs text-text-main flex items-center gap-2.5 cursor-pointer"
                      >
                        <Film className="w-4 h-4 text-amber-400" />
                        Video (maks 20 MB)
                      </button>
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        className="w-full h-10 px-3 rounded-xl hover:bg-panel text-xs text-text-main flex items-center gap-2.5 cursor-pointer"
                      >
                        <Music className="w-4 h-4 text-violet-400" />
                        Audio (maks 20 MB)
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Text Input */}
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder={
                  settings.language === 'en'
                    ? 'Ask Neuks AI anything...'
                    : 'Tanyakan apa saja kepada Neuks AI...'
                }
                className="flex-1 bg-transparent text-sm text-text-main placeholder:text-text-secondary/65 outline-none resize-none py-2.5 px-1.5 max-h-40 leading-snug"
              />

              {/* Mic Dictation */}
              <button
                type="button"
                onClick={handleToggleDictation}
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  isDictating
                    ? 'bg-rose-500 text-white'
                    : 'hover:bg-card text-text-secondary hover:text-text-main'
                }`}
                title={isDictating ? 'Hentikan dikte' : 'Input suara'}
                aria-label="Input suara"
              >
                <Mic className="w-[18px] h-[18px]" />
              </button>

              {/* Voice Mode or Send / Stop */}
              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="w-10 h-10 rounded-full bg-accent text-bg flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90"
                  title="Hentikan jawaban"
                  aria-label="Hentikan jawaban"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : input.trim() || attachment ? (
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  className="w-10 h-10 rounded-full bg-accent text-bg flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-transform active:scale-95"
                  title="Kirim pesan"
                  aria-label="Kirim pesan"
                >
                  <Send className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setVoiceModeOpen(true)}
                  className="w-10 h-10 rounded-full bg-card hover:bg-surface text-text-main flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  title="Mode Suara"
                  aria-label="Mode Suara"
                >
                  <AudioLines className="w-[18px] h-[18px]" />
                </button>
              )}
            </div>

            {/* Bottom Obrolan / Tugas Toggle Row */}
            <div className="flex items-center justify-between px-1">
              <div className="inline-flex items-center bg-panel rounded-full p-0.5 border border-text-secondary/10">
                <button
                  type="button"
                  onClick={() => setTaskMode('obrolan')}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    taskMode === 'obrolan' ? 'bg-surface text-text-main shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  Obrolan
                </button>
                <button
                  type="button"
                  onClick={() => setTaskMode('tugas')}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    taskMode === 'tugas' ? 'bg-surface text-text-main shadow-sm' : 'text-text-secondary'
                  }`}
                >
                  Tugas
                </button>
              </div>
              <span className="text-[10.5px] text-text-secondary/80 truncate pl-2">
                {taskMode === 'tugas'
                  ? 'Mode eksekusi tugas terstruktur aktif'
                  : 'Neuks AI dapat keliru, periksa info penting.'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Overlays & Modals */}
      <VoiceModeOverlay
        isOpen={voiceModeOpen}
        onClose={() => setVoiceModeOpen(false)}
        settings={settings}
        memoryFacts={memoryFacts.map((m) => m.text)}
        personaPrompt={personas.find((p) => p.id === settings.activePersonaId)?.instruction}
        onExchangeComplete={async (uText, aText) => {
          if (!uid) return;
          let convId = activeConvId;
          if (!convId) {
            convId = await chatService.createConversation(uid, uText.slice(0, 50) || 'Percakapan Suara');
            setActiveConvId(convId);
          }
          await chatService.addMessage(convId, 'user', uText);
          await chatService.addMessage(convId, 'assistant', aText);
        }}
      />

      <QuizStudio
        isOpen={quizOpen}
        onClose={() => setQuizOpen(false)}
        language={settings.language}
        notebooks={notebooks}
        initialTopic={quizInitTopic}
        initialSourceText={quizInitSource}
        history={quizHistory}
        onSaveAttempt={(att) => {
          const next = [att, ...quizHistory].slice(0, 30);
          setQuizHistory(next);
          saveQuizHistory(uid, next);
        }}
        onClearHistory={() => {
          setQuizHistory([]);
          saveQuizHistory(uid, []);
        }}
      />

      <WorkspaceDrawers
        activePanel={workspacePanel}
        onClose={() => setWorkspacePanel(null)}
        collections={collections}
        onDeleteCollection={(id) => {
          const next = collections.filter((c) => c.id !== id);
          setCollections(next);
          saveCollections(uid, next);
        }}
        onSendPromptToChat={(prompt, mode, nbContent) => {
          if (mode) setAiMode(mode);
          if (nbContent) setNotebookContext({ title: 'Notebook', content: nbContent });
          void handleSendMessage({
            overridePrompt: prompt,
            overrideMode: mode,
            overrideNotebook: nbContent,
          });
        }}
        images={genImages}
        onAddImage={(item) => {
          const next = [item, ...genImages].slice(0, 8);
          setGenImages(next);
          saveGeneratedImages(uid, next);
        }}
        onDeleteImage={(id) => {
          const next = genImages.filter((i) => i.id !== id);
          setGenImages(next);
          saveGeneratedImages(uid, next);
        }}
        onOpenImageUploadInChat={() => imageInputRef.current?.click()}
        onAnimateImageInVideo={(imageUrl, prompt) => {
          setVideoSeed({
            imageUrl,
            prompt,
            imageName: `neuks_ai_${Date.now().toString().slice(-5)}.png`,
          });
          setStudioView('video');
        }}
        schedules={schedules}
        onSaveSchedules={(items) => {
          setSchedules(items);
          saveSchedules(uid, items);
        }}
        personas={personas}
        activePersonaId={settings.activePersonaId}
        onSelectPersona={(id) => updateSettings({ activePersonaId: id })}
        onSavePersonas={(items) => {
          setPersonas(items);
          saveCustomPersonas(uid, items);
        }}
        memoryFacts={memoryFacts}
        onSaveMemory={(items) => {
          setMemoryFacts(items);
          saveMemory(uid, items);
        }}
        notebooks={notebooks}
        onSaveNotebooks={(items) => {
          setNotebooks(items);
          saveNotebooks(uid, items);
        }}
        openNewNotebookInitially={newNotebookFlag}
        onOpenQuizFromNotebook={(title, content) => {
          setQuizInitTopic(title);
          setQuizInitSource(content);
          setQuizOpen(true);
        }}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={updateSettings}
        onThemeChange={setThemePreference}
        memoryFacts={memoryFacts}
        onAddMemory={(text) => {
          const next = [{ id: newId('mem'), text, createdAt: Date.now() }, ...memoryFacts];
          setMemoryFacts(next);
          saveMemory(uid, next);
        }}
        onDeleteMemory={(id) => {
          const next = memoryFacts.filter((m) => m.id !== id);
          setMemoryFacts(next);
          saveMemory(uid, next);
        }}
        onClearMemory={() => {
          setMemoryFacts([]);
          saveMemory(uid, []);
        }}
        onClearWorkspace={() => {
          clearAllWorkspaceData(uid);
          setMemoryFacts([]);
          setCollections([]);
          setNotebooks([]);
          setSchedules([]);
          setQuizHistory([]);
          setGenImages([]);
          setProjects([]);
          showToast('Data ruang kerja lokal dibersihkan.');
        }}
        onClearAllConversations={async () => {
          for (const c of conversations) {
            await chatService.deleteConversation(c.id);
          }
          setActiveConvId(null);
          setMessages([]);
          showToast('Seluruh riwayat percakapan dihapus.');
        }}
        isGuest={isGuest}
      />

      <CodingWorkspace
        isOpen={codingOpen}
        onClose={() => setCodingOpen(false)}
        projects={projects}
        activeProject={activeProject}
        onUpdateActiveProject={(updated) => {
          setActiveProject(updated);
          handleSaveProject(updated);
        }}
        onSaveProjectToHistory={handleSaveProject}
        onSelectProject={(projectId) => {
          const found = projects.find((p) => p.id === projectId);
          if (found) setActiveProject(found);
        }}
        onDeleteProject={(projectId) => {
          const next = projects.filter((p) => p.id !== projectId);
          setProjects(next);
          saveProjects(uid, next);
          if (activeProject.id === projectId && next.length > 0) {
            setActiveProject(next[0]);
          }
        }}
        onOpenWebToApp={(proj) => {
          setActiveProject(proj);
          setWebToAppOpen(true);
        }}
      />

      <WebToAppStudio
        isOpen={webToAppOpen}
        onClose={() => setWebToAppOpen(false)}
        project={activeProject}
      />

      {/* Guest-to-Account Upgrade Modal */}
      {upgradeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-surface border border-text-secondary/15 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-text-main">Simpan Riwayat ke Akun</h3>
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-panel flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary leading-relaxed">
              Riwayat obrolan tamu Anda akan otomatis dipindahkan ke akun baru sehingga tidak hilang.
            </p>

            <button
              type="button"
              onClick={async () => {
                setUpgradeErr('');
                setUpgradeBusy(true);
                try {
                  await signInWithGoogle();
                  setUpgradeModalOpen(false);
                } catch (err: any) {
                  setUpgradeErr(formatFirebaseAuthError(err));
                } finally {
                  setUpgradeBusy(false);
                }
              }}
              disabled={upgradeBusy}
              className="w-full h-10 rounded-xl bg-panel hover:bg-card border border-text-secondary/20 text-xs font-semibold text-text-main cursor-pointer"
            >
              Lanjutkan dengan Google
            </button>

            <div className="grid grid-cols-2 bg-panel p-1 rounded-xl text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setUpgradeTab('register')}
                className={`py-1.5 rounded-lg cursor-pointer ${upgradeTab === 'register' ? 'bg-surface text-text-main' : 'text-text-secondary'}`}
              >
                Daftar Baru
              </button>
              <button
                type="button"
                onClick={() => setUpgradeTab('login')}
                className={`py-1.5 rounded-lg cursor-pointer ${upgradeTab === 'login' ? 'bg-surface text-text-main' : 'text-text-secondary'}`}
              >
                Sudah Punya Akun
              </button>
            </div>

            <form onSubmit={handleUpgradeSubmit} className="space-y-2.5">
              {upgradeTab === 'register' && (
                <input
                  type="text"
                  value={upgradeName}
                  onChange={(e) => setUpgradeName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full h-10 px-3.5 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  required
                />
              )}
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={upgradeEmail}
                  onChange={(e) => setUpgradeEmail(e.target.value)}
                  placeholder="Email"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  required
                />
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={upgradePass}
                  onChange={(e) => setUpgradePass(e.target.value)}
                  placeholder="Kata sandi (min 6 karakter)"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  required
                />
              </div>
              {upgradeErr && <p className="text-[11px] text-rose-400">{upgradeErr}</p>}
              <button
                type="submit"
                disabled={upgradeBusy}
                className="w-full h-10 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {upgradeBusy ? 'Memproses...' : upgradeTab === 'register' ? 'Buat Akun & Simpan' : 'Masuk & Sinkronkan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-surface border border-text-secondary/20 text-xs font-medium text-text-main shadow-2xl pointer-events-none"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
