import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ActivityListItem, OverviewDTO, RaceDTO } from '../../src/shared/api-types';
import { addDays, localDate } from '../../src/shared/dates';
import { getDb } from '../../src/worker/db/client';
import { activities, activityWeather, bodyComposition, dailyMetrics, races, syncState } from '../../src/worker/db/schema';
import { app } from '../../src/worker/index';

const call = (path: string, init?: RequestInit) => exports.default.fetch(`http://x${path}`, init);
const post = (path: string, body: unknown, method = 'POST') =>
  call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const today = localDate(new Date());
function act(id: number, typeKey: string, daysAgo: number, over: Partial<typeof activities.$inferInsert> = {}) {
  const d = addDays(today, -daysAgo);
  return { id, typeKey, startLocal: `${d}T07:00:00`, startUtc: `${d}T10:00:00Z`, durationS: 3000, distanceM: 10000, avgSpeedMps: 3.33, avgHr: 150, ...over };
}

describe('api', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    for (const t of [activityWeather, activities, dailyMetrics, bodyComposition, races, syncState]) await db.delete(t);
  });

  it('overview on empty database returns nulls and empty arrays, no NaN', async () => {
    const r = await call('/api/overview');
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).not.toContain('NaN');
    const o = JSON.parse(text) as OverviewDTO;
    expect(o.race).toBeNull();
    expect(o.training.weeklyVolume).toHaveLength(12);
    expect(o.training.weeklyVolume.every((w) => w.running === 0 && w.movingAvg4w === 0)).toBe(true);
    expect(o.training.load.label).toBe('insufficient');
    expect(o.body.latestAt).toBeNull();
    expect(o.vitals.sleep.totalS).toBeNull();
    expect(o.sync.streams).toHaveLength(6);
  });

  it('overview has no steps on an empty database, and still the seven dated slots', async () => {
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    expect(o.vitals.steps.today).toBeNull();
    expect(o.vitals.steps.avg7d).toBeNull();
    expect(o.vitals.steps.series7d).toHaveLength(7);
    expect(o.vitals.steps.series7d.at(-1)).toEqual({ date: today, value: null });
  });

  it('overview gives today\'s steps, the week up to today and the average of the seven days before', async () => {
    // Synthetic: eight days ending today, one without a reading.
    const steps = [6990, 5210, 11380, 7620, 8650, null, 7460, 8412];
    await db.insert(dailyMetrics).values(steps.map((s, i) => ({ date: addDays(today, i - 7), steps: s })));
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    expect(o.vitals.steps.today).toBe(8412);
    expect(o.vitals.steps.avg7d).toBe(7885);
    expect(o.vitals.steps.series7d.map((p) => p.value)).toEqual([5210, 11380, 7620, 8650, null, 7460, 8412]);
    expect(o.vitals.steps.series7d[0]!.date).toBe(addDays(today, -6));
  });

  it('overview race card appears only for active race', async () => {
    await db.insert(activities).values([act(1, 'running', 3, { fastest10kS: 3000 })]);
    await db.insert(races).values({ name: 'Passada', date: addDays(today, -10), targetS: 6600, status: 'done' });
    expect(((await (await call('/api/overview')).json()) as OverviewDTO).race).toBeNull();
    await db.insert(races).values({ name: 'Meia de SP', date: addDays(today, 47), targetS: 6600 });
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    expect(o.race).toMatchObject({ name: 'Meia de SP', daysLeft: 47, targetS: 6600 });
    expect(o.race!.estimateS).toBeCloseTo(6619, -1);
  });

  it('overview weekly volume splits running km and strength minutes', async () => {
    await db.insert(activities).values([act(1, 'running', 0), act(2, 'strength_training', 0, { distanceM: 0, durationS: 2700 })]);
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    const week = o.training.weeklyVolume.at(-1)!;
    expect(week.running).toBeCloseTo(10);
    expect(week.strengthMin).toBeCloseTo(45);
  });

  it('activities filter sport=running excludes strength', async () => {
    await db.insert(activities).values([act(1, 'running', 1), act(2, 'strength_training', 2), act(3, 'indoor_cycling', 3)]);
    await db.insert(activityWeather).values({ activityId: 1, tempC: 22, code: 1, fetchedAt: new Date().toISOString() });
    const r = (await (await call('/api/activities?period=30d&sport=running')).json()) as { items: ActivityListItem[] };
    expect(r.items.map((i) => i.id)).toEqual([1]);
    expect(r.items[0]!.paceS).toBeCloseTo(300.3, 0);
    expect(r.items[0]!.weather).toEqual({ tempC: 22, code: 1 });
    const all = (await (await call('/api/activities?period=30d&sport=all')).json()) as { items: ActivityListItem[] };
    expect(all.items.find((i) => i.id === 3)!.speedKmh).toBeCloseTo(12, 0);
  });

  it('analysis sums zones and lists pace vs HR for runs', async () => {
    await db.insert(activities).values([act(1, 'running', 1, { hrZone2S: 600, hrZone3S: 900 }), act(2, 'running', 2, { hrZone2S: 300 })]);
    const a = (await (await call('/api/analysis?period=7d&sport=all')).json()) as { zones: Record<string, number>; paceVsHr: unknown[] };
    expect(a.zones).toEqual({ z1S: 0, z2S: 900, z3S: 900, z4S: 0, z5S: 0 });
    expect(a.paceVsHr).toHaveLength(2);
  });

  it('overview body has the latest and previous snapshots', async () => {
    await post('/api/body', { measuredAt: '2026-11-06T07:17', weightKg: 71.6, fatPct: 9.4 });
    await post('/api/body', { measuredAt: '2026-11-13T08:10', weightKg: 71, fatPct: 8.8 });
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    expect(o.body.latest).toMatchObject({ weightKg: 71, fatPct: 8.8, subcutaneousFatPct: null, bodyScore: null });
    expect(o.body.previous).toMatchObject({ weightKg: 71.6, fatPct: 9.4 });
    expect(o.body.latestAt).toBe('2026-11-13T08:10');
  });

  it('overview body picks the two latest by date, whatever the insert order', async () => {
    await post('/api/body', { measuredAt: '2026-11-13T08:10', weightKg: 71 });
    await post('/api/body', { measuredAt: '2025-01-01T07:00', weightKg: 80 });
    await post('/api/body', { measuredAt: '2026-11-06T07:17', weightKg: 71.6 });
    const o = (await (await call('/api/overview')).json()) as OverviewDTO;
    expect([o.body.latest?.weightKg, o.body.previous?.weightKg]).toEqual([71, 71.6]);
  });

  it('POST /api/body without weightKg → 400; with only weightKg → 201', async () => {
    expect((await post('/api/body', { fatPct: 18 })).status).toBe(400);
    const ok = await post('/api/body', { weightKg: 74.2, measuredAt: '2026-11-15T07:00:00' });
    expect(ok.status).toBe(201);
    const list = (await (await call('/api/body')).json()) as { weightKg: number }[];
    expect(list).toHaveLength(1);
    expect(list[0]!.weightKg).toBe(74.2);
  });

  it('PUT and DELETE /api/body/:id', async () => {
    const { id } = (await (await post('/api/body', { weightKg: 74, measuredAt: '2026-11-15T07:00:00' })).json()) as { id: number };
    expect((await post(`/api/body/${id}`, { weightKg: 73.5, measuredAt: '2026-11-15T07:00:00', fatPct: 18.4 }, 'PUT')).status).toBe(200);
    expect(((await (await call('/api/body')).json()) as { fatPct: number }[])[0]!.fatPct).toBe(18.4);
    expect((await call(`/api/body/${id}`, { method: 'DELETE' })).status).toBe(200);
    expect(((await (await call('/api/body')).json()) as unknown[]).length).toBe(0);
  });

  it('POST /api/races with targetPaceS 313 stores targetS 6604', async () => {
    const r = await post('/api/races', { name: 'Meia', date: addDays(today, 60), targetPaceS: 313 });
    expect(r.status).toBe(201);
    const list = (await (await call('/api/races')).json()) as RaceDTO[];
    expect(list[0]!.targetS).toBe(6604);
    expect(list[0]!.distanceM).toBe(21097.5);
  });

  it('POST /api/races without target → 400', async () => {
    expect((await post('/api/races', { name: 'Meia', date: addDays(today, 60) })).status).toBe(400);
  });

  it('listing races closes past races and fills the result from the matching run', async () => {
    const raceDay = addDays(today, -2);
    await db.insert(races).values({ name: 'Meia', date: raceDay, targetS: 6600 });
    await db.insert(activities).values(act(9, 'running', 2, { distanceM: 21100, durationS: 6550 }));
    const [r] = (await (await call('/api/races')).json()) as RaceDTO[];
    expect(r).toMatchObject({ status: 'done', resultS: 6550, resultActivityId: 9 });
  });

  it('a done race without result is matched again when its run syncs later', async () => {
    await db.insert(races).values({ name: 'Meia', date: addDays(today, -3), targetS: 6600, status: 'done' });
    await db.insert(activities).values(act(11, 'running', 3, { distanceM: 21090, durationS: 6640 }));
    const [r] = (await (await call('/api/races')).json()) as RaceDTO[];
    expect(r).toMatchObject({ resultS: 6640, resultActivityId: 11 });
  });

  it('PUT /api/races/:id accepts a manual result', async () => {
    const { id } = (await (await post('/api/races', { name: 'Meia', date: addDays(today, -5), targetS: 6600 })).json()) as { id: number };
    expect((await post(`/api/races/${id}`, { name: 'Meia', date: addDays(today, -5), targetS: 6600, resultS: 6590 }, 'PUT')).status).toBe(200);
    const [r] = (await (await call('/api/races')).json()) as RaceDTO[];
    expect(r).toMatchObject({ resultS: 6590, status: 'done' });
  });

  it('settings GET/PUT', async () => {
    const s = (await (await call('/api/settings')).json()) as { cityName: string };
    expect(s.cityName).toBe('São Paulo');
    expect((await post('/api/settings', { cityName: 'Campinas', lat: -22.9, lon: -47.06, garminKeyExpiresOn: '2027-11-01', backfillDailyYears: 2 }, 'PUT')).status).toBe(200);
    expect(((await (await call('/api/settings')).json()) as { cityName: string }).cityName).toBe('Campinas');
    await post('/api/settings', { cityName: 'São Paulo', lat: -23.5505, lon: -46.6333, garminKeyExpiresOn: null, backfillDailyYears: 2 }, 'PUT');
  });
});
