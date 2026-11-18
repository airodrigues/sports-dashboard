import { weekStart } from '../dates';
import { EF } from '../metrics-config';
import type { RunInput } from './types';

/** Meters per minute per heartbeat. */
export function efficiency(avgSpeedMps: number, avgHr: number): number {
  return (avgSpeedMps * 60) / avgHr;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function weeklyEfficiency(runs: RunInput[], weeks: string[]): { weekStart: string; ef: number | null }[] {
  const byWeek = new Map<string, number[]>();
  for (const r of runs) {
    if (r.distanceM < EF.minRunM || !r.avgHr || !r.avgSpeedMps) continue;
    const w = weekStart(r.startLocal);
    byWeek.set(w, [...(byWeek.get(w) ?? []), efficiency(r.avgSpeedMps, r.avgHr)]);
  }
  return weeks.map((w) => ({ weekStart: w, ef: median(byWeek.get(w) ?? []) }));
}
