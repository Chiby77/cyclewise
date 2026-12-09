import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  getDirtyProfiles,
  getDirtyDailyLogs,
  markProfileClean,
  markDailyLogClean,
  purgeDeletedDailyLog,
  applyRemoteDailyLog,
  applyRemoteProfile,
  UserProfile,
  DailyLog,
} from '@/db/sqlite';

/** Watermarks are stored per user so switching accounts never skips data. */
const lastSyncKey = (userId: string) => `@cyclewise_last_sync_time:${userId}`;

/** Columns added in v2. If the server hasn't been migrated yet we retry without them. */
const PROFILE_V2_COLUMNS = ['pregnancy_lmp', 'onboarded', 'water_goal_ml'] as const;

export type SyncState = {
  status: 'idle' | 'syncing' | 'error' | 'offline' | 'disabled';
  lastSyncedAt: string | null;
  error: string | null;
};

type SyncListener = () => void;
const syncListeners = new Set<SyncListener>();

export function subscribeToSyncUpdates(listener: SyncListener) {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

/** Tell every screen that local data changed outside of the normal save path. */
export function notifyLocalDataChanged() {
  notifySyncListeners();
}

function notifySyncListeners() {
  syncListeners.forEach((l) => {
    try {
      l();
    } catch (e) {
      console.warn('[SyncService] listener error:', e);
    }
  });
}

function toRemoteProfile(p: UserProfile, includeV2: boolean) {
  const base: Record<string, unknown> = {
    id: p.id,
    full_name: p.full_name,
    goal: p.goal,
    period_length: p.period_length,
    cycle_length: p.cycle_length,
    luteal_phase: p.luteal_phase,
    measurement_system: p.measurement_system,
    app_lock_enabled: p.app_lock_enabled,
    updated_at: p.updated_at || new Date().toISOString(),
  };
  if (includeV2) {
    base.pregnancy_lmp = p.pregnancy_lmp;
    base.onboarded = p.onboarded;
    base.water_goal_ml = p.water_goal_ml;
  }
  return base;
}

function toRemoteLog(log: DailyLog) {
  return {
    id: log.id,
    user_id: log.user_id,
    log_date: log.log_date,
    flow: log.flow,
    symptoms: log.symptoms,
    moods: log.moods,
    sex_activity: log.sex_activity,
    physical_activity: log.physical_activity,
    other_factors: log.other_factors,
    discharge: log.discharge,
    digestion: log.digestion,
    tests: log.tests,
    weight: log.weight,
    temperature: log.temperature,
    sleep_minutes: log.sleep_minutes,
    water_ml: log.water_ml,
    note: log.note,
    updated_at: log.updated_at || new Date().toISOString(),
  };
}

function fromRemoteLog(rl: any): DailyLog {
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return {
    id: rl.id,
    user_id: rl.user_id,
    log_date: rl.log_date,
    flow: rl.flow ?? null,
    symptoms: arr(rl.symptoms),
    moods: arr(rl.moods),
    sex_activity: arr(rl.sex_activity),
    physical_activity: arr(rl.physical_activity),
    other_factors: arr(rl.other_factors),
    discharge: rl.discharge ?? null,
    digestion: arr(rl.digestion),
    tests: rl.tests && typeof rl.tests === 'object' ? rl.tests : null,
    weight: rl.weight ?? null,
    temperature: rl.temperature ?? null,
    sleep_minutes: rl.sleep_minutes ?? null,
    water_ml: rl.water_ml ?? null,
    note: rl.note ?? null,
    updated_at: rl.updated_at,
  };
}

function fromRemoteProfile(rp: any): Partial<UserProfile> & { id: string } {
  const out: Partial<UserProfile> & { id: string } = {
    id: rp.id,
    full_name: rp.full_name ?? null,
    goal: rp.goal ?? undefined,
    period_length: rp.period_length ?? undefined,
    cycle_length: rp.cycle_length ?? undefined,
    luteal_phase: rp.luteal_phase ?? undefined,
    measurement_system: rp.measurement_system === 'Imperial' ? 'Imperial' : 'SI',
    app_lock_enabled: Boolean(rp.app_lock_enabled),
    updated_at: rp.updated_at,
  };
  if ('pregnancy_lmp' in rp) out.pregnancy_lmp = rp.pregnancy_lmp ?? null;
  // A server profile without the v2 column belongs to someone who already used the app.
  out.onboarded = 'onboarded' in rp && rp.onboarded !== null ? Boolean(rp.onboarded) : true;
  if ('water_goal_ml' in rp && rp.water_goal_ml) out.water_goal_ml = rp.water_goal_ml;
  return out;
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === 'PGRST204' || error.code === '42703' || /column/i.test(error.message || '');
}

class SyncService {
  private running: Promise<void> | null = null;
  private rerunRequested = false;
  private isOnline = true;
  private currentUserId: string | null = null;
  private unsubscribeNetInfo: (() => void) | null = null;
  private serverSupportsV2 = true;
  private state: SyncState = {
    status: isSupabaseConfigured ? 'idle' : 'disabled',
    lastSyncedAt: null,
    error: null,
  };
  private stateListeners = new Set<(s: SyncState) => void>();

  init() {
    if (this.unsubscribeNetInfo) return;
    this.unsubscribeNetInfo = NetInfo.addEventListener((netState: NetInfoState) => {
      const online = Boolean(netState.isConnected && netState.isInternetReachable !== false);
      const wasOffline = !this.isOnline;
      this.isOnline = online;
      if (!online) this.setState({ status: 'offline' });
      if (online && wasOffline) {
        this.setState({ status: 'idle' });
        this.syncPendingData().catch(console.warn);
      }
    });
  }

  destroy() {
    this.unsubscribeNetInfo?.();
    this.unsubscribeNetInfo = null;
  }

  getState() {
    return this.state;
  }

  subscribeState(listener: (s: SyncState) => void) {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private setState(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    this.stateListeners.forEach((l) => l(this.state));
  }

  setCurrentUser(userId: string | null) {
    this.currentUserId = userId;
    if (userId) {
      AsyncStorage.getItem(lastSyncKey(userId))
        .then((v) => this.setState({ lastSyncedAt: v }))
        .catch(() => {});
    } else {
      this.setState({ lastSyncedAt: null, error: null });
    }
  }

  /** Only real Supabase users sync; offline-mode users stay on the device. */
  private canSync(): boolean {
    return Boolean(
      isSupabaseConfigured && this.isOnline && this.currentUserId && !this.currentUserId.startsWith('local-')
    );
  }

  /**
   * Push local changes then pull remote changes. Calls made while a sync is running
   * are coalesced into one follow-up run so no edit is left behind.
   */
  syncPendingData(): Promise<void> {
    if (!this.canSync()) return Promise.resolve();
    if (this.running) {
      this.rerunRequested = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.rerunRequested = false;
        await this.runOnce();
      } while (this.rerunRequested && this.canSync());
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async pushProfile(profile: UserProfile) {
    let { error } = await supabase.from('profiles').upsert(toRemoteProfile(profile, this.serverSupportsV2));
    if (error && this.serverSupportsV2 && isMissingColumnError(error)) {
      console.warn('[SyncService] Server profile table is missing v2 columns — run supabase/schema.sql.');
      this.serverSupportsV2 = false;
      ({ error } = await supabase.from('profiles').upsert(toRemoteProfile(profile, false)));
    }
    if (error) throw new Error(error.message);
    markProfileClean(profile.id, profile.updated_at);
  }

  private async runOnce() {
    const userId = this.currentUserId;
    if (!userId) return;
    this.setState({ status: 'syncing', error: null });

    try {
      // ---- PUSH ----
      for (const profile of getDirtyProfiles(userId)) {
        await this.pushProfile(profile);
      }

      const dirtyLogs = getDirtyDailyLogs(userId);
      const deletions = dirtyLogs.filter((l) => l.is_deleted);
      const upserts = dirtyLogs.filter((l) => !l.is_deleted);

      for (const log of deletions) {
        const { error } = await supabase
          .from('daily_logs')
          .delete()
          .eq('user_id', userId)
          .eq('log_date', log.log_date);
        if (error) throw new Error(error.message);
        purgeDeletedDailyLog(log.id);
      }

      // Batch upserts to keep request count low on slow connections.
      for (let i = 0; i < upserts.length; i += 50) {
        const batch = upserts.slice(i, i + 50);
        const { error } = await supabase
          .from('daily_logs')
          .upsert(batch.map(toRemoteLog));
        if (error) throw new Error(error.message);
        batch.forEach((l) => markDailyLogClean(l.id, l.updated_at));
      }

      // ---- PULL ----
      const lastSync = await AsyncStorage.getItem(lastSyncKey(userId));
      let watermark = lastSync;

      let profileQuery = supabase.from('profiles').select('*').eq('id', userId);
      if (lastSync) profileQuery = profileQuery.gt('updated_at', lastSync);
      const { data: remoteProfiles, error: profileErr } = await profileQuery;
      if (profileErr) throw new Error(profileErr.message);
      for (const rp of remoteProfiles ?? []) {
        applyRemoteProfile(fromRemoteProfile(rp));
        if (rp.updated_at && (!watermark || rp.updated_at > watermark)) watermark = rp.updated_at;
      }

      let logsQuery = supabase.from('daily_logs').select('*').eq('user_id', userId);
      if (lastSync) logsQuery = logsQuery.gt('updated_at', lastSync);
      const { data: remoteLogs, error: logsErr } = await logsQuery;
      if (logsErr) throw new Error(logsErr.message);
      for (const rl of remoteLogs ?? []) {
        applyRemoteDailyLog(fromRemoteLog(rl));
        if (rl.updated_at && (!watermark || rl.updated_at > watermark)) watermark = rl.updated_at;
      }

      // Use the newest *server* timestamp we've seen, not the device clock, so clock skew can't hide rows.
      if (watermark) await AsyncStorage.setItem(lastSyncKey(userId), watermark);
      const now = new Date().toISOString();
      this.setState({ status: 'idle', lastSyncedAt: now, error: null });
      notifySyncListeners();
    } catch (err: any) {
      console.warn('[SyncService] Sync error:', err?.message || err);
      this.setState({ status: 'error', error: err?.message || 'Sync failed' });
    }
  }

  /** Full download after sign-in. Local unsynced edits are preserved. */
  async restoreUserData(userId: string): Promise<void> {
    this.setCurrentUser(userId);
    if (!this.canSync()) return;
    await AsyncStorage.removeItem(lastSyncKey(userId));
    await this.syncPendingData();
  }

  /** Delete every log and the profile row on the server for the signed-in user. */
  async deleteRemoteData(userId: string): Promise<void> {
    if (!isSupabaseConfigured || userId.startsWith('local-')) return;
    const { error: logErr } = await supabase.from('daily_logs').delete().eq('user_id', userId);
    if (logErr) throw new Error(logErr.message);
    const { error: profErr } = await supabase.from('profiles').delete().eq('id', userId);
    if (profErr) throw new Error(profErr.message);
    await AsyncStorage.removeItem(lastSyncKey(userId));
  }
}

export const syncService = new SyncService();

export { PROFILE_V2_COLUMNS };
