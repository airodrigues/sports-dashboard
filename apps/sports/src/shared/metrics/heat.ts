import { HEAT } from '../metrics-config';
import { efficiency } from './efficiency';

export interface HeatRun {
  tempC: number | null;
  avgSpeedMps: number | null;
  avgHr: number | null;
}

export interface GroupStats {
  count: number;
  avgPaceS: number;
  avgHr: number;
  ef: number;
}

export type HeatInsight = { hot: GroupStats; mild: GroupStats } | { insufficient: true };

function stats(runs: HeatRun[]): GroupStats {
  const speed = runs.reduce((s, r) => s + r.avgSpeedMps!, 0) / runs.length;
  const hr = runs.reduce((s, r) => s + r.avgHr!, 0) / runs.length;
  return { count: runs.length, avgPaceS: 1000 / speed, avgHr: hr, ef: efficiency(speed, hr) };
}

export function heatInsight(runs: HeatRun[]): HeatInsight {
  const valid = runs.filter((r) => r.tempC !== null && r.avgSpeedMps && r.avgHr);
  const hot = valid.filter((r) => r.tempC! >= HEAT.hotMinC);
  const mild = valid.filter((r) => r.tempC! >= HEAT.mildMinC && r.tempC! <= HEAT.mildMaxC);
  if (hot.length < HEAT.minRunsPerGroup || mild.length < HEAT.minRunsPerGroup) return { insufficient: true };
  return { hot: stats(hot), mild: stats(mild) };
}
