import type { DB } from '../db/client';

/** Fills activity_weather for activities that have coordinates but no weather yet. Implemented in Task 7. */
export async function syncActivityWeather(_db: DB, _now: Date, _fetchImpl: typeof fetch): Promise<number> {
  return 0;
}
