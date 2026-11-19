import { env, exports } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/worker/db/client';
import { activities, dailyMetrics, garminToken, settings, syncState } from '../../src/worker/db/schema';
import { syncStatus } from '../../src/worker/routes/sync';
import { runOneUnit, syncAllRecent } from '../../src/worker/sync/runner';
import activitiesFixture from '../fixtures/garmin/activities.json';
import dailyFixture from '../fixtures/garmin/daily-summaries.json';
import { fakeJwt, json, mockFetch } from './helpers';

const now = new Date('2026-11-18T12:20:00Z'); // not the first run of the hour
const nowS = Math.floor(now.getTime() / 1000);
const TOKEN_PATH = '/personalapitoken-service/';

function garmin(overrides: (url: URL) => Response | undefined = () => undefined) {
  return mockFetch((raw) => {
    const url = new URL(raw);
    if (url.pathname.startsWith(TOKEN_PATH)) return json({ access_token: fakeJwt(nowS + 86400) });
    const o = overrides(url);
    if (o) return o;
    if (url.pathname.startsWith('/activitylist-service')) return json(activitiesFixture);
    if (url.pathname.startsWith('/usersummary-service/v2/dailysummaries')) return json(dailyFixture);
    return json([]);
  });
}
const dataCalls = (calls: { url: string }[]) => calls.filter((c) => !new URL(c.url).pathname.startsWith(TOKEN_PATH));

describe('runOneUnit', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    await db.delete(activities);
    await db.delete(dailyMetrics);
    await db.delete(syncState);
    await db.delete(garminToken);
    await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
  });

  it('first run fetches recent activities and stores them', async () => {
    const f = garmin();
    const res = await runOneUnit(env, now, f.fn);
    expect(res.task).toEqual({ kind: 'recent', stream: 'activities' });
    const url = new URL(dataCalls(f.calls)[0]!.url);
    expect(url.searchParams.get('limit')).toBe('20');
    const rows = await db.select().from(activities);
    expect(rows.map((r) => r.id)).toEqual(activitiesFixture.map((a) => a.activityId));
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st!.nextDueAt).toBe(new Date(now.getTime() + 60 * 60_000).toISOString());
  });

  it('daily recent fetch covers the last 3 days and upserts patches', async () => {
    const later = new Date(now.getTime() - 60_000).toISOString();
    for (const s of ['activities', 'sleep', 'hrv', 'body_battery', 'vo2max']) {
      await db.insert(syncState).values({ stream: s, nextDueAt: new Date(now.getTime() + 3600_000).toISOString() });
    }
    await db.insert(syncState).values({ stream: 'daily', nextDueAt: later });
    const f = garmin();
    const res = await runOneUnit(env, now, f.fn);
    expect(res.task).toEqual({ kind: 'recent', stream: 'daily' });
    const url = new URL(dataCalls(f.calls)[0]!.url);
    expect(url.searchParams.get('startDate')).toBe('2026-11-15');
    expect(url.searchParams.get('endDate')).toBe('2026-11-18');
    const [row] = await db.select().from(dailyMetrics);
    expect(row!.restingHr).toBe(dailyFixture.data[0]!.heartRate.restingValue);
  });

  it('activities backfill pages 30 at a time and is done only on an empty page', async () => {
    const due = new Date(now.getTime() + 3600_000).toISOString();
    for (const s of ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max']) await db.insert(syncState).values({ stream: s, nextDueAt: due });
    const f = garmin();
    const res = await runOneUnit(env, now, f.fn);
    expect(res.task).toEqual({ kind: 'backfill', stream: 'activities', start: 0 });
    expect(new URL(dataCalls(f.calls)[0]!.url).searchParams.get('limit')).toBe('30');
    let [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st).toMatchObject({ backfillDone: false, backfillCursor: String(activitiesFixture.length) });
    await runOneUnit(env, now, garmin((u) => (u.pathname.startsWith('/activitylist-service') ? json([]) : undefined)).fn);
    [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st!.backfillDone).toBe(true);
  });

  it('daily recent window reaches back to the last successful sync after an outage', async () => {
    const lastOk = new Date('2026-11-08T12:00:00Z').toISOString();
    const later = new Date(now.getTime() + 3600_000).toISOString();
    for (const s of ['activities', 'sleep', 'hrv', 'body_battery', 'vo2max']) await db.insert(syncState).values({ stream: s, nextDueAt: later });
    await db.insert(syncState).values({ stream: 'daily', nextDueAt: lastOk, lastRecentAt: lastOk });
    const f = garmin();
    await runOneUnit(env, now, f.fn);
    expect(new URL(dataCalls(f.calls)[0]!.url).searchParams.get('startDate')).toBe('2026-11-07');
  });

  it('when every recent activity is new, the activities history is walked again to fill the gap', async () => {
    await db.insert(syncState).values({ stream: 'activities', backfillDone: true, backfillCursor: '500', nextDueAt: null });
    const twenty = Array.from({ length: 20 }, (_, i) => ({ ...activitiesFixture[0], activityId: 7000 + i }));
    await runOneUnit(env, now, garmin((u) => (u.pathname.startsWith('/activitylist-service') ? json(twenty) : undefined)).fn);
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st).toMatchObject({ backfillDone: false, backfillCursor: '0' });
  });

  it('403 on a data endpoint backs off that stream only and keeps the key valid', async () => {
    const f = garmin(() => new Response('forbidden', { status: 403 }));
    const res = await runOneUnit(env, now, f.fn);
    expect(res.error).toBeTruthy();
    const [s] = await db.select().from(settings);
    expect(s!.garminAuthError).toBe(false);
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st!.errorCount).toBe(1);
  });

  it('internal error details (which may contain tokens) never reach lastError', async () => {
    const f = garmin(() => {
      throw new Error('Failed query: insert params: secret-bearer-token');
    });
    await runOneUnit(env, now, f.fn);
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st!.lastError).not.toContain('secret-bearer-token');
  });

  it('401 on token sets authError and next run makes no garmin request', async () => {
    const denied = mockFetch(() => new Response('no', { status: 401 }));
    const res = await runOneUnit(env, now, denied.fn);
    expect(res.error).toMatch(/key/i);
    const [s] = await db.select().from(settings);
    expect(s!.garminAuthError).toBe(true);

    const f = garmin();
    const next = await runOneUnit(env, new Date(now.getTime() + 15 * 60_000), f.fn);
    expect(next.task).toEqual({ kind: 'activity_weather' });
    expect(f.calls.filter((c) => c.url.includes('garmin.com'))).toHaveLength(0);
  });

  it('auth error is retried on the first run of each hour and cleared on success', async () => {
    await db.update(settings).set({ garminAuthError: true }).where(eq(settings.id, 1));
    const f = garmin();
    const res = await runOneUnit(env, new Date('2026-11-18T13:05:00Z'), f.fn);
    expect(res.task).toEqual({ kind: 'recent', stream: 'activities' });
    const [s] = await db.select().from(settings);
    expect(s!.garminAuthError).toBe(false);
  });

  it('500 from garmin sets blockedUntil 15 min ahead and increments errorCount', async () => {
    const f = garmin(() => new Response('boom', { status: 500 }));
    const res = await runOneUnit(env, now, f.fn);
    expect(res.error).toBeTruthy();
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st!.errorCount).toBe(1);
    expect(st!.blockedUntil).toBe(new Date(now.getTime() + 15 * 60_000).toISOString());
  });

  it('each run makes at most one garmin data request', async () => {
    for (let i = 0; i < 8; i++) {
      const f = garmin();
      await runOneUnit(env, new Date(now.getTime() + i * 60_000), f.fn);
      expect(dataCalls(f.calls).filter((c) => c.url.includes('garmin.com')).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('syncAllRecent (manual sync)', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    await db.delete(activities);
    await db.delete(dailyMetrics);
    await db.delete(syncState);
    await db.delete(garminToken);
    await db.update(settings).set({ garminAuthError: false }).where(eq(settings.id, 1));
  });

  it('fetches every stream once, even those not due yet', async () => {
    const later = new Date(now.getTime() + 3600_000).toISOString();
    for (const s of ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max']) await db.insert(syncState).values({ stream: s, nextDueAt: later });
    const f = garmin();
    const res = await syncAllRecent(env, now, f.fn);
    expect(res.map((r) => r.task)).toEqual(
      ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max'].map((stream) => ({ kind: 'recent', stream })),
    );
    const paths = dataCalls(f.calls).map((c) => new URL(c.url).pathname);
    expect(paths.some((p) => p.startsWith('/sleep-service'))).toBe(true);
    expect(paths).toHaveLength(6);
    const states = await db.select().from(syncState);
    expect(states.every((s) => s.lastRecentAt === now.toISOString())).toBe(true);
  });

  it('a failing stream does not stop the others', async () => {
    const f = garmin((u) => (u.pathname.startsWith('/sleep-service') ? new Response('boom', { status: 500 }) : undefined));
    const res = await syncAllRecent(env, now, f.fn);
    expect(res.find((r) => r.task.kind === 'recent' && r.task.stream === 'sleep')!.error).toBeTruthy();
    const [hrv] = await db.select().from(syncState).where(eq(syncState.stream, 'hrv'));
    expect(hrv!.lastRecentAt).toBe(now.toISOString());
  });

  it('a rejected key stops at the first call', async () => {
    const denied = mockFetch(() => new Response('no', { status: 401 }));
    const res = await syncAllRecent(env, now, denied.fn);
    expect(res).toHaveLength(1);
    expect(res[0]!.error).toMatch(/key/i);
  });
});

describe('sync routes', () => {
  it('GET /api/sync/status lists every stream with progress', async () => {
    const r = await exports.default.fetch('http://x/api/sync/status');
    expect(r.status).toBe(200);
    const body = (await r.json()) as { streams: { stream: string; progressPct: number }[]; authError: boolean };
    expect(body.streams.map((s) => s.stream)).toEqual(['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max']);
    expect(body.streams.every((s) => s.progressPct >= 0 && s.progressPct <= 100)).toBe(true);
    expect(typeof body.authError).toBe('boolean');
  });
});

describe('syncStatus: activities history progress', () => {
  const db = getDb(env.DB);
  const act = (id: number, startLocal: string) => ({ id, typeKey: 'running', startLocal, startUtc: `${startLocal}Z`, durationS: 1800 });
  const pct = async () => (await syncStatus(env, now)).streams.find((s) => s.stream === 'activities')!.progressPct;
  beforeEach(async () => {
    await db.delete(activities);
    await db.delete(syncState);
    await db.update(settings).set({ backfillDailyYears: 2 }).where(eq(settings.id, 1));
  });

  it('grows with how far back the oldest stored activity goes, over the 2-year window', async () => {
    await db.insert(syncState).values({ stream: 'activities', backfillCursor: '60', backfillDone: false });
    await db.insert(activities).values([act(1, '2026-11-17T07:00:00'), act(2, '2025-11-18T07:00:00')]);
    expect(await pct()).toBe(50);
    await db.insert(activities).values(act(3, '2025-05-22T07:00:00'));
    expect(await pct()).toBe(75);
  });

  it('reports how far back each stream reached: oldest activity, daily cursor', async () => {
    await db.insert(syncState).values([
      { stream: 'activities', backfillCursor: '90', backfillDone: false },
      { stream: 'daily', backfillCursor: '2026-10-05', backfillDone: false },
    ]);
    await db.insert(activities).values([act(1, '2026-11-17T07:00:00'), act(2, '2026-11-01T06:30:00')]);
    const reached = Object.fromEntries((await syncStatus(env, now)).streams.map((s) => [s.stream, s.reachedOn]));
    expect(reached).toMatchObject({ activities: '2026-11-01', daily: '2026-10-05', sleep: null });
  });

  it('stays at 99 past the window until the walk ends, and is 0 with nothing stored', async () => {
    await db.insert(syncState).values({ stream: 'activities', backfillCursor: '0', backfillDone: false });
    expect(await pct()).toBe(0);
    await db.insert(activities).values(act(1, '2019-01-01T07:00:00'));
    expect(await pct()).toBe(99);
    await db.update(syncState).set({ backfillDone: true }).where(eq(syncState.stream, 'activities'));
    expect(await pct()).toBe(100);
  });
});
