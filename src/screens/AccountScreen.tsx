import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Alert, Share } from 'react-native';
import { Screen, Header, Card, SectionTitle, ListRow, Button, Notice, Sheet } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { tw } from '@/theme/tw';
import { syncService, SyncState } from '@/services/syncService';

export function AccountScreen() {
  const { userEmail, userName, authProvider, updateProfileName, changePassword, signOut, deleteAllData, isOfflineMode, isCloudAvailable } = useAuth();
  const { profile, logs } = useHealth();

  const [name, setName] = useState(profile.full_name || userName || '');
  const [nameMsg, setNameMsg] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  const [pwSheet, setPwSheet] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const [deleteSheet, setDeleteSheet] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [sync, setSync] = useState<SyncState>(syncService.getState());
  useEffect(() => syncService.subscribeState(setSync), []);

  const saveName = async () => {
    setSavingName(true);
    setNameMsg(null);
    try {
      await updateProfileName(name);
      setNameMsg('Saved');
    } catch (e: any) {
      setNameMsg(e?.message || 'Could not save your name.');
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async () => {
    setPwMsg(null);
    if (pw !== pw2) return setPwMsg('Passwords do not match.');
    setSavingPw(true);
    try {
      await changePassword(pw);
      setPw('');
      setPw2('');
      setPwSheet(false);
      Alert.alert('Password updated', 'Use your new password next time you sign in.');
    } catch (e: any) {
      setPwMsg(e?.message || 'Could not change your password.');
    } finally {
      setSavingPw(false);
    }
  };

  const exportData = async () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'CycleWise',
      profile: {
        goal: profile.goal,
        period_length: profile.period_length,
        cycle_length: profile.cycle_length,
        luteal_phase: profile.luteal_phase,
        measurement_system: profile.measurement_system,
        pregnancy_lmp: profile.pregnancy_lmp,
      },
      logs: logs.map(({ is_dirty, is_deleted, id, user_id, ...rest }) => rest),
    };
    await Share.share({ title: 'CycleWise data export', message: JSON.stringify(payload, null, 2) }).catch(() => {});
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteAllData();
    } catch (e: any) {
      Alert.alert('Could not delete everything', `${e?.message || 'Please check your connection and try again.'}`);
    } finally {
      setDeleting(false);
    }
  };

  const nameChanged = name.trim() !== (profile.full_name || userName || '');

  return (
    <Screen keyboard header={<Header title="Account & data" />}>
      {isOfflineMode ? (
        <Notice tone="amber" icon="phone-portrait-outline" title="Offline mode">
          Your data is only on this phone.{' '}
          {isCloudAvailable ? 'Sign out, then create an account — everything you’ve logged moves into it automatically.' : ''}
        </Notice>
      ) : null}

      <SectionTitle title="Profile" />
      <Card>
        <Text className={`text-xs font-bold mb-1.5 ${tw.muted}`}>Name</Text>
        <TextInput
          value={name}
          onChangeText={(t: string) => {
            setName(t);
            setNameMsg(null);
          }}
          placeholder="Your name"
          placeholderTextColor="#A89BA4"
          autoCapitalize="words"
          className={tw.input}
          accessibilityLabel="Name"
        />
        {nameMsg ? <Text className={`text-sm mt-2 font-semibold ${nameMsg === 'Saved' ? 'text-teal' : 'text-red-600'}`}>{nameMsg}</Text> : null}
        {nameChanged ? <Button title="Save name" size="sm" onPress={saveName} loading={savingName} className="mt-3 self-start" /> : null}

        {userEmail ? (
          <>
            <Text className={`text-xs font-bold mt-4 mb-1.5 ${tw.muted}`}>Email</Text>
            <Text className={`text-base ${tw.ink}`}>{userEmail}</Text>
            <Text className={`text-xs mt-1 ${tw.muted}`}>
              {authProvider === 'google' ? 'Signed in with Google' : authProvider === 'local' ? 'Offline profile' : 'Signed in with email'}
            </Text>
          </>
        ) : null}
      </Card>

      {authProvider === 'password' ? (
        <Card className="py-1">
          <ListRow icon="key-outline" label="Change password" onPress={() => setPwSheet(true)} last />
        </Card>
      ) : null}

      {!isOfflineMode && isCloudAvailable ? (
        <>
          <SectionTitle title="Backup" />
          <Card className="py-1">
            <ListRow
              icon="cloud-upload-outline"
              label="Back up now"
              description={
                sync.status === 'error'
                  ? `Last attempt failed: ${sync.error}`
                  : sync.lastSyncedAt
                  ? `Last backup ${new Date(sync.lastSyncedAt).toLocaleString()}`
                  : 'Not backed up yet'
              }
              value={sync.status === 'syncing' ? 'Syncing…' : undefined}
              onPress={() => syncService.syncPendingData()}
              last
            />
          </Card>
        </>
      ) : null}

      <SectionTitle title="Your data" />
      <Card className="py-1">
        <ListRow icon="download-outline" label="Export my data" description={`${logs.length} logged day${logs.length === 1 ? '' : 's'} as JSON`} onPress={exportData} />
        <ListRow
          icon="trash-outline"
          label="Delete all my data"
          description={isOfflineMode ? 'Erase everything from this phone' : 'Erase from this phone and your backup'}
          destructive
          onPress={() => {
            setDeleteText('');
            setDeleteSheet(true);
          }}
          last
        />
      </Card>

      <Button title="Sign out" icon="log-out-outline" variant="danger" onPress={() => signOut()} className="mt-2" />

      <Sheet visible={pwSheet} onClose={() => setPwSheet(false)} title="Change password" footer={<Button title="Update password" onPress={savePassword} loading={savingPw} />}>
        <TextInput value={pw} onChangeText={setPw} secureTextEntry placeholder="New password (8+ characters)" placeholderTextColor="#A89BA4" className={`${tw.input} mb-3`} textContentType="newPassword" />
        <TextInput value={pw2} onChangeText={setPw2} secureTextEntry placeholder="Confirm new password" placeholderTextColor="#A89BA4" className={tw.input} textContentType="newPassword" />
        {pwMsg ? <Text className="text-sm mt-2 font-semibold text-red-600">{pwMsg}</Text> : null}
      </Sheet>

      <Sheet
        visible={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        title="Delete all data?"
        footer={
          <Button
            title="Delete everything"
            variant="danger"
            disabled={deleteText.trim().toUpperCase() !== 'DELETE'}
            loading={deleting}
            onPress={confirmDelete}
          />
        }
      >
        <Text className={`text-sm leading-5 mb-4 ${tw.ink}`}>
          This permanently erases your periods, logs and settings{isOfflineMode ? ' from this phone' : ' from this phone and from your backup'}, then
          signs you out. It can't be undone. Consider exporting first.
        </Text>
        <Text className={`text-xs font-bold mb-1.5 ${tw.muted}`}>Type DELETE to confirm</Text>
        <TextInput value={deleteText} onChangeText={setDeleteText} autoCapitalize="characters" placeholder="DELETE" placeholderTextColor="#A89BA4" className={tw.input} />
        <View className="h-2" />
      </Sheet>
    </Screen>
  );
}
