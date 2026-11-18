import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../../src/worker/db/client';
import { activities, activityWeather, weatherCache } from '../../src/worker/db/schema';
import { syncActivityWeather } from '../../src/worker/weather/sync';
import { json, mockFetch } from './helpers';

const now = new Date('2026-11-18T12:00:00Z');

function hourly(date: string) {
  const time = Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, '0')}:00`);
  const fill = (v: number) => time.map(() => v);
  return {
    current: { time: `${date}T09:00`, temperature_2m: 21, apparent_temperature: 20, relative_humidity_2m: 65, dew_point_2m: 12, wind_speed_10m: 8, wind_gusts_10m: 15, uv_index: 2, precipitation_probability: 0, weather_code: 1, is_day: 1 },
    hourly: {
      time,
      temperature_2m: fill(18),
      apparent_temperature: fill(16),
      relative_humidity_2m: fill(60),
      dew_point_2m: fill(10),
      wind_speed_10m: fill(6),
      wind_gusts_10m: fill(10),
      uv_index: fill(1),
      precipitation_probability: fill(0),
      precipitation: fill(0),
      weather_code: fill(1),
      is_day: fill(1),
    },
    daily: { time: [date], temperature_2m_max: [25], temperature_2m_min: [15], precipitation_probability_max: [10], uv_index_max: [8], weather_code: [1], sunrise: [`${date}T05:15`], sunset: [`${date}T18:30`] },
  };
}

function act(id: number, withCoords = true) {
  return {
    id,
    typeKey: 'running',
    startLocal: '2026-11-10T06:30:00',
    startUtc: '2026-11-10T09:30:00Z',
    durationS: 3000,
    distanceM: 10000,
    startLat: withCoords ? -23.55 : null,
    startLon: withCoords ? -46.63 : null,
  };
}

describe('syncActivityWeather', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    await db.delete(activityWeather);
    await db.delete(activities);
  });

  it('fills up to 5 activities with coordinates per run and skips those without', async () => {
    await db.insert(activities).values([...Array.from({ length: 7 }, (_, i) => act(i + 1)), act(99, false)]);
    const f = mockFetch(() => json(hourly('2026-11-10')));
    expect(await syncActivityWeather(db, now, f.fn)).toBe(5);
    expect(await syncActivityWeather(db, now, f.fn)).toBe(2);
    expect(await syncActivityWeather(db, now, f.fn)).toBe(0);
    const rows = await db.select().from(activityWeather);
    expect(rows).toHaveLength(7);
    expect(rows.some((r) => r.activityId === 99)).toBe(false);
    expect(rows[0]!.tempC).toBe(18);
  });

  it('a transient failure (5xx/429) writes nothing so the activity is retried later', async () => {
    await db.insert(activities).values([act(1)]);
    const f = mockFetch(() => new Response('x', { status: 503 }));
    await syncActivityWeather(db, now, f.fn);
    expect(await db.select().from(activityWeather)).toHaveLength(0);
  });

  it('a successful response without data is stored empty so it is not retried forever', async () => {
    await db.insert(activities).values([act(1)]);
    const f = mockFetch(() => json({}));
    await syncActivityWeather(db, now, f.fn);
    const [row] = await db.select().from(activityWeather);
    expect(row!.tempC).toBeNull();
  });
});

describe('weather routes', () => {
  const db = getDb(env.DB);
  beforeEach(async () => {
    await db.delete(weatherCache);
  });
  afterEach(() => vi.restoreAllMocks());

  it('weather route serves cache within 30 min', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(hourly(new Date().toISOString().slice(0, 10))));
    const a = await exports.default.fetch('http://x/api/weather');
    expect(a.status).toBe(200);
    const body = (await a.json()) as { hourly24: { score: number }[]; badge: string; city: string };
    expect(body.hourly24.length).toBeGreaterThan(0);
    expect(body.hourly24[0]!.score).toBe(100);
    expect(body.city).toBe('São Paulo');
    await exports.default.fetch('http://x/api/weather');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('geocode route returns matches', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ results: [{ name: 'Campinas', admin1: 'São Paulo', country: 'Brasil', latitude: -22.9, longitude: -47.06 }] }));
    const r = await exports.default.fetch('http://x/api/geocode?q=campinas');
    expect(await r.json()).toEqual([{ name: 'Campinas', admin1: 'São Paulo', country: 'Brasil', lat: -22.9, lon: -47.06 }]);
  });
});
