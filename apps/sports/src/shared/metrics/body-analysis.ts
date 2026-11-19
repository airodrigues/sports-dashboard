/**
 * Body-composition analysis for the Composição dashboard. Pure functions; `rows` are always in
 * ascending order of `measuredAt` (local "yyyy-MM-ddTHH:mm").
 */
import type { BodyDTO, BodyExtras } from '../api-types';

const DAY_MS = 864e5;
const t = (s: string) => Date.parse(`${s.slice(0, 16)}:00Z`);
const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** −1: lower is better, +1: higher is better, 0: neutral. Used to colour deltas. */
export const DIRECTION: Record<string, -1 | 0 | 1> = {
  weightKg: 0,
  bmrKcal: 0,
  fatPct: -1,
  subcutaneousFatPct: -1,
  visceralFat: -1,
  fatMass: -1,
  fatMassKg: -1,
  bodyAge: -1,
  muscleKg: 1,
  leanMass: 1,
  waterPct: 1,
  skeletalMusclePct: 1,
  skeletalMuscleKg: 1,
  bodyScore: 1,
  proteinPct: 1,
};

/** Measured fat mass, or weight × fat% (rows before the scale reported it). */
export function fatMass(m: BodyDTO): number | null {
  if (m.fatMassKg !== null) return m.fatMassKg;
  if (m.fatPct === null) return null;
  return Math.round(m.weightKg * m.fatPct * 10) / 1000;
}

export function leanMass(m: BodyDTO): number | null {
  const f = fatMass(m);
  return f === null ? null : Math.round((m.weightKg - f) * 1000) / 1000;
}

/** Closest measurement to (latest − days) within ±21 days, excluding the latest; ties go to the earlier one. */
export function baseline(rows: BodyDTO[], days: number, toleranceDays = 21): BodyDTO | null {
  const last = rows.at(-1);
  if (!last) return null;
  const target = t(last.measuredAt) - days * DAY_MS;
  let best: BodyDTO | null = null;
  for (const r of rows.slice(0, -1)) {
    const d = Math.abs(t(r.measuredAt) - target);
    if (d > toleranceDays * DAY_MS) continue;
    if (!best || d < Math.abs(t(best.measuredAt) - target)) best = r;
  }
  return best;
}

/** Splits a time series wherever consecutive points are more than `gapDays` apart. */
export function segmentsByGap<T extends { t: string }>(pts: T[], gapDays = 60): T[][] {
  const out: T[][] = [];
  for (const p of pts) {
    const cur = out.at(-1);
    if (cur && t(p.t) - t(cur.at(-1)!.t) <= gapDays * DAY_MS) cur.push(p);
    else out.push([p]);
  }
  return out;
}

/** "Dos X kg que saíram, Y% foram gordura." (both changes when Y is outside 0–100) — only for |Δweight| ≥ 1 kg with fat data at both ends. */
export function fatShareSentence(first: BodyDTO, last: BodyDTO): string | null {
  const dw = last.weightKg - first.weightKg;
  const f0 = fatMass(first);
  const f1 = fatMass(last);
  if (Math.abs(dw) < 1 || f0 === null || f1 === null) return null;
  const share = Math.round(((f1 - f0) / dw) * 100);
  // A share outside 0–100% reads as nonsense ("150% foram gordura"): say both changes instead.
  if (share < 0 || share > 100) {
    const verb = (d: number) => (d < 0 ? 'caiu' : 'subiu');
    return `O peso ${verb(dw)} ${nf1.format(Math.abs(dw))} kg e a massa gorda ${verb(f1 - f0)} ${nf1.format(Math.abs(f1 - f0))} kg.`;
  }
  return `Dos ${nf1.format(Math.abs(dw))} kg que ${dw < 0 ? 'saíram' : 'entraram'}, ${share}% foram gordura.`;
}

/** Last 6 months: stable weight (|Δ| ≤ 1 kg) and muscle up ≥ 0.5 kg. */
export function recompositionSentence(rows: BodyDTO[]): string | null {
  const last = rows.at(-1);
  if (!last || last.muscleKg === null) return null;
  const from = t(last.measuredAt) - 183 * DAY_MS;
  const first = rows.find((r) => t(r.measuredAt) >= from && r.muscleKg !== null && r !== last);
  if (!first) return null;
  const dw = last.weightKg - first.weightKg;
  const dm = last.muscleKg - first.muscleKg!;
  if (Math.abs(dw) > 1 || dm < 0.5) return null;
  return `Nos últimos 6 meses a massa muscular subiu ${nf1.format(dm)} kg com o peso estável: recomposição.`;
}

export const NEUTRAL_TRAINING_SENTENCE = 'Os dois gráficos dividem o mesmo eixo de tempo para comparar períodos.';

function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  return sxx === 0 || syy === 0 ? null : sxy / Math.sqrt(sxx * syy);
}

/**
 * Δfat% between consecutive weigh-ins (≤ 60 days apart, both in the last 12 months) against the average
 * weekly running km of the weeks that start in between. A sentence only for n ≥ 8 and |r| ≥ 0.4.
 */
export function bodyVsTraining(rows: BodyDTO[], weeks: { weekStart: string; running: number }[], now: Date): { pairs: number; r: number | null; sentence: string } {
  const since = now.getTime() - 365 * DAY_MS;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i]!;
    const b = rows[i + 1]!;
    if (t(a.measuredAt) < since || a.fatPct === null || b.fatPct === null) continue;
    if (t(b.measuredAt) - t(a.measuredAt) > 60 * DAY_MS) continue;
    const from = a.measuredAt.slice(0, 10);
    const to = b.measuredAt.slice(0, 10);
    const inside = weeks.filter((w) => w.weekStart >= from && w.weekStart < to);
    if (!inside.length) continue;
    xs.push(inside.reduce((s, w) => s + w.running, 0) / inside.length);
    ys.push(b.fatPct - a.fatPct);
  }
  const r = xs.length >= 2 ? pearson(xs, ys) : null;
  let sentence = NEUTRAL_TRAINING_SENTENCE;
  if (xs.length >= 8 && r !== null && Math.abs(r) >= 0.4) sentence = `Nos períodos com mais km por semana, sua gordura tende a ${r < 0 ? 'cair' : 'subir'}.`;
  return { pairs: xs.length, r, sentence };
}

export function yearByYear(rows: BodyDTO[]): { year: string; n: number; w0: number; w1: number; f0: number | null; f1: number | null }[] {
  const by = new Map<string, BodyDTO[]>();
  for (const r of rows) {
    const y = r.measuredAt.slice(0, 4);
    by.set(y, [...(by.get(y) ?? []), r]);
  }
  return [...by].map(([year, rs]) => ({ year, n: rs.length, w0: rs[0]!.weightKg, w1: rs.at(-1)!.weightKg, f0: rs[0]!.fatPct, f1: rs.at(-1)!.fatPct }));
}

/** Right/left muscle balance (min/max × 100) for arms and legs, from the latest measurement's segments. */
export function segmentBalance(extras: Omit<BodyExtras, 'raw'> | null): { arms: number; legs: number } | null {
  const s = extras?.muscleSegments;
  const pair = (a?: number | null, b?: number | null) => (a && b ? Math.round((Math.min(a, b) / Math.max(a, b)) * 100) : null);
  const arms = pair(s?.rightArm?.kg, s?.leftArm?.kg);
  const legs = pair(s?.rightLeg?.kg, s?.leftLeg?.kg);
  return arms === null || legs === null ? null : { arms, legs };
}
