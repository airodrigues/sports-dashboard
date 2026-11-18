import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { SYNC } from '../../shared/metrics-config';
import type { DB } from '../db/client';
import { activities, activityWeather } from '../db/schema';
import { weatherAt } from './openmeteo';

/** Fills activity_weather for up to SYNC.weatherPerRun activities that have coordinates but no weather row yet. */
export async function syncActivityWeather(db: DB, now: Date, fetchImpl: typeof fetch = fetch): Promise<number> {
  const pending = await db
    .select({ id: activities.id, lat: activities.startLat, lon: activities.startLon, startUtc: activities.startUtc })
    .from(activities)
    .leftJoin(activityWeather, eq(activityWeather.activityId, activities.id))
    .where(and(isNotNull(activities.startLat), isNotNull(activities.startLon), isNull(activityWeather.activityId)))
    .orderBy(activities.startUtc)
    .limit(SYNC.weatherPerRun);
  for (const a of pending) {
    let w: Awaited<ReturnType<typeof weatherAt>>;
    try {
      w = await weatherAt(a.lat!, a.lon!, a.startUtc, now, fetchImpl);
    } catch {
      continue; // transient (network, 429, 5xx): retry on a later run
    }
    await db
      .insert(activityWeather)
      .values({ activityId: a.id, fetchedAt: now.toISOString(), ...(w ?? {}) })
      .onConflictDoNothing();
  }
  return pending.length;
}
