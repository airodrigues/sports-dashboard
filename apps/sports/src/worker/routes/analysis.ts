import { and, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { type AnalysisDTO, PERIOD_DAYS, type Period, type SportFilter } from '../../shared/api-types';
import { addDays, localDate, weekStart } from '../../shared/dates';
import { heatInsight } from '../../shared/metrics/heat';
import { TYPES_BY_GROUP } from '../../shared/sports';
import { getDb } from '../db/client';
import { activities, activityWeather } from '../db/schema';
import type { Env } from '../env';
import { typeFilter, weeklyVolume } from '../queries';

export function parsePeriod(v: string | undefined): Period {
  return v && v in PERIOD_DAYS ? (v as Period) : '30d';
}

export function parseSport(v: string | undefined): SportFilter {
  return v === 'running' || v === 'strength' || v === 'cycling' ? v : 'all';
}

export async function analysis(env: Env, period: Period, sport: SportFilter, now = new Date()): Promise<AnalysisDTO> {
  const db = getDb(env.DB);
  const today = localDate(now);
  const from = addDays(today, -PERIOD_DAYS[period] + 1);
  const firstWeek = weekStart(from);
  const weeks: string[] = [];
  for (let w = firstWeek; w <= today; w = addDays(w, 7)) weeks.push(w);
  const inRange = and(gte(activities.startLocal, from), typeFilter(sport));
  const runningTypes = inArray(activities.typeKey, TYPES_BY_GROUP.running);

  const [volume, [zones], pace, heatRows] = await Promise.all([
    weeklyVolume(db, weeks, sport),
    db
      .select({
        z1S: sql<number>`coalesce(sum(${activities.hrZone1S}), 0)`,
        z2S: sql<number>`coalesce(sum(${activities.hrZone2S}), 0)`,
        z3S: sql<number>`coalesce(sum(${activities.hrZone3S}), 0)`,
        z4S: sql<number>`coalesce(sum(${activities.hrZone4S}), 0)`,
        z5S: sql<number>`coalesce(sum(${activities.hrZone5S}), 0)`,
      })
      .from(activities)
      .where(inRange),
    sport === 'all' || sport === 'running'
      ? db
          .select({ date: activities.startLocal, speed: activities.avgSpeedMps, avgHr: activities.avgHr })
          .from(activities)
          .where(and(gte(activities.startLocal, from), runningTypes, isNotNull(activities.avgHr), isNotNull(activities.avgSpeedMps)))
          .orderBy(activities.startLocal)
      : Promise.resolve([]),
    db
      .select({ tempC: activityWeather.tempC, avgSpeedMps: activities.avgSpeedMps, avgHr: activities.avgHr })
      .from(activities)
      .innerJoin(activityWeather, eq(activityWeather.activityId, activities.id))
      .where(runningTypes),
  ]);

  return {
    volume,
    paceVsHr: pace.filter((p) => p.speed! > 0).map((p) => ({ date: p.date, paceS: 1000 / p.speed!, avgHr: p.avgHr! })),
    zones: zones ?? { z1S: 0, z2S: 0, z3S: 0, z4S: 0, z5S: 0 },
    heat: heatInsight(heatRows),
  };
}

export const analysisRoutes = new Hono<{ Bindings: Env }>().get('/analysis', async (c) =>
  c.json(await analysis(c.env, parsePeriod(c.req.query('period')), parseSport(c.req.query('sport')))),
);
