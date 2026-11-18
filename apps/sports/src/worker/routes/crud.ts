import { and, desc, eq, gte, isNull, lt, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { FORM_FIELDS, IMPORT_ONLY_FIELDS, type BodyDTO, type BodyExtras } from '../../shared/api-types';
import { addDays, localDate } from '../../shared/dates';
import { targetFromPace } from '../../shared/format';
import { RACE } from '../../shared/metrics-config';
import { matchRaceResult } from '../../shared/metrics/race';
import { getDb } from '../db/client';
import { bodyComposition, races, settings, type BodyRow } from '../db/schema';
import type { Env } from '../env';
import { loadRuns } from '../queries';

const opt = (min: number, max: number) => z.number().min(min).max(max).nullish();
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Minute precision: the dedupe key of the Fitdays import. */
const toMinute = (s: string) => s.slice(0, 16);

const BodyInput = z.object({
  measuredAt: localDateTime.transform(toMinute),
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

const nullableNum = z.number().finite().min(-1000).max(100_000).nullable();
const ImportRowSchema = z.object({
  measuredAt: localDateTime.transform(toMinute),
  weightKg: z.number().min(20).max(300),
  ...Object.fromEntries([...FORM_FIELDS.filter((f) => f !== 'weightKg'), ...IMPORT_ONLY_FIELDS].map((f) => [f, nullableNum])),
  extras: z.object({ ranges: z.record(z.string(), z.tuple([z.number(), z.number()])) }).passthrough(),
});
const ImportInput = z.object({ rows: z.array(ImportRowSchema).min(1).max(2000) });
type ImportRowIn = z.infer<typeof ImportRowSchema> & Record<string, unknown>;

const NUM_FIELDS = [...FORM_FIELDS, ...IMPORT_ONLY_FIELDS];
const ENRICH_WINDOW_MIN = 30;
/** D1 allows 100 bound parameters per statement. */
const MAX_PARAMS = 100;

const minutes = (s: string) => Date.parse(`${s}:00Z`) / 60_000;

export function toBodyDTO(r: BodyRow): BodyDTO {
  let extras: BodyDTO['extras'] = null;
  if (r.extras) {
    try {
      const { raw: _raw, ...rest } = JSON.parse(r.extras) as BodyExtras;
      extras = rest;
    } catch {
      extras = null;
    }
  }
  return { ...(r as Omit<BodyRow, 'extras'>), extras } as BodyDTO;
}

const isUniqueViolation = (e: unknown) => /UNIQUE constraint failed/i.test(String((e as Error)?.message ?? e) + String((e as { cause?: Error })?.cause?.message ?? ''));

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
  .get('/body', async (c) => c.json((await getDb(c.env.DB).select().from(bodyComposition).orderBy(desc(bodyComposition.measuredAt))).map(toBodyDTO)))
  .post('/body', async (c) => {
    const data = await json(c.req.raw, BodyInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    try {
      const [row] = await getDb(c.env.DB).insert(bodyComposition).values(data).returning();
      return c.json(toBodyDTO(row!), 201);
    } catch (e) {
      if (isUniqueViolation(e)) return c.json({ error: 'duplicate_minute' }, 409);
      throw e;
    }
  })
  .put('/body/:id', async (c) => {
    const data = await json(c.req.raw, BodyInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    // Only the manual form's fields: imported columns and extras are kept.
    const formEmpty = { fatPct: null, visceralFat: null, bmi: null, muscleKg: null, boneKg: null, bmrKcal: null, bodyAge: null, waterPct: null, skeletalMusclePct: null, proteinPct: null, note: null };
    try {
      const [row] = await getDb(c.env.DB)
        .update(bodyComposition)
        .set({ ...formEmpty, ...data })
        .where(eq(bodyComposition.id, Number(c.req.param('id'))))
        .returning();
      return row ? c.json(toBodyDTO(row)) : c.json({ error: 'not_found' }, 404);
    } catch (e) {
      if (isUniqueViolation(e)) return c.json({ error: 'duplicate_minute' }, 409);
      throw e;
    }
  })
  .post('/body/import', async (c) => {
    const data = await json(c.req.raw, ImportInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const db = getDb(c.env.DB);
    const existing = await db.select().from(bodyComposition);
    const byMinute = new Map(existing.map((r) => [r.measuredAt, r]));
    const manual = existing.filter((r) => r.source === 'manual');
    const claimed = new Set<number>();
    const toInsert: (typeof bodyComposition.$inferInsert)[] = [];
    const updates: ReturnType<typeof db.update>[] = [];
    let skipped = 0;
    let enriched = 0;
    const seen = new Set<string>();

    for (const r of data.rows as ImportRowIn[]) {
      if (seen.has(r.measuredAt)) continue;
      seen.add(r.measuredAt);
      const at = minutes(r.measuredAt);
      // Closest manual row within ±30 min (same weigh-in typed by hand) gets enriched.
      const match = manual
        .filter((m) => !claimed.has(m.id) && Math.abs(minutes(m.measuredAt) - at) <= ENRICH_WINDOW_MIN)
        .sort((a, b) => Math.abs(minutes(a.measuredAt) - at) - Math.abs(minutes(b.measuredAt) - at))[0];
      if (match) {
        claimed.add(match.id);
        const fill: Record<string, unknown> = { source: 'fitdays' };
        for (const f of NUM_FIELDS) if (match[f] === null && r[f] !== null && r[f] !== undefined) fill[f] = r[f];
        if (!match.extras) fill.extras = JSON.stringify(r.extras);
        updates.push(db.update(bodyComposition).set(fill).where(eq(bodyComposition.id, match.id)) as never);
        enriched++;
        continue;
      }
      if (byMinute.has(r.measuredAt)) {
        skipped++;
        continue;
      }
      toInsert.push({
        ...Object.fromEntries(NUM_FIELDS.map((f) => [f, (r[f] as number | null | undefined) ?? null])),
        measuredAt: r.measuredAt,
        weightKg: r.weightKg,
        source: 'fitdays',
        extras: JSON.stringify(r.extras),
      } as typeof bodyComposition.$inferInsert);
    }

    const perStatement = Math.max(1, Math.floor(MAX_PARAMS / (NUM_FIELDS.length + 3)));
    const statements: unknown[] = [...updates];
    for (let i = 0; i < toInsert.length; i += perStatement) {
      statements.push(db.insert(bodyComposition).values(toInsert.slice(i, i + perStatement)).onConflictDoNothing());
    }
    if (statements.length) await db.batch(statements as [never, ...never[]]);
    return c.json({ inserted: toInsert.length, enriched, skipped });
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
