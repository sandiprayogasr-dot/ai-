import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, db } from '../lib/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { chatService } from '../services/chatService';

const GUEST_ACTIVE_KEY = 'nexus_guest_active';
const GUEST_UID_KEY = 'nexus_guest_device_uid';

function getOrCreateStableGuestUid(): string {
  try {
    const existing = localStorage.getItem(GUEST_UID_KEY);
    if (existing && existing.startsWith('guest_local_')) return existing;
    const generated = `guest_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(GUEST_UID_KEY, generated);
    return generated;
  } catch {
    return `guest_local_${Date.now()}`;
  }
}

function buildLocalGuestUser(uid: string): User {
  const nowIso = new Date().toISOString();
  return {
    uid,
    displayName: 'Tamu Nexus',
    email: 'guest@nexus.local',
    photoURL: '',
    isAnonymous: true,
    metadata: {
      creationTime: nowIso,
      lastSignInTime: nowIso,
    },
  } as unknown as User;
}

export function isGuestAccount(user: User | null): boolean {
  return Boolean(user && (user.isAnonymous || user.uid.startsWith('guest_local_')));
}

export function formatFirebaseAuthError(err: any): string {
  const code = err?.code || '';
  const message = err?.message || '';
  const origin = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain "${origin}" belum terdaftar di Firebase Authorized Domains. Tambahkan domain ini di Firebase Console > Authentication > Settings > Authorized domains.`;
    case 'auth/popup-blocked':
      return 'Popup login diblokir oleh browser. Izinkan popup atau tunggu pengalihan halaman.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Jendela masuk Google ditutup sebelum proses selesai.';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console > Authentication > Sign-in method.';
    case 'auth/account-exists-with-different-credential':
      return 'Email ini sudah terdaftar dengan metode masuk berbeda. Coba masuk dengan Email/Kata Sandi atau Google.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak sesuai. Periksa kembali atau buat akun baru.';
    case 'auth/email-already-in-use':
      return 'Alamat email sudah terdaftar. Silakan masuk di tab "Masuk Email".';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Tunggu beberapa saat lalu coba kembali.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah atau diblokir. Periksa jaringan Anda lalu coba lagi.';
    case 'auth/internal-error':
      return 'Terjadi kendala autentikasi internal pada konfigurasi OAuth/Firebase. Periksa Authorized Domains dan OAuth Client ID di Google Cloud Console.';
    default:
      if (message.includes('unauthorized-domain')) {
        return `Domain "${origin}" belum terdaftar di Firebase Authorized Domains.`;
      }
      return message || 'Autentikasi gagal. Silakan coba kembali.';
  }
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isGuest: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (email: string, pass: string, name: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signInAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function syncUserDocument(firebaseUser: User, explicitDisplayName?: string) {
  try {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userRef);
    const safeName = (explicitDisplayName || firebaseUser.displayName || 'Pengguna Nexus').slice(0, 120);
    const safeEmail = (firebaseUser.email || 'user@nexus.ai').slice(0, 250);
    const safePhoto = (firebaseUser.photoURL || '').slice(0, 900);

    const payload: Record<string, any> = {
      uid: firebaseUser.uid,
      displayName: safeName,
      email: safeEmail,
      photoURL: safePhoto,
      lastLogin: serverTimestamp(),
    };
    if (!snap.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(userRef, payload, { merge: true });
  } catch (e) {
    console.warn('Firestore user sync warning:', e);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      console.warn('Redirect result error:', err);
      setAuthError(formatFirebaseAuthError(err));
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          localStorage.removeItem(GUEST_ACTIVE_KEY);
          const pendingGuestUid = localStorage.getItem(GUEST_UID_KEY);
          if (pendingGuestUid && !firebaseUser.isAnonymous) {
            await chatService.migrateLocalGuestChats(pendingGuestUid, firebaseUser.uid);
          }
        } catch {
          // ignore storage errors
        }

        await syncUserDocument(firebaseUser);
        setUser(firebaseUser);
      } else {
        let restoredGuest: User | null = null;
        try {
          if (localStorage.getItem(GUEST_ACTIVE_KEY) === '1') {
            restoredGuest = buildLocalGuestUser(getOrCreateStableGuestUid());
          }
        } catch {
          // ignore storage errors
        }
        setUser(restoredGuest);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      console.warn('Google popup error:', error?.code, error?.message);
      if (error?.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw error;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    setAuthError(null);
    await signInWithEmailAndPassword(auth, email.trim(), pass);
  };

  const signUpWithEmail = async (email: string, pass: string, name: string) => {
    setAuthError(null);
    const cleanName = name.trim();
    const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    await updateProfile(userCredential.user, {
      displayName: cleanName,
    });
    await userCredential.user.reload();
    const updatedUser = auth.currentUser ?? userCredential.user;
    await syncUserDocument(updatedUser, cleanName);
    setUser(updatedUser);
  };

  const resetPassword = async (email: string) => {
    setAuthError(null);
    await sendPasswordResetEmail(auth, email.trim());
  };

  const signInAsGuest = async () => {
    setAuthError(null);
    const guestUid = getOrCreateStableGuestUid();
    try {
      localStorage.setItem(GUEST_ACTIVE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setUser(buildLocalGuestUser(guestUid));
    setLoading(false);
  };

  const logout = async () => {
    setAuthError(null);
    try {
      localStorage.removeItem(GUEST_ACTIVE_KEY);
    } catch {
      // ignore
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
      setUser(null);
    } catch (error) {
      console.error('Error logging out:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isGuest: isGuestAccount(user),
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        signInAsGuest,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
