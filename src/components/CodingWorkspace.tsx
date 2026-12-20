import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  Play,
  Code2,
  Terminal,
  FolderOpen,
  RotateCw,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  Download,
  Upload,
  Plus,
  Trash2,
  Undo2,
  Redo2,
  Search,
  Sparkles,
  Loader2,
  Package,
  AlertCircle,
  History,
  FileCode2,
} from 'lucide-react';
import {
  buildSandboxSrcDoc,
  detectLanguageFromPath,
  downloadSingleFile,
  exportProjectZip,
  importProjectZip,
  type CodingProject,
  type ProjectFile,
} from '../lib/projectBuilder';
import { getApiCandidates, isHtmlResponse } from '../lib/api';
import { newId } from '../lib/workspaceStore';

interface ConsoleEntry {
  id: string;
  level: 'log' | 'warn' | 'error' | 'info';
  message: string;
  ts: number;
}

interface CodingWorkspaceProps {
  isOpen: boolean;
  onClose: () => void;
  projects: CodingProject[];
  activeProject: CodingProject;
  onUpdateActiveProject: (project: CodingProject) => void;
  onSaveProjectToHistory: (project: CodingProject) => void;
  onSelectProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenWebToApp: (project: CodingProject) => void;
}

type IdeTab = 'preview' | 'code' | 'console' | 'files';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

export const CodingWorkspace: React.FC<CodingWorkspaceProps> = ({
  isOpen,
  onClose,
  projects,
  activeProject,
  onUpdateActiveProject,
  onSaveProjectToHistory,
  onSelectProject,
  onDeleteProject,
  onOpenWebToApp,
}) => {
  const [tab, setTab] = useState<IdeTab>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [fullscreen, setFullscreen] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [liveSrcDoc, setLiveSrcDoc] = useState('');

  const [activeFilePath, setActiveFilePath] = useState(
    activeProject.files[0]?.path || 'index.html'
  );
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  // Undo / Redo per session
  const [undoStack, setUndoStack] = useState<Record<string, string[]>>({});
  const [redoStack, setRedoStack] = useState<Record<string, string[]>>({});

  // Find & Replace
  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');

  // Files & AI generator
  const [newFileName, setNewFileName] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusErr, setStatusErr] = useState('');
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  // Ensure activeFilePath exists
  useEffect(() => {
    if (!activeProject.files.some((f) => f.path === activeFilePath)) {
      setActiveFilePath(activeProject.files[0]?.path || 'index.html');
    }
  }, [activeProject.files, activeFilePath]);

  const activeFile: ProjectFile | undefined = useMemo(
    () => activeProject.files.find((f) => f.path === activeFilePath) || activeProject.files[0],
    [activeProject.files, activeFilePath]
  );

  // Debounced live srcDoc build
  useEffect(() => {
    if (!isOpen) return;
    if (!autoUpdate && liveSrcDoc) return;
    const t = setTimeout(() => {
      setLiveSrcDoc(buildSandboxSrcDoc(activeProject.files));
    }, 280);
    return () => clearTimeout(t);
  }, [activeProject.files, autoUpdate, isOpen]);

  // Listen to sandbox console messages via postMessage
  useEffect(() => {
    if (!isOpen) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.source === 'neuks-preview-console') {
        const entry: ConsoleEntry = {
          id: newId('log'),
          level: e.data.level || 'log',
          message: String(e.data.message || ''),
          ts: e.data.ts || Date.now(),
        };
        setConsoleLogs((prev) => [...prev.slice(-149), entry]);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isOpen]);

  const errorCount = useMemo(
    () => consoleLogs.filter((l) => l.level === 'error').length,
    [consoleLogs]
  );

  const flashStatus = useCallback((msg: string, isError = false) => {
    if (isError) {
      setStatusErr(msg);
      setStatusMsg('');
    } else {
      setStatusMsg(msg);
      setStatusErr('');
    }
    setTimeout(() => {
      setStatusMsg((p) => (p === msg ? '' : p));
      setStatusErr((p) => (p === msg ? '' : p));
    }, 3000);
  }, []);

  if (!isOpen) return null;

  const updateFileContent = (path: string, newContent: string, pushUndo = true) => {
    const oldContent = activeProject.files.find((f) => f.path === path)?.content ?? '';
    if (pushUndo && oldContent !== newContent) {
      setUndoStack((prev) => ({
        ...prev,
        [path]: [...(prev[path] || []).slice(-29), oldContent],
      }));
      setRedoStack((prev) => ({ ...prev, [path]: [] }));
    }
    const nextFiles = activeProject.files.map((f) =>
      f.path === path ? { ...f, content: newContent } : f
    );
    onUpdateActiveProject({
      ...activeProject,
      files: nextFiles,
      updatedAt: Date.now(),
    });
  };

  const handleUndo = () => {
    if (!activeFile) return;
    const stack = undoStack[activeFile.path] || [];
    if (stack.length === 0) return;
    const prevVal = stack[stack.length - 1];
    setUndoStack((p) => ({ ...p, [activeFile.path]: stack.slice(0, -1) }));
    setRedoStack((p) => ({
      ...p,
      [activeFile.path]: [...(p[activeFile.path] || []), activeFile.content],
    }));
    updateFileContent(activeFile.path, prevVal, false);
  };

  const handleRedo = () => {
    if (!activeFile) return;
    const stack = redoStack[activeFile.path] || [];
    if (stack.length === 0) return;
    const nextVal = stack[stack.length - 1];
    setRedoStack((p) => ({ ...p, [activeFile.path]: stack.slice(0, -1) }));
    setUndoStack((p) => ({
      ...p,
      [activeFile.path]: [...(p[activeFile.path] || []), activeFile.content],
    }));
    updateFileContent(activeFile.path, nextVal, false);
  };

  const handleReplaceAll = () => {
    if (!activeFile || !findQuery) return;
    const updated = activeFile.content.split(findQuery).join(replaceQuery);
    if (updated === activeFile.content) {
      flashStatus('Teks tidak ditemukan.', true);
      return;
    }
    updateFileContent(activeFile.path, updated);
    flashStatus(`Semua "${findQuery}" diganti.`);
  };

  const handleCreateFile = () => {
    const clean = newFileName.trim().replace(/^\/+/, '');
    if (!clean) return;
    if (activeProject.files.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
      flashStatus('File dengan nama tersebut sudah ada.', true);
      return;
    }
    const created: ProjectFile = {
      path: clean,
      language: detectLanguageFromPath(clean),
      content: '',
    };
    onUpdateActiveProject({
      ...activeProject,
      files: [...activeProject.files, created],
      updatedAt: Date.now(),
    });
    setActiveFilePath(clean);
    setNewFileName('');
    setTab('code');
  };

  const handleDeleteFile = (path: string) => {
    if (activeProject.files.length <= 1) {
      flashStatus('Minimal harus ada 1 file dalam proyek.', true);
      return;
    }
    const next = activeProject.files.filter((f) => f.path !== path);
    onUpdateActiveProject({ ...activeProject, files: next, updatedAt: Date.now() });
    if (activeFilePath === path) setActiveFilePath(next[0].path);
  };

  const handleImportZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const files = await importProjectZip(file);
      if (files.length === 0) {
        flashStatus('Tidak ada file kode yang didukung dalam ZIP.', true);
        return;
      }
      const imported: CodingProject = {
        id: newId('proj'),
        name: file.name.replace(/\.zip$/i, ''),
        description: `Diimpor dari ${file.name} (${files.length} file)`,
        files,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onSaveProjectToHistory(imported);
      onUpdateActiveProject(imported);
      setActiveFilePath(files[0].path);
      flashStatus(`Berhasil mengimpor ${files.length} file.`);
    } catch {
      flashStatus('Gagal membaca arsip ZIP.', true);
    }
  };

  const handleAiGenerateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || aiGenerating) return;
    setAiGenerating(true);
    setStatusErr('');
    setStatusMsg('');

    try {
      const candidates = getApiCandidates('/api/project/generate');
      let data: any = null;
      let lastErr: Error | null = null;

      for (const url of candidates) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: aiPrompt.trim(),
              existingFiles: activeProject.files,
            }),
          });
          const raw = await res.text();
          if (isHtmlResponse(raw, res.headers.get('content-type'))) {
            throw new Error('Server mengembalikan HTML.');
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

      if (lastErr || !data?.files?.length) {
        throw lastErr || new Error('Gagal menghasilkan file proyek.');
      }

      const generated: CodingProject = {
        id: newId('proj'),
        name: data.name || aiPrompt.trim().slice(0, 36),
        description: data.description || 'Dibuat oleh Neuks AI Coding Engine',
        files: data.files,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      onSaveProjectToHistory(generated);
      onUpdateActiveProject(generated);
      setActiveFilePath(generated.files[0].path);
      setLiveSrcDoc(buildSandboxSrcDoc(generated.files));
      setConsoleLogs([]);
      setRefreshKey((k) => k + 1);
      setAiPrompt('');
      setTab('preview');
      flashStatus(`Proyek "${generated.name}" siap dijalankan!`);
    } catch (err: any) {
      flashStatus(err?.message || 'Gagal menghasilkan proyek.', true);
    } finally {
      setAiGenerating(false);
    }
  };

  const handleManualRefresh = () => {
    setConsoleLogs([]);
    setLiveSrcDoc(buildSandboxSrcDoc(activeProject.files));
    setRefreshKey((k) => k + 1);
  };

  const lineCount = (activeFile?.content || '').split('\n').length;
  const iframeWidthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
      ? 'w-[768px] max-w-full'
      : 'w-full';

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center ${
        fullscreen ? 'p-0' : 'p-0 sm:p-3'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Neuks AI Coding Workspace"
    >
      <input
        ref={zipInputRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={handleImportZip}
      />

      <div
        className={`w-full h-full bg-surface border border-text-secondary/15 flex flex-col overflow-hidden shadow-2xl ${
          fullscreen ? 'rounded-none' : 'sm:rounded-2xl sm:h-[94dvh] sm:max-w-[1440px]'
        }`}
      >
        {/* Top Bar */}
        <div className="h-13 px-3 sm:px-4 border-b border-text-secondary/12 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
              <FileCode2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-bold text-text-main truncate">
                {activeProject.name}
              </h2>
              <p className="text-[10px] text-text-secondary truncate">
                Coding Workspace • {activeProject.files.length} file
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onOpenWebToApp(activeProject)}
              className="hidden sm:flex h-8 px-3 rounded-full bg-panel hover:bg-card text-text-main text-[11px] font-semibold items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-violet-400" />
              Web-to-App
            </button>
            <button
              type="button"
              onClick={() => void exportProjectZip(activeProject.name, activeProject.files)}
              className="h-8 px-2.5 sm:px-3 rounded-full bg-accent text-bg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Download Project ZIP"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              className="hidden sm:flex w-8 h-8 rounded-full hover:bg-panel text-text-secondary hover:text-text-main items-center justify-center cursor-pointer"
              title={fullscreen ? 'Keluar fullscreen' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-panel text-text-main flex items-center justify-center cursor-pointer"
              aria-label="Tutup Coding Workspace"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace Tab Bar */}
        <div className="px-3 py-2 border-b border-text-secondary/10 flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 bg-panel p-1 rounded-full shrink-0">
            {(
              [
                { key: 'preview', label: 'Preview', icon: <Play className="w-3.5 h-3.5" /> },
                { key: 'code', label: 'Code', icon: <Code2 className="w-3.5 h-3.5" /> },
                {
                  key: 'console',
                  label: errorCount > 0 ? `Console (${errorCount})` : 'Console',
                  icon: <Terminal className="w-3.5 h-3.5" />,
                },
                { key: 'files', label: 'Files', icon: <FolderOpen className="w-3.5 h-3.5" /> },
              ] as Array<{ key: IdeTab; label: string; icon: React.ReactNode }>
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  tab === t.key
                    ? 'bg-surface text-text-main shadow-sm'
                    : 'text-text-secondary hover:text-text-main'
                } ${t.key === 'console' && errorCount > 0 ? 'text-rose-400' : ''}`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {tab === 'preview' && (
            <div className="flex items-center gap-1 shrink-0">
              <div className="hidden sm:flex items-center bg-panel p-0.5 rounded-full">
                {(
                  [
                    { key: 'desktop', icon: <Monitor className="w-3.5 h-3.5" />, label: 'Desktop' },
                    { key: 'tablet', icon: <Tablet className="w-3.5 h-3.5" />, label: 'Tablet' },
                    { key: 'mobile', icon: <Smartphone className="w-3.5 h-3.5" />, label: 'Mobile' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => setViewport(v.key)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                      viewport === v.key ? 'bg-surface text-text-main' : 'text-text-secondary'
                    }`}
                    title={v.label}
                  >
                    {v.icon}
                  </button>
                ))}
              </div>
              <label className="hidden md:flex items-center gap-1.5 text-[11px] text-text-secondary px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoUpdate}
                  onChange={(e) => setAutoUpdate(e.target.checked)}
                  className="accent-blue-500"
                />
                Live
              </label>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="h-8 px-2.5 rounded-full bg-panel hover:bg-card text-text-main text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                title="Refresh preview"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          )}

          {tab === 'code' && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                className="w-8 h-8 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                title="Undo"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                className="w-8 h-8 rounded-full hover:bg-panel text-text-secondary hover:text-text-main flex items-center justify-center cursor-pointer"
                title="Redo"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowFind((s) => !s)}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                  showFind ? 'bg-accent text-bg' : 'hover:bg-panel text-text-secondary hover:text-text-main'
                }`}
                title="Find & Replace"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!activeFile) return;
                  await navigator.clipboard.writeText(activeFile.content);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                className="h-8 px-2.5 rounded-full bg-panel hover:bg-card text-text-main text-[11px] flex items-center gap-1 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Copy</span>
              </button>
              <button
                type="button"
                onClick={() => activeFile && downloadSingleFile(activeFile.path, activeFile.content)}
                className="h-8 px-2.5 rounded-full bg-panel hover:bg-card text-text-main text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">File</span>
              </button>
            </div>
          )}
        </div>

        {/* Status Toast Strip */}
        {(statusMsg || statusErr) && (
          <div
            className={`px-4 py-1.5 text-[11px] font-medium flex items-center gap-2 shrink-0 ${
              statusErr
                ? 'bg-rose-500/15 text-rose-300 border-b border-rose-500/25'
                : 'bg-emerald-500/15 text-emerald-300 border-b border-emerald-500/25'
            }`}
          >
            {statusErr ? <AlertCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            <span>{statusErr || statusMsg}</span>
          </div>
        )}

        {/* Body (Keep Preview mounted via CSS hidden so state is preserved when switching tabs!) */}
        <div className="flex-1 min-h-0 relative overflow-hidden bg-bg">
          {/* PREVIEW TAB */}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center p-2 sm:p-4 bg-[#111115] ${
              tab === 'preview' ? 'flex' : 'hidden'
            }`}
          >
            <div
              className={`h-full bg-white rounded-xl overflow-hidden shadow-2xl border border-white/10 transition-all duration-200 ${iframeWidthClass}`}
            >
              <iframe
                key={refreshKey}
                title="Neuks AI Live Preview Sandbox"
                sandbox="allow-scripts allow-forms allow-modals"
                srcDoc={liveSrcDoc}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>

          {/* CODE TAB */}
          {tab === 'code' && (
            <div className="absolute inset-0 flex flex-col bg-[#0c0c0f]">
              {/* File pills */}
              <div className="flex items-center gap-1 px-3 py-1.5 border-b border-white/10 overflow-x-auto no-scrollbar shrink-0 bg-[#121216]">
                {activeProject.files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setActiveFilePath(f.path)}
                    className={`h-7 px-3 rounded-lg text-[11px] font-mono whitespace-nowrap cursor-pointer transition-colors ${
                      activeFile?.path === f.path
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-400/35'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {f.path}
                  </button>
                ))}
              </div>

              {showFind && (
                <div className="px-3 py-2 bg-[#16161c] border-b border-white/10 flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder="Cari teks..."
                    className="h-8 px-2.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white outline-none font-mono"
                  />
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder="Ganti dengan..."
                    className="h-8 px-2.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleReplaceAll}
                    className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ganti Semua
                  </button>
                </div>
              )}

              {/* Editor with Line Numbers */}
              <div className="flex-1 min-h-0 flex overflow-auto scrollbar-thin font-mono text-[12.5px] leading-6">
                <div
                  className="select-none text-right pr-3 pl-3 py-3 text-zinc-600 bg-[#0f0f13] border-r border-white/5 shrink-0"
                  aria-hidden="true"
                >
                  {Array.from({ length: lineCount }).map((_, idx) => (
                    <div key={idx}>{idx + 1}</div>
                  ))}
                </div>
                <textarea
                  ref={editorRef}
                  value={activeFile?.content || ''}
                  onChange={(e) => activeFile && updateFileContent(activeFile.path, e.target.value)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  className="flex-1 min-w-[300px] min-h-full p-3 bg-transparent text-zinc-100 outline-none resize-none whitespace-pre font-mono leading-6"
                />
              </div>
            </div>
          )}

          {/* CONSOLE TAB */}
          {tab === 'console' && (
            <div className="absolute inset-0 flex flex-col bg-[#09090b] text-xs font-mono">
              <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between shrink-0">
                <span className="text-zinc-400">Sandbox Console Output ({consoleLogs.length})</span>
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Bersihkan
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5 scrollbar-thin">
                {consoleLogs.length === 0 ? (
                  <p className="text-zinc-500 text-center py-10 font-sans text-xs">
                    Belum ada log atau error dari preview.
                  </p>
                ) : (
                  consoleLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`px-3 py-2 rounded-lg border whitespace-pre-wrap break-words ${
                        log.level === 'error'
                          ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                          : log.level === 'warn'
                          ? 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                          : 'bg-zinc-900/70 border-white/5 text-zinc-200'
                      }`}
                    >
                      <span className="text-[10px] text-zinc-500 mr-2">
                        {new Date(log.ts).toLocaleTimeString('id-ID')} [{log.level.toUpperCase()}]
                      </span>
                      {log.message}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* FILES & AI PROJECT GENERATOR TAB */}
          {tab === 'files' && (
            <div className="absolute inset-0 overflow-y-auto p-4 sm:p-5 space-y-5 scrollbar-thin bg-surface">
              {/* AI Generator */}
              <form
                onSubmit={handleAiGenerateProject}
                className="p-4 rounded-2xl bg-panel border border-text-secondary/15 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-text-main">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  Generate / Modifikasi Proyek dengan Neuks AI
                </div>
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  rows={2}
                  placeholder="Contoh: Buatkan website toko online sepatu modern lengkap dengan keranjang belanja..."
                  className="w-full p-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main outline-none resize-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={aiGenerating || !aiPrompt.trim()}
                    className="h-9 px-4 rounded-full bg-accent text-bg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    {aiGenerating ? 'Membuat proyek...' : 'Generate Proyek'}
                  </button>
                  <button
                    type="button"
                    onClick={() => zipInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-full bg-surface border border-text-secondary/20 text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportProjectZip(activeProject.name, activeProject.files)}
                    className="h-9 px-3.5 rounded-full bg-surface border border-text-secondary/20 text-text-main text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWebToApp(activeProject)}
                    className="h-9 px-3.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-400/25 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    Web-to-App
                  </button>
                </div>
              </form>

              {/* Current Project Files */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">
                  File dalam Proyek ({activeProject.files.length})
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="Nama file baru (mis: about.html, utils.js)"
                    className="flex-1 h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateFile}
                    disabled={!newFileName.trim()}
                    className="h-9 px-3.5 rounded-full bg-accent text-bg text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </div>

                <div className="space-y-1.5">
                  {activeProject.files.map((f) => (
                    <div
                      key={f.path}
                      className="px-3.5 py-2.5 rounded-xl bg-panel border border-text-secondary/12 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFilePath(f.path);
                          setTab('code');
                        }}
                        className="text-left min-w-0 flex-1 flex items-center gap-2 text-xs font-mono text-text-main cursor-pointer hover:text-blue-400"
                      >
                        <Code2 className="w-3.5 h-3.5 shrink-0 text-text-secondary" />
                        <span className="truncate">{f.path}</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-text-secondary mr-1">
                          {f.content.length} B
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteFile(f.path)}
                          className="w-7 h-7 rounded-full hover:bg-card text-rose-400 flex items-center justify-center cursor-pointer"
                          title="Hapus file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Project History */}
              <div className="space-y-2.5 pt-2 border-t border-text-secondary/10">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Riwayat Proyek ({projects.length})
                </h3>
                {projects.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    Proyek yang dibuat atau diimpor akan muncul di sini.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {projects.map((p) => (
                      <div
                        key={p.id}
                        className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          p.id === activeProject.id
                            ? 'bg-card border-text-main/30'
                            : 'bg-panel border-text-secondary/12'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(p.id);
                            setTab('preview');
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-text-main truncate">{p.name}</div>
                          <div className="text-[10px] text-text-secondary">
                            {p.files.length} file • {new Date(p.updatedAt).toLocaleDateString('id-ID')}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p.id)}
                          className="w-7 h-7 rounded-full hover:bg-surface text-rose-400 flex items-center justify-center cursor-pointer"
                          title="Hapus proyek"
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
        </div>
      </div>
    </div>
  );
};
