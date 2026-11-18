import { eq, sql } from 'drizzle-orm';
import { addDays, localDate } from '../../shared/dates';
import { SYNC } from '../../shared/metrics-config';
import { type DB, getDb } from '../db/client';
import { activities, settings, syncState } from '../db/schema';
import type { Env } from '../env';
import { createGarminClient, GarminAuthError, getToken, type GarminClient } from '../garmin/client';
import { type DailyPatch, mapActivity, mapBodyBattery, mapDailySummaries, mapHrv, mapSleep, mapVo2max, upsertDailyPatches } from '../garmin/map';
import { syncActivityWeather } from '../weather/sync';
import { nextBackoff, pickTask, type StreamState, type SyncTask } from './scheduler';
import { BACKFILL_ORDER, type DailyStream, type GarminStream } from './streams';

export interface RunResult {
  task: SyncTask;
  written: number;
  error?: string;
}

const DAILY_FETCH: Record<DailyStream, (g: GarminClient, from: string, to: string) => Promise<DailyPatch[]>> = {
  daily: async (g, from, to) => mapDailySummaries(await g.get('/usersummary-service/v2/dailysummaries', { startDate: from, endDate: to })),
  sleep: async (g, from, to) => mapSleep(await g.get('/sleep-service/sleep/dailySleepSummariesByDate', { startDate: from, endDate: to })),
  hrv: async (g, from, to) => mapHrv(await g.get(`/hrv-service/hrv/daily/${from}/${to}`)),
  body_battery: async (g, from, to) => mapBodyBattery(await g.get('/wellness-service/wellness/bodyBattery/reports/daily', { startDate: from, endDate: to })),
  vo2max: async (g, from, to) => mapVo2max(await g.get(`/metrics-service/metrics/maxmet/daily/${from}/${to}`)),
};

async function upsertActivities(db: DB, dtos: unknown[]): Promise<number> {
  const rows = dtos.map(mapActivity).filter((r) => Number.isFinite(r.id) && r.startLocal);
  if (rows.length === 0) return 0;
  // One statement per row: D1 caps bound parameters per statement.
  const statements = rows.map((row) => {
    const { id: _id, ...cols } = row;
    const set = Object.fromEntries(
      Object.keys(cols).map((k) => [k, sql.raw(`excluded.${(activities as unknown as Record<string, { name: string }>)[k]!.name}`)]),
    );
    return db.insert(activities).values(row).onConflictDoUpdate({ target: activities.id, set });
  });
  await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
  return rows.length;
}

async function loadStates(db: DB): Promise<StreamState[]> {
  await db
    .insert(syncState)
    .values(BACKFILL_ORDER.map((stream) => ({ stream })))
    .onConflictDoNothing();
  const rows = await db.select().from(syncState);
  return BACKFILL_ORDER.map((stream) => {
    const r = rows.find((x) => x.stream === stream)!;
    return { ...r, stream: stream as GarminStream };
  });
}

async function execute(db: DB, garmin: GarminClient, task: SyncTask, now: Date, floor: string, fetchImpl: typeof fetch): Promise<number> {
  const today = localDate(now);
  if (task.kind === 'activity_weather') return syncActivityWeather(db, now, fetchImpl);

  if (task.kind === 'recent') {
    if (task.stream === 'activities') {
      const list = (await garmin.get<unknown[]>('/activitylist-service/activities/search/activities', { start: 0, limit: SYNC.recentActivitiesLimit })) ?? [];
      const written = await upsertActivities(db, list);
      await markRecent(db, task.stream, now);
      return written;
    }
    const patches = await DAILY_FETCH[task.stream](garmin, addDays(today, -SYNC.recentDays), today);
    await upsertDailyPatches(db, patches);
    await markRecent(db, task.stream, now);
    return patches.length;
  }

  if (task.stream === 'activities') {
    const list = (await garmin.get<unknown[]>('/activitylist-service/activities/search/activities', { start: task.start, limit: SYNC.activitiesPageSize })) ?? [];
    const written = await upsertActivities(db, list);
    await db
      .update(syncState)
      .set({ backfillCursor: String(task.start + list.length), backfillDone: list.length < SYNC.activitiesPageSize, errorCount: 0, blockedUntil: null, lastError: null })
      .where(eq(syncState.stream, 'activities'));
    return written;
  }

  const patches = await DAILY_FETCH[task.stream](garmin, task.from, task.to);
  await upsertDailyPatches(db, patches);
  await db
    .update(syncState)
    .set({ backfillCursor: task.from, backfillDone: task.from <= floor, errorCount: 0, blockedUntil: null, lastError: null })
    .where(eq(syncState.stream, task.stream));
  return patches.length;
}

async function markRecent(db: DB, stream: GarminStream, now: Date) {
  await db
    .update(syncState)
    .set({
      lastRecentAt: now.toISOString(),
      nextDueAt: new Date(now.getTime() + SYNC.intervalsMin[stream] * 60_000).toISOString(),
      errorCount: 0,
      blockedUntil: null,
      lastError: null,
    })
    .where(eq(syncState.stream, stream));
}

export interface RunOptions {
  /** Retry Garmin even when the key was rejected before (manual sync). */
  retryAuth?: boolean;
}

/**
 * One unit of sync work per invocation (spec §8.2). A rejected key halts Garmin calls; it is
 * retried on the first cron run of each hour (minute < 15) or on manual sync.
 */
export async function runOneUnit(env: Env, now: Date = new Date(), fetchImpl: typeof fetch = fetch, opts: RunOptions = {}): Promise<RunResult> {
  const db = getDb(env.DB);
  const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
  const floor = addDays(localDate(now), -365 * (cfg?.backfillDailyYears ?? 2));
  let authError = cfg?.garminAuthError ?? false;

  if (authError && (opts.retryAuth || now.getUTCMinutes() < 15)) {
    try {
      await getToken(db, env, fetchImpl, now, true);
      authError = false;
      await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
    } catch {
      /* still rejected */
    }
  }

  const states = await loadStates(db);
  const task = pickTask(states, now, floor, authError);
  const garmin = createGarminClient(db, env, fetchImpl, () => now);
  try {
    const written = await execute(db, garmin, task, now, floor, fetchImpl);
    if (task.kind !== 'activity_weather' && cfg?.garminAuthError) await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
    return { task, written };
  } catch (e) {
    if (e instanceof GarminAuthError) {
      await db.update(settings).set({ garminAuthError: true }).where(eq(settings.id, 1));
      return { task, written: 0, error: 'Garmin API key rejected' };
    }
    const message = e instanceof Error ? e.message : String(e);
    if (task.kind !== 'activity_weather') {
      const state = states.find((s) => s.stream === task.stream)!;
      const errorCount = state.errorCount + 1;
      await db
        .update(syncState)
        .set({ errorCount, blockedUntil: nextBackoff(errorCount, now).toISOString(), lastError: message.slice(0, 300) })
        .where(eq(syncState.stream, task.stream));
    }
    return { task, written: 0, error: message };
  }
}
