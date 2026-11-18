import { addDays, daysBetween } from '../dates';
import { LOAD } from '../metrics-config';

export type LoadLabel = 'recovery' | 'maintenance' | 'productive' | 'overload' | 'insufficient';

export interface LoadStatus {
  acute: number;
  chronicWeekly: number;
  ratio: number | null;
  label: LoadLabel;
}

export function loadStatus(loads: { date: string; load: number }[], today: string, firstDataDate: string | null): LoadStatus {
  const acuteFrom = addDays(today, -LOAD.acuteDays + 1);
  const chronicFrom = addDays(today, -LOAD.chronicDays + 1);
  let acute = 0;
  let chronic = 0;
  for (const { date, load } of loads) {
    const d = date.slice(0, 10);
    if (d > today || d < chronicFrom) continue;
    chronic += load;
    if (d >= acuteFrom) acute += load;
  }
  const chronicWeekly = chronic / (LOAD.chronicDays / 7);
  const enoughHistory = firstDataDate !== null && daysBetween(firstDataDate, today) >= LOAD.minHistoryDays;
  if (!enoughHistory || chronicWeekly === 0) return { acute, chronicWeekly, ratio: null, label: 'insufficient' };
  const ratio = acute / chronicWeekly;
  const label: LoadLabel =
    ratio < LOAD.recoveryBelow ? 'recovery' : ratio < LOAD.maintenanceBelow ? 'maintenance' : ratio <= LOAD.productiveUpTo ? 'productive' : 'overload';
  return { acute, chronicWeekly, ratio, label };
}
