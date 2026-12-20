import React, { useState, useEffect } from 'react';
import { useAuth, formatFirebaseAuthError } from '../contexts/AuthContext';
import { FIREBASE_CONFIG } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sun,
  Moon,
  User,
  Lock,
  Mail,
  ChevronRight,
  HelpCircle,
  Laptop,
  Zap,
  Globe,
  X,
  Eye,
  EyeOff,
  Copy,
  Check,
  ArrowLeft,
  KeyRound,
  ExternalLink,
} from 'lucide-react';
import { copyExactText } from './CodeBlockRenderer';
import { NeuksLogo } from './NeuksLogo';

interface LoginProps {
  theme?: string;
  toggleTheme?: () => void;
}

type AuthTab = 'google' | 'email-login' | 'email-register' | 'forgot-password';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login({ theme, toggleTheme }: LoginProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    signInAsGuest,
    authError,
    clearAuthError,
  } = useAuth();

  const [tab, setTab] = useState<AuthTab>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isDomainError, setIsDomainError] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const firebaseRedirectUri = `https://${FIREBASE_CONFIG.authDomain}/__/auth/handler`;
  const firebaseAuthDomainsUrl = `https://console.firebase.google.com/project/${FIREBASE_CONFIG.projectId}/authentication/settings`;
  const googleCloudOAuthUrl = `https://console.cloud.google.com/apis/credentials?project=${FIREBASE_CONFIG.projectId}`;

  useEffect(() => {
    if (authError) {
      setError(authError);
      if (authError.toLowerCase().includes('domain')) {
        setIsDomainError(true);
      }
    }
  }, [authError]);

  const handleCopyDiagnostic = async (key: string, value: string) => {
    const ok = await copyExactText(value);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    }
  };

  const switchTab = (nextTab: AuthTab) => {
    setTab(nextTab);
    setError(null);
    setInfo(null);
    setIsDomainError(false);
    clearAuthError();
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setInfo(null);
    setIsDomainError(false);
    clearAuthError();
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.error('Google Login Error:', err);
      const code = err?.code || '';
      const msg = formatFirebaseAuthError(err);
      setError(msg);
      if (code === 'auth/unauthorized-domain' || code === 'auth/internal-error' || msg.includes('Domain')) {
        setIsDomainError(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setIsDomainError(false);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Masukkan alamat email yang valid (contoh: nama@domain.com).');
      return;
    }

    if (tab === 'forgot-password') {
      setIsSubmitting(true);
      try {
        await resetPassword(trimmedEmail);
        setInfo(`Tautan reset kata sandi telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder Spam Anda.`);
      } catch (err: any) {
        console.error('Reset Password Error:', err);
        setError(formatFirebaseAuthError(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Kata sandi minimal harus terdiri dari 6 karakter.');
      return;
    }

    if (tab === 'email-register') {
      if (name.trim().length < 2) {
        setError('Nama lengkap minimal terdiri dari 2 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (tab === 'email-login') {
        await signInWithEmail(trimmedEmail, password);
      } else {
        await signUpWithEmail(trimmedEmail, password, name.trim());
        setInfo('Registrasi berhasil. Mengalihkan ke ruang kerja...');
      }
    } catch (err: any) {
      console.error('Email Auth Error:', err);
      setError(formatFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestLogin = async () => {
    setError(null);
    setInfo(null);
    clearAuthError();
    setIsSubmitting(true);
    try {
      await signInAsGuest();
    } catch (err: any) {
      console.error(err);
      setError(`Akses tamu gagal: ${err?.message || 'Terjadi kesalahan.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDark = theme !== 'light-theme';

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-bg text-text-main transition-colors duration-200 relative overflow-x-hidden">
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <NeuksLogo size={28} />
          <span className="font-bold text-sm tracking-tight text-text-main">Neuks AI</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHelp(!showHelp)}
            className="px-3 py-2 rounded-xl border border-text-secondary/20 bg-surface hover:bg-panel text-text-secondary hover:text-text-main transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
          >
            <HelpCircle size={14} className={showHelp ? 'text-accent' : ''} />
            <span>Panduan Hosting & Login</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            className="px-2.5 py-2 rounded-xl border border-text-secondary/20 bg-surface hover:bg-panel text-text-main transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
            title={isDark ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
            <span className="hidden sm:inline">{isDark ? 'Terang' : 'Gelap'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-md flex flex-col gap-4">
          <AnimatePresence>
            {(showHelp || isDomainError) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-surface border border-text-secondary/20 rounded-2xl p-5 shadow-lg overflow-hidden text-left transition-colors duration-200"
              >
                <div className="flex items-center justify-between border-b border-text-secondary/15 pb-2.5 mb-3">
                  <h3 className="text-xs font-bold text-text-main flex items-center gap-2">
                    <Laptop size={14} className="text-accent" />
                    Konfigurasi Domain Hosting & OAuth
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHelp(false);
                      setIsDomainError(false);
                    }}
                    className="p-1 text-text-secondary hover:text-text-main rounded-lg cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="space-y-3 text-[11px] leading-relaxed text-text-secondary">
                  <div>
                    <h4 className="font-semibold text-text-main flex items-center gap-1.5">
                      <Globe size={12} className="text-accent" />
                      1. Daftarkan Domain Hosting di Firebase Console
                    </h4>
                    <p className="mt-1">
                      Buka <strong>Firebase Console &gt; Authentication &gt; Settings &gt; Authorized domains</strong> lalu tambahkan domain hosting aktif Anda:
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 bg-panel border border-text-secondary/15 rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] text-text-main">
                      <span className="truncate">{currentHostname || 'domain-hosting-anda.com'}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyDiagnostic('host', currentHostname)}
                        className="shrink-0 text-text-secondary hover:text-text-main cursor-pointer flex items-center gap-1"
                      >
                        {copiedKey === 'host' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                      </button>
                    </div>
                    <a
                      href={firebaseAuthDomainsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent hover:underline"
                    >
                      <span>Buka Pengaturan Authorized Domains</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>

                  <div className="border-t border-text-secondary/15 pt-2.5">
                    <h4 className="font-semibold text-text-main">2. Authorized JavaScript Origins & Redirect URI (Google Cloud)</h4>
                    <p className="mt-1">Pastikan Google OAuth Client ID Anda mencantumkan Origin dan Redirect URI berikut:</p>
                    <div className="mt-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 bg-panel border border-text-secondary/15 rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-text-main">
                        <span className="truncate">Origin: {currentOrigin}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyDiagnostic('origin', currentOrigin)}
                          className="shrink-0 text-text-secondary hover:text-text-main cursor-pointer"
                        >
                          {copiedKey === 'origin' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 bg-panel border border-text-secondary/15 rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-text-main">
                        <span className="truncate">Callback: {firebaseRedirectUri}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyDiagnostic('cb', firebaseRedirectUri)}
                          className="shrink-0 text-text-secondary hover:text-text-main cursor-pointer"
                        >
                          {copiedKey === 'cb' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </div>
                    <a
                      href={googleCloudOAuthUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent hover:underline"
                    >
                      <span>Buka Google Cloud OAuth Credentials</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>

                  <div className="border-t border-text-secondary/15 pt-2.5">
                    <h4 className="font-semibold text-text-main">3. Alternatif Instan (Tanpa Tunggu Whitelist Domain)</h4>
                    <p className="mt-0.5">
                      Login <strong>Email & Kata Sandi</strong> atau <strong>Mode Tamu</strong> dapat langsung digunakan di domain ini tanpa menunggu pengaturan Authorized Domains.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-surface border border-text-secondary/20 rounded-3xl p-6 sm:p-8 shadow-xl transition-colors duration-200"
          >
            <div className="text-center mb-6">
              <div className="mx-auto mb-4 flex justify-center">
                <NeuksLogo size={46} animated />
              </div>
              <h1 className="text-xl font-bold text-text-main tracking-tight">
                {tab === 'forgot-password' ? 'Atur Ulang Kata Sandi' : 'Masuk ke Neuks AI'}
              </h1>
              <p className="text-xs text-text-secondary mt-1.5">
                {tab === 'forgot-password'
                  ? 'Masukkan email terdaftar untuk menerima tautan pemulihan akun.'
                  : 'Asisten cerdas multimodal untuk obrolan, coding, riset, belajar, video & suara.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-left text-xs text-rose-600 dark:text-rose-400 leading-relaxed space-y-2.5"
              >
                <p>{error}</p>
                {isDomainError && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyDiagnostic('alert-host', currentHostname)}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-text-secondary/20 text-text-main font-medium text-[11px] flex items-center gap-1 cursor-pointer hover:bg-panel"
                    >
                      {copiedKey === 'alert-host' ? (
                        <>
                          <Check size={11} className="text-emerald-500" />
                          <span>Domain Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy size={11} />
                          <span>Salin {currentHostname}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTab('email-login')}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-text-secondary/20 text-text-main font-medium text-[11px] cursor-pointer hover:bg-panel"
                    >
                      Masuk Pakai Email
                    </button>
                    <button
                      type="button"
                      onClick={handleGuestLogin}
                      className="px-2.5 py-1 rounded-lg bg-accent text-bg font-semibold text-[11px] cursor-pointer hover:opacity-90"
                    >
                      Masuk Mode Tamu
                    </button>
                  </div>
                )}
              </div>
            )}
            {info && (
              <div
                role="status"
                className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-left text-xs text-emerald-700 dark:text-emerald-400 leading-relaxed"
              >
                {info}
              </div>
            )}

            {/* Tab Switcher */}
            {tab !== 'forgot-password' && (
              <div className="grid grid-cols-3 bg-panel p-1 rounded-xl border border-text-secondary/15 mb-6 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => switchTab('google')}
                  className={`py-2 rounded-lg transition-all cursor-pointer ${
                    tab === 'google'
                      ? 'bg-surface text-text-main shadow-sm'
                      : 'text-text-secondary hover:text-text-main'
                  }`}
                >
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('email-login')}
                  className={`py-2 rounded-lg transition-all cursor-pointer ${
                    tab === 'email-login'
                      ? 'bg-surface text-text-main shadow-sm'
                      : 'text-text-secondary hover:text-text-main'
                  }`}
                >
                  Masuk Email
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('email-register')}
                  className={`py-2 rounded-lg transition-all cursor-pointer ${
                    tab === 'email-register'
                      ? 'bg-surface text-text-main shadow-sm'
                      : 'text-text-secondary hover:text-text-main'
                  }`}
                >
                  Daftar
                </button>
              </div>
            )}

            {tab === 'google' ? (
              <div className="space-y-4">
                <p className="text-text-secondary text-xs leading-relaxed text-center">
                  Masuk aman menggunakan akun Google untuk menyinkronkan riwayat percakapan di semua perangkat.
                </p>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-3 bg-panel hover:bg-card border border-text-secondary/25 text-text-main font-semibold py-3 px-5 rounded-xl transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span className="text-xs">
                    {isSubmitting ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailAction} className="space-y-3.5 text-left" noValidate>
                {tab === 'email-register' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-text-secondary">Nama Lengkap</label>
                    <div className="relative flex items-center">
                      <User size={14} className="absolute left-3.5 text-text-secondary/70" />
                      <input
                        type="text"
                        placeholder="Masukkan nama Anda"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoComplete="name"
                        className="w-full pl-9 pr-4 py-2.5 bg-bg border border-text-secondary/25 rounded-xl text-text-main text-xs outline-none focus:border-accent transition-colors placeholder:text-text-secondary/50"
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-secondary">Alamat Email</label>
                  <div className="relative flex items-center">
                    <Mail size={14} className="absolute left-3.5 text-text-secondary/70" />
                    <input
                      type="email"
                      placeholder="nama@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      className="w-full pl-9 pr-4 py-2.5 bg-bg border border-text-secondary/25 rounded-xl text-text-main text-xs outline-none focus:border-accent transition-colors placeholder:text-text-secondary/50"
                      required
                    />
                  </div>
                </div>

                {tab !== 'forgot-password' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-text-secondary">Kata Sandi</label>
                      {tab === 'email-login' && (
                        <button
                          type="button"
                          onClick={() => switchTab('forgot-password')}
                          className="text-[11px] font-medium text-text-secondary hover:text-text-main underline underline-offset-2 cursor-pointer"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <Lock size={14} className="absolute left-3.5 text-text-secondary/70" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Minimal 6 karakter"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={tab === 'email-login' ? 'current-password' : 'new-password'}
                        className="w-full pl-9 pr-10 py-2.5 bg-bg border border-text-secondary/25 rounded-xl text-text-main text-xs outline-none focus:border-accent transition-colors placeholder:text-text-secondary/50"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 text-text-secondary hover:text-text-main cursor-pointer"
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      >
                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                {tab === 'email-register' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-text-secondary">Konfirmasi Kata Sandi</label>
                    <div className="relative flex items-center">
                      <Lock size={14} className="absolute left-3.5 text-text-secondary/70" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Ulangi kata sandi"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        className="w-full pl-9 pr-4 py-2.5 bg-bg border border-text-secondary/25 rounded-xl text-text-main text-xs outline-none focus:border-accent transition-colors placeholder:text-text-secondary/50"
                        required
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full mt-2 flex items-center justify-center gap-1.5 bg-accent text-bg hover:opacity-90 font-semibold py-2.5 px-5 rounded-xl transition-all active:scale-[0.99] cursor-pointer text-xs disabled:opacity-50"
                >
                  {tab === 'forgot-password' && <KeyRound size={14} />}
                  <span>
                    {isSubmitting
                      ? 'Memproses...'
                      : tab === 'email-login'
                      ? 'Masuk ke Akun'
                      : tab === 'email-register'
                      ? 'Daftarkan Akun Baru'
                      : 'Kirim Tautan Reset Sandi'}
                  </span>
                  {tab !== 'forgot-password' && <ChevronRight size={14} />}
                </button>

                {tab === 'forgot-password' && (
                  <button
                    type="button"
                    onClick={() => switchTab('email-login')}
                    className="w-full py-2 text-xs font-medium text-text-secondary hover:text-text-main flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft size={13} />
                    <span>Kembali ke Masuk Email</span>
                  </button>
                )}
              </form>
            )}

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-text-secondary/15" />
              </div>
              <div className="relative flex justify-center text-[11px]">
                <span className="bg-surface px-3 text-text-secondary">atau</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGuestLogin}
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 border border-text-secondary/25 bg-panel/60 hover:bg-panel text-text-main text-xs font-semibold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
            >
              <Zap size={14} className="text-accent" />
              <span>Masuk Langsung (Mode Tamu)</span>
            </button>

            <p className="mt-6 pt-4 border-t border-text-secondary/15 text-[11px] text-text-secondary text-center">
              Neuks AI by Sanzz · Dikembangkan oleh Sandi Prayoga
            </p>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
