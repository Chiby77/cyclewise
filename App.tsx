import '@/lib/expoPolyfill';
import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { RootNavigator } from '@/navigation/RootNavigator';
import type { RootStackParamList } from '@/navigation/types';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { HealthProvider } from '@/context/HealthContext';
import { AppLockOverlay } from '@/components/AppLockOverlay';
import { setupNotifications, syncDailyReminders } from '@/services/notifications';
import { initSentry, Sentry } from '@/lib/sentry';
import './global.css';

SplashScreen.preventAutoHideAsync().catch(() => {});
initSentry();
setupNotifications();

const navigationRef = createNavigationContainerRef<RootStackParamList>();
const NOTIFICATION_ROUTES = new Set(['Home', 'SymptomsLog', 'LogPeriod']);

function openFromNotification(response: Notifications.NotificationResponse | null) {
  const screen = response?.notification?.request?.content?.data?.screen;
  if (typeof screen !== 'string' || !NOTIFICATION_ROUTES.has(screen)) return;
  const go = () => {
    if (!navigationRef.isReady()) return false;
    try {
      if (screen === 'Home') navigationRef.navigate('MainTabs', { screen: 'Home' });
      else navigationRef.navigate(screen as 'SymptomsLog' | 'LogPeriod');
    } catch {
      // Route not available yet (e.g. still on the sign-in screen) — ignore.
    }
    return true;
  };
  if (!go()) setTimeout(go, 800);
}

function MainApp() {
  const { isDark, themeColors } = useTheme();
  const readyOnce = useRef(false);

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme : DefaultTheme).colors,
      background: themeColors.canvas,
      card: themeColors.surface,
      primary: themeColors.rose,
      text: themeColors.ink,
      border: themeColors.line,
    },
  };

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: themeColors.canvas }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationContainer
        ref={navigationRef}
        theme={navTheme}
        onReady={() => {
          if (readyOnce.current) return;
          readyOnce.current = true;
          SplashScreen.hideAsync().catch(() => {});
          const getLast = (Notifications as any).getLastNotificationResponseAsync;
          if (typeof getLast === 'function') getLast().then(openFromNotification).catch(() => {});
        }}
      >
        <AppLockOverlay>
          <RootNavigator />
        </AppLockOverlay>
      </NavigationContainer>
    </View>
  );
}

function App() {
  useEffect(() => {
    // Re-arm repeating reminders (only if the user already granted permission — never prompts).
    syncDailyReminders().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <HealthProvider>
            <MainApp />
          </HealthProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default Sentry.wrap(App);
