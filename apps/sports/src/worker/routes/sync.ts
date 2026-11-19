import { Hono } from 'hono';
import type { SyncStatusDTO } from '../../shared/api-types';
import { daysBetween, localDate } from '../../shared/dates';
import { getDb } from '../db/client';
import { settings, syncState } from '../db/schema';
import type { Env } from '../env';
import { syncAllRecent } from '../sync/runner';
import { BACKFILL_ORDER } from '../sync/streams';


export async function syncStatus(env: Env, now = new Date()): Promise<SyncStatusDTO> {
  const db = getDb(env.DB);
  const rows = await db.select().from(syncState);
  const [cfg] = await db.select().from(settings);
  const today = localDate(now);
  const span = 365 * (cfg?.backfillDailyYears ?? 2);
  return {
    streams: BACKFILL_ORDER.map((stream) => {
      const r = rows.find((x) => x.stream === stream);
      let progressPct = 0;
      if (r?.backfillDone) progressPct = 100;
      else if (r?.backfillCursor) {
        progressPct = stream === 'activities' ? 50 : Math.min(99, Math.round((daysBetween(r.backfillCursor, today) / span) * 100));
      }
      return { stream, backfillDone: r?.backfillDone ?? false, progressPct, lastRecentAt: r?.lastRecentAt ?? null, lastError: r?.lastError ?? null };
    }),
    authError: cfg?.garminAuthError ?? false,
    keyExpiresOn: cfg?.garminKeyExpiresOn ?? null,
  };
}

export const syncRoutes = new Hono<{ Bindings: Env }>()
  .get('/status', async (c) => c.json(await syncStatus(c.env)))
  // Manual sync (the button): every stream's recent data at once; the history advances through the cron.
  .post('/run', async (c) => c.json({ results: await syncAllRecent(c.env) }));
