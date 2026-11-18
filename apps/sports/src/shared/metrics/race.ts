import { addDays, daysBetween, weekStart } from '../dates';
import { paceFromTarget } from '../format';
import { RACE } from '../metrics-config';
import { weeklyEfficiency } from './efficiency';
import { raceEstimate, weeklyEstimates } from './riegel';
import type { RaceInput, RunInput } from './types';

export interface RaceCardData {
  daysLeft: number;
  targetS: number;
  targetPaceS: number;
  estimateS: number | null;
  estimate4wAgoS: number | null;
  longestRunM: number;
  kmAtTargetPaceThisWeek: number;
  weekly: { weekStart: string; estimateS: number | null; ef: number | null }[];
}

/** Km run at or faster than target pace + tolerance during the current week (Mon..today). */
export function kmAtTargetPace(runs: RunInput[], targetPaceS: number, today: string): number {
  const from = weekStart(today);
  const limit = targetPaceS + RACE.paceToleranceSPerKm;
  let meters = 0;
  for (const r of runs) {
    const d = r.startLocal.slice(0, 10);
    if (d < from || d > today) continue;
    const active = (r.splitSummaries ?? []).filter((s) => s.splitType === RACE.activeSplitType && s.distance && s.duration);
    const segments: Array<readonly [number, number]> = active.length
      ? active.map((s) => [s.distance!, s.duration!] as const)
      : [[r.distanceM, r.durationS] as const];
    for (const [dist, dur] of segments) if (dist > 0 && dur / (dist / 1000) <= limit) meters += dist;
  }
  return meters / 1000;
}

export function longestRun(runs: RunInput[], today: string): number {
  const from = addDays(today, -RACE.longRunDays + 1);
  return runs.reduce((max, r) => {
    const d = r.startLocal.slice(0, 10);
    return d >= from && d <= today ? Math.max(max, r.distanceM) : max;
  }, 0);
}

export function raceCard(race: RaceInput, runs: RunInput[], today: string): RaceCardData {
  const targetPaceS = paceFromTarget(race.targetS, race.distanceM);
  const current = weekStart(today);
  const weeks = Array.from({ length: RACE.chartWeeks }, (_, i) => addDays(current, -7 * (RACE.chartWeeks - 1 - i)));
  const estimates = weeklyEstimates(runs, weeks, race.distanceM);
  const efs = weeklyEfficiency(runs, weeks);
  return {
    daysLeft: Math.max(0, daysBetween(today, race.date)),
    targetS: race.targetS,
    targetPaceS,
    estimateS: raceEstimate(runs, today, race.distanceM),
    estimate4wAgoS: raceEstimate(runs, addDays(today, -28), race.distanceM),
    longestRunM: longestRun(runs, today),
    kmAtTargetPaceThisWeek: kmAtTargetPace(runs, targetPaceS, today),
    weekly: weeks.map((w, i) => ({ weekStart: w, estimateS: estimates[i]!.estimateS, ef: efs[i]!.ef })),
  };
}

export function matchRaceResult(race: Pick<RaceInput, 'date' | 'distanceM'>, runs: RunInput[]): { activityId: number; resultS: number } | null {
  const best = runs
    .filter((r) => r.startLocal.slice(0, 10) === race.date && r.distanceM >= race.distanceM * RACE.resultMinFraction)
    .sort((a, b) => b.distanceM - a.distanceM)[0];
  return best ? { activityId: best.id, resultS: best.durationS } : null;
}
