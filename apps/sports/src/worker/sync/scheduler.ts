import { addDays, localDate, maxDate } from '../../shared/dates';
import { SYNC } from '../../shared/metrics-config';
import { BACKFILL_ORDER, type DailyStream, type GarminStream } from './streams';

export interface StreamState {
  stream: GarminStream;
  backfillCursor: string | null;
  backfillDone: boolean;
  lastRecentAt: string | null;
  nextDueAt: string | null;
  blockedUntil: string | null;
  errorCount: number;
  lastError: string | null;
}

export type SyncTask =
  | { kind: 'recent'; stream: GarminStream }
  | { kind: 'backfill'; stream: 'activities'; start: number }
  | { kind: 'backfill'; stream: DailyStream; from: string; to: string }
  | { kind: 'activity_weather' };

const order = (s: GarminStream) => BACKFILL_ORDER.indexOf(s);

export function pickTask(states: StreamState[], now: Date, floorDate: string, authError: boolean): SyncTask {
  if (authError) return { kind: 'activity_weather' };
  const nowMs = now.getTime();
  const available = states.filter((s) => !s.blockedUntil || Date.parse(s.blockedUntil) <= nowMs);

  const due = available
    .filter((s) => s.nextDueAt === null || Date.parse(s.nextDueAt) <= nowMs)
    .sort((a, b) => {
      const ta = a.nextDueAt === null ? -Infinity : Date.parse(a.nextDueAt);
      const tb = b.nextDueAt === null ? -Infinity : Date.parse(b.nextDueAt);
      return ta - tb || order(a.stream) - order(b.stream);
    });
  if (due[0]) return { kind: 'recent', stream: due[0].stream };

  const pending = available.filter((s) => !s.backfillDone).sort((a, b) => order(a.stream) - order(b.stream))[0];
  if (pending) {
    if (pending.stream === 'activities') return { kind: 'backfill', stream: 'activities', start: Number(pending.backfillCursor ?? 0) };
    const stream = pending.stream;
    const to = pending.backfillCursor ? addDays(pending.backfillCursor, -1) : addDays(localDate(now), -SYNC.recentDays - 1);
    const from = maxDate(addDays(to, -SYNC.windowDays[stream] + 1), floorDate);
    return { kind: 'backfill', stream, from, to };
  }
  return { kind: 'activity_weather' };
}

export function nextBackoff(errorCount: number, now: Date): Date {
  const minutes = Math.min(SYNC.backoffBaseMin * 2 ** Math.max(0, errorCount - 1), SYNC.backoffMaxMin);
  return new Date(now.getTime() + minutes * 60_000);
}
