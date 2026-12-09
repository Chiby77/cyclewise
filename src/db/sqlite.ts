import * as SQLite from 'expo-sqlite';

export type MeasurementSystem = 'SI' | 'Imperial';

export type UserProfile = {
  id: string;
  full_name: string | null;
  goal: string;
  period_length: number;
  cycle_length: number;
  luteal_phase: number;
  measurement_system: MeasurementSystem;
  app_lock_enabled: boolean;
  /** First day of the last menstrual period used for pregnancy mode (yyyy-MM-dd). */
  pregnancy_lmp: string | null;
  onboarded: boolean;
  water_goal_ml: number;
  is_dirty?: number;
  is_deleted?: number;
  updated_at?: string;
};

export type DailyLog = {
  id: string;
  user_id: string;
  log_date: string;
  flow: string | null;
  symptoms: string[];
  moods: string[];
  sex_activity: string[];
  physical_activity: string[];
  other_factors: string[];
  discharge: string | null;
  digestion: string[];
  tests: { pregnancy?: string; ovulation?: string } | null;
  weight: number | null;
  temperature: number | null;
  sleep_minutes: number | null;
  water_ml: number | null;
  note: string | null;
  is_dirty?: number;
  is_deleted?: number;
  updated_at?: string;
};

export const GOALS = ['Track My Cycle', 'Try to conceive', 'Track My Pregnancy'] as const;
export type Goal = (typeof GOALS)[number];

export const DEFAULT_PROFILE_VALUES = {
  goal: 'Track My Cycle' as Goal,
  period_length: 5,
  cycle_length: 28,
  luteal_phase: 14,
  measurement_system: 'SI' as MeasurementSystem,
  app_lock_enabled: false,
  pregnancy_lmp: null as string | null,
  onboarded: false,
  water_goal_ml: 2000,
};

/** Values that mean "no bleeding" in older app versions. */
const NO_FLOW_VALUES = new Set(['', 'None', 'none', 'No flow']);

export function hasFlow(flow: string | null | undefined): boolean {
  return Boolean(flow) && !NO_FLOW_VALUES.has(flow as string);
}

let dbInstance: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('cyclewise.db');
  }
  return dbInstance;
}

const SCHEMA_VERSION = 2;

export function initDatabase() {
  const db = getDatabase();

  db.execSync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT,
      goal TEXT DEFAULT 'Track My Cycle',
      period_length INTEGER DEFAULT 5,
      cycle_length INTEGER DEFAULT 28,
      luteal_phase INTEGER DEFAULT 14,
      measurement_system TEXT DEFAULT 'SI',
      app_lock_enabled INTEGER DEFAULT 0,
      is_dirty INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL,
      flow TEXT,
      symptoms TEXT,
      moods TEXT,
      sex_activity TEXT,
      physical_activity TEXT,
      other_factors TEXT,
      discharge TEXT,
      digestion TEXT,
      tests TEXT,
      weight REAL,
      temperature REAL,
      sleep_minutes INTEGER,
      water_ml INTEGER,
      note TEXT,
      is_dirty INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      updated_at TEXT,
      UNIQUE(user_id, log_date)
    );

    CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date ON daily_logs(user_id, log_date);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_dirty ON daily_logs(is_dirty);
  `);

  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version;');
  const version = row?.user_version ?? 0;

  if (version < 2) {
    const cols = db.getAllSync<{ name: string }>(`PRAGMA table_info(profiles);`).map((c) => c.name);
    if (!cols.includes('pregnancy_lmp')) db.execSync(`ALTER TABLE profiles ADD COLUMN pregnancy_lmp TEXT;`);
    if (!cols.includes('onboarded')) {
      db.execSync(`ALTER TABLE profiles ADD COLUMN onboarded INTEGER DEFAULT 0;`);
      // People upgrading from v1 have already used the app — don't send them through onboarding.
      db.execSync(`UPDATE profiles SET onboarded = 1;`);
    }
    if (!cols.includes('water_goal_ml')) db.execSync(`ALTER TABLE profiles ADD COLUMN water_goal_ml INTEGER DEFAULT 2000;`);
    // v1 saved a default "Light" flow when users opened the log without choosing one. We cannot tell
    // those apart from real entries, so we leave them — but normalise legacy "None" values.
    db.execSync(`UPDATE daily_logs SET flow = NULL WHERE flow IN ('', 'None', 'none');`);
  }

  if (version !== SCHEMA_VERSION) {
    db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  }
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function rowToProfile(row: any): UserProfile {
  return {
    id: row.id,
    full_name: row.full_name ?? null,
    goal: row.goal || DEFAULT_PROFILE_VALUES.goal,
    period_length: row.period_length ?? DEFAULT_PROFILE_VALUES.period_length,
    cycle_length: row.cycle_length ?? DEFAULT_PROFILE_VALUES.cycle_length,
    luteal_phase: row.luteal_phase ?? DEFAULT_PROFILE_VALUES.luteal_phase,
    measurement_system: row.measurement_system === 'Imperial' ? 'Imperial' : 'SI',
    app_lock_enabled: Boolean(row.app_lock_enabled),
    pregnancy_lmp: row.pregnancy_lmp ?? null,
    onboarded: Boolean(row.onboarded),
    water_goal_ml: row.water_goal_ml ?? DEFAULT_PROFILE_VALUES.water_goal_ml,
    is_dirty: row.is_dirty ?? 0,
    is_deleted: row.is_deleted ?? 0,
    updated_at: row.updated_at ?? undefined,
  };
}

function rowToLog(row: any): DailyLog {
  return {
    id: row.id,
    user_id: row.user_id,
    log_date: row.log_date,
    flow: hasFlow(row.flow) ? row.flow : null,
    symptoms: asStringArray(parseJson<unknown>(row.symptoms, [])),
    moods: asStringArray(parseJson<unknown>(row.moods, [])),
    sex_activity: asStringArray(parseJson<unknown>(row.sex_activity, [])),
    physical_activity: asStringArray(parseJson<unknown>(row.physical_activity, [])),
    other_factors: asStringArray(parseJson<unknown>(row.other_factors, [])),
    discharge: row.discharge ?? null,
    digestion: asStringArray(parseJson<unknown>(row.digestion, [])),
    tests: parseJson<DailyLog['tests']>(row.tests, null),
    weight: row.weight ?? null,
    temperature: row.temperature ?? null,
    sleep_minutes: row.sleep_minutes ?? null,
    water_ml: row.water_ml ?? null,
    note: row.note ?? null,
    is_dirty: row.is_dirty ?? 0,
    is_deleted: row.is_deleted ?? 0,
    updated_at: row.updated_at ?? undefined,
  };
}

export function emptyLog(userId: string, logDate: string): DailyLog {
  return {
    id: `${userId}_${logDate}`,
    user_id: userId,
    log_date: logDate,
    flow: null,
    symptoms: [],
    moods: [],
    sex_activity: [],
    physical_activity: [],
    other_factors: [],
    discharge: null,
    digestion: [],
    tests: null,
    weight: null,
    temperature: null,
    sleep_minutes: null,
    water_ml: null,
    note: null,
  };
}

/** True when a log carries no information worth keeping. */
export function isLogEmpty(log: DailyLog): boolean {
  return (
    !hasFlow(log.flow) &&
    log.symptoms.length === 0 &&
    log.moods.length === 0 &&
    log.sex_activity.length === 0 &&
    log.physical_activity.length === 0 &&
    log.other_factors.length === 0 &&
    !log.discharge &&
    log.digestion.length === 0 &&
    !log.tests?.pregnancy &&
    !log.tests?.ovulation &&
    log.weight == null &&
    log.temperature == null &&
    log.sleep_minutes == null &&
    !log.water_ml &&
    !log.note?.trim()
  );
}

// -------------------------------------------------------------
// PROFILES
// -------------------------------------------------------------

export function getLocalProfile(userId: string): UserProfile | null {
  const db = getDatabase();
  const row = db.getFirstSync<any>(`SELECT * FROM profiles WHERE id = ? AND is_deleted = 0 LIMIT 1;`, [userId]);
  return row ? rowToProfile(row) : null;
}

export function upsertLocalProfile(
  profile: Partial<UserProfile> & { id: string },
  isDirty: number = 1,
  updatedAt?: string
): UserProfile {
  const db = getDatabase();
  const existing = getLocalProfile(profile.id);
  const now = updatedAt || new Date().toISOString();
  const pick = <K extends keyof UserProfile>(key: K, fallback: UserProfile[K]): UserProfile[K] =>
    profile[key] !== undefined ? (profile[key] as UserProfile[K]) : existing ? existing[key] : fallback;

  const merged: UserProfile = {
    id: profile.id,
    full_name: pick('full_name', null),
    goal: pick('goal', DEFAULT_PROFILE_VALUES.goal),
    period_length: pick('period_length', DEFAULT_PROFILE_VALUES.period_length),
    cycle_length: pick('cycle_length', DEFAULT_PROFILE_VALUES.cycle_length),
    luteal_phase: pick('luteal_phase', DEFAULT_PROFILE_VALUES.luteal_phase),
    measurement_system: pick('measurement_system', DEFAULT_PROFILE_VALUES.measurement_system),
    app_lock_enabled: pick('app_lock_enabled', DEFAULT_PROFILE_VALUES.app_lock_enabled),
    pregnancy_lmp: pick('pregnancy_lmp', DEFAULT_PROFILE_VALUES.pregnancy_lmp),
    onboarded: pick('onboarded', DEFAULT_PROFILE_VALUES.onboarded),
    water_goal_ml: pick('water_goal_ml', DEFAULT_PROFILE_VALUES.water_goal_ml),
    is_dirty: isDirty,
    is_deleted: 0,
    updated_at: now,
  };

  db.runSync(
    `INSERT INTO profiles (id, full_name, goal, period_length, cycle_length, luteal_phase, measurement_system,
       app_lock_enabled, pregnancy_lmp, onboarded, water_goal_ml, is_dirty, is_deleted, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
     ON CONFLICT(id) DO UPDATE SET
       full_name = excluded.full_name,
       goal = excluded.goal,
       period_length = excluded.period_length,
       cycle_length = excluded.cycle_length,
       luteal_phase = excluded.luteal_phase,
       measurement_system = excluded.measurement_system,
       app_lock_enabled = excluded.app_lock_enabled,
       pregnancy_lmp = excluded.pregnancy_lmp,
       onboarded = excluded.onboarded,
       water_goal_ml = excluded.water_goal_ml,
       is_dirty = excluded.is_dirty,
       is_deleted = 0,
       updated_at = excluded.updated_at;`,
    [
      merged.id,
      merged.full_name,
      merged.goal,
      merged.period_length,
      merged.cycle_length,
      merged.luteal_phase,
      merged.measurement_system,
      merged.app_lock_enabled ? 1 : 0,
      merged.pregnancy_lmp,
      merged.onboarded ? 1 : 0,
      merged.water_goal_ml,
      isDirty,
      now,
    ]
  );

  return merged;
}

// -------------------------------------------------------------
// DAILY LOGS
// -------------------------------------------------------------

export function getLocalDailyLog(userId: string, logDate: string): DailyLog | null {
  const db = getDatabase();
  const row = db.getFirstSync<any>(
    `SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ? AND is_deleted = 0 LIMIT 1;`,
    [userId, logDate]
  );
  return row ? rowToLog(row) : null;
}

/** Includes soft-deleted rows; used by sync to decide whether local data is newer. */
function getAnyLocalDailyLog(userId: string, logDate: string): DailyLog | null {
  const db = getDatabase();
  const row = db.getFirstSync<any>(`SELECT * FROM daily_logs WHERE user_id = ? AND log_date = ? LIMIT 1;`, [
    userId,
    logDate,
  ]);
  return row ? rowToLog(row) : null;
}

export function getAllLocalDailyLogs(userId: string): DailyLog[] {
  const db = getDatabase();
  const rows = db.getAllSync<any>(
    `SELECT * FROM daily_logs WHERE user_id = ? AND is_deleted = 0 ORDER BY log_date ASC;`,
    [userId]
  );
  return rows.map(rowToLog);
}

export function upsertLocalDailyLog(
  log: Partial<DailyLog> & { user_id: string; log_date: string; id?: string },
  isDirty: number = 1,
  updatedAt?: string
): DailyLog {
  const db = getDatabase();
  const existing = getLocalDailyLog(log.user_id, log.log_date);
  const now = updatedAt || new Date().toISOString();
  const base = existing ?? emptyLog(log.user_id, log.log_date);
  const pick = <K extends keyof DailyLog>(key: K): DailyLog[K] =>
    log[key] !== undefined ? (log[key] as DailyLog[K]) : base[key];

  const merged: DailyLog = {
    id: existing?.id || log.id || `${log.user_id}_${log.log_date}`,
    user_id: log.user_id,
    log_date: log.log_date,
    flow: hasFlow(pick('flow')) ? pick('flow') : null,
    symptoms: pick('symptoms') ?? [],
    moods: pick('moods') ?? [],
    sex_activity: pick('sex_activity') ?? [],
    physical_activity: pick('physical_activity') ?? [],
    other_factors: pick('other_factors') ?? [],
    discharge: pick('discharge') ?? null,
    digestion: pick('digestion') ?? [],
    tests: pick('tests') ?? null,
    weight: pick('weight') ?? null,
    temperature: pick('temperature') ?? null,
    sleep_minutes: pick('sleep_minutes') ?? null,
    water_ml: pick('water_ml') ?? null,
    note: pick('note') ?? null,
    is_dirty: isDirty,
    is_deleted: 0,
    updated_at: now,
  };

  db.runSync(
    `INSERT INTO daily_logs (
      id, user_id, log_date, flow, symptoms, moods, sex_activity, physical_activity, other_factors,
      discharge, digestion, tests, weight, temperature, sleep_minutes, water_ml, note, is_dirty, is_deleted, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(user_id, log_date) DO UPDATE SET
      flow = excluded.flow,
      symptoms = excluded.symptoms,
      moods = excluded.moods,
      sex_activity = excluded.sex_activity,
      physical_activity = excluded.physical_activity,
      other_factors = excluded.other_factors,
      discharge = excluded.discharge,
      digestion = excluded.digestion,
      tests = excluded.tests,
      weight = excluded.weight,
      temperature = excluded.temperature,
      sleep_minutes = excluded.sleep_minutes,
      water_ml = excluded.water_ml,
      note = excluded.note,
      is_dirty = excluded.is_dirty,
      is_deleted = 0,
      updated_at = excluded.updated_at;`,
    [
      merged.id,
      merged.user_id,
      merged.log_date,
      merged.flow,
      JSON.stringify(merged.symptoms),
      JSON.stringify(merged.moods),
      JSON.stringify(merged.sex_activity),
      JSON.stringify(merged.physical_activity),
      JSON.stringify(merged.other_factors),
      merged.discharge,
      JSON.stringify(merged.digestion),
      merged.tests ? JSON.stringify(merged.tests) : null,
      merged.weight,
      merged.temperature,
      merged.sleep_minutes,
      merged.water_ml,
      merged.note,
      isDirty,
      now,
    ]
  );

  return merged;
}

/** Soft-delete a day so the deletion can be synced, then purged. */
export function deleteLocalDailyLog(userId: string, logDate: string) {
  const db = getDatabase();
  db.runSync(
    `UPDATE daily_logs SET is_deleted = 1, is_dirty = 1, updated_at = ? WHERE user_id = ? AND log_date = ?;`,
    [new Date().toISOString(), userId, logDate]
  );
}

/** Apply a row pulled from the server unless the local copy has unsynced, newer edits. */
export function applyRemoteDailyLog(remote: DailyLog): boolean {
  const local = getAnyLocalDailyLog(remote.user_id, remote.log_date);
  if (local?.is_dirty && local.updated_at && remote.updated_at && local.updated_at > remote.updated_at) {
    return false;
  }
  upsertLocalDailyLog(remote, 0, remote.updated_at);
  return true;
}

export function applyRemoteProfile(remote: Partial<UserProfile> & { id: string }): boolean {
  const local = getLocalProfile(remote.id);
  if (local?.is_dirty && local.updated_at && remote.updated_at && local.updated_at > remote.updated_at) {
    return false;
  }
  upsertLocalProfile(remote, 0, remote.updated_at);
  return true;
}

/** Remove every trace of a user from this device. */
export function wipeLocalUserData(userId: string) {
  const db = getDatabase();
  db.runSync(`DELETE FROM daily_logs WHERE user_id = ?;`, [userId]);
  db.runSync(`DELETE FROM profiles WHERE id = ?;`, [userId]);
}

/** Move data created in offline mode to a real account after sign-in. */
export function reassignLocalData(fromUserId: string, toUserId: string) {
  if (fromUserId === toUserId) return;
  const db = getDatabase();
  const logs = getAllLocalDailyLogs(fromUserId);
  for (const log of logs) {
    const target = getLocalDailyLog(toUserId, log.log_date);
    if (!target) {
      upsertLocalDailyLog({ ...log, id: `${toUserId}_${log.log_date}`, user_id: toUserId }, 1);
    }
  }
  db.runSync(`DELETE FROM daily_logs WHERE user_id = ?;`, [fromUserId]);
}

// -------------------------------------------------------------
// SYNC ENGINE QUERIES
// -------------------------------------------------------------

export function getDirtyProfiles(userId: string): UserProfile[] {
  const db = getDatabase();
  return db.getAllSync<any>(`SELECT * FROM profiles WHERE is_dirty = 1 AND id = ?;`, [userId]).map(rowToProfile);
}

export function getDirtyDailyLogs(userId: string): DailyLog[] {
  const db = getDatabase();
  return db
    .getAllSync<any>(`SELECT * FROM daily_logs WHERE is_dirty = 1 AND user_id = ?;`, [userId])
    .map(rowToLog);
}

export function markProfileClean(id: string, updatedAt?: string) {
  const db = getDatabase();
  // Only clear the flag if nothing changed while the request was in flight.
  if (updatedAt) {
    db.runSync(`UPDATE profiles SET is_dirty = 0 WHERE id = ? AND updated_at = ?;`, [id, updatedAt]);
  } else {
    db.runSync(`UPDATE profiles SET is_dirty = 0 WHERE id = ?;`, [id]);
  }
}

export function markDailyLogClean(id: string, updatedAt?: string) {
  const db = getDatabase();
  if (updatedAt) {
    db.runSync(`UPDATE daily_logs SET is_dirty = 0 WHERE id = ? AND updated_at = ?;`, [id, updatedAt]);
  } else {
    db.runSync(`UPDATE daily_logs SET is_dirty = 0 WHERE id = ?;`, [id]);
  }
}

export function purgeDeletedDailyLog(id: string) {
  const db = getDatabase();
  db.runSync(`DELETE FROM daily_logs WHERE id = ? AND is_deleted = 1;`, [id]);
}
