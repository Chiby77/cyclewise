import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, AppState, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mascot } from '@/components/Mascot';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { authenticateWithBiometrics } from '@/services/biometrics';
import { tw } from '@/theme/tw';

/**
 * Covers the app with a lock screen when App Lock is on. The navigation tree stays
 * mounted underneath so unlocking returns the person exactly where they were.
 */
export function AppLockOverlay({ children }: { children: React.ReactNode }) {
  const { profile, profileExists } = useHealth();
  const c = useColors();
  const lockEnabled = profileExists && profile.app_lock_enabled;
  const [isLocked, setIsLocked] = useState(false);
  const isPrompting = useRef(false);
  const lockedOnLaunch = useRef(false);
  const lastState = useRef(AppState.currentState);

  const attemptUnlock = useCallback(async () => {
    if (isPrompting.current) return;
    isPrompting.current = true;
    try {
      if (await authenticateWithBiometrics('Unlock CycleWise')) setIsLocked(false);
    } finally {
      // The OS prompt briefly makes the app "inactive"; wait for that to settle.
      setTimeout(() => {
        isPrompting.current = false;
      }, 600);
    }
  }, []);

  // Lock once on launch (not when the person switches the setting on mid-session).
  useEffect(() => {
    if (lockEnabled && !lockedOnLaunch.current) {
      lockedOnLaunch.current = true;
      setIsLocked(true);
      attemptUnlock();
    }
    if (!lockEnabled) setIsLocked(false);
  }, [lockEnabled, attemptUnlock]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: string) => {
      // Only lock after a real trip to the background — the biometric prompt itself
      // causes active → inactive → active on iOS, which used to cause a lock loop.
      if (lockEnabled && !isPrompting.current && next === 'background') setIsLocked(true);
      if (lockEnabled && lastState.current === 'background' && next === 'active') attemptUnlock();
      lastState.current = next;
    });
    return () => sub.remove();
  }, [lockEnabled, attemptUnlock]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {isLocked && lockEnabled ? (
        <View style={StyleSheet.absoluteFill} className={tw.canvas}>
          <SafeAreaView className="flex-1 items-center justify-between px-6 py-10">
            <View className="items-center mt-16">
              <View className={`w-24 h-24 rounded-full items-center justify-center mb-5 ${tw.roseSoftBg}`}>
                <Icon name="lock-closed" size={40} color={c.rose} />
              </View>
              <Text className={`text-2xl font-extrabold ${tw.ink}`}>CycleWise is locked</Text>
              <Text className={`text-sm text-center mt-2 leading-5 ${tw.muted}`}>
                Your cycle and health data are protected. Unlock to continue.
              </Text>
            </View>
            <Mascot />
            <Button title="Unlock" icon="finger-print" onPress={attemptUnlock} className="w-full" />
          </SafeAreaView>
        </View>
      ) : null}
    </View>
  );
}
