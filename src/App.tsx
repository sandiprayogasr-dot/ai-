import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Chat from './components/Chat';
import Login from './components/Login';
import { NeuksLogo } from './components/NeuksLogo';
import type { ThemePreference } from './lib/workspaceStore';

type ResolvedTheme = 'dark-theme' | 'light-theme';

function resolveThemePreference(pref: ThemePreference): ResolvedTheme {
  if (pref === 'light') return 'light-theme';
  if (pref === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light-theme'
        : 'dark-theme';
    }
    return 'dark-theme';
  }
  return 'dark-theme';
}

function loadInitialPref(): ThemePreference {
  try {
    const saved = localStorage.getItem('neuks_theme_pref');
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    const legacy = localStorage.getItem('nexus_theme');
    if (legacy === 'light-theme') return 'light';
    return 'dark';
  } catch {
    return 'dark';
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  componentDidCatch(error: Error) {
    console.error('Neuks AI ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-bg text-text-main p-6 text-center gap-4">
          <NeuksLogo size={48} animated />
          <div className="max-w-md space-y-2">
            <h1 className="text-base font-bold">Terjadi Gangguan Tampilan</h1>
            <p className="text-xs text-text-secondary leading-relaxed">{this.state.message}</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-full bg-accent text-bg text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            Muat Ulang Aplikasi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { user, loading } = useAuth();
  const [themePref, setThemePref] = useState<ThemePreference>(loadInitialPref);
  const [theme, setTheme] = useState<ResolvedTheme>(() => resolveThemePreference(loadInitialPref()));

  useEffect(() => {
    const apply = () => {
      const next = resolveThemePreference(themePref);
      setTheme(next);
      const root = document.documentElement;
      const body = document.body;
      root.classList.remove('light-theme', 'dark-theme');
      root.classList.add(next);
      body.classList.remove('light-theme', 'dark-theme');
      body.classList.add(next);
      try {
        localStorage.setItem('neuks_theme_pref', themePref);
        localStorage.setItem('nexus_theme', next);
      } catch {
        // ignore storage errors
      }
    };

    apply();

    if (themePref === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      const handler = () => apply();
      mq.addEventListener?.('change', handler);
      return () => mq.removeEventListener?.('change', handler);
    }
  }, [themePref]);

  const toggleTheme = () => {
    setThemePref((prev) => {
      const current = resolveThemePreference(prev);
      return current === 'dark-theme' ? 'light' : 'dark';
    });
  };

  const handleSetThemePreference = (next: ThemePreference | string) => {
    if (next === 'dark' || next === 'light' || next === 'system') {
      setThemePref(next);
    } else if (next === 'light-theme') {
      setThemePref('light');
    } else {
      setThemePref('dark');
    }
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-screen flex flex-col items-center justify-center bg-bg text-text-main gap-4 transition-colors duration-200">
        <NeuksLogo size={54} animated />
        <div className="text-center">
          <div className="text-text-main font-bold text-lg tracking-tight">Neuks AI</div>
          <div className="text-text-secondary text-xs mt-1">Menyiapkan ruang kerja...</div>
        </div>
      </div>
    );
  }

  return user ? (
    <Chat
      theme={theme}
      themePreference={themePref}
      toggleTheme={toggleTheme}
      setThemePreference={handleSetThemePreference}
    />
  ) : (
    <Login theme={theme} toggleTheme={toggleTheme} />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
