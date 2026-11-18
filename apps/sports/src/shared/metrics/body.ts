import { addDays, daysBetween } from '../dates';
import { BODY } from '../metrics-config';

export interface BodyMeasurement {
  id: string | number;
  measuredAt: string;
  weightKg: number;
  fatPct?: number | null;
  visceralFat?: number | null;
  bmi?: number | null;
  muscleKg?: number | null;
  boneKg?: number | null;
  bmrKcal?: number | null;
  bodyAge?: number | null;
  waterPct?: number | null;
  skeletalMusclePct?: number | null;
  proteinPct?: number | null;
  note?: string | null;
}

export type BodyField = Exclude<keyof BodyMeasurement, 'id' | 'measuredAt' | 'note'>;

export interface BodyDelta {
  latest: number | null;
  vsPrevious: number | null;
  vs3Months: number | null;
  series: { date: string; value: number }[];
}

export function bodyDeltas(measurements: BodyMeasurement[], field: BodyField): BodyDelta {
  const series = measurements
    .filter((m) => typeof m[field] === 'number' && Number.isFinite(m[field]))
    .sort((a, b) => a.measuredAt.localeCompare(b.measuredAt))
    .map((m) => ({ date: m.measuredAt, value: m[field] as number }));
  const last = series.at(-1);
  if (!last) return { latest: null, vsPrevious: null, vs3Months: null, series };
  const prev = series.at(-2);
  const target = addDays(last.date.slice(0, 10), -BODY.threeMonthsDays);
  let ref: { date: string; value: number } | null = null;
  let refGap = Infinity;
  for (const p of series.slice(0, -1)) {
    const gap = Math.abs(daysBetween(p.date, target));
    if (gap <= BODY.toleranceDays && gap < refGap) {
      ref = p;
      refGap = gap;
    }
  }
  return {
    latest: last.value,
    vsPrevious: prev ? last.value - prev.value : null,
    vs3Months: ref ? last.value - ref.value : null,
    series,
  };
}
