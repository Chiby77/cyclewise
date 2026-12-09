import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import {
  DailyLog,
  UserProfile,
  DEFAULT_PROFILE_VALUES,
  emptyLog,
  getAllLocalDailyLogs,
  getLocalProfile,
  hasFlow,
  isLogEmpty,
  upsertLocalDailyLog,
  upsertLocalProfile,
  deleteLocalDailyLog,
} from '@/db/sqlite';
import { syncService, subscribeToSyncUpdates } from '@/services/syncService';
import {
  buildCycleModel,
  getDayInfo,
  getPregnancyStatus,
  getTodayStatus,
  CycleModel,
  DayInfo,
  PregnancyStatus,
  TodayStatus,
} from '@/lib/cycleEngine';
import { DateKey, addDaysKey, todayKey } from '@/lib/dates';
import { syncCycleReminders } from '@/services/notifications';
import { cancelPadReminders, getPadReminderConfig, scheduleNextChangeReminder } from '@/services/padReminderService';
import { updateWidgetData } from '@/services/widgetService';

type HealthContextValue = {
  today: DateKey;
  profile: UserProfile;
  /** False until a profile row exists on this device for the current user. */
  profileExists: boolean;
  updateProfile: (updates: Partial<UserProfile>) => void;
  logs: DailyLog[];
  getLog: (date: DateKey) => DailyLog;
  saveLog: (date: DateKey, updates: Partial<DailyLog>) => DailyLog | null;
  clearLog: (date: DateKey) => void;
  periodDates: DateKey[];
  setPeriodDates: (dates: DateKey[]) => void;
  /** Mark a period starting on `start`, filling the expected length up to today. */
  logPeriodStart: (start: DateKey) => void;
  model: CycleModel;
  status: TodayStatus;
  dayInfo: (date: DateKey) => DayInfo;
  pregnancy: PregnancyStatus | null;
  isPregnancyMode: boolean;
  refresh: () => void;
};

const HealthContext = createContext<HealthContextValue | undefined>(undefined);

function defaultProfile(id: string, name: string | null): UserProfile {
  return { id, full_name: name, ...DEFAULT_PROFILE_VALUES };
}

export function HealthProvider({ children }: { children: React.ReactNode }) {
  const { userId, userName } = useAuth();
  const [today, setToday] = useState<DateKey>(() => todayKey());
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [profile, setProfile] = useState<UserProfile>(() => defaultProfile('', null));
  const [profileExists, setProfileExists] = useState(false);

  const load = useCallback(() => {
    if (!userId) {
      setLogs([]);
      setProfile(defaultProfile('', null));
      setProfileExists(false);
      return;
    }
    try {
      setLogs(getAllLocalDailyLogs(userId));
      const stored = getLocalProfile(userId);
      setProfile(stored ?? defaultProfile(userId, userName));
      setProfileExists(Boolean(stored));
    } catch (e) {
      console.warn('[Health] load error:', e);
    }
  }, [userId, userName]);

  useEffect(() => {
    load();
    return subscribeToSyncUpdates(load);
  }, [load]);

  // Keep "today" correct when the app is left open overnight or resumed the next day.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setToday(todayKey());
        syncService.syncPendingData().catch(() => {});
      }
    });
    const timer = setInterval(() => setToday(todayKey()), 60 * 1000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  const logsByDate = useMemo(() => {
    const map = new Map<DateKey, DailyLog>();
    logs.forEach((l) => map.set(l.log_date, l));
    return map;
  }, [logs]);

  const periodDates = useMemo(() => logs.filter((l) => hasFlow(l.flow)).map((l) => l.log_date), [logs]);

  const model = useMemo(
    () =>
      buildCycleModel(
        periodDates,
        { periodLength: profile.period_length, cycleLength: profile.cycle_length, lutealPhase: profile.luteal_phase },
        today
      ),
    [periodDates, profile.period_length, profile.cycle_length, profile.luteal_phase, today]
  );

  const status = useMemo(() => getTodayStatus(model, today), [model, today]);
  const dayInfo = useCallback((date: DateKey) => getDayInfo(model, date, today), [model, today]);

  const isPregnancyMode = profile.goal === 'Track My Pregnancy';
  const pregnancy = useMemo(() => {
    if (!isPregnancyMode) return null;
    const lmp = profile.pregnancy_lmp || model.currentCycleStart;
    return lmp ? getPregnancyStatus(lmp, today) : null;
  }, [isPregnancyMode, profile.pregnancy_lmp, model.currentCycleStart, today]);

  const afterWrite = useCallback(() => {
    load();
    syncService.syncPendingData().catch(console.warn);
  }, [load]);

  const updateProfile = useCallback(
    (updates: Partial<UserProfile>) => {
      if (!userId) return;
      const updated = upsertLocalProfile({ id: userId, ...updates });
      setProfile(updated);
      setProfileExists(true);
      syncService.syncPendingData().catch(console.warn);
    },
    [userId]
  );

  const getLog = useCallback(
    (date: DateKey) => logsByDate.get(date) ?? emptyLog(userId || 'guest', date),
    [logsByDate, userId]
  );

  const saveLog = useCallback(
    (date: DateKey, updates: Partial<DailyLog>) => {
      if (!userId) return null;
      const merged = { ...getLog(date), ...updates };
      if (isLogEmpty(merged)) {
        if (logsByDate.has(date)) deleteLocalDailyLog(userId, date);
        afterWrite();
        return null;
      }
      const saved = upsertLocalDailyLog({ ...updates, user_id: userId, log_date: date });
      afterWrite();
      return saved;
    },
    [userId, getLog, logsByDate, afterWrite]
  );

  const clearLog = useCallback(
    (date: DateKey) => {
      if (!userId) return;
      deleteLocalDailyLog(userId, date);
      afterWrite();
    },
    [userId, afterWrite]
  );

  const setPeriodDates = useCallback(
    (dates: DateKey[]) => {
      if (!userId) return;
      const next = new Set(dates.filter((d) => d <= today));
      const current = new Set(periodDates);
      for (const d of current) {
        if (!next.has(d)) {
          const merged = { ...getLog(d), flow: null };
          if (isLogEmpty(merged)) deleteLocalDailyLog(userId, d);
          else upsertLocalDailyLog({ user_id: userId, log_date: d, flow: null });
        }
      }
      for (const d of next) {
        if (!current.has(d)) upsertLocalDailyLog({ user_id: userId, log_date: d, flow: 'Medium' });
      }
      afterWrite();
    },
    [userId, today, periodDates, getLog, afterWrite]
  );

  const logPeriodStart = useCallback(
    (start: DateKey) => {
      const days: DateKey[] = [];
      for (let i = 0; i < model.avgPeriodLength; i++) {
        const d = addDaysKey(start, i);
        if (d > today) break;
        days.push(d);
      }
      setPeriodDates(Array.from(new Set([...periodDates, ...days])));
    },
    [model.avgPeriodLength, today, periodDates, setPeriodDates]
  );

  // ---- Side effects that depend on predictions ----
  useEffect(() => {
    if (!userId) return;
    syncCycleReminders({
      nextPeriodStart: model.nextPeriodStart,
      fertileStart: status.fertileStart,
      ovulation: status.ovulation,
      isPregnancyMode,
    }).catch(() => {});
  }, [userId, model.nextPeriodStart, status.fertileStart, status.ovulation, isPregnancyMode]);

  const todayFlow = logsByDate.get(today)?.flow ?? null;
  const isHeavyToday = todayFlow === 'Heavy' || todayFlow === 'Blood Clots';
  useEffect(() => {
    if (!userId) return;
    if (!status.isOnPeriod) {
      cancelPadReminders().catch(() => {});
      return;
    }
    getPadReminderConfig()
      .then((cfg) => (cfg.enabled ? scheduleNextChangeReminder(cfg, isHeavyToday) : undefined))
      .catch(() => {});
  }, [userId, status.isOnPeriod, isHeavyToday]);

  useEffect(() => {
    if (!userId) return;
    updateWidgetData({
      currentCycleDay: status.cycleDay ?? 0,
      waterIntake: logsByDate.get(today)?.water_ml ?? 0,
      waterGoal: profile.water_goal_ml,
    }).catch(() => {});
  }, [userId, status.cycleDay, logsByDate, today, profile.water_goal_ml]);

  const value = useMemo<HealthContextValue>(
    () => ({
      today,
      profile,
      profileExists,
      updateProfile,
      logs,
      getLog,
      saveLog,
      clearLog,
      periodDates,
      setPeriodDates,
      logPeriodStart,
      model,
      status,
      dayInfo,
      pregnancy,
      isPregnancyMode,
      refresh: load,
    }),
    [
      today,
      profile,
      profileExists,
      updateProfile,
      logs,
      getLog,
      saveLog,
      clearLog,
      periodDates,
      setPeriodDates,
      logPeriodStart,
      model,
      status,
      dayInfo,
      pregnancy,
      isPregnancyMode,
      load,
    ]
  );

  return <HealthContext.Provider value={value}>{children}</HealthContext.Provider>;
}

export function useHealth() {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth must be used within a HealthProvider');
  return ctx;
}
