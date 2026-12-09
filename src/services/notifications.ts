import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { fromKey, addDaysKey, DateKey } from '@/lib/dates';

/**
 * All local reminders live here. Nothing asks for notification permission at
 * launch — we only prompt when the person switches a reminder on.
 */

export type TimeOfDay = { hour: number; minute: number };

export type ReminderSettings = {
  periodReminder: boolean;
  periodDaysBefore: number;
  fertileReminder: boolean;
  ovulationReminder: boolean;
  dailyLogReminder: boolean;
  dailyLogTime: TimeOfDay;
  waterReminder: boolean;
  pillReminder: boolean;
  pillTime: TimeOfDay;
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  periodReminder: true,
  periodDaysBefore: 2,
  fertileReminder: true,
  ovulationReminder: false,
  dailyLogReminder: false,
  dailyLogTime: { hour: 20, minute: 0 },
  waterReminder: false,
  pillReminder: false,
  pillTime: { hour: 9, minute: 0 },
};

const SETTINGS_KEY = '@cyclewise_reminder_settings';
const CHANNEL_ID = 'reminders';

const IDS = {
  period: 'cyclewise-period-alert',
  periodDay: 'cyclewise-period-day',
  fertile: 'cyclewise-fertile-alert',
  ovulation: 'cyclewise-ovulation-alert',
  dailyLog: 'cyclewise-daily-log',
  pill: 'cyclewise-pill',
  water: (h: number) => `cyclewise-water-${h}`,
  legacyWater: 'cyclewise-water-reminder',
};
const WATER_HOURS = [10, 13, 16, 19];

export function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'CycleWise reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#E8467C',
    }).catch((err) => console.warn('[Notifications] Channel setup error:', err));
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch (error) {
    console.warn('[Notifications] Permission request error:', error);
    return false;
  }
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_REMINDERS, ...JSON.parse(raw) } : DEFAULT_REMINDERS;
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

async function cancel(id: string) {
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

async function scheduleAt(id: string, date: Date, title: string, body: string, data: Record<string, unknown>) {
  await cancel(id);
  if (date.getTime() <= Date.now()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: true, data },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
    } as Notifications.DateTriggerInput,
  });
}

async function scheduleDaily(id: string, time: TimeOfDay, title: string, body: string, data: Record<string, unknown>) {
  await cancel(id);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: true, data },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: time.hour,
      minute: time.minute,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
    } as Notifications.DailyTriggerInput,
  });
}

function at9am(key: DateKey): Date {
  const d = fromKey(key);
  d.setHours(9, 0, 0, 0);
  return d;
}

export type CycleReminderInput = {
  nextPeriodStart: DateKey | null;
  fertileStart: DateKey | null;
  ovulation: DateKey | null;
  isPregnancyMode: boolean;
};

let lastCycleSignature = '';

/** Re-schedule the prediction-based alerts. Cheap to call: it skips work when nothing changed. */
export async function syncCycleReminders(input: CycleReminderInput, settingsArg?: ReminderSettings): Promise<void> {
  try {
    const settings = settingsArg ?? (await getReminderSettings());
    const signature = JSON.stringify({ input, settings });
    if (signature === lastCycleSignature) return;
    if (!(await hasNotificationPermission())) return;
    lastCycleSignature = signature;

    const { nextPeriodStart, fertileStart, ovulation, isPregnancyMode } = input;
    const off = isPregnancyMode;

    if (!off && settings.periodReminder && nextPeriodStart) {
      const before = settings.periodDaysBefore;
      await scheduleAt(
        IDS.period,
        at9am(addDaysKey(nextPeriodStart, -before)),
        `Period expected in ${before} day${before === 1 ? '' : 's'} 🌸`,
        'Pack a pad, tampon or cup so you’re ready.',
        { type: 'period_approaching', screen: 'Home' }
      );
      await scheduleAt(
        IDS.periodDay,
        at9am(nextPeriodStart),
        'Your period may start today',
        'Tap to log it when it arrives — it keeps your predictions accurate.',
        { type: 'period_today', screen: 'LogPeriod' }
      );
    } else {
      await cancel(IDS.period);
      await cancel(IDS.periodDay);
    }

    if (!off && settings.fertileReminder && fertileStart) {
      await scheduleAt(
        IDS.fertile,
        at9am(addDaysKey(fertileStart, -1)),
        'Fertile window starts tomorrow ✨',
        'Your chance of pregnancy is higher for the next six days.',
        { type: 'fertile_window', screen: 'Home' }
      );
    } else {
      await cancel(IDS.fertile);
    }

    if (!off && settings.ovulationReminder && ovulation) {
      await scheduleAt(
        IDS.ovulation,
        at9am(ovulation),
        'Predicted ovulation day',
        'Today is your most fertile day this cycle.',
        { type: 'ovulation', screen: 'Home' }
      );
    } else {
      await cancel(IDS.ovulation);
    }
  } catch (error) {
    console.warn('[Notifications] Failed to schedule cycle alerts:', error);
  }
}

/** Re-schedule repeating reminders (daily log, pill, water). */
export async function syncDailyReminders(settingsArg?: ReminderSettings): Promise<void> {
  try {
    const settings = settingsArg ?? (await getReminderSettings());
    await cancel(IDS.legacyWater);
    if (!(await hasNotificationPermission())) return;

    if (settings.dailyLogReminder) {
      await scheduleDaily(
        IDS.dailyLog,
        settings.dailyLogTime,
        'How are you feeling today?',
        'Take 10 seconds to log your mood and symptoms.',
        { type: 'daily_log', screen: 'SymptomsLog' }
      );
    } else {
      await cancel(IDS.dailyLog);
    }

    if (settings.pillReminder) {
      await scheduleDaily(IDS.pill, settings.pillTime, 'Pill reminder 💊', 'Time to take your pill.', {
        type: 'pill',
      });
    } else {
      await cancel(IDS.pill);
    }

    for (const h of WATER_HOURS) {
      if (settings.waterReminder) {
        await scheduleDaily(IDS.water(h), { hour: h, minute: 0 }, 'Time to hydrate 💧', 'Have a glass of water and log it.', {
          type: 'water',
          screen: 'Home',
        });
      } else {
        await cancel(IDS.water(h));
      }
    }
  } catch (error) {
    console.warn('[Notifications] Failed to schedule daily reminders:', error);
  }
}

export async function cancelAllScheduledReminders(): Promise<void> {
  lastCycleSignature = '';
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

export function formatTime({ hour, minute }: TimeOfDay): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${minute < 10 ? `0${minute}` : minute} ${hour < 12 ? 'AM' : 'PM'}`;
}
