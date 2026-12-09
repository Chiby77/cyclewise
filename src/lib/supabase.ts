import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://placeholder-cyclewise.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

export const isSupabaseConfigured =
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) &&
  !process.env.EXPO_PUBLIC_SUPABASE_URL?.includes('placeholder');

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

export const AUTH_REDIRECT_URI = AuthSession.makeRedirectUri({ scheme: 'cyclewise', path: 'auth-callback' });

function getUrlParam(urlStr: string, param: string): string | null {
  const match = urlStr.match(new RegExp(`[#?&]${param}=([^&#]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

type RecoveryListener = () => void;
const recoveryListeners = new Set<RecoveryListener>();

/** Fired when the user opens a password-reset link. */
export function onPasswordRecovery(listener: RecoveryListener) {
  recoveryListeners.add(listener);
  return () => {
    recoveryListeners.delete(listener);
  };
}

const handledUrls = new Set<string>();

/**
 * Completes OAuth / magic-link / password-reset redirects. Handles both the PKCE `code`
 * flow and the legacy implicit flow with tokens in the URL fragment. Each URL is only
 * processed once, because both the auth session result and the global Linking listener
 * can deliver the same redirect.
 */
export async function handleOAuthCallbackUrl(url: string) {
  if (!url || handledUrls.has(url) || !isSupabaseConfigured) return;
  const code = getUrlParam(url, 'code');
  const accessToken = getUrlParam(url, 'access_token');
  const refreshToken = getUrlParam(url, 'refresh_token');
  const errorDescription = getUrlParam(url, 'error_description');
  if (!code && !accessToken && !errorDescription) return;
  handledUrls.add(url);

  if (errorDescription) throw new Error(errorDescription.replace(/\+/g, ' '));

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  } else if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw error;
  }

  if (getUrlParam(url, 'type') === 'recovery' || url.includes('reset-password')) {
    recoveryListeners.forEach((l) => l());
  }
}

// Global deep-link listener (cold start + while running).
Linking.getInitialURL()
  .then((url) => url && handleOAuthCallbackUrl(url))
  .catch((e) => console.warn('[Supabase] initial URL error:', e?.message || e));

Linking.addEventListener('url', ({ url }) => {
  handleOAuthCallbackUrl(url).catch((e) => console.warn('[Supabase] callback error:', e?.message || e));
});

/** Google sign-in through the system browser. */
export async function performGoogleOAuth(): Promise<boolean> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: AUTH_REDIRECT_URI, skipBrowserRedirect: true },
  });
  if (error || !data?.url) throw error || new Error('Could not start Google sign-in.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT_URI);
  if (result.type === 'success' && result.url) {
    await handleOAuthCallbackUrl(result.url);
    return true;
  }
  return false;
}

export async function sendPasswordReset(email: string) {
  const redirectTo = AuthSession.makeRedirectUri({ scheme: 'cyclewise', path: 'reset-password' });
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}
