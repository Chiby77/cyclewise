import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, Share, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Screen, Card, SectionTitle, ListRow, Segmented, Stepper, Sheet, Button, Badge } from '@/components/ui';
import { Icon, type IconName } from '@/components/Icon';
import { PadReminderModal } from '@/components/PadReminderModal';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import type { AppNavigationProp } from '@/navigation/types';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { useTheme, useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { GOALS, Goal } from '@/db/sqlite';
import { addDaysKey, formatMedium } from '@/lib/dates';
import { lmpFromDueDate, getPregnancyStatus } from '@/lib/cycleEngine';
import { syncService, SyncState } from '@/services/syncService';
import { formatMetric } from '@/lib/units';
import { APP_VERSION } from '@/constants/app';

const GOAL_META: Record<Goal, { icon: IconName; label: string }> = {
  'Track My Cycle': { icon: 'water-outline', label: 'Track my cycle' },
  'Try to conceive': { icon: 'heart-outline', label: 'Get pregnant' },
  'Track My Pregnancy': { icon: 'body-outline', label: 'Pregnancy' },
};

function useSyncState() {
  const [state, setState] = useState<SyncState>(syncService.getState());
  useEffect(() => syncService.subscribeState(setState), []);
  return state;
}

function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function ProfileScreen() {
  const navigation = useNavigation<AppNavigationProp>();
  const c = useColors();
  const { userName, userEmail, signOut, isOfflineMode } = useAuth();
  const { profile, updateProfile, model, today, status } = useHealth();
  const { themePreference, setThemePreference } = useTheme();
  const sync = useSyncState();

  const [cycleSheet, setCycleSheet] = useState(false);
  const [padSheet, setPadSheet] = useState(false);
  const [lmpSheet, setLmpSheet] = useState(false);
  const [dueSheet, setDueSheet] = useState(false);
  const [draft, setDraft] = useState({ period: profile.period_length, cycle: profile.cycle_length, luteal: profile.luteal_phase });

  const name = profile.full_name || userName || 'You';
  const initial = name.trim().charAt(0).toUpperCase() || 'C';
  const goal = (GOALS as readonly string[]).includes(profile.goal) ? (profile.goal as Goal) : 'Track My Cycle';
  const pregnancy = profile.pregnancy_lmp ? getPregnancyStatus(profile.pregnancy_lmp, today) : null;

  const openCycleSheet = () => {
    setDraft({ period: profile.period_length, cycle: profile.cycle_length, luteal: profile.luteal_phase });
    setCycleSheet(true);
  };

  const syncLabel = isOfflineMode
    ? 'Stored on this phone only'
    : sync.status === 'syncing'
    ? 'Syncing…'
    : sync.status === 'error'
    ? 'Sync problem — will retry'
    : sync.status === 'offline'
    ? 'Offline — changes saved on phone'
    : sync.status === 'disabled'
    ? 'Stored on this phone only'
    : `Backed up ${timeAgo(sync.lastSyncedAt)}`;

  const confirmSignOut = () =>
    Alert.alert(
      'Sign out?',
      isOfflineMode
        ? 'Your data stays on this phone. Continue offline again to get back to it.'
        : 'Your data is backed up and will be here when you sign back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
      ]
    );

  const version = APP_VERSION;

  return (
    <Screen tabBarPadding>
      <SafeAreaView edges={['top']}>
        <Pressable
          onPress={() => navigation.navigate('Account')}
          accessibilityRole="button"
          accessibilityLabel="Open account settings"
          className="flex-row items-center pt-3 pb-4 active:opacity-70"
        >
          <View className={`w-16 h-16 rounded-full items-center justify-center mr-4 ${tw.roseBg}`}>
            <Text className="text-2xl font-black text-white">{initial}</Text>
          </View>
          <View className="flex-1">
            <Text className={`text-xl font-extrabold ${tw.ink}`} numberOfLines={1}>
              {name}
            </Text>
            <Text className={`text-sm ${tw.muted}`} numberOfLines={1}>
              {userEmail || 'Offline mode'}
            </Text>
            <View className="flex-row items-center mt-1">
              <Icon
                name={isOfflineMode || sync.status === 'disabled' ? 'phone-portrait-outline' : sync.status === 'error' ? 'cloud-offline-outline' : 'cloud-done-outline'}
                size={13}
                color={sync.status === 'error' ? c.amber : c.teal}
                style={{ marginRight: 4 }}
              />
              <Text className={`text-xs font-semibold ${tw.muted}`}>{syncLabel}</Text>
            </View>
          </View>
          <Icon name="chevron-forward" size={18} color={c.muted} />
        </Pressable>
      </SafeAreaView>

      <SectionTitle title="My goal" />
      <View className="flex-row gap-2 mb-3">
        {GOALS.map((g) => {
          const active = goal === g;
          return (
            <Pressable
              key={g}
              onPress={() => updateProfile({ goal: g })}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              className={`flex-1 py-4 px-2 rounded-3xl items-center border-2 ${
                active ? 'border-rose dark:border-rose-night bg-rose-soft dark:bg-rose-night-soft' : `${tw.surface} ${tw.border}`
              }`}
            >
              <Icon name={GOAL_META[g].icon} size={24} color={active ? c.rose : c.muted} />
              <Text className={`text-xs font-bold mt-2 text-center ${active ? tw.rose : tw.ink}`}>{GOAL_META[g].label}</Text>
            </Pressable>
          );
        })}
      </View>

      {goal === 'Track My Pregnancy' ? (
        <Card className="py-1">
          <ListRow
            icon="calendar-outline"
            label="First day of last period"
            value={profile.pregnancy_lmp ? formatMedium(profile.pregnancy_lmp) : model.currentCycleStart ? `${formatMedium(model.currentCycleStart)} (logged)` : 'Not set'}
            onPress={() => setLmpSheet(true)}
          />
          <ListRow
            icon="gift-outline"
            label="Due date"
            value={pregnancy ? formatMedium(pregnancy.dueDate) : 'Not set'}
            onPress={() => setDueSheet(true)}
            last
          />
        </Card>
      ) : null}

      <SectionTitle title="Cycle" />
      <Card className="py-1">
        <ListRow
          icon="water-outline"
          label="Period & cycle length"
          description={
            model.learnedFromHistory
              ? `Learned from your logs: ${model.avgPeriodLength}-day period, ${model.avgCycleLength}-day cycle`
              : 'Used until you’ve logged a couple of cycles'
          }
          value={`${profile.period_length} / ${profile.cycle_length}d`}
          onPress={openCycleSheet}
        />
        <ListRow icon="calendar-outline" label="Edit period dates" onPress={() => navigation.navigate('LogPeriod')} />
        <ListRow icon="analytics-outline" label="Cycle details" onPress={() => navigation.navigate('CycleInfo')} last />
      </Card>

      <SectionTitle title="Reminders" />
      <Card className="py-1">
        <ListRow icon="notifications-outline" label="Reminders" description="Period, fertile window, pill, water, daily log" onPress={() => navigation.navigate('Reminders')} />
        <ListRow
          icon="time-outline"
          label="Pad / tampon / cup"
          description={status.isOnPeriod ? 'Active during your period' : 'Change reminders during your period'}
          onPress={() => setPadSheet(true)}
          last
        />
      </Card>

      <SectionTitle title="Preferences" />
      <Card>
        <Text className={`text-[15px] font-semibold mb-2 ${tw.ink}`}>Units</Text>
        <Segmented
          options={['SI', 'Imperial'] as const}
          labels={{ SI: 'Metric (kg, °C, ml)', Imperial: 'US (lb, °F, oz)' }}
          value={profile.measurement_system}
          onChange={(v) => updateProfile({ measurement_system: v })}
        />
        <Text className={`text-[15px] font-semibold mt-4 mb-2 ${tw.ink}`}>Appearance</Text>
        <Segmented
          options={['system', 'light', 'dark'] as const}
          labels={{ system: 'Auto', light: 'Light', dark: 'Dark' }}
          value={themePreference}
          onChange={setThemePreference}
        />
        <Stepper
          label="Daily water goal"
          value={profile.water_goal_ml}
          unit=""
          min={500}
          max={5000}
          step={250}
          formatValue={(v) => formatMetric(profile.measurement_system, 'water', v)}
          onChange={(v) => updateProfile({ water_goal_ml: v })}
        />
      </Card>

      <SectionTitle title="Privacy & data" />
      <Card className="py-1">
        <ListRow
          icon="lock-closed-outline"
          label="App lock"
          value={profile.app_lock_enabled ? 'On' : 'Off'}
          onPress={() => navigation.navigate('LockApp')}
        />
        <ListRow icon="document-text-outline" label="Report for my doctor" onPress={() => navigation.navigate('ExportReport')} />
        <ListRow icon="person-circle-outline" label="Account & data" onPress={() => navigation.navigate('Account')} last />
      </Card>

      <SectionTitle title="Support" />
      <Card className="py-1">
        <ListRow
          icon="mail-outline"
          label="Contact support"
          onPress={() =>
            Linking.openURL(`mailto:support@bluewavetech.com?subject=${encodeURIComponent(`CycleWise ${version} feedback`)}`).catch(() =>
              Alert.alert('Contact support', 'Email us at support@bluewavetech.com')
            )
          }
        />
        <ListRow
          icon="share-social-outline"
          label="Share CycleWise"
          onPress={() => Share.share({ message: 'I track my cycle with CycleWise — private, simple and smart. Try it!' }).catch(() => {})}
        />
        <ListRow icon="settings-outline" label="Notification settings" onPress={() => Linking.openSettings().catch(() => {})} />
        <ListRow icon="document-outline" label="Terms of use" onPress={() => navigation.navigate('Terms')} />
        <ListRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => navigation.navigate('PrivacyPolicy')} last />
      </Card>

      <Button title="Sign out" icon="log-out-outline" variant="danger" onPress={confirmSignOut} className="mt-2" />
      <View className="items-center mt-4">
        <Badge label={`CycleWise ${version}`} tone="muted" />
      </View>

      {/* Sheets */}
      <Sheet
        visible={cycleSheet}
        onClose={() => setCycleSheet(false)}
        title="Cycle settings"
        footer={
          <Button
            title="Save"
            onPress={() => {
              updateProfile({ period_length: draft.period, cycle_length: draft.cycle, luteal_phase: draft.luteal });
              setCycleSheet(false);
            }}
          />
        }
      >
        <Text className={`text-sm mb-2 ${tw.muted}`}>
          These are starting points. Once you've logged two or more periods, CycleWise uses your real averages instead.
        </Text>
        <Stepper label="Period length" value={draft.period} unit="days" min={1} max={15} onChange={(v) => setDraft((d) => ({ ...d, period: v }))} />
        <Stepper
          label="Cycle length"
          description="First day of one period to the first day of the next"
          value={draft.cycle}
          unit="days"
          min={18}
          max={60}
          onChange={(v) => setDraft((d) => ({ ...d, cycle: v }))}
        />
        <Stepper
          label="Luteal phase"
          description="Ovulation to next period. Most people: 12–14 days"
          value={draft.luteal}
          unit="days"
          min={8}
          max={18}
          onChange={(v) => setDraft((d) => ({ ...d, luteal: v }))}
        />
      </Sheet>

      <PadReminderModal visible={padSheet} onClose={() => setPadSheet(false)} isPeriodActive={status.isOnPeriod} />

      <DatePickerSheet
        visible={lmpSheet}
        onClose={() => setLmpSheet(false)}
        title="Last period started"
        description="The first day of your last period before pregnancy."
        value={profile.pregnancy_lmp ?? model.currentCycleStart}
        maxDate={today}
        minDate={addDaysKey(today, -300)}
        onChange={(d) => updateProfile({ pregnancy_lmp: d })}
      />
      <DatePickerSheet
        visible={dueSheet}
        onClose={() => setDueSheet(false)}
        title="Due date"
        description="From your scan or midwife. We'll work out your weeks from it."
        value={pregnancy?.dueDate ?? null}
        minDate={today}
        maxDate={addDaysKey(today, 300)}
        onChange={(d) => updateProfile({ pregnancy_lmp: lmpFromDueDate(d) })}
      />
    </Screen>
  );
}
