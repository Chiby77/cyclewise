import React, { useEffect, useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { Screen, Header, Card, ListRow, Notice } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { checkBiometricSupport, authenticateWithBiometrics, BiometricStatus } from '@/services/biometrics';

export function LockAppScreen() {
  const c = useColors();
  const { profile, updateProfile } = useHealth();
  const locked = profile.app_lock_enabled;
  const [support, setSupport] = useState<BiometricStatus | null>(null);

  useEffect(() => {
    checkBiometricSupport().then(setSupport);
  }, []);

  const toggle = async (value: boolean) => {
    const s = support ?? (await checkBiometricSupport());
    if (value && !s.canLock) {
      Alert.alert(
        'Set up a screen lock first',
        'App Lock uses your phone’s fingerprint, face unlock or PIN. Add one in your phone’s settings, then come back.'
      );
      return;
    }
    const ok = await authenticateWithBiometrics(value ? 'Confirm to turn on App Lock' : 'Confirm to turn off App Lock');
    if (ok) updateProfile({ app_lock_enabled: value });
  };

  return (
    <Screen header={<Header title="App lock" />}>
      <View className="items-center py-6">
        <View className={`w-20 h-20 rounded-full items-center justify-center ${tw.roseSoftBg}`}>
          <Icon name={locked ? 'lock-closed' : 'lock-open-outline'} size={34} color={c.rose} />
        </View>
        <Text className={`text-base text-center mt-4 px-6 leading-6 ${tw.ink}`}>
          Ask for your {support?.label ?? 'fingerprint, face or PIN'} every time CycleWise opens, so no one else can see your
          health data.
        </Text>
      </View>
      <Card className="py-1">
        <ListRow icon="finger-print" label="Require unlock" description={locked ? 'On' : 'Off'} toggle={{ value: locked, onChange: toggle }} last />
      </Card>
      {support && !support.canLock ? (
        <Notice tone="amber" icon="warning-outline">
          Your phone doesn’t have a screen lock set up, so App Lock can’t be turned on yet.
        </Notice>
      ) : null}
      <Text className={`text-xs px-2 leading-4 ${tw.muted}`}>
        CycleWise also locks again whenever you leave the app. Your data never leaves your phone during unlocking — it’s handled
        by your phone’s secure hardware.
      </Text>
    </Screen>
  );
}
