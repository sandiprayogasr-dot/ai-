import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  Package,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Smartphone,
  Globe,
  Upload,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import {
  checkPwaEligibility,
  exportAndroidProjectZip,
  exportPwaBundleZip,
  generatePwaManifest,
  generateServiceWorker,
  type AndroidBuildConfig,
  type CodingProject,
} from '../lib/projectBuilder';

interface WebToAppStudioProps {
  isOpen: boolean;
  onClose: () => void;
  project: CodingProject;
}

type StudioTab = 'pwa' | 'chrome' | 'android';

const AVAILABLE_PERMISSIONS = [
  { id: 'android.permission.CAMERA', label: 'Kamera' },
  { id: 'android.permission.RECORD_AUDIO', label: 'Mikrofon' },
  { id: 'android.permission.ACCESS_FINE_LOCATION', label: 'Lokasi GPS' },
  { id: 'android.permission.VIBRATE', label: 'Getar' },
  { id: 'android.permission.POST_NOTIFICATIONS', label: 'Notifikasi' },
];

export const WebToAppStudio: React.FC<WebToAppStudioProps> = ({ isOpen, onClose, project }) => {
  const [tab, setTab] = useState<StudioTab>('pwa');
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const iconInputRef = useRef<HTMLInputElement | null>(null);

  const [config, setConfig] = useState<AndroidBuildConfig>({
    appName: project.name || 'Neuks Web App',
    shortName: (project.name || 'NeuksApp').slice(0, 12),
    description: project.description || 'Aplikasi yang dibuat dengan Neuks AI by Sanzz.',
    startUrl: 'https://contoh-aplikasi-anda.web.app',
    themeColor: '#0f172a',
    backgroundColor: '#000000',
    display: 'standalone',
    orientation: 'portrait',
    iconText: (project.name || 'N').slice(0, 2).toUpperCase(),
    iconBg: '#0f172a',
    packageId: 'com.sanzz.neuksapp',
    versionName: '1.0.0',
    versionCode: 1,
    builderType: 'webview',
    permissions: ['android.permission.VIBRATE'],
  });

  React.useEffect(() => {
    if (isOpen && project.name) {
      setConfig((prev) => ({
        ...prev,
        appName: project.name,
        shortName: project.name.slice(0, 12),
        iconText: project.name.slice(0, 2).toUpperCase(),
      }));
    }
  }, [isOpen, project.name]);

  const auditChecks = useMemo(
    () => checkPwaEligibility(config, project.files),
    [config, project.files]
  );
  const manifestPreview = useMemo(() => generatePwaManifest(config), [config]);
  const swPreview = useMemo(
    () => generateServiceWorker(config.shortName || config.appName),
    [config.shortName, config.appName]
  );

  if (!isOpen) return null;

  const handleUploadIcon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setConfig((prev) => ({ ...prev, iconDataUrl: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const togglePermission = (permId: string) => {
    setConfig((prev) => {
      const has = prev.permissions.includes(permId);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== permId)
          : [...prev.permissions, permId],
      };
    });
  };

  const handleExportPwa = async () => {
    setBusy(true);
    setDoneMsg('');
    try {
      await exportPwaBundleZip(config, project.files);
      setDoneMsg('Paket PWA lengkap (manifest.json, sw.js, ikon PNG & panduan Chrome) berhasil diunduh.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportAndroid = async () => {
    setBusy(true);
    setDoneMsg('');
    try {
      await exportAndroidProjectZip(config, project.files);
      setDoneMsg(
        config.builderType === 'twa'
          ? 'Konfigurasi proyek Bubblewrap TWA berhasil diunduh. Ikuti BUILD_GUIDE.md untuk build APK.'
          : 'Source project Android Studio (Kotlin WebView) lengkap berhasil diunduh. Buka di Android Studio untuk build APK.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Neuks Web to App Builder"
    >
      <input
        ref={iconInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadIcon}
      />

      <div className="w-full h-full sm:h-auto sm:max-h-[90dvh] sm:max-w-3xl bg-surface border border-text-secondary/15 sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-text-secondary/12 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-text-main truncate">NEUKS WEB TO APP</h2>
              <p className="text-[11px] text-text-secondary truncate">
                Konversi proyek “{project.name}” menjadi PWA & Source Project Android APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-panel hover:bg-card text-text-main flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2.5 border-b border-text-secondary/10 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { key: 'pwa', label: 'PWA Installer', icon: <Globe className="w-3.5 h-3.5" /> },
              { key: 'chrome', label: 'Panduan Chrome', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
              { key: 'android', label: 'Android APK Project', icon: <Smartphone className="w-3.5 h-3.5" /> },
            ] as Array<{ key: StudioTab; label: string; icon: React.ReactNode }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`h-9 px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                tab === t.key ? 'bg-accent text-bg' : 'bg-panel text-text-secondary hover:text-text-main'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
          {/* App Preview & Core Config (shared across PWA & Android) */}
          {tab !== 'chrome' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-2xl bg-panel border border-text-secondary/12">
              <div className="flex flex-col items-center justify-center gap-3 text-center">
                <div
                  className="w-20 h-20 rounded-[22px] flex items-center justify-center text-white font-extrabold text-2xl shadow-lg overflow-hidden border border-white/15"
                  style={{
                    background: config.iconDataUrl
                      ? config.iconBg
                      : 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
                  }}
                >
                  {config.iconDataUrl ? (
                    <img src={config.iconDataUrl} alt="Ikon App" className="w-full h-full object-cover" />
                  ) : (
                    config.iconText.slice(0, 2).toUpperCase() || 'N'
                  )}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => iconInputRef.current?.click()}
                    className="h-8 px-3 rounded-full bg-surface text-text-main text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    Ikon PNG
                  </button>
                  {config.iconDataUrl && (
                    <button
                      type="button"
                      onClick={() => setConfig((p) => ({ ...p, iconDataUrl: undefined }))}
                      className="h-8 px-2.5 rounded-full bg-surface text-rose-400 text-[11px] cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Nama Aplikasi</label>
                  <input
                    type="text"
                    value={config.appName}
                    onChange={(e) => setConfig((p) => ({ ...p, appName: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Short Name (≤ 12)</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={config.shortName}
                    onChange={(e) => setConfig((p) => ({ ...p, shortName: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10.5px] font-semibold text-text-secondary">Domain HTTPS Website</label>
                  <input
                    type="url"
                    value={config.startUrl}
                    onChange={(e) => setConfig((p) => ({ ...p, startUrl: e.target.value }))}
                    placeholder="https://domain-anda.web.app"
                    className="w-full h-9 px-3 rounded-xl bg-surface border border-text-secondary/15 text-xs text-text-main font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Theme Color</label>
                  <input
                    type="color"
                    value={config.themeColor}
                    onChange={(e) => setConfig((p) => ({ ...p, themeColor: e.target.value }))}
                    className="w-full h-9 rounded-xl bg-surface border border-text-secondary/15 p-1 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Splash / Background</label>
                  <input
                    type="color"
                    value={config.backgroundColor}
                    onChange={(e) => setConfig((p) => ({ ...p, backgroundColor: e.target.value }))}
                    className="w-full h-9 rounded-xl bg-surface border border-text-secondary/15 p-1 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {doneMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{doneMsg}</span>
            </div>
          )}

          {/* PWA TAB */}
          {tab === 'pwa' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-text-main uppercase tracking-wider">Pemeriksaan Kelayakan PWA</h3>
                <div className="space-y-1.5">
                  {auditChecks.map((chk) => (
                    <div
                      key={chk.id}
                      className="px-3.5 py-2.5 rounded-xl bg-panel border border-text-secondary/12 flex items-start gap-2.5 text-xs"
                    >
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-text-main">{chk.label}</div>
                        <div className="text-[11px] text-text-secondary">{chk.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleExportPwa}
                className="w-full h-11 rounded-full bg-accent text-bg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download Paket PWA Lengkap (.zip)
              </button>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-text-secondary">Pratinjau manifest.json</div>
                  <pre className="p-3 rounded-xl bg-[#0c0c0f] text-[10.5px] font-mono text-zinc-300 overflow-x-auto max-h-48 scrollbar-thin">
                    {manifestPreview}
                  </pre>
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-text-secondary">Pratinjau sw.js</div>
                  <pre className="p-3 rounded-xl bg-[#0c0c0f] text-[10.5px] font-mono text-zinc-300 overflow-x-auto max-h-48 scrollbar-thin">
                    {swPreview}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* CHROME GUIDE TAB */}
          {tab === 'chrome' && (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="p-4 rounded-2xl bg-panel border border-text-secondary/12 space-y-3">
                <h3 className="text-sm font-bold text-text-main">Langkah Pemasangan Aplikasi Lewat Google Chrome</h3>
                <ol className="space-y-2.5 text-text-secondary list-decimal pl-5">
                  <li>
                    <strong className="text-text-main">Unggah paket PWA:</strong> Download ZIP dari tab <em>PWA Installer</em> lalu deploy ke hosting HTTPS (EdgeOne, Vercel, Netlify, Cloudflare Pages, atau GitHub Pages).
                  </li>
                  <li>
                    <strong className="text-text-main">Buka di Google Chrome:</strong> Kunjungi alamat HTTPS website Anda melalui Chrome Android atau Desktop.
                  </li>
                  <li>
                    <strong className="text-text-main">Pastikan HTTPS & Manifest aktif:</strong> Chrome secara otomatis mendeteksi <code>manifest.json</code> dan <code>sw.js</code>.
                  </li>
                  <li>
                    <strong className="text-text-main">Pilih Install App:</strong> Ketuk menu titik tiga (⋮) di pojok kanan atas Chrome lalu pilih <strong>Install App</strong> atau <strong>Tambahkan ke Layar Utama</strong>.
                  </li>
                  <li>
                    <strong className="text-text-main">Selesai:</strong> Aplikasi tampil di daftar aplikasi perangkat dengan ikon dan layar splash penuh tanpa address bar browser.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* ANDROID APK PROJECT TAB */}
          {tab === 'android' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Browser tidak dapat mengompilasi APK biner bertanda tangan secara langsung. Fitur ini menghasilkan <strong>source project Android lengkap siap build</strong> (Android Studio Kotlin WebView atau Bubblewrap TWA) beserta ikon PNG & panduan <code>BUILD_GUIDE.md</code>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, builderType: 'webview' }))}
                  className={`p-3.5 rounded-2xl border text-left cursor-pointer ${
                    config.builderType === 'webview'
                      ? 'bg-card border-text-main/45'
                      : 'bg-panel border-text-secondary/12'
                  }`}
                >
                  <div className="text-xs font-bold text-text-main">Android Studio (Kotlin WebView)</div>
                  <div className="text-[11px] text-text-secondary mt-0.5">
                    Cocok untuk online maupun bundling file offline di <code>assets/www/</code>.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, builderType: 'twa' }))}
                  className={`p-3.5 rounded-2xl border text-left cursor-pointer ${
                    config.builderType === 'twa'
                      ? 'bg-card border-text-main/45'
                      : 'bg-panel border-text-secondary/12'
                  }`}
                >
                  <div className="text-xs font-bold text-text-main">Trusted Web Activity (Bubblewrap)</div>
                  <div className="text-[11px] text-text-secondary mt-0.5">
                    Ukuran APK sangat ringan berbasis Chrome PWA untuk Play Store.
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="text-[10.5px] font-semibold text-text-secondary">Package ID</label>
                  <input
                    type="text"
                    value={config.packageId}
                    onChange={(e) => setConfig((p) => ({ ...p, packageId: e.target.value }))}
                    placeholder="com.sanzz.aplikasisaya"
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Orientasi</label>
                  <select
                    value={config.orientation}
                    onChange={(e) => setConfig((p) => ({ ...p, orientation: e.target.value as any }))}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                    <option value="any">Bebas (Otomatis)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Versi (Name)</label>
                  <input
                    type="text"
                    value={config.versionName}
                    onChange={(e) => setConfig((p) => ({ ...p, versionName: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-semibold text-text-secondary">Version Code</label>
                  <input
                    type="number"
                    min={1}
                    value={config.versionCode}
                    onChange={(e) => setConfig((p) => ({ ...p, versionCode: Number(e.target.value) || 1 }))}
                    className="w-full h-9 px-3 rounded-xl bg-panel border border-text-secondary/15 text-xs text-text-main outline-none"
                  />
                </div>
              </div>

              {config.builderType === 'webview' && (
                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-text-secondary">Izin Tambahan (INTERNET selalu aktif)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVAILABLE_PERMISSIONS.map((perm) => {
                      const active = config.permissions.includes(perm.id);
                      return (
                        <button
                          key={perm.id}
                          type="button"
                          onClick={() => togglePermission(perm.id)}
                          className={`h-8 px-3 rounded-full text-[11px] font-medium border cursor-pointer ${
                            active
                              ? 'bg-accent text-bg border-accent'
                              : 'bg-panel text-text-secondary border-text-secondary/15'
                          }`}
                        >
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleExportAndroid}
                className="w-full h-11 rounded-full bg-accent text-bg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download Source Project Android ({config.builderType === 'twa' ? 'Bubblewrap TWA' : 'Kotlin WebView'}) .zip
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
