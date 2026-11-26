import { addDays } from '../dates';

export interface StepsSummary {
  /** Steps so far today: a partial count until the day ends. Null without a reading. */
  today: number | null;
  /** Average of the seven complete days before today (days without a reading left out). Today is never counted. */
  avg7d: number | null;
  /** Seven dated slots, from six days ago to today; a day without a reading has a null value. */
  series7d: { date: string; value: number | null }[];
}

/** Today's steps, the week leading to today and the average of the seven complete days before it. */
export function stepsSummary(rows: { date: string; steps: number | null }[], today: string): StepsSummary {
  const byDate = new Map(rows.map((r) => [r.date, r.steps]));
  const on = (daysAgo: number) => byDate.get(addDays(today, -daysAgo)) ?? null;
  const before = [7, 6, 5, 4, 3, 2, 1].map(on).filter((v): v is number => v !== null);
  return {
    today: on(0),
    avg7d: before.length ? Math.round(before.reduce((t, v) => t + v, 0) / before.length) : null,
    series7d: [6, 5, 4, 3, 2, 1, 0].map((d) => ({ date: addDays(today, -d), value: on(d) })),
  };
}
