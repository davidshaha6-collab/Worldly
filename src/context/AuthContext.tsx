import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_PLATFORM_THEME,
  applyPlatformTheme,
  checkIsAdmin,
  ensureUserProfile,
  fetchPlatformConfig,
  fetchPlatformTheme,
  subscribePlatformTheme,
  updateUserPresence,
} from '../lib/worldlyService';
import { PlatformConfig, PlatformTheme, UserProfile } from '../types/worldly';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  platformConfig: PlatformConfig;
  platformTheme: PlatformTheme;
  refreshProfile: () => Promise<void>;
  refreshPlatformConfig: () => Promise<void>;
  refreshPlatformTheme: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    username: string;
    country: string;
  }) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadVerificationState: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [platformTheme, setPlatformTheme] = useState<PlatformTheme>(DEFAULT_PLATFORM_THEME);
  const inFlightHydrations = useRef<Map<string, Promise<void>>>(new Map());

  useEffect(() => {
    applyPlatformTheme(platformTheme);
  }, [platformTheme]);

  const hydrateUser = useCallback(async (user: User) => {
    if (!user.emailVerified) {
      setProfile(null);
      setIsAdmin(false);
      return;
    }

    const existing = inFlightHydrations.current.get(user.uid);
    if (existing) {
      await existing;
      return;
    }

    const task = (async () => {
      const [loadedProfile, adminFlag, config, theme] = await Promise.all([
        ensureUserProfile(user),
        checkIsAdmin(user),
        fetchPlatformConfig(),
        fetchPlatformTheme(),
      ]);
      setProfile(loadedProfile);
      setIsAdmin(adminFlag);
      setPlatformConfig(config);
      setPlatformTheme(theme);
    })();

    inFlightHydrations.current.set(user.uid, task);
    try {
      await task;
    } finally {
      inFlightHydrations.current.delete(user.uid);
    }
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await hydrateUser(user);
        } catch (err) {
          console.error('Auth hydration error:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUser]);

  // Real online presence heartbeat on tab visibility & unload
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) return;
    const uid = firebaseUser.uid;

    const handleVisibility = () => {
      updateUserPresence(uid, document.visibilityState === 'visible');
    };
    const handleBeforeUnload = () => {
      updateUserPresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Live theme subscription for all signed-in verified users
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified) return;
    const unsub = subscribePlatformTheme((theme) => {
      setPlatformTheme(theme);
      applyPlatformTheme(theme);
    });
    return unsub;
  }, [firebaseUser?.uid, firebaseUser?.emailVerified]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      await hydrateUser(auth.currentUser);
    }
  }, [hydrateUser]);

  const refreshPlatformConfig = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      const config = await fetchPlatformConfig();
      setPlatformConfig(config);
    }
  }, []);

  const refreshPlatformTheme = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      const theme = await fetchPlatformTheme();
      setPlatformTheme(theme);
      applyPlatformTheme(theme);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const res = await signInWithPopup(auth, googleProvider);
    await hydrateUser(res.user);
  }, [hydrateUser]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await signInWithEmailAndPassword(auth, email.trim(), password);
      await hydrateUser(res.user);
    },
    [hydrateUser]
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      username: string;
      country: string;
    }) => {
      const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      await updateProfile(cred.user, { displayName: params.displayName.trim() });
      await sendEmailVerification(cred.user);
      setFirebaseUser(cred.user);
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No active user session.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const reloadVerificationState = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    if (refreshed.emailVerified) {
      await hydrateUser(refreshed);
      return true;
    }
    return false;
  }, [hydrateUser]);

  const logout = useCallback(async () => {
    if (auth.currentUser?.uid && auth.currentUser.emailVerified) {
      await updateUserPresence(auth.currentUser.uid, false);
    }
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        platformConfig,
        platformTheme,
        refreshProfile,
        refreshPlatformConfig,
        refreshPlatformTheme,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        reloadVerificationState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
