import { and, asc, gte, inArray, lte, sql } from 'drizzle-orm';
import type { SportFilter, WeekVolume } from '../shared/api-types';
import { addDays } from '../shared/dates';
import type { RunInput, SplitSummary } from '../shared/metrics/types';
import { sportGroupOf, TYPES_BY_GROUP } from '../shared/sports';
import type { DB } from './db/client';
import { activities } from './db/schema';

export function typeFilter(sport: SportFilter) {
  return sport === 'all' ? undefined : inArray(activities.typeKey, TYPES_BY_GROUP[sport]);
}

/** Running activities from `from` (inclusive), shaped for the derived metrics. */
export async function loadRuns(db: DB, from: string): Promise<RunInput[]> {
  const rows = await db
    .select({
      id: activities.id,
      startLocal: activities.startLocal,
      distanceM: activities.distanceM,
      durationS: activities.durationS,
      avgSpeedMps: activities.avgSpeedMps,
      avgHr: activities.avgHr,
      fastest5kS: activities.fastest5kS,
      fastest10kS: activities.fastest10kS,
      fastest21kS: activities.fastest21kS,
      splitSummaries: activities.splitSummaries,
    })
    .from(activities)
    .where(and(gte(activities.startLocal, from), inArray(activities.typeKey, TYPES_BY_GROUP.running)))
    .orderBy(asc(activities.startLocal));
  return rows.map((r) => ({ ...r, splitSummaries: (r.splitSummaries as SplitSummary[] | null) ?? null }));
}

/** Weekly volume for the `weeks` Mondays given (ascending), with a 4-week moving average of total km. */
export async function weeklyVolume(db: DB, weeks: string[], sport: SportFilter = 'all'): Promise<WeekVolume[]> {
  if (weeks.length === 0) return [];
  const extended = [addDays(weeks[0]!, -21), addDays(weeks[0]!, -14), addDays(weeks[0]!, -7), ...weeks];
  const from = extended[0]!;
  const to = addDays(weeks.at(-1)!, 6);
  const filter = typeFilter(sport);
  const rows = await db
    .select({
      week: sql<string>`date(substr(${activities.startLocal}, 1, 10), '-6 days', 'weekday 1')`,
      typeKey: activities.typeKey,
      distanceM: sql<number>`sum(${activities.distanceM})`,
      durationS: sql<number>`sum(${activities.durationS})`,
    })
    .from(activities)
    .where(and(gte(activities.startLocal, from), lte(activities.startLocal, `${to}T23:59:59`), filter))
    .groupBy(sql`1`, activities.typeKey);

  const byWeek = new Map(extended.map((w) => [w, { running: 0, cycling: 0, other: 0, strengthMin: 0 }]));
  for (const r of rows) {
    const bucket = byWeek.get(r.week);
    if (!bucket) continue;
    const group = sportGroupOf(r.typeKey);
    if (group === 'strength') bucket.strengthMin += (r.durationS ?? 0) / 60;
    else bucket[group] += (r.distanceM ?? 0) / 1000;
  }
  const totals = extended.map((w) => {
    const b = byWeek.get(w)!;
    return b.running + b.cycling + b.other;
  });
  return weeks.map((w, i) => {
    const idx = i + 3;
    const window = totals.slice(idx - 3, idx + 1);
    return { weekStart: w, ...byWeek.get(w)!, movingAvg4w: window.reduce((s, v) => s + v, 0) / window.length };
  });
}

/** `count` Mondays ending with the week of `today`. */
export function lastWeeks(mondayOfToday: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(mondayOfToday, -7 * (count - 1 - i)));
}
