import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colorScheme } from 'nativewind';
import { getThemeColors, ThemeColors } from '@/theme/colors';

export type ThemePreference = 'system' | 'light' | 'dark';

type ThemeContextValue = {
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  isDark: boolean;
  themeColors: ThemeColors;
};

const THEME_STORAGE_KEY = '@cyclewise_theme_preference';
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useRNColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') setThemePreferenceState(saved);
      })
      .catch(() => {});
  }, []);

  const isDark = themePreference === 'dark' || (themePreference === 'system' && systemScheme === 'dark');

  // tailwind.config uses darkMode: 'class', so NativeWind must be told which scheme to render.
  // Without this the `dark:` classes never switched when the user picked a theme in Settings.
  useEffect(() => {
    try {
      colorScheme.set(isDark ? 'dark' : 'light');
    } catch (e) {
      console.warn('[Theme] Unable to set color scheme:', e);
    }
  }, [isDark]);

  const setThemePreference = useCallback(async (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    await AsyncStorage.setItem(THEME_STORAGE_KEY, pref);
  }, []);

  const themeColors = useMemo(() => getThemeColors(isDark), [isDark]);

  const value = useMemo(
    () => ({ themePreference, setThemePreference, isDark, themeColors }),
    [themePreference, setThemePreference, isDark, themeColors]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}

/** Shortcut for icon/SVG colours that can't use class names. */
export function useColors() {
  return useTheme().themeColors;
}
