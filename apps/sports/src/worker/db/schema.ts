
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const garminToken = sqliteTable('garmin_token', {
  id: integer('id').primaryKey(),
  token: text('token').notNull(),
  expiresAt: text('expires_at').notNull(),
});

export const activities = sqliteTable(
  'activities',
  {
    id: integer('id').primaryKey(),
    typeKey: text('type_key').notNull(),
    name: text('name'),
    startLocal: text('start_local').notNull(),
    startUtc: text('start_utc').notNull(),
    durationS: real('duration_s').notNull(),
    movingDurationS: real('moving_duration_s'),
    distanceM: real('distance_m').notNull().default(0),
    avgSpeedMps: real('avg_speed_mps'),
    avgHr: real('avg_hr'),
    maxHr: real('max_hr'),
    elevationGainM: real('elevation_gain_m'),
    hrZone1S: real('hr_zone1_s'),
    hrZone2S: real('hr_zone2_s'),
    hrZone3S: real('hr_zone3_s'),
    hrZone4S: real('hr_zone4_s'),
    hrZone5S: real('hr_zone5_s'),
    trainingLoad: real('training_load'),
    aerobicTe: real('aerobic_te'),
    anaerobicTe: real('anaerobic_te'),
    vo2max: real('vo2max'),
    startLat: real('start_lat'),
    startLon: real('start_lon'),
    fastest1kS: real('fastest_1k_s'),
    fastest5kS: real('fastest_5k_s'),
    fastest10kS: real('fastest_10k_s'),
    fastest21kS: real('fastest_21k_s'),
    splitSummaries: text('split_summaries', { mode: 'json' }),
    raw: text('raw', { mode: 'json' }),
  },
  (t) => [index('activities_start_local').on(t.startLocal)],
);

export const activityDetails = sqliteTable('activity_details', {
  activityId: integer('activity_id').primaryKey(),
  detail: text('detail', { mode: 'json' }).notNull(),
  fetchedAt: text('fetched_at').notNull(),
});

export const activityWeather = sqliteTable('activity_weather', {
  activityId: integer('activity_id').primaryKey(),
  tempC: real('temp_c'),
  apparentC: real('apparent_c'),
  humidity: real('humidity'),
  dewPointC: real('dew_point_c'),
  windKmh: real('wind_kmh'),
  code: integer('code'),
  fetchedAt: text('fetched_at').notNull(),
});

export const dailyMetrics = sqliteTable('daily_metrics', {
  date: text('date').primaryKey(),
  restingHr: real('resting_hr'),
  stressAvg: real('stress_avg'),
  steps: integer('steps'),
  bbMin: integer('bb_min'),
  bbMax: integer('bb_max'),
  bbCharged: integer('bb_charged'),
  bbDrained: integer('bb_drained'),
  bbLatest: integer('bb_latest'),
  bbLatestAt: text('bb_latest_at'),
  sleepTotalS: integer('sleep_total_s'),
  sleepDeepS: integer('sleep_deep_s'),
  sleepLightS: integer('sleep_light_s'),
  sleepRemS: integer('sleep_rem_s'),
  sleepAwakeS: integer('sleep_awake_s'),
  sleepScore: integer('sleep_score'),
  hrvLastNight: integer('hrv_last_night'),
  hrvWeeklyAvg: integer('hrv_weekly_avg'),
  hrvStatus: text('hrv_status'),
  vo2max: real('vo2max'),
});

export const bodyComposition = sqliteTable('body_composition', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  measuredAt: text('measured_at').notNull(),
  weightKg: real('weight_kg').notNull(),
  fatPct: real('fat_pct'),
  visceralFat: real('visceral_fat'),
  bmi: real('bmi'),
  muscleKg: real('muscle_kg'),
  boneKg: real('bone_kg'),
  bmrKcal: real('bmr_kcal'),
  bodyAge: real('body_age'),
  waterPct: real('water_pct'),
  skeletalMusclePct: real('skeletal_muscle_pct'),
  proteinPct: real('protein_pct'),
  note: text('note'),
  // Fitdays import (migration 0004)
  subcutaneousFatPct: real('subcutaneous_fat_pct'),
  fatMassKg: real('fat_mass_kg'),
  fatFreeMassKg: real('fat_free_mass_kg'),
  skeletalMuscleKg: real('skeletal_muscle_kg'),
  muscleRatePct: real('muscle_rate_pct'),
  proteinMassKg: real('protein_mass_kg'),
  waterKg: real('water_kg'),
  asmi: real('asmi'),
  bodyScore: real('body_score'),
  obesityPct: real('obesity_pct'),
  targetWeightKg: real('target_weight_kg'),
  weightControlKg: real('weight_control_kg'),
  fatControlKg: real('fat_control_kg'),
  muscleControlKg: real('muscle_control_kg'),
  source: text('source', { enum: ['manual', 'fitdays'] }).notNull().default('manual'),
  /** JSON: BodyExtras (ranges, segments, impedance, raw row). */
  extras: text('extras'),
}, (t) => [uniqueIndex('body_measured_at_uq').on(t.measuredAt)]);

export const races = sqliteTable('races', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  date: text('date').notNull(),
  distanceM: real('distance_m').notNull().default(21097.5),
  targetS: real('target_s').notNull(),
  location: text('location'),
  status: text('status', { enum: ['active', 'done'] }).notNull().default('active'),
  resultS: real('result_s'),
  resultActivityId: integer('result_activity_id'),
});

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey(),
  cityName: text('city_name').notNull().default('São Paulo'),
  lat: real('lat').notNull().default(-23.5505),
  lon: real('lon').notNull().default(-46.6333),
  garminKeyExpiresOn: text('garmin_key_expires_on'),
  garminAuthError: integer('garmin_auth_error', { mode: 'boolean' }).notNull().default(false),
  backfillDailyYears: integer('backfill_daily_years').notNull().default(2),
  /** Financeiro: total credit limit (all cards + account) set by the owner; null when not set. */
  financeLimitTotal: real('finance_limit_total'),
});

export const syncState = sqliteTable('sync_state', {
  stream: text('stream').primaryKey(),
  backfillCursor: text('backfill_cursor'),
  backfillDone: integer('backfill_done', { mode: 'boolean' }).notNull().default(false),
  lastRecentAt: text('last_recent_at'),
  nextDueAt: text('next_due_at'),
  blockedUntil: text('blocked_until'),
  errorCount: integer('error_count').notNull().default(0),
  lastError: text('last_error'),
});

export const weatherCache = sqliteTable('weather_cache', {
  key: text('key').primaryKey(),
  payload: text('payload', { mode: 'json' }).notNull(),
  expiresAt: text('expires_at').notNull(),
});

export type ActivityRow = typeof activities.$inferInsert;
export type DailyRow = typeof dailyMetrics.$inferInsert;
/** Failed-login counters for the attempt limit: one row per client IP plus a 'global' row. */
export const loginAttempts = sqliteTable('login_attempts', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
});

/** Passkeys enrolled for fingerprint login (migration 0008). Only public keys are stored. */
export const passkeys = sqliteTable('passkeys', {
  /** Credential id, base64url. */
  id: text('id').primaryKey(),
  /** COSE public key, base64url. */
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull(),
  transports: text('transports', { mode: 'json' }).$type<string[]>(),
  name: text('name').notNull(),
  createdAt: integer('created_at').notNull(),
  lastUsedAt: integer('last_used_at'),
});

export type BodyRow = typeof bodyComposition.$inferSelect;
export type RaceRow = typeof races.$inferSelect;

// Financeiro (migrations 0005-0006): one statement per month (one card), its entries, and investment balances.
export const financeStatements = sqliteTable('finance_statements', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  card: text('card').notNull(),
  ref: text('ref').notNull(),
  dueDate: text('due_date').notNull(),
  closingDate: text('closing_date'),
  total: real('total').notNull(),
  prevTotal: real('prev_total'),
  financed: real('financed'),
  limitTotal: real('limit_total'),
  limitAvailable: real('limit_available'),
  nextInstallments: real('next_installments'),
  otherInstallments: real('other_installments'),
  importedAt: text('imported_at').notNull(),
}, (t) => [uniqueIndex('finance_statements_ref_uq').on(t.ref)]);

export const financeEntries = sqliteTable('finance_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  statementId: integer('statement_id').notNull().references(() => financeStatements.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['purchase', 'iof', 'payment'] }).notNull(),
  date: text('date').notNull(),
  description: text('description').notNull(),
  merchant: text('merchant'),
  segment: text('segment'),
  category: text('category'),
  installmentN: integer('installment_n'),
  installmentTotal: integer('installment_total'),
  amount: real('amount').notNull(),
  amountUsd: real('amount_usd'),
}, (t) => [index('finance_entries_statement_idx').on(t.statementId)]);

export const financeBalances = sqliteTable('finance_balances', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind', { enum: ['balance', 'yield'] }).notNull(),
  account: text('account').notNull(),
  date: text('date').notNull(),
  startDate: text('start_date'),
  amount: real('amount').notNull(),
}, (t) => [uniqueIndex('finance_balances_kind_account_date_uq').on(t.kind, t.account, t.date)]);

/** Financeiro (migration 0007): checking-account movements, one calendar month (ref) replaced at a time. */
export const financeAccountEntries = sqliteTable('finance_account_entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ref: text('ref').notNull(),
  date: text('date').notNull(),
  kind: text('kind').notNull(),
  description: text('description').notNull(),
  merchant: text('merchant'),
  category: text('category'),
  nature: text('nature', { enum: ['income', 'expense', 'transfer'] }).notNull(),
  amount: real('amount').notNull(),
}, (t) => [index('finance_account_entries_ref_idx').on(t.ref)]);
