import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { WEATHER } from '../../shared/metrics-config';
import { badge, bestWindow, hourScore, type HourWeather, type OutdoorBadge, type OutdoorWindow } from '../../shared/metrics/outdoor';
import { type DB, getDb } from '../db/client';
import { settings, weatherCache } from '../db/schema';
import type { Env } from '../env';
import { type DayWeather, fetchForecast, type ForecastDTO, geocode } from '../weather/openmeteo';

export interface WeatherDTO {
  city: string;
  current: ForecastDTO['current'] & { score: number };
  hourly24: (HourWeather & { score: number })[];
  daily7: DayWeather[];
  window: OutdoorWindow | null;
  badge: OutdoorBadge;
  fetchedAt: string;
}

async function cachedForecast(db: DB, lat: number, lon: number, now: Date): Promise<{ forecast: ForecastDTO; fetchedAt: string }> {
  const key = `forecast:${lat.toFixed(2)},${lon.toFixed(2)}`;
  const [hit] = await db.select().from(weatherCache).where(eq(weatherCache.key, key));
  if (hit && Date.parse(hit.expiresAt) > now.getTime()) return hit.payload as { forecast: ForecastDTO; fetchedAt: string };
  const payload = { forecast: await fetchForecast(lat, lon), fetchedAt: now.toISOString() };
  const expiresAt = new Date(now.getTime() + WEATHER.cacheMinutes * 60_000).toISOString();
  await db.insert(weatherCache).values({ key, payload, expiresAt }).onConflictDoUpdate({ target: weatherCache.key, set: { payload, expiresAt } });
  return payload;
}

export async function weatherFor(env: Env, now = new Date()): Promise<WeatherDTO> {
  const db = getDb(env.DB);
  const [cfg] = await db.select().from(settings).where(eq(settings.id, 1));
  const { forecast, fetchedAt } = await cachedForecast(db, cfg?.lat ?? -23.5505, cfg?.lon ?? -46.6333, now);
  const currentHour = `${forecast.current.time.slice(0, 13)}:00`;
  const hourly24 = forecast.hourly
    .filter((h) => h.time >= currentHour)
    .slice(0, 24)
    .map((h) => ({ ...h, score: hourScore(h) }));
  const score = hourScore(forecast.current);
  return {
    city: cfg?.cityName ?? 'São Paulo',
    current: { ...forecast.current, score },
    hourly24,
    daily7: forecast.daily,
    window: bestWindow(hourly24, forecast.daily),
    badge: badge(score),
    fetchedAt,
  };
}

export const weatherRoutes = new Hono<{ Bindings: Env }>()
  .get('/weather', async (c) => {
    try {
      return c.json(await weatherFor(c.env));
    } catch {
      return c.json({ error: 'weather_unavailable' }, 502);
    }
  })
  .get('/geocode', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    return c.json(q.length < 2 ? [] : await geocode(q));
  });
