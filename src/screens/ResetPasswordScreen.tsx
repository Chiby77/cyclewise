import React, { useState } from 'react';
import { Text } from 'react-native';
import { AuthLayout, Field } from '@/components/AuthLayout';
import { Button, Notice } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

/** Shown after the person opens a password-reset link from their email. */
export function ResetPasswordScreen() {
  const { changePassword, finishPasswordRecovery } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (password !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await changePassword(password);
      setDone(true);
    } catch (e: any) {
      setError(e?.message || 'Could not update your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="You're signed in from your reset link.">
      {done ? (
        <>
          <Notice tone="teal" icon="checkmark-circle-outline">
            Your password has been updated.
          </Notice>
          <Button title="Continue" onPress={finishPasswordRecovery} />
        </>
      ) : (
        <>
          <Field icon="lock-closed-outline" label="New password" value={password} onChangeText={setPassword} secure placeholder="At least 8 characters" textContentType="newPassword" />
          <Field icon="lock-closed-outline" label="Confirm new password" value={confirm} onChangeText={setConfirm} secure placeholder="Type it again" textContentType="newPassword" />
          {error ? <Text className="text-sm font-semibold text-red-600 dark:text-red-400 mb-3">{error}</Text> : null}
          <Button title="Update password" onPress={submit} loading={busy} />
          <Button title="Skip for now" variant="ghost" onPress={finishPasswordRecovery} className="mt-2" />
        </>
      )}
    </AuthLayout>
  );
}
