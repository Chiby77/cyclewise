import React, { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AuthLayout, Field, Divider } from '@/components/AuthLayout';
import { Button, Notice } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import type { AppNavigationProp } from '@/navigation/types';

function passwordStrength(pw: string): { label: string; score: number } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const label = score <= 1 ? 'Weak' : score <= 3 ? 'Good' : 'Strong';
  return { label, score };
}

export function SignUpScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const c = useColors();
  const { signUp, signInWithGoogle, error, notice, clearError, clearNotice, isCloudAvailable } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState<'signup' | 'google' | null>(null);

  useEffect(() => () => {
    clearError();
    clearNotice();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    if (error) clearError();
  };

  const submit = async () => {
    setBusy('signup');
    try {
      await signUp(name, email, password, confirm);
    } finally {
      setBusy(null);
    }
  };

  const strength = passwordStrength(password);
  const strengthColor = strength.score <= 1 ? '#DC2626' : strength.score <= 3 ? c.amber : c.teal;

  return (
    <AuthLayout title="Create your account" subtitle={isCloudAvailable ? 'Your data is backed up privately and synced.' : 'Set up CycleWise on this phone.'}>
      {notice ? (
        <>
          <Notice tone="teal" icon="mail-unread-outline" title="Check your inbox">
            {notice}
          </Notice>
          <Button title="Go to sign in" variant="secondary" onPress={() => navigation.navigate('SignIn')} className="mb-6" />
        </>
      ) : (
        <>
          <Field icon="person-outline" label="First name" value={name} onChangeText={onChange(setName)} placeholder="Your name" autoCapitalize="words" autoComplete="name" textContentType="givenName" />
          <Field
            icon="mail-outline"
            label="Email"
            value={email}
            onChangeText={onChange(setEmail)}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Field
            icon="lock-closed-outline"
            label="Password"
            value={password}
            onChangeText={onChange(setPassword)}
            placeholder="At least 8 characters"
            secure
            autoComplete="password-new"
            textContentType="newPassword"
          />
          {password ? (
            <View className="flex-row items-center -mt-2 mb-4">
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} className="flex-1 h-1.5 rounded-full mr-1" style={{ backgroundColor: i < strength.score ? strengthColor : c.surface2 }} />
              ))}
              <Text className="text-xs font-bold ml-2" style={{ color: strengthColor }}>
                {strength.label}
              </Text>
            </View>
          ) : null}
          <Field
            icon="lock-closed-outline"
            label="Confirm password"
            value={confirm}
            onChangeText={onChange(setConfirm)}
            placeholder="Type it again"
            secure
            autoComplete="password-new"
            textContentType="newPassword"
          />

          <Pressable
            onPress={() => setAccepted((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: accepted }}
            className="flex-row items-start mb-4"
          >
            <View
              className={`w-6 h-6 rounded-lg border-2 items-center justify-center mr-3 mt-0.5 ${
                accepted ? 'bg-rose border-rose dark:bg-rose-night dark:border-rose-night' : `${tw.border} ${tw.surface}`
              }`}
            >
              {accepted ? <Icon name="checkmark" size={15} color="#FFFFFF" /> : null}
            </View>
            <Text className={`flex-1 text-sm leading-5 ${tw.ink}`}>
              I agree to the{' '}
              <Text className={`font-bold underline ${tw.rose}`} onPress={() => navigation.navigate('Terms')}>
                Terms
              </Text>{' '}
              and{' '}
              <Text className={`font-bold underline ${tw.rose}`} onPress={() => navigation.navigate('PrivacyPolicy')}>
                Privacy Policy
              </Text>
            </Text>
          </Pressable>

          {error ? <Text className="text-sm font-semibold text-red-600 dark:text-red-400 mb-3">{error}</Text> : null}

          <Button title="Create account" onPress={submit} loading={busy === 'signup'} disabled={!accepted || busy === 'google'} />

          {isCloudAvailable ? (
            <>
              <Divider label="OR" />
              <Button
                title="Sign up with Google"
                icon="logo-google"
                variant="outline"
                disabled={!accepted}
                loading={busy === 'google'}
                onPress={async () => {
                  setBusy('google');
                  try {
                    await signInWithGoogle();
                  } finally {
                    setBusy(null);
                  }
                }}
              />
            </>
          ) : null}
        </>
      )}

      <View className="flex-row justify-center mt-6 mb-8">
        <Text className={`text-sm ${tw.muted}`}>Already have an account? </Text>
        <Pressable onPress={() => navigation.navigate('SignIn')} hitSlop={8} accessibilityRole="link">
          <Text className={`text-sm font-bold ${tw.rose}`}>Sign in</Text>
        </Pressable>
      </View>
    </AuthLayout>
  );
}
