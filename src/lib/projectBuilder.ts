import JSZip from 'jszip';

export interface ProjectFile {
  path: string;
  language: string;
  content: string;
}

export interface CodingProject {
  id: string;
  name: string;
  description: string;
  files: ProjectFile[];
  updatedAt: number;
  createdAt: number;
}

export interface PwaConfig {
  appName: string;
  shortName: string;
  description: string;
  startUrl: string;
  themeColor: string;
  backgroundColor: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui';
  orientation: 'portrait' | 'landscape' | 'any';
  iconText: string;
  iconBg: string;
  iconDataUrl?: string;
}

export interface AndroidBuildConfig extends PwaConfig {
  packageId: string;
  versionName: string;
  versionCode: number;
  builderType: 'webview' | 'twa';
  permissions: string[];
}

export interface PwaAuditCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export function detectLanguageFromPath(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'js':
    case 'mjs':
    case 'jsx':
      return 'javascript';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    case 'py':
      return 'python';
    case 'kt':
    case 'kts':
      return 'kotlin';
    case 'java':
      return 'java';
    case 'xml':
      return 'xml';
    case 'svg':
      return 'xml';
    default:
      return 'text';
  }
}

export const DEFAULT_STARTER_FILES: ProjectFile[] = [
  {
    path: 'index.html',
    language: 'html',
    content: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Proyek Neuks AI</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <span class="tag">Neuks AI by Sanzz</span>
    <h1>Halo dari Live Preview!</h1>
    <p>Ubah kode di tab <strong>Code</strong> atau minta Neuks AI membuat website lengkap.</p>
    <button id="counterBtn" type="button">Klik saya: 0</button>
  </main>
  <script src="script.js"></script>
</body>
</html>`,
  },
  {
    path: 'style.css',
    language: 'css',
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  font-family: system-ui, -apple-system, sans-serif;
  background: radial-gradient(circle at top, #172554, #09090b 65%);
  color: #f4f4f5;
}

.card {
  width: 100%;
  max-width: 420px;
  padding: 32px;
  border-radius: 24px;
  background: rgba(24, 24, 27, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.12);
  text-align: center;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}

.tag {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #60a5fa;
  margin-bottom: 12px;
}

h1 {
  font-size: 1.5rem;
  margin-bottom: 10px;
}

p {
  font-size: 0.92rem;
  line-height: 1.6;
  color: #a1a1aa;
  margin-bottom: 24px;
}

button {
  padding: 12px 24px;
  border: none;
  border-radius: 999px;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  color: white;
  font-weight: 700;
  font-size: 0.9rem;
  cursor: pointer;
  transition: transform 0.15s ease, opacity 0.15s ease;
}

button:active {
  transform: scale(0.96);
}`,
  },
  {
    path: 'script.js',
    language: 'javascript',
    content: `let count = 0;
const btn = document.getElementById('counterBtn');

if (btn) {
  btn.addEventListener('click', () => {
    count += 1;
    btn.textContent = \`Klik saya: \${count}\`;
    console.log('Tombol diklik ke-' + count);
  });
}

console.log('Neuks AI Live Preview siap digunakan!');`,
  },
];

// Extract runnable web files from an AI Markdown response
export function extractProjectFromMarkdown(markdown: string, fallbackName = 'Preview dari Chat'): ProjectFile[] | null {
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const blocks: Array<{ lang: string; code: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = (match[1] || '').toLowerCase();
    const code = (match[2] || '').trim();
    if (code) blocks.push({ lang, code });
  }

  if (blocks.length === 0) return null;

  const htmlBlock = blocks.find((b) => b.lang === 'html' || b.lang === 'htm' || /<!doctype html>|<html|<body|<div/i.test(b.code));
  const cssBlocks = blocks.filter((b) => b.lang === 'css');
  const jsBlocks = blocks.filter((b) => ['js', 'javascript', 'mjs'].includes(b.lang));
  const jsonBlocks = blocks.filter((b) => b.lang === 'json');

  if (!htmlBlock && cssBlocks.length === 0 && jsBlocks.length === 0) return null;

  const files: ProjectFile[] = [];
  if (htmlBlock) {
    files.push({ path: 'index.html', language: 'html', content: htmlBlock.code });
  } else {
    files.push({
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${fallbackName}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div id="app"></div>
  <script src="script.js"></script>
</body>
</html>`,
    });
  }

  if (cssBlocks.length > 0) {
    files.push({
      path: 'style.css',
      language: 'css',
      content: cssBlocks.map((b) => b.code).join('\n\n'),
    });
  }

  if (jsBlocks.length > 0) {
    files.push({
      path: 'script.js',
      language: 'javascript',
      content: jsBlocks.map((b) => b.code).join('\n\n'),
    });
  }

  if (jsonBlocks.length > 0) {
    files.push({
      path: 'data.json',
      language: 'json',
      content: jsonBlocks[0].code,
    });
  }

  return files;
}

// Build isolated srcDoc HTML with inline CSS/JS and console/error postMessage bridge
export function buildSandboxSrcDoc(files: ProjectFile[]): string {
  const htmlFile =
    files.find((f) => f.path.toLowerCase() === 'index.html') ||
    files.find((f) => f.language === 'html' || f.path.toLowerCase().endsWith('.html'));

  const cssFiles = files.filter((f) => f.language === 'css' || f.path.toLowerCase().endsWith('.css'));
  const jsFiles = files.filter((f) => f.language === 'javascript' || /\.(js|mjs)$/i.test(f.path));

  const consoleBridge = `<script>
(function(){
  function safeSerialize(arg){
    try {
      if (typeof arg === 'string') return arg;
      if (arg instanceof Error) return arg.stack || arg.message || String(arg);
      return JSON.stringify(arg, null, 2);
    } catch (e) {
      return String(arg);
    }
  }
  ['log','warn','error','info'].forEach(function(level){
    var orig = console[level];
    console[level] = function(){
      var args = Array.prototype.slice.call(arguments).map(safeSerialize).join(' ');
      try {
        window.parent.postMessage({ source: 'neuks-preview-console', level: level, message: args, ts: Date.now() }, '*');
      } catch (e) {}
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function(e){
    try {
      window.parent.postMessage({
        source: 'neuks-preview-console',
        level: 'error',
        message: (e.message || 'Runtime Error') + (e.lineno ? ' (baris ' + e.lineno + ')' : ''),
        ts: Date.now()
      }, '*');
    } catch (err) {}
  });
  window.addEventListener('unhandledrejection', function(e){
    try {
      window.parent.postMessage({
        source: 'neuks-preview-console',
        level: 'error',
        message: 'Unhandled Promise Rejection: ' + safeSerialize(e.reason),
        ts: Date.now()
      }, '*');
    } catch (err) {}
  });
})();
</script>`;

  let doc = htmlFile
    ? htmlFile.content
    : `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head><body><p style="font-family:sans-serif;padding:24px;">Tambahkan file <strong>index.html</strong> untuk melihat preview.</p></body></html>`;

  // Inject console bridge at start of head (or top of document)
  if (/<head[^>]*>/i.test(doc)) {
    doc = doc.replace(/<head[^>]*>/i, (m) => `${m}\n${consoleBridge}`);
  } else {
    doc = `${consoleBridge}\n${doc}`;
  }

  // Replace local stylesheet links with inline <style>
  let injectedCss = '';
  for (const css of cssFiles) {
    const fileName = css.path.split('/').pop() || css.path;
    const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const linkRegex = new RegExp(`<link[^>]+href=["'](?:\\.\\/|\\/)?(?:[^"']*\\/)?${escaped}["'][^>]*>`, 'i');
    if (linkRegex.test(doc)) {
      doc = doc.replace(linkRegex, `<style data-file="${css.path}">\n${css.content}\n</style>`);
    } else {
      injectedCss += `<style data-file="${css.path}">\n${css.content}\n</style>\n`;
    }
  }
  if (injectedCss) {
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${injectedCss}</head>`);
    } else {
      doc = `${injectedCss}${doc}`;
    }
  }

  // Replace local script tags with inline <script>
  let injectedJs = '';
  for (const js of jsFiles) {
    const fileName = js.path.split('/').pop() || js.path;
    const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const scriptRegex = new RegExp(`<script[^>]+src=["'](?:\\.\\/|\\/)?(?:[^"']*\\/)?${escaped}["'][^>]*>\\s*</script>`, 'i');
    const safeCode = js.content.replace(/<\/script>/gi, '<\\/script>');
    if (scriptRegex.test(doc)) {
      doc = doc.replace(scriptRegex, `<script data-file="${js.path}">\n${safeCode}\n</script>`);
    } else {
      injectedJs += `<script data-file="${js.path}">\n${safeCode}\n</script>\n`;
    }
  }
  if (injectedJs) {
    if (/<\/body>/i.test(doc)) {
      doc = doc.replace(/<\/body>/i, `${injectedJs}</body>`);
    } else {
      doc = `${doc}\n${injectedJs}`;
    }
  }

  return doc;
}

// Download a single file
export function downloadSingleFile(fileName: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  triggerBlobDownload(blob, fileName.split('/').pop() || fileName);
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

// Export project files as a real ZIP
export async function exportProjectZip(projectName: string, files: ProjectFile[]) {
  const zip = new JSZip();
  const folder = slugify(projectName || 'neuks-project');
  for (const file of files) {
    zip.file(file.path.replace(/^\/+/, ''), file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${folder}.zip`);
}

// Import real ZIP file into project files array
export async function importProjectZip(file: File): Promise<ProjectFile[]> {
  const zip = await JSZip.loadAsync(file);
  const results: ProjectFile[] = [];
  const entries = Object.keys(zip.files);

  for (const name of entries) {
    const entry = zip.files[name];
    if (entry.dir) continue;
    if (name.includes('__MACOSX') || name.startsWith('.') || name.includes('/.')) continue;
    if (!/\.(html?|css|m?js|jsx|tsx?|json|md|txt|svg|xml|kt|java|gradle|kts|py|php|sql)$/i.test(name)) {
      continue;
    }
    try {
      const content = await entry.async('string');
      if (content.length > 500_000) continue;
      // Strip single root wrapper folder if present
      results.push({
        path: name.replace(/^\/+/, ''),
        language: detectLanguageFromPath(name),
        content,
      });
    } catch {
      // skip unreadable entries
    }
  }

  return results;
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'neuks-app'
  );
}

// Generate real PNG icon via HTML5 Canvas
export async function generateIconPngBlob(
  size: number,
  config: Pick<PwaConfig, 'iconText' | 'iconBg' | 'iconDataUrl'>,
  maskable = false
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  // Background
  ctx.fillStyle = config.iconBg || '#0f172a';
  ctx.fillRect(0, 0, size, size);

  if (config.iconDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const pad = maskable ? size * 0.14 : 0;
        ctx.drawImage(img, pad, pad, size - pad * 2, size - pad * 2);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = config.iconDataUrl!;
    });
  } else {
    // Crisp gradient circle + centered monogram
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#3b82f6');
    grad.addColorStop(1, '#8b5cf6');
    ctx.fillStyle = grad;
    const pad = maskable ? size * 0.16 : size * 0.08;
    const r = size * 0.22;
    const x = pad;
    const y = pad;
    const w = size - pad * 2;
    const h = size - pad * 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(size * (maskable ? 0.34 : 0.42))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = (config.iconText || 'N').trim().slice(0, 2).toUpperCase();
    ctx.fillText(label, size / 2, size / 2 + size * 0.02);
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat PNG ikon.'));
    }, 'image/png');
  });
}

// Generate spec-compliant Web App Manifest JSON
export function generatePwaManifest(config: PwaConfig): string {
  const shortName = (config.shortName || config.appName || 'NeuksApp').trim().slice(0, 12);
  const manifest = {
    id: '/',
    name: config.appName || 'Neuks Web App',
    short_name: shortName,
    description: config.description || 'Aplikasi web progresif yang dibuat dengan Neuks AI by Sanzz.',
    start_url: '/',
    scope: '/',
    display: config.display || 'standalone',
    orientation: config.orientation || 'portrait',
    theme_color: config.themeColor || '#0f172a',
    background_color: config.backgroundColor || '#000000',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
  return JSON.stringify(manifest, null, 2);
}

// Generate safe offline-first service worker
export function generateServiceWorker(cacheKey = 'neuks-pwa-v1'): string {
  return `const CACHE_NAME = '${slugify(cacheKey)}-v1';
const OFFLINE_ASSETS = ['/', '/index.html', '/style.css', '/script.js', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigation
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Cache-first for same-origin static assets
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    })
  );
});`;
}

// Audit PWA eligibility truthfully
export function checkPwaEligibility(config: PwaConfig, projectFiles: ProjectFile[]): PwaAuditCheck[] {
  const hasIndex = projectFiles.some((f) => f.path.toLowerCase() === 'index.html');
  const isHttps = !config.startUrl || config.startUrl.startsWith('https://') || config.startUrl.startsWith('http://localhost');
  const shortOk = (config.shortName || config.appName).trim().length > 0 && (config.shortName || config.appName).trim().length <= 12;

  return [
    {
      id: 'name',
      label: 'Nama & Short Name (≤ 12 karakter)',
      status: shortOk ? 'pass' : 'warn',
      detail: shortOk
        ? `"${(config.shortName || config.appName).trim()}" siap ditampilkan tanpa terpotong.`
        : 'Short name sebaiknya maksimal 12 karakter agar tidak terpotong di layar utama Android.',
    },
    {
      id: 'https',
      label: 'Protokol HTTPS / Domain Aman',
      status: isHttps ? 'pass' : 'fail',
      detail: isHttps
        ? 'Domain menggunakan HTTPS (wajib untuk instalasi PWA Chrome).'
        : 'Chrome mewajibkan HTTPS untuk menampilkan tombol Install App.',
    },
    {
      id: 'index',
      label: 'File index.html Tersedia',
      status: hasIndex ? 'pass' : 'warn',
      detail: hasIndex
        ? 'File index.html ditemukan dan akan diinjeksi link manifest & service worker.'
        : 'Belum ada index.html di proyek aktif — file template akan dibuat saat ekspor.',
    },
    {
      id: 'icons',
      label: 'Ikon 192px, 512px & Maskable Terpisah',
      status: 'pass',
      detail: 'File PNG 180px (iOS), 192px, 512px, dan maskable 512px akan dibuat otomatis saat ekspor.',
    },
    {
      id: 'sw',
      label: 'Service Worker Offline Caching',
      status: 'pass',
      detail: 'sw.js dengan strategi network-first HTML & cache-first aset akan disertakan.',
    },
  ];
}

// Export complete deployable PWA ZIP bundle with real PNG icons
export async function exportPwaBundleZip(config: PwaConfig, projectFiles: ProjectFile[]) {
  const zip = new JSZip();
  const manifestStr = generatePwaManifest(config);
  const swStr = generateServiceWorker(config.shortName || config.appName);

  const [icon180, icon192, icon512, iconMask512] = await Promise.all([
    generateIconPngBlob(180, config, false),
    generateIconPngBlob(192, config, false),
    generateIconPngBlob(512, config, false),
    generateIconPngBlob(512, config, true),
  ]);

  zip.file('manifest.json', manifestStr);
  zip.file('sw.js', swStr);
  zip.file('icons/apple-touch-icon.png', icon180);
  zip.file('icons/icon-192.png', icon192);
  zip.file('icons/icon-512.png', icon512);
  zip.file('icons/icon-maskable-512.png', iconMask512);

  const headInject = `  <meta name="theme-color" content="${config.themeColor}" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />`;
  const swRegister = `<script>
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
</script>`;

  let hasIndex = false;
  for (const file of projectFiles) {
    let content = file.content;
    if (file.path.toLowerCase() === 'index.html') {
      hasIndex = true;
      if (!content.includes('manifest.json')) {
        content = content.replace(/<\/head>/i, `${headInject}\n</head>`);
      }
      if (!content.includes('serviceWorker')) {
        content = content.replace(/<\/body>/i, `${swRegister}\n</body>`);
      }
    }
    zip.file(file.path.replace(/^\/+/, ''), content);
  }

  if (!hasIndex) {
    zip.file(
      'index.html',
      `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${config.appName}</title>
${headInject}
</head>
<body style="margin:0;background:${config.backgroundColor};color:#fff;font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh;">
  <div style="text-align:center;padding:24px;">
    <h1>${config.appName}</h1>
    <p>${config.description}</p>
  </div>
${swRegister}
</body>
</html>`
    );
  }

  zip.file(
    'INSTALL_CHROME_GUIDE.md',
    `# Panduan Instalasi PWA di Google Chrome (${config.appName})

1. Upload seluruh isi ZIP ini ke hosting HTTPS (Cloudflare Pages, Vercel, Netlify, EdgeOne, atau GitHub Pages).
2. Buka alamat HTTPS website Anda melalui **Google Chrome** di Android atau Desktop.
3. Ketuk menu titik tiga (⋮) di pojok kanan atas Chrome.
4. Pilih **"Install App"** atau **"Tambahkan ke Layar Utama"**.
5. Selesai — aplikasi akan terpasang dengan ikon dan splash screen sesuai konfigurasi Anda.

Dibuat dengan Neuks AI by Sanzz (Sandi Prayoga).
`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${slugify(config.appName)}-pwa.zip`);
}

// Export complete Android Studio (Kotlin WebView) OR TWA (Bubblewrap) source project ZIP
export async function exportAndroidProjectZip(config: AndroidBuildConfig, projectFiles: ProjectFile[]) {
  const zip = new JSZip();
  const safePkg = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(config.packageId.trim())
    ? config.packageId.trim().toLowerCase()
    : 'com.sanzz.neuksapp';
  const pkgPath = safePkg.replace(/\./g, '/');
  const targetUrl = config.startUrl.trim() || 'https://example.com';

  const [icon192, icon512, iconMask512] = await Promise.all([
    generateIconPngBlob(192, config, false),
    generateIconPngBlob(512, config, false),
    generateIconPngBlob(512, config, true),
  ]);

  const permissionXml = Array.from(new Set(['android.permission.INTERNET', ...config.permissions]))
    .map((p) => `    <uses-permission android:name="${p}" />`)
    .join('\n');

  const orientationAttr =
    config.orientation === 'portrait'
      ? 'portrait'
      : config.orientation === 'landscape'
      ? 'landscape'
      : 'unspecified';

  if (config.builderType === 'twa') {
    // Bubblewrap / Trusted Web Activity project
    zip.file(
      'twa-manifest.json',
      JSON.stringify(
        {
          packageId: safePkg,
          host: (() => {
            try {
              return new URL(targetUrl).host;
            } catch {
              return 'example.com';
            }
          })(),
          name: config.appName,
          launcherName: (config.shortName || config.appName).slice(0, 12),
          display: config.display,
          themeColor: config.themeColor,
          navigationColor: config.backgroundColor,
          backgroundColor: config.backgroundColor,
          startUrl: '/',
          iconUrl: `${targetUrl.replace(/\/+$/, '')}/icons/icon-512.png`,
          maskableIconUrl: `${targetUrl.replace(/\/+$/, '')}/icons/icon-maskable-512.png`,
          splashScreenFadeOutDuration: 300,
          signingKey: {
            path: './android.keystore',
            alias: 'android',
          },
          appVersionName: config.versionName || '1.0.0',
          appVersionCode: Number(config.versionCode) || 1,
          orientation: config.orientation,
        },
        null,
        2
      )
    );
    zip.file('icons/icon-192.png', icon192);
    zip.file('icons/icon-512.png', icon512);
    zip.file('icons/icon-maskable-512.png', iconMask512);
    zip.file(
      'BUILD_GUIDE.md',
      `# Panduan Build APK via Bubblewrap (Trusted Web Activity)

> Catatan Penting: Browser tidak dapat mengompilasi file APK biner yang ditandatangani secara langsung. Arsip ini berisi konfigurasi lengkap TWA siap build.

## Langkah Build di Komputer / Termux / CI:
1. Pastikan **Node.js 18+**, **JDK 17**, dan **Android SDK** sudah terpasang.
2. Pasang Bubblewrap CLI:
   \`\`\`bash
   npm install -g @bubblewrap/cli
   \`\`\`
3. Pastikan website Anda di \`${targetUrl}\` sudah memasang \`manifest.json\` & \`sw.js\` (bisa diunduh dari tab **PWA Installer**).
4. Inisialisasi & build APK/AAB di folder ini:
   \`\`\`bash
   bubblewrap update
   bubblewrap build
   \`\`\`
5. Hasil file \`app-release-signed.apk\` dan \`app-release-bundle.aab\` akan tersedia di folder proyek.

Dibuat dengan Neuks AI by Sanzz (Sandi Prayoga).
`
    );
  } else {
    // Full Android Studio Kotlin WebView Project
    zip.file('settings.gradle.kts', `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "${config.appName.replace(/"/g, '')}"
include(":app")
`);

    zip.file('build.gradle.kts', `plugins {
    id("com.android.application") version "8.5.0" apply false
    id("org.jetbrains.kotlin.android") version "2.0.0" apply false
}
`);

    zip.file('app/build.gradle.kts', `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${safePkg}"
    compileSdk = 34

    defaultConfig {
        applicationId = "${safePkg}"
        minSdk = 24
        targetSdk = 34
        versionCode = ${Number(config.versionCode) || 1}
        versionName = "${config.versionName || '1.0.0'}"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.1")
}
`);

    zip.file(
      'app/src/main/AndroidManifest.xml',
      `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

${permissionXml}

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher"
        android:supportsRtl="true"
        android:theme="@style/Theme.NeuksWebApp"
        android:usesCleartextTraffic="false">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="${orientationAttr}"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`
    );

    zip.file(
      `app/src/main/java/${pkgPath}/MainActivity.kt`,
      `package ${safePkg}

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            loadWithOverviewMode = true
            useWideViewPort = true
            mediaPlaybackRequiresUserGesture = false
        }

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                return false
            }
        }

        // Ganti ke "file:///android_asset/www/index.html" jika ingin menjalankan mode offline lokal
        webView.loadUrl("${targetUrl}")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }
}
`
    );

    zip.file(
      'app/src/main/res/values/strings.xml',
      `<resources>\n    <string name="app_name">${config.appName.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</string>\n</resources>\n`
    );

    zip.file(
      'app/src/main/res/values/themes.xml',
      `<resources>
    <style name="Theme.NeuksWebApp" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:statusBarColor">${config.themeColor}</item>
        <item name="android:windowBackground">${config.backgroundColor}</item>
    </style>
</resources>
`
    );

    zip.file('app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', icon512);
    zip.file('app/src/main/res/mipmap-xxhdpi/ic_launcher.png', icon192);

    // Bundle web files into assets/www/ as offline option
    for (const file of projectFiles) {
      zip.file(`app/src/main/assets/www/${file.path.replace(/^\/+/, '')}`, file.content);
    }

    zip.file(
      'BUILD_GUIDE.md',
      `# Panduan Build APK di Android Studio (${config.appName})

> Catatan Penting: Browser tidak dapat mengompilasi file APK biner secara langsung. Arsip ini berisi **source project Android Studio Kotlin lengkap** yang siap dikompilasi menjadi APK.

## Cara Build APK:
1. Ekstrak file ZIP ini.
2. Buka folder dengan **Android Studio** (atau gunakan Gradle CLI).
3. Tunggu proses Gradle Sync selesai.
4. Pilih menu **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. File APK siap pasang berada di \`app/build/outputs/apk/debug/app-debug.apk\`.

## Mode Offline Lokal:
Seluruh file web proyek Anda juga sudah disertakan di \`app/src/main/assets/www/\`.
Untuk menjalankan secara offline, ubah baris di \`MainActivity.kt\`:
\`\`\`kotlin
webView.loadUrl("file:///android_asset/www/index.html")
\`\`\`

Package ID: \`${safePkg}\`
Versi: \`${config.versionName}\` (${config.versionCode})
Dibuat dengan Neuks AI by Sanzz (Sandi Prayoga).
`
    );
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${slugify(config.appName)}-android-${config.builderType}.zip`);
}
