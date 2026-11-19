import type { Period, SportFilter } from '../shared/api-types';

export interface DashboardSearch {
  period: Period;
  sport: SportFilter;
}

const PERIODS: Period[] = ['7d', '30d', '90d', '1y'];
const SPORTS: SportFilter[] = ['all', 'running', 'strength', 'cycling'];

/** Navigation for a filter change: same history entry, and the page stays where the filters are (below the fold). */
export function filterNavigation(patch: Partial<DashboardSearch>) {
  return { search: (s: DashboardSearch) => ({ ...s, ...patch }), replace: true, resetScroll: false } as const;
}

export function validateDashboardSearch(raw: Record<string, unknown>): DashboardSearch {
  return {
    period: PERIODS.includes(raw.period as Period) ? (raw.period as Period) : '30d',
    sport: SPORTS.includes(raw.sport as SportFilter) ? (raw.sport as SportFilter) : 'all',
  };
}
