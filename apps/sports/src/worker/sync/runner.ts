import { eq, sql } from 'drizzle-orm';
import { addDays, localDate, maxDate } from '../../shared/dates';

const minDate = (a: string, b: string) => (a < b ? a : b);
import { SYNC } from '../../shared/metrics-config';
import { type DB, getDb } from '../db/client';
import { activities, settings, syncState } from '../db/schema';
import { inArray } from 'drizzle-orm';
import type { Env } from '../env';
import { createGarminClient, GarminAuthError, GarminHttpError, getToken, type GarminClient } from '../garmin/client';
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

async function execute(db: DB, garmin: GarminClient, task: SyncTask, now: Date, floor: string, fetchImpl: typeof fetch, states: StreamState[]): Promise<number> {
  const today = localDate(now);
  if (task.kind === 'activity_weather') return syncActivityWeather(db, now, fetchImpl);

  if (task.kind === 'recent') {
    if (task.stream === 'activities') {
      const list = (await garmin.get<unknown[]>('/activitylist-service/activities/search/activities', { start: 0, limit: SYNC.recentActivitiesLimit })) ?? [];
      const ids = list.map((a) => Number((a as { activityId?: unknown }).activityId)).filter(Number.isFinite);
      const known = ids.length ? await db.select({ id: activities.id }).from(activities).where(inArray(activities.id, ids)) : [];
      const written = await upsertActivities(db, list);
      await markRecent(db, task.stream, now);
      // A full page of unseen activities means a gap (long outage): walk the history again; upserts are idempotent.
      if (list.length >= SYNC.recentActivitiesLimit && known.length === 0) {
        await db.update(syncState).set({ backfillDone: false, backfillCursor: '0' }).where(eq(syncState.stream, 'activities'));
      }
      return written;
    }
    // Reach back to the last successful refresh so outages longer than recentDays heal (capped to one window).
    const last = states.find((s) => s.stream === task.stream)?.lastRecentAt;
    let from = addDays(today, -SYNC.recentDays);
    if (last) from = minDate(from, addDays(localDate(new Date(last)), -1));
    from = maxDate(from, addDays(today, -SYNC.windowDays[task.stream] + 1));
    const patches = await DAILY_FETCH[task.stream](garmin, from, today);
    await upsertDailyPatches(db, patches);
    await markRecent(db, task.stream, now);
    return patches.length;
  }

  if (task.stream === 'activities') {
    const list = (await garmin.get<unknown[]>('/activitylist-service/activities/search/activities', { start: task.start, limit: SYNC.activitiesPageSize })) ?? [];
    const written = await upsertActivities(db, list);
    await db
      .update(syncState)
      .set({ backfillCursor: String(task.start + list.length), backfillDone: list.length === 0, errorCount: 0, blockedUntil: null, lastError: null })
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

const KEY_REJECTED = 'Garmin API key rejected';

/** Loads settings and, when the key was rejected before, retries it if allowed. */
async function prepare(env: Env, now: Date, fetchImpl: typeof fetch, retry: boolean) {
  const db = getDb(env.DB);
  const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
  const floor = addDays(localDate(now), -365 * (cfg?.backfillDailyYears ?? 2));
  let authError = cfg?.garminAuthError ?? false;
  if (authError && retry) {
    try {
      await getToken(db, env, fetchImpl, now, true);
      authError = false;
      await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
    } catch {
      /* still rejected */
    }
  }
  const states = await loadStates(db);
  const garmin = createGarminClient(db, env, fetchImpl, () => now);
  return { db, floor, authError, states, garmin, hadAuthError: cfg?.garminAuthError ?? false };
}

type Ctx = Awaited<ReturnType<typeof prepare>>;

async function runTask(ctx: Ctx, task: SyncTask, now: Date, fetchImpl: typeof fetch): Promise<RunResult> {
  const { db, garmin, floor, states } = ctx;
  try {
    const written = await execute(db, garmin, task, now, floor, fetchImpl, states);
    if (task.kind !== 'activity_weather' && ctx.hadAuthError) {
      await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
      ctx.hadAuthError = false;
    }
    return { task, written };
  } catch (e) {
    if (e instanceof GarminAuthError) {
      await db.update(settings).set({ garminAuthError: true }).where(eq(settings.id, 1));
      return { task, written: 0, error: KEY_REJECTED };
    }
    // Never persist raw errors: DB driver messages can include bound parameters (tokens).
    const message = e instanceof GarminHttpError ? e.message : 'Erro interno ao sincronizar';
    if (!(e instanceof GarminHttpError)) console.error('sync failure', e instanceof Error ? e.name : typeof e);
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

/**
 * One unit of sync work per invocation (spec §8.2). A rejected key halts Garmin calls; it is
 * retried on the first cron run of each hour (minute < 15) or on manual sync.
 */
export async function runOneUnit(env: Env, now: Date = new Date(), fetchImpl: typeof fetch = fetch, opts: RunOptions = {}): Promise<RunResult> {
  const ctx = await prepare(env, now, fetchImpl, Boolean(opts.retryAuth) || now.getUTCMinutes() < 15);
  const task = pickTask(ctx.states, now, ctx.floor, ctx.authError);
  return runTask(ctx, task, now, fetchImpl);
}

/**
 * Manual sync: refreshes the recent window of every stream in one call, due or not
 * (the history keeps advancing through the cron). Stops at a rejected key.
 */
export async function syncAllRecent(env: Env, now: Date = new Date(), fetchImpl: typeof fetch = fetch): Promise<RunResult[]> {
  const ctx = await prepare(env, now, fetchImpl, true);
  if (ctx.authError) return [{ task: { kind: 'activity_weather' }, written: 0, error: KEY_REJECTED }];
  const results: RunResult[] = [];
  for (const stream of BACKFILL_ORDER) {
    const r = await runTask(ctx, { kind: 'recent', stream }, now, fetchImpl);
    results.push(r);
    if (r.error === KEY_REJECTED) break;
  }
  return results;
}
