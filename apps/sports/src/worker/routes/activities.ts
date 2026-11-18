import { and, desc, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import type { ActivityDetailDTO, ActivityListItem } from '../../shared/api-types';
import { addDays, localDate } from '../../shared/dates';
import type { SplitSummary } from '../../shared/metrics/types';
import { sportGroupOf } from '../../shared/sports';
import { getDb } from '../db/client';
import { activities, activityWeather } from '../db/schema';
import type { Env } from '../env';
import { typeFilter } from '../queries';
import { parsePeriod, parseSport } from './analysis';
import { PERIOD_DAYS } from '../../shared/api-types';

const PAGE = 20;

type Row = typeof activities.$inferSelect;
type WeatherRow = typeof activityWeather.$inferSelect | null;

function toItem(a: Row, w: WeatherRow): ActivityListItem {
  const group = sportGroupOf(a.typeKey);
  const speed = a.avgSpeedMps && a.avgSpeedMps > 0 ? a.avgSpeedMps : a.distanceM > 0 && a.durationS > 0 ? a.distanceM / a.durationS : null;
  return {
    id: a.id,
    name: a.name,
    typeKey: a.typeKey,
    group,
    startLocal: a.startLocal,
    distanceM: a.distanceM,
    durationS: a.durationS,
    avgHr: a.avgHr,
    elevationGainM: a.elevationGainM,
    paceS: group === 'running' && speed ? 1000 / speed : null,
    speedKmh: group === 'cycling' && speed ? speed * 3.6 : null,
    weather: w ? { tempC: w.tempC, code: w.code } : null,
  };
}

export const activityRoutes = new Hono<{ Bindings: Env }>()
  .get('/activities', async (c) => {
    const db = getDb(c.env.DB);
    const period = parsePeriod(c.req.query('period'));
    const sport = parseSport(c.req.query('sport'));
    const offset = Math.max(0, Number(c.req.query('cursor') ?? 0) || 0);
    const from = addDays(localDate(new Date()), -PERIOD_DAYS[period] + 1);
    const rows = await db
      .select()
      .from(activities)
      .leftJoin(activityWeather, eq(activityWeather.activityId, activities.id))
      .where(and(gte(activities.startLocal, from), typeFilter(sport)))
      .orderBy(desc(activities.startLocal))
      .limit(PAGE + 1)
      .offset(offset);
    const items = rows.slice(0, PAGE).map((r) => toItem(r.activities, r.activity_weather));
    return c.json({ items, nextCursor: rows.length > PAGE ? String(offset + PAGE) : null });
  })
  .get('/activities/:id', async (c) => {
    const db = getDb(c.env.DB);
    const [r] = await db
      .select()
      .from(activities)
      .leftJoin(activityWeather, eq(activityWeather.activityId, activities.id))
      .where(eq(activities.id, Number(c.req.param('id'))));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const a = r.activities;
    const w = r.activity_weather;
    const detail: ActivityDetailDTO = {
      ...toItem(a, w),
      maxHr: a.maxHr,
      trainingLoad: a.trainingLoad,
      aerobicTe: a.aerobicTe,
      anaerobicTe: a.anaerobicTe,
      vo2max: a.vo2max,
      zones: { z1S: a.hrZone1S, z2S: a.hrZone2S, z3S: a.hrZone3S, z4S: a.hrZone4S, z5S: a.hrZone5S },
      fastest: { k1: a.fastest1kS, k5: a.fastest5kS, k10: a.fastest10kS, k21: a.fastest21kS },
      splitSummaries: (a.splitSummaries as SplitSummary[] | null) ?? null,
      weatherFull: w ? { tempC: w.tempC, apparentC: w.apparentC, humidity: w.humidity, dewPointC: w.dewPointC, windKmh: w.windKmh, code: w.code } : null,
    };
    return c.json(detail);
  });
