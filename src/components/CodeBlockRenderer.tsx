import React, { useMemo, useState } from 'react';
import { createLowlight, all } from 'lowlight';
import { Check, Copy, Download, Maximize2, Minimize2, FileCode2 } from 'lucide-react';

const lowlight = createLowlight(all);

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  kt: 'kotlin',
  kts: 'kotlin',
  html: 'xml',
  htm: 'xml',
  vue: 'xml',
  svelte: 'xml',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  cs: 'csharp',
  'c++': 'cpp',
  cc: 'cpp',
  rs: 'rust',
  rb: 'ruby',
  golang: 'go',
  postgres: 'sql',
  postgresql: 'sql',
  mysql: 'sql',
  sqlite: 'sql',
};

const DISPLAY_NAMES: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'React JSX',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'React TSX',
  py: 'Python',
  python: 'Python',
  html: 'HTML',
  css: 'CSS',
  java: 'Java',
  kt: 'Kotlin',
  kotlin: 'Kotlin',
  c: 'C',
  cpp: 'C++',
  'c++': 'C++',
  php: 'PHP',
  sql: 'SQL',
  dart: 'Dart / Flutter',
  go: 'Go',
  json: 'JSON',
  bash: 'Bash / Shell',
  sh: 'Shell',
  yaml: 'YAML',
  yml: 'YAML',
  xml: 'XML',
  markdown: 'Markdown',
  md: 'Markdown',
  csharp: 'C#',
  cs: 'C#',
  rust: 'Rust',
};

export function getExtensionByLanguage(lang: string): string {
  switch (lang?.toLowerCase()) {
    case 'javascript':
    case 'js':
    case 'jsx':
      return 'js';
    case 'typescript':
    case 'ts':
    case 'tsx':
      return 'tsx';
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'json':
      return 'json';
    case 'python':
    case 'py':
      return 'py';
    case 'java':
      return 'java';
    case 'kotlin':
    case 'kt':
      return 'kt';
    case 'go':
    case 'golang':
      return 'go';
    case 'cpp':
    case 'c++':
      return 'cpp';
    case 'c':
      return 'c';
    case 'csharp':
    case 'cs':
      return 'cs';
    case 'php':
      return 'php';
    case 'sql':
      return 'sql';
    case 'dart':
      return 'dart';
    case 'bash':
    case 'sh':
      return 'sh';
    case 'yaml':
    case 'yml':
      return 'yaml';
    case 'markdown':
    case 'md':
      return 'md';
    default:
      return 'txt';
  }
}

export async function copyExactText(rawText: string): Promise<boolean> {
  // Always copy verbatim text from line 1 to final line without trimming or altering whitespace
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(rawText);
      return true;
    }
  } catch {
    // Fallback below if Clipboard API is blocked inside iframe/sandbox
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = rawText;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, rawText.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
};

function renderHastNodes(nodes: HastNode[] = [], keyPrefix = 'n'): React.ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === 'text') {
      return <React.Fragment key={key}>{node.value}</React.Fragment>;
    }
    if (node.type === 'element' && node.tagName) {
      const className = Array.isArray(node.properties?.className)
        ? node.properties.className.join(' ')
        : undefined;
      return (
        <span key={key} className={className}>
          {renderHastNodes(node.children || [], key)}
        </span>
      );
    }
    return null;
  });
}

interface CodeBlockRendererProps {
  lang: string;
  codeContent: string;
}

const COLLAPSE_THRESHOLD_LINES = 28;

export default function CodeBlockRenderer({ lang, codeContent }: CodeBlockRendererProps) {
  const [copiedMode, setCopiedMode] = useState<'code' | 'all' | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);

  const lines = useMemo(() => codeContent.split('\n'), [codeContent]);
  const lineCount = lines.length;
  const isLongCode = lineCount > COLLAPSE_THRESHOLD_LINES;

  const normalizedLang = (lang || '').trim().toLowerCase();
  const displayLang =
    DISPLAY_NAMES[normalizedLang] || (normalizedLang ? normalizedLang.toUpperCase() : 'Code');

  const highlightedTree = useMemo(() => {
    const mapped = LANGUAGE_ALIASES[normalizedLang] || normalizedLang;
    try {
      if (mapped && lowlight.registered(mapped)) {
        return lowlight.highlight(mapped, codeContent);
      }
      if (codeContent.trim() && codeContent.length <= 25_000) {
        return lowlight.highlightAuto(codeContent);
      }
    } catch {
      // Fall back to plain text rendering
    }
    return null;
  }, [normalizedLang, codeContent]);

  const handleCopy = async (mode: 'code' | 'all') => {
    const ok = await copyExactText(codeContent);
    if (ok) {
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 2000);
    }
  };

  const handleDownload = () => {
    const ext = getExtensionByLanguage(normalizedLang);
    const blob = new Blob([codeContent], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `nexus_code_${Date.now()}.${ext}`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3.5 border border-zinc-800 rounded-2xl overflow-hidden bg-[#0d1117] w-full max-w-full min-w-0 text-left shadow-md">
      {/* Header Toolbar */}
      <div className="bg-zinc-900/95 px-3 sm:px-4 py-2.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono select-none min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 size={13} className="text-sky-400 shrink-0" />
          <span className="font-bold text-zinc-100 tracking-wide truncate">{displayLang}</span>
          <span className="text-zinc-500 shrink-0">· {lineCount} baris</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleCopy('code')}
            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white transition-colors text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
            title="Salin kode lengkap"
          >
            {copiedMode === 'code' ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <Check size={11} /> TERSALIN
              </span>
            ) : (
              <>
                <Copy size={11} />
                <span>SALIN KODE</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy('all')}
            className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 transition-colors text-[10.5px] font-bold cursor-pointer flex items-center gap-1"
            title="Salin seluruh kode dari baris pertama hingga terakhir"
          >
            {copiedMode === 'all' ? (
              <span className="text-emerald-700 flex items-center gap-1">
                <Check size={11} /> SEMUA TERSALIN
              </span>
            ) : (
              <>
                <Copy size={11} />
                <span>SALIN SEMUA</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white transition-colors text-[10.5px] font-semibold cursor-pointer flex items-center gap-1"
            title="Unduh file kode"
          >
            <Download size={11} />
            <span className="hidden sm:inline">UNDUH FILE</span>
          </button>

          {isLongCode && (
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-colors cursor-pointer"
              title={isExpanded ? 'Ringkas tampilan' : 'Tampilkan penuh'}
            >
              {isExpanded ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>
          )}
        </div>
      </div>

      {/* Code Viewport with Line Numbers & Horizontal Scroll */}
      <div
        className={`relative overflow-x-auto overflow-y-auto scrollbar-thin bg-[#0d1117] nexus-code-block ${
          !isExpanded ? 'max-h-[420px]' : ''
        }`}
      >
        <div className="flex min-w-full w-max font-mono text-[12px] leading-[1.6]">
          {/* Line Numbers Gutter */}
          <div
            aria-hidden="true"
            className="select-none py-3.5 pl-3 pr-3 text-right text-zinc-600 bg-[#0b0e14] border-r border-zinc-800/70 shrink-0 sticky left-0 z-10"
          >
            {lines.map((_, idx) => (
              <div key={idx} className="leading-[1.6]">
                {idx + 1}
              </div>
            ))}
          </div>

          {/* Highlighted Code Content (exact whitespace preserved) */}
          <pre className="py-3.5 px-4 m-0 bg-transparent text-zinc-100 whitespace-pre flex-1 select-text">
            <code>
              {highlightedTree ? renderHastNodes(highlightedTree.children as HastNode[]) : codeContent}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
}
