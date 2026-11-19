import { min } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SyncStatusDTO } from '../../shared/api-types';
import { daysBetween, localDate } from '../../shared/dates';
import { getDb } from '../db/client';
import { activities, settings, syncState } from '../db/schema';
import type { Env } from '../env';
import { syncAllRecent } from '../sync/runner';
import { BACKFILL_ORDER } from '../sync/streams';


export async function syncStatus(env: Env, now = new Date()): Promise<SyncStatusDTO> {
  const db = getDb(env.DB);
  const rows = await db.select().from(syncState);
  const [cfg] = await db.select().from(settings);
  const today = localDate(now);
  const span = 365 * (cfg?.backfillDailyYears ?? 2);
  // The activity walk has no known total: measure it by how far back the oldest stored activity reaches.
  const [{ oldest } = { oldest: null }] = await db.select({ oldest: min(activities.startLocal) }).from(activities);
  const reach = (from: string | null) => (from ? Math.min(99, Math.round((daysBetween(from.slice(0, 10), today) / span) * 100)) : 0);
  return {
    streams: BACKFILL_ORDER.map((stream) => {
      const r = rows.find((x) => x.stream === stream);
      let progressPct = 0;
      if (r?.backfillDone) progressPct = 100;
      else if (stream === 'activities') progressPct = reach(oldest);
      else progressPct = reach(r?.backfillCursor ?? null);
      const reachedOn = stream === 'activities' ? (oldest?.slice(0, 10) ?? null) : (r?.backfillCursor ?? null);
      return { stream, backfillDone: r?.backfillDone ?? false, progressPct, reachedOn, lastRecentAt: r?.lastRecentAt ?? null, lastError: r?.lastError ?? null };
    }),
    authError: cfg?.garminAuthError ?? false,
    keyExpiresOn: cfg?.garminKeyExpiresOn ?? null,
  };
}

export const syncRoutes = new Hono<{ Bindings: Env }>()
  .get('/status', async (c) => c.json(await syncStatus(c.env)))
  // Manual sync (the button): every stream's recent data at once; the history advances through the cron.
  .post('/run', async (c) => c.json({ results: await syncAllRecent(c.env) }));
