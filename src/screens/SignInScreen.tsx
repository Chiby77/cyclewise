import React, { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AuthLayout, Field, Divider } from '@/components/AuthLayout';
import { Button, Notice, Sheet } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { tw } from '@/theme/tw';
import type { AppNavigationProp } from '@/navigation/types';

export function SignInScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const { signIn, signInWithGoogle, continueOffline, resetPassword, error, notice, clearError, clearNotice, isCloudAvailable } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'signin' | 'google' | 'reset' | 'offline' | null>(null);
  const [offlineSheet, setOfflineSheet] = useState(false);
  const [offlineName, setOfflineName] = useState('');

  useEffect(() => () => {
    clearError();
    clearNotice();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<unknown>) => {
    setBusy(kind);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const onChange = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    if (error) clearError();
    if (notice) clearNotice();
  };

  return (
    <AuthLayout title="Welcome back" subtitle={isCloudAvailable ? 'Sign in to sync your data across devices.' : 'Sign in to continue.'}>
      {notice ? (
        <Notice tone="teal" icon="mail-outline">
          {notice}
        </Notice>
      ) : null}

      <Field
        icon="mail-outline"
        label="Email"
        value={email}
        onChangeText={onChange(setEmail)}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <Field
        icon="lock-closed-outline"
        label="Password"
        value={password}
        onChangeText={onChange(setPassword)}
        placeholder="Your password"
        secure
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => run('signin', () => signIn(email, password))}
      />

      {isCloudAvailable ? (
        <Pressable
          onPress={() => run('reset', () => resetPassword(email))}
          className="self-end -mt-2 mb-4 active:opacity-60"
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text className={`text-sm font-bold ${tw.rose}`}>{busy === 'reset' ? 'Sending…' : 'Forgot password?'}</Text>
        </Pressable>
      ) : null}

      {error ? <Text className="text-sm font-semibold text-red-600 dark:text-red-400 mb-3">{error}</Text> : null}

      <Button title="Sign in" onPress={() => run('signin', () => signIn(email, password))} loading={busy === 'signin'} disabled={!!busy && busy !== 'signin'} />

      {isCloudAvailable ? (
        <>
          <Divider label="OR" />
          <Button
            title="Continue with Google"
            icon="logo-google"
            variant="outline"
            onPress={() => run('google', signInWithGoogle)}
            loading={busy === 'google'}
          />
        </>
      ) : null}

      <Pressable onPress={() => setOfflineSheet(true)} className="items-center mt-5 py-2 active:opacity-60" accessibilityRole="button">
        <Text className={`text-sm font-bold ${tw.ink}`}>Use without an account</Text>
        <Text className={`text-xs mt-0.5 ${tw.muted}`}>Data stays only on this phone</Text>
      </Pressable>

      <View className="flex-row justify-center mt-4 mb-8">
        <Text className={`text-sm ${tw.muted}`}>New to CycleWise? </Text>
        <Pressable onPress={() => navigation.navigate('SignUp')} hitSlop={8} accessibilityRole="link">
          <Text className={`text-sm font-bold ${tw.rose}`}>Create an account</Text>
        </Pressable>
      </View>

      <Sheet
        visible={offlineSheet}
        onClose={() => setOfflineSheet(false)}
        title="Use offline"
        footer={
          <Button
            title="Continue"
            loading={busy === 'offline'}
            onPress={() =>
              run('offline', async () => {
                await continueOffline(offlineName);
                setOfflineSheet(false);
              })
            }
          />
        }
      >
        <Text className={`text-sm leading-5 mb-4 ${tw.muted}`}>
          Everything you log stays on this phone and isn't backed up. If you lose or reset your phone, your data goes with it.
          You can create an account later — your data will move across.
        </Text>
        <Field
          icon="person-outline"
          label="What should we call you? (optional)"
          value={offlineName}
          onChangeText={setOfflineName}
          placeholder="Your first name"
          autoCapitalize="words"
        />
      </Sheet>
    </AuthLayout>
  );
}
