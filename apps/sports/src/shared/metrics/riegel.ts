import { addDays } from '../dates';
import { RIEGEL } from '../metrics-config';
import type { RunInput } from './types';

export function riegel(timeS: number, distM: number, targetM: number): number {
  return timeS * (targetM / distM) ** RIEGEL.exponent;
}

function efforts(r: RunInput): Array<[timeS: number, distM: number]> {
  const out: Array<[number, number]> = [];
  if (r.fastest5kS) out.push([r.fastest5kS, 5000]);
  if (r.fastest10kS) out.push([r.fastest10kS, 10000]);
  if (r.fastest21kS) out.push([r.fastest21kS, 21098]);
  if (out.length === 0 && r.distanceM >= RIEGEL.minWholeRunM && r.durationS > 0) out.push([r.durationS, r.distanceM]);
  return out;
}

/** Best (lowest) predicted time from runs in the `windowWeeks` ending on `asOf` (inclusive). */
export function raceEstimate(runs: RunInput[], asOf: string, targetM: number): number | null {
  const from = addDays(asOf, -RIEGEL.windowWeeks * 7 + 1);
  let best: number | null = null;
  for (const r of runs) {
    const d = r.startLocal.slice(0, 10);
    if (d < from || d > asOf) continue;
    for (const [t, dist] of efforts(r)) {
      const p = riegel(t, dist, targetM);
      if (best === null || p < best) best = p;
    }
  }
  return best;
}

export function weeklyEstimates(runs: RunInput[], weeks: string[], targetM: number): { weekStart: string; estimateS: number | null }[] {
  return weeks.map((w) => ({ weekStart: w, estimateS: raceEstimate(runs, addDays(w, 6), targetM) }));
}
