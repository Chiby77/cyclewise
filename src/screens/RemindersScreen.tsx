import React, { useEffect, useState } from 'react';
import { View, Text, Linking } from 'react-native';
import { Screen, Header, Card, SectionTitle, ListRow, Notice, Segmented, Sheet, Button, Stepper } from '@/components/ui';
import { useHealth } from '@/context/HealthContext';
import { tw } from '@/theme/tw';
import {
  DEFAULT_REMINDERS,
  ReminderSettings,
  TimeOfDay,
  formatTime,
  getReminderSettings,
  hasNotificationPermission,
  requestNotificationPermissions,
  saveReminderSettings,
  syncCycleReminders,
  syncDailyReminders,
} from '@/services/notifications';

type TimeKey = 'dailyLogTime' | 'pillTime';

export function RemindersScreen() {
  const { model, status, isPregnancyMode } = useHealth();
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_REMINDERS);
  const [permission, setPermission] = useState<boolean | null>(null);
  const [timeSheet, setTimeSheet] = useState<TimeKey | null>(null);
  const [draftTime, setDraftTime] = useState<TimeOfDay>({ hour: 9, minute: 0 });

  useEffect(() => {
    getReminderSettings().then(setSettings);
    hasNotificationPermission().then(setPermission);
  }, []);

  const apply = async (next: ReminderSettings, turningOn: boolean) => {
    if (turningOn) {
      const granted = await requestNotificationPermissions();
      setPermission(granted);
      if (!granted) return;
    }
    setSettings(next);
    await saveReminderSettings(next);
    await Promise.all([
      syncDailyReminders(next),
      syncCycleReminders(
        {
          nextPeriodStart: model.nextPeriodStart,
          fertileStart: status.fertileStart,
          ovulation: status.ovulation,
          isPregnancyMode,
        },
        next
      ),
    ]);
  };

  const toggle = (key: keyof ReminderSettings) => (value: boolean) => apply({ ...settings, [key]: value }, value);

  const openTime = (key: TimeKey) => {
    setDraftTime(settings[key]);
    setTimeSheet(key);
  };

  return (
    <Screen header={<Header title="Reminders" />}>
      {permission === false ? (
        <Notice
          tone="amber"
          icon="notifications-off-outline"
          title="Notifications are off"
          action="Open settings"
          onAction={() => Linking.openSettings().catch(() => {})}
        >
          Allow notifications for CycleWise so your reminders can reach you.
        </Notice>
      ) : null}

      {isPregnancyMode ? (
        <Notice tone="teal" icon="information-circle-outline">
          Period and fertility reminders are paused while pregnancy mode is on.
        </Notice>
      ) : null}

      <SectionTitle title="Cycle" />
      <Card className="py-1">
        <ListRow
          icon="water-outline"
          label="Period is coming"
          description="A heads-up before your next period, plus a nudge on the day"
          toggle={{ value: settings.periodReminder, onChange: toggle('periodReminder') }}
        />
        {settings.periodReminder ? (
          <View className="py-3">
            <Text className={`text-sm mb-2 ${tw.muted}`}>Remind me</Text>
            <Segmented
              options={['1', '2', '3', '5'] as const}
              labels={{ '1': '1 day', '2': '2 days', '3': '3 days', '5': '5 days' }}
              value={String(settings.periodDaysBefore) as '1' | '2' | '3' | '5'}
              onChange={(v) => apply({ ...settings, periodDaysBefore: Number(v) }, false)}
            />
          </View>
        ) : null}
        <ListRow
          icon="leaf-outline"
          iconColor="#12A594"
          label="Fertile window"
          description="The day before it starts"
          toggle={{ value: settings.fertileReminder, onChange: toggle('fertileReminder') }}
        />
        <ListRow
          icon="ellipse-outline"
          iconColor="#7C5CFA"
          label="Ovulation day"
          description="On your predicted ovulation day"
          toggle={{ value: settings.ovulationReminder, onChange: toggle('ovulationReminder') }}
          last
        />
      </Card>

      <SectionTitle title="Daily" />
      <Card className="py-1">
        <ListRow
          icon="create-outline"
          label="Daily check-in"
          description="A gentle prompt to log how you feel"
          toggle={{ value: settings.dailyLogReminder, onChange: toggle('dailyLogReminder') }}
        />
        {settings.dailyLogReminder ? <ListRow label="Time" value={formatTime(settings.dailyLogTime)} onPress={() => openTime('dailyLogTime')} /> : null}
        <ListRow
          icon="medical-outline"
          label="Birth control pill"
          description="Same time every day"
          toggle={{ value: settings.pillReminder, onChange: toggle('pillReminder') }}
        />
        {settings.pillReminder ? <ListRow label="Time" value={formatTime(settings.pillTime)} onPress={() => openTime('pillTime')} /> : null}
        <ListRow
          icon="water"
          iconColor="#3B82F6"
          label="Drink water"
          description="At 10 AM, 1 PM, 4 PM and 7 PM"
          toggle={{ value: settings.waterReminder, onChange: toggle('waterReminder') }}
          last
        />
      </Card>

      <Text className={`text-xs px-2 leading-4 ${tw.muted}`}>
        Reminders are scheduled on this phone. Notification text never includes details of what you logged.
      </Text>

      <Sheet
        visible={timeSheet !== null}
        onClose={() => setTimeSheet(null)}
        title="Reminder time"
        footer={
          <Button
            title={`Remind me at ${formatTime(draftTime)}`}
            onPress={() => {
              if (timeSheet) apply({ ...settings, [timeSheet]: draftTime }, false);
              setTimeSheet(null);
            }}
          />
        }
      >
        <Stepper
          label="Hour"
          value={draftTime.hour}
          unit=""
          min={0}
          max={23}
          formatValue={(h) => formatTime({ hour: h, minute: 0 }).replace(':00', '')}
          onChange={(hour) => setDraftTime((t) => ({ ...t, hour }))}
        />
        <Stepper
          label="Minute"
          value={draftTime.minute}
          unit=""
          min={0}
          max={45}
          step={15}
          formatValue={(m) => `:${m < 10 ? `0${m}` : m}`}
          onChange={(minute) => setDraftTime((t) => ({ ...t, minute }))}
        />
      </Sheet>
    </Screen>
  );
}
