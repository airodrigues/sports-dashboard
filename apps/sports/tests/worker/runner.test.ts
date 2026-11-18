import { env, exports } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from '../../src/worker/db/client';
import { activities, dailyMetrics, garminToken, settings, syncState } from '../../src/worker/db/schema';
import { runOneUnit } from '../../src/worker/sync/runner';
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

  it('activities backfill marks done when page has fewer than 99 items', async () => {
    const due = new Date(now.getTime() + 3600_000).toISOString();
    for (const s of ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max']) await db.insert(syncState).values({ stream: s, nextDueAt: due });
    const f = garmin();
    const res = await runOneUnit(env, now, f.fn);
    expect(res.task).toEqual({ kind: 'backfill', stream: 'activities', start: 0 });
    expect(new URL(dataCalls(f.calls)[0]!.url).searchParams.get('limit')).toBe('99');
    const [st] = await db.select().from(syncState).where(eq(syncState.stream, 'activities'));
    expect(st).toMatchObject({ backfillDone: true, backfillCursor: String(activitiesFixture.length) });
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
