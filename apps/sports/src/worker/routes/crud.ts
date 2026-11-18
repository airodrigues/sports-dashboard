import { and, desc, eq, gte, isNull, lt, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { addDays, localDate } from '../../shared/dates';
import { targetFromPace } from '../../shared/format';
import { RACE } from '../../shared/metrics-config';
import { matchRaceResult } from '../../shared/metrics/race';
import { getDb } from '../db/client';
import { bodyComposition, races, settings } from '../db/schema';
import type { Env } from '../env';
import { loadRuns } from '../queries';

const opt = (min: number, max: number) => z.number().min(min).max(max).nullish();
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const BodyInput = z.object({
  measuredAt: localDateTime,
  weightKg: z.number().min(20).max(300),
  fatPct: opt(0, 80),
  visceralFat: opt(0, 60),
  bmi: opt(5, 80),
  muscleKg: opt(0, 200),
  boneKg: opt(0, 20),
  bmrKcal: opt(0, 6000),
  bodyAge: opt(0, 120),
  waterPct: opt(0, 100),
  skeletalMusclePct: opt(0, 100),
  proteinPct: opt(0, 100),
  note: z.string().max(500).nullish(),
});

const RaceInput = z
  .object({
    name: z.string().min(1).max(100),
    date: isoDate,
    distanceM: z.number().min(1000).max(100_000).default(RACE.halfMarathonM),
    targetS: z.number().min(60).max(86_400).optional(),
    targetPaceS: z.number().min(120).max(1200).optional(),
    location: z.string().max(100).nullish(),
  })
  .refine((r) => r.targetS !== undefined || r.targetPaceS !== undefined, { message: 'targetS or targetPaceS required' });

const SettingsInput = z.object({
  cityName: z.string().min(1).max(100),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  garminKeyExpiresOn: isoDate.nullable(),
  backfillDailyYears: z.number().int().min(1).max(10),
});

async function json<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T> | null> {
  try {
    const parsed = schema.safeParse(await req.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function raceValues(r: z.infer<typeof RaceInput>) {
  const targetS = r.targetS ?? targetFromPace(r.targetPaceS!, r.distanceM);
  return { name: r.name, date: r.date, distanceM: r.distanceM, targetS, location: r.location ?? null };
}

export const crudRoutes = new Hono<{ Bindings: Env }>()
  // Body composition
  .get('/body', async (c) => c.json(await getDb(c.env.DB).select().from(bodyComposition).orderBy(desc(bodyComposition.measuredAt))))
  .post('/body', async (c) => {
    const data = await json(c.req.raw, BodyInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const [row] = await getDb(c.env.DB).insert(bodyComposition).values(data).returning();
    return c.json(row, 201);
  })
  .put('/body/:id', async (c) => {
    const data = await json(c.req.raw, BodyInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const empty = { fatPct: null, visceralFat: null, bmi: null, muscleKg: null, boneKg: null, bmrKcal: null, bodyAge: null, waterPct: null, skeletalMusclePct: null, proteinPct: null, note: null };
    const [row] = await getDb(c.env.DB)
      .update(bodyComposition)
      .set({ ...empty, ...data })
      .where(eq(bodyComposition.id, Number(c.req.param('id'))))
      .returning();
    return row ? c.json(row) : c.json({ error: 'not_found' }, 404);
  })
  .delete('/body/:id', async (c) => {
    await getDb(c.env.DB).delete(bodyComposition).where(eq(bodyComposition.id, Number(c.req.param('id'))));
    return c.json({ ok: true });
  })
  // Races
  .get('/races', async (c) => {
    const db = getDb(c.env.DB);
    const today = localDate(new Date());
    // Close past races, and keep trying to match recent done races whose run synced late (last 30 days).
    const past = await db
      .select()
      .from(races)
      .where(
        and(lt(races.date, today), or(eq(races.status, 'active'), and(isNull(races.resultS), gte(races.date, addDays(today, -30))))),
      );
    if (past.length) {
      const runs = await loadRuns(db, past.map((r) => r.date).sort()[0]!);
      for (const r of past) {
        const match = r.resultS === null ? matchRaceResult(r, runs) : null;
        await db
          .update(races)
          .set({ status: 'done', ...(match ? { resultS: match.resultS, resultActivityId: match.activityId } : {}) })
          .where(eq(races.id, r.id));
      }
    }
    return c.json(await db.select().from(races).orderBy(desc(races.date)));
  })
  .post('/races', async (c) => {
    const data = await json(c.req.raw, RaceInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const [row] = await getDb(c.env.DB).insert(races).values(raceValues(data)).returning();
    return c.json(row, 201);
  })
  .put('/races/:id', async (c) => {
    const data = await json(c.req.raw, RaceInput.and(z.object({ resultS: z.number().min(60).max(86_400).nullish() })));
    if (!data) return c.json({ error: 'invalid' }, 400);
    const status = data.date < localDate(new Date()) ? 'done' : 'active';
    const [row] = await getDb(c.env.DB)
      .update(races)
      .set({ ...raceValues(data), status, ...(data.resultS !== undefined ? { resultS: data.resultS } : {}) })
      .where(eq(races.id, Number(c.req.param('id'))))
      .returning();
    return row ? c.json(row) : c.json({ error: 'not_found' }, 404);
  })
  .delete('/races/:id', async (c) => {
    await getDb(c.env.DB).delete(races).where(eq(races.id, Number(c.req.param('id'))));
    return c.json({ ok: true });
  })
  // Settings
  .get('/settings', async (c) => {
    const [s] = await getDb(c.env.DB).select().from(settings).where(eq(settings.id, 1));
    return c.json({ cityName: s!.cityName, lat: s!.lat, lon: s!.lon, garminKeyExpiresOn: s!.garminKeyExpiresOn, backfillDailyYears: s!.backfillDailyYears });
  })
  .put('/settings', async (c) => {
    const data = await json(c.req.raw, SettingsInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    await getDb(c.env.DB).update(settings).set(data).where(eq(settings.id, 1));
    return c.json(data);
  });
