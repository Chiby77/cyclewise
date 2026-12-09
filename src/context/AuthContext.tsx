import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import {
  supabase,
  isSupabaseConfigured,
  performGoogleOAuth,
  sendPasswordReset,
  onPasswordRecovery,
  AUTH_REDIRECT_URI,
} from '@/lib/supabase';
import {
  initDatabase,
  getLocalProfile,
  upsertLocalProfile,
  reassignLocalData,
  wipeLocalUserData,
  getAllLocalDailyLogs,
} from '@/db/sqlite';
import { syncService, notifyLocalDataChanged } from '@/services/syncService';
import { cancelAllScheduledReminders } from '@/services/notifications';

export const LOCAL_USER_ID = 'local-offline-user';
const LOCAL_USER_KEY = '@cyclewise_local_user';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type LocalUser = { name: string; email: string | null };

type AuthContextValue = {
  isAuthenticated: boolean;
  isLoading: boolean;
  isOfflineMode: boolean;
  isCloudAvailable: boolean;
  user: User | null;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  authProvider: 'password' | 'google' | 'local';
  error: string | null;
  notice: string | null;
  passwordRecovery: boolean;
  /** True while a signed-in account's data is being downloaded for the first time. */
  isRestoring: boolean;
  clearError: () => void;
  clearNotice: () => void;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (name: string, email: string, password: string, confirmPassword: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  continueOffline: (name: string) => Promise<void>;
  resetPassword: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  updateProfileName: (fullName: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  finishPasswordRecovery: () => void;
  deleteAllData: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function friendlyAuthError(message: string | undefined): string {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match. Check them and try again.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first — check your inbox for the link.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'An account with this email already exists. Try signing in instead.';
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your internet and try again.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  return message || 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [localUser, setLocalUser] = useState<LocalUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const handledUserId = useRef<string | null>(null);

  const handleUserAuthenticated = useCallback(async (authUser: User, customName?: string) => {
    if (handledUserId.current === authUser.id) return;
    handledUserId.current = authUser.id;
    syncService.setCurrentUser(authUser.id);
    setIsRestoring(true);
    try {
      // Bring along anything logged while using offline mode on this device.
      const offlineLogs = getAllLocalDailyLogs(LOCAL_USER_ID);
      const offlineProfile = getLocalProfile(LOCAL_USER_ID);

      await syncService.restoreUserData(authUser.id);

      if (offlineLogs.length > 0) {
        reassignLocalData(LOCAL_USER_ID, authUser.id);
      }

      const existing = getLocalProfile(authUser.id);
      const name =
        customName ||
        existing?.full_name ||
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        offlineProfile?.full_name ||
        authUser.email?.split('@')[0] ||
        null;

      if (!existing?.full_name || (offlineProfile?.onboarded && !existing?.onboarded)) {
        upsertLocalProfile({
          id: authUser.id,
          full_name: name,
          ...(offlineProfile?.onboarded && !existing?.onboarded
            ? {
                goal: offlineProfile.goal,
                period_length: offlineProfile.period_length,
                cycle_length: offlineProfile.cycle_length,
                luteal_phase: offlineProfile.luteal_phase,
                measurement_system: offlineProfile.measurement_system,
                pregnancy_lmp: offlineProfile.pregnancy_lmp,
                onboarded: true,
              }
            : {}),
        });
      }

      if (offlineProfile) {
        wipeLocalUserData(LOCAL_USER_ID);
        await AsyncStorage.removeItem(LOCAL_USER_KEY);
        setLocalUser(null);
      }

      notifyLocalDataChanged();
      syncService.syncPendingData().catch(console.warn);
    } finally {
      setIsRestoring(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      initDatabase();
      syncService.init();
    } catch (e) {
      console.warn('[Auth] Database initialization error:', e);
    }

    const loadLocal = AsyncStorage.getItem(LOCAL_USER_KEY)
      .then((raw) => {
        if (!raw || cancelled) return;
        const parsed = JSON.parse(raw) as LocalUser;
        setLocalUser(parsed);
        syncService.setCurrentUser(LOCAL_USER_ID);
      })
      .catch(() => {});

    if (!isSupabaseConfigured) {
      loadLocal.finally(() => !cancelled && setIsLoading(false));
      return () => {
        cancelled = true;
      };
    }

    const loadSession = supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (cancelled) return;
        setUser(session?.user ?? null);
        if (session?.user) {
          // Don't block the UI on the network; data loads from SQLite immediately.
          handleUserAuthenticated(session.user).catch(console.warn);
        }
      })
      .catch((e) => console.warn('[Auth] getSession error:', e));

    Promise.all([loadLocal, loadSession]).finally(() => !cancelled && setIsLoading(false));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (session?.user) {
        handleUserAuthenticated(session.user).catch(console.warn);
      } else if (event === 'SIGNED_OUT') {
        handledUserId.current = null;
      }
    });

    const offRecovery = onPasswordRecovery(() => setPasswordRecovery(true));

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      offRecovery();
      syncService.destroy();
    };
  }, [handleUserAuthenticated]);

  const startLocalSession = useCallback(async (name: string, email: string | null) => {
    const local: LocalUser = { name: name || 'Friend', email };
    await AsyncStorage.setItem(LOCAL_USER_KEY, JSON.stringify(local));
    const existing = getLocalProfile(LOCAL_USER_ID);
    if (!existing) {
      upsertLocalProfile({ id: LOCAL_USER_ID, full_name: local.name }, 0);
    }
    syncService.setCurrentUser(LOCAL_USER_ID);
    setLocalUser(local);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        setError('Enter your email and password.');
        return false;
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        setError('Enter a valid email address.');
        return false;
      }
      setError(null);

      if (!isSupabaseConfigured) {
        await startLocalSession(cleanEmail.split('@')[0], cleanEmail);
        return true;
      }

      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (authError) {
        setError(friendlyAuthError(authError.message));
        return false;
      }
      if (data.user) await handleUserAuthenticated(data.user);
      return true;
    },
    [handleUserAuthenticated, startLocalSession]
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string, confirmPassword: string) => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = name.trim();
      if (!cleanName || !cleanEmail || !password || !confirmPassword) {
        setError('Fill in every field to continue.');
        return false;
      }
      if (!EMAIL_RE.test(cleanEmail)) {
        setError('Enter a valid email address.');
        return false;
      }
      if (password.length < 8) {
        setError('Use at least 8 characters for your password.');
        return false;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return false;
      }
      setError(null);

      if (!isSupabaseConfigured) {
        await startLocalSession(cleanName, cleanEmail);
        return true;
      }

      const { data, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: cleanName }, emailRedirectTo: AUTH_REDIRECT_URI },
      });
      if (authError) {
        setError(friendlyAuthError(authError.message));
        return false;
      }
      // With email confirmation enabled Supabase returns a user but no session.
      if (!data.session) {
        setNotice(`We sent a confirmation link to ${cleanEmail}. Open it on this phone, then sign in.`);
        return false;
      }
      if (data.user) await handleUserAuthenticated(data.user, cleanName);
      return true;
    },
    [handleUserAuthenticated, startLocalSession]
  );

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Google sign-in needs the cloud service to be configured. You can continue offline instead.');
      return;
    }
    try {
      await performGoogleOAuth();
    } catch (err: any) {
      setError(friendlyAuthError(err?.message || 'Google sign-in failed.'));
    }
  }, []);

  const continueOffline = useCallback(
    async (name: string) => {
      setError(null);
      await startLocalSession(name.trim() || 'Friend', null);
    },
    [startLocalSession]
  );

  const resetPassword = useCallback(async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter your account email above, then tap “Forgot password?”.');
      return false;
    }
    if (!isSupabaseConfigured) {
      setError('Password reset is only available for cloud accounts.');
      return false;
    }
    try {
      await sendPasswordReset(cleanEmail);
      setNotice(`If an account exists for ${cleanEmail}, a reset link is on its way.`);
      return true;
    } catch (err: any) {
      setError(friendlyAuthError(err?.message));
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    setNotice(null);
    await cancelAllScheduledReminders().catch(() => {});
    if (isSupabaseConfigured && user) {
      // Push anything pending before the session goes away.
      await syncService.syncPendingData().catch(() => {});
      await supabase.auth.signOut().catch(() => {});
    }
    if (localUser) {
      // Offline data stays on the device so signing back in offline restores it.
      await AsyncStorage.removeItem(LOCAL_USER_KEY);
    }
    handledUserId.current = null;
    setUser(null);
    setLocalUser(null);
    setNameOverride(null);
    setPasswordRecovery(false);
    syncService.setCurrentUser(null);
  }, [user, localUser]);

  const activeUserId = user?.id || (localUser ? LOCAL_USER_ID : '');

  const updateProfileName = useCallback(
    async (fullName: string) => {
      const clean = fullName.trim();
      if (!clean) throw new Error('Name cannot be empty.');
      setNameOverride(clean);
      if (!activeUserId) return;
      upsertLocalProfile({ id: activeUserId, full_name: clean });
      if (isSupabaseConfigured && user) {
        await supabase.auth.updateUser({ data: { full_name: clean } });
        syncService.syncPendingData().catch(console.warn);
      } else if (localUser) {
        const next = { ...localUser, name: clean };
        setLocalUser(next);
        await AsyncStorage.setItem(LOCAL_USER_KEY, JSON.stringify(next));
      }
    },
    [activeUserId, user, localUser]
  );

  const changePassword = useCallback(
    async (newPassword: string) => {
      if (newPassword.length < 8) throw new Error('Use at least 8 characters for your password.');
      if (!isSupabaseConfigured || !user) throw new Error('Passwords are only used by cloud accounts.');
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(friendlyAuthError(updateError.message));
    },
    [user]
  );

  const deleteAllData = useCallback(async () => {
    if (!activeUserId) return;
    if (user) await syncService.deleteRemoteData(activeUserId);
    wipeLocalUserData(activeUserId);
    await signOut();
  }, [activeUserId, user, signOut]);

  const isAuthenticated = Boolean(user || localUser);
  const userEmail = user?.email || localUser?.email || null;
  const userName =
    nameOverride ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    localUser?.name ||
    (userEmail ? userEmail.split('@')[0] : null);

  const providerType = user?.app_metadata?.provider || user?.identities?.[0]?.provider;
  const authProvider: AuthContextValue['authProvider'] = !user ? 'local' : providerType === 'google' ? 'google' : 'password';

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated,
      isLoading,
      isOfflineMode: Boolean(localUser) && !user,
      isCloudAvailable: isSupabaseConfigured,
      user,
      userId: activeUserId,
      userEmail,
      userName,
      authProvider,
      error,
      notice,
      passwordRecovery,
      isRestoring,
      clearError: () => setError(null),
      clearNotice: () => setNotice(null),
      signIn,
      signUp,
      signInWithGoogle,
      continueOffline,
      resetPassword,
      signOut,
      updateProfileName,
      changePassword,
      finishPasswordRecovery: () => setPasswordRecovery(false),
      deleteAllData,
    }),
    [
      isAuthenticated,
      isLoading,
      localUser,
      user,
      activeUserId,
      userEmail,
      userName,
      authProvider,
      error,
      notice,
      passwordRecovery,
      isRestoring,
      signIn,
      signUp,
      signInWithGoogle,
      continueOffline,
      resetPassword,
      signOut,
      updateProfileName,
      changePassword,
      deleteAllData,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
