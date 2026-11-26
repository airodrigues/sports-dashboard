import { and, asc, desc, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { OverviewDTO } from '../../shared/api-types';
import { addDays, daysBetween, localDate, weekStart } from '../../shared/dates';
import { RACE, RIEGEL } from '../../shared/metrics-config';
import { weeklyEfficiency } from '../../shared/metrics/efficiency';
import { loadStatus } from '../../shared/metrics/load';
import { raceCard } from '../../shared/metrics/race';
import { stepsSummary } from '../../shared/metrics/steps';
import { getDb } from '../db/client';
import { activities, bodyComposition, dailyMetrics, races } from '../db/schema';
import type { Env } from '../env';
import { lastWeeks, loadRuns, weeklyVolume } from '../queries';
import { syncStatus } from './sync';

const snapshot = (m: { weightKg: number; fatPct: number | null; subcutaneousFatPct: number | null; muscleKg: number | null; bodyScore: number | null } | undefined) =>
  m ? { weightKg: m.weightKg, fatPct: m.fatPct, subcutaneousFatPct: m.subcutaneousFatPct, muscleKg: m.muscleKg, bodyScore: m.bodyScore } : null;

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export async function overview(env: Env, now = new Date()): Promise<OverviewDTO> {
  const db = getDb(env.DB);
  const today = localDate(now);
  const weeks = lastWeeks(weekStart(today), RACE.chartWeeks);
  const runsFrom = addDays(weeks[0]!, -RIEGEL.windowWeeks * 7);

  const [runs, volume, loads, [first], [race], measurements, recent, [vo2Daily], [vo2Act], sync] = await Promise.all([
    loadRuns(db, runsFrom),
    weeklyVolume(db, weeks),
    db
      .select({ date: sql<string>`substr(${activities.startLocal}, 1, 10)`, load: sql<number>`sum(${activities.trainingLoad})` })
      .from(activities)
      .where(and(gte(activities.startLocal, addDays(today, -27)), isNotNull(activities.trainingLoad)))
      .groupBy(sql`1`),
    db.select({ first: sql<string | null>`min(substr(${activities.startLocal}, 1, 10))` }).from(activities),
    db
      .select()
      .from(races)
      .where(and(eq(races.status, 'active'), gte(races.date, today)))
      .orderBy(asc(races.date))
      .limit(1),
    // Only the two latest weigh-ins and the five card fields: never the stored raw rows.
    db
      .select({
        measuredAt: bodyComposition.measuredAt,
        weightKg: bodyComposition.weightKg,
        fatPct: bodyComposition.fatPct,
        subcutaneousFatPct: bodyComposition.subcutaneousFatPct,
        muscleKg: bodyComposition.muscleKg,
        bodyScore: bodyComposition.bodyScore,
      })
      .from(bodyComposition)
      .orderBy(desc(bodyComposition.measuredAt))
      .limit(2),
    db.select().from(dailyMetrics).where(gte(dailyMetrics.date, addDays(today, -21))).orderBy(asc(dailyMetrics.date)),
    db.select({ date: dailyMetrics.date, value: dailyMetrics.vo2max }).from(dailyMetrics).where(isNotNull(dailyMetrics.vo2max)).orderBy(desc(dailyMetrics.date)).limit(1),
    db
      .select({ date: activities.startLocal, value: activities.vo2max })
      .from(activities)
      .where(isNotNull(activities.vo2max))
      .orderBy(desc(activities.startLocal))
      .limit(1),
    syncStatus(env, now),
  ]);

  const [latestRow, previousRow] = measurements;
  const latestBody = latestRow?.measuredAt ?? null;

  const last14 = recent.filter((r) => r.date >= addDays(today, -13));
  const series = (pick: (r: (typeof recent)[number]) => number | null) =>
    last14.flatMap((r) => {
      const v = pick(r);
      return v === null ? [] : [{ date: r.date, value: v }];
    });
  const bbRow = [...recent].reverse().find((r) => r.bbLatest !== null);
  const sleepRow = [...recent].reverse().find((r) => r.sleepTotalS !== null);
  const hrvRow = [...recent].reverse().find((r) => r.hrvLastNight !== null);
  const rhr = series((r) => r.restingHr);
  const hrv = series((r) => r.hrvLastNight);
  const max7d = bbRow ? recent.filter((r) => r.date < bbRow.date && r.date >= addDays(bbRow.date, -7) && r.bbMax !== null).map((r) => r.bbMax!) : [];
  const vo2 = vo2Daily ?? (vo2Act ? { date: vo2Act.date.slice(0, 10), value: vo2Act.value } : null);

  return {
    today,
    race: race
      ? { id: race.id, name: race.name, date: race.date, distanceM: race.distanceM, ...raceCard({ ...race }, runs, today) }
      : null,
    training: {
      weeklyVolume: volume,
      load: loadStatus(loads, today, first?.first ?? null),
      efficiency: weeklyEfficiency(runs, weeks),
    },
    body: {
      latestAt: latestBody,
      daysSince: latestBody ? daysBetween(latestBody, today) : null,
      latest: snapshot(latestRow),
      previous: snapshot(previousRow),
    },
    vitals: {
      bodyBattery: { latest: bbRow?.bbLatest ?? null, at: bbRow?.bbLatestAt ?? null, todayMax: bbRow?.bbMax ?? null, max7dAvg: avg(max7d) },
      sleep: {
        date: sleepRow?.date ?? null,
        totalS: sleepRow?.sleepTotalS ?? null,
        score: sleepRow?.sleepScore ?? null,
        deepS: sleepRow?.sleepDeepS ?? null,
        lightS: sleepRow?.sleepLightS ?? null,
        remS: sleepRow?.sleepRemS ?? null,
        awakeS: sleepRow?.sleepAwakeS ?? null,
      },
      restingHr: { value: rhr.at(-1)?.value ?? null, series14d: rhr },
      hrv: { value: hrvRow?.hrvLastNight ?? null, weeklyAvg: hrvRow?.hrvWeeklyAvg ?? null, status: hrvRow?.hrvStatus ?? null, series14d: hrv },
      vo2max: { value: vo2?.value ?? null, date: vo2?.date ?? null },
      steps: stepsSummary(recent.map((r) => ({ date: r.date, steps: r.steps })), today),
    },
    sync,
  };
}

export const overviewRoutes = new Hono<{ Bindings: Env }>().get('/overview', async (c) => c.json(await overview(c.env)));

