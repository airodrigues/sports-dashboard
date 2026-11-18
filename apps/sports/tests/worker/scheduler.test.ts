import { describe, expect, it } from 'vitest';
import { nextBackoff, pickTask, type StreamState } from '../../src/worker/sync/scheduler';
import { BACKFILL_ORDER, type GarminStream } from '../../src/worker/sync/streams';

const now = new Date('2026-11-18T12:00:00Z');
const FLOOR = '2024-11-18';
const iso = (minFromNow: number) => new Date(now.getTime() + minFromNow * 60_000).toISOString();

function states(over: Partial<Record<GarminStream, Partial<StreamState>>> = {}): StreamState[] {
  return BACKFILL_ORDER.map((stream) => ({
    stream,
    backfillCursor: null,
    backfillDone: false,
    lastRecentAt: null,
    nextDueAt: iso(30),
    blockedUntil: null,
    errorCount: 0,
    lastError: null,
    ...over[stream],
  }));
}

describe('pickTask', () => {
  it('fresh state picks recent activities first', () => {
    const fresh = states(Object.fromEntries(BACKFILL_ORDER.map((s) => [s, { nextDueAt: null }])));
    expect(pickTask(fresh, now, FLOOR, false)).toEqual({ kind: 'recent', stream: 'activities' });
  });

  it('picks the most overdue recent stream', () => {
    const s = states({ sleep: { nextDueAt: iso(-60) }, hrv: { nextDueAt: iso(-10) } });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'recent', stream: 'sleep' });
  });

  it('when nothing is due picks backfill of the first unfinished stream in order', () => {
    const s = states({ activities: { backfillDone: true } });
    const t = pickTask(s, now, FLOOR, false);
    expect(t.kind).toBe('backfill');
    expect(t.kind === 'backfill' && t.stream).toBe('daily');
  });

  it('activities backfill starts at the cursor offset', () => {
    const s = states({ activities: { backfillCursor: '198' } });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'backfill', stream: 'activities', start: 198 });
  });

  it('daily backfill window is 365 days ending before cursor and never before floor', () => {
    const s = states({ activities: { backfillDone: true }, daily: { backfillCursor: '2025-06-01' } });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'backfill', stream: 'daily', from: '2024-11-18', to: '2025-05-31' });
  });

  it('first daily backfill window ends before the recent window', () => {
    const s = states({ activities: { backfillDone: true } });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'backfill', stream: 'daily', from: '2025-11-15', to: '2026-11-14' });
  });

  it('sleep backfill window is 31 days', () => {
    const s = states({ activities: { backfillDone: true }, daily: { backfillDone: true }, sleep: { backfillCursor: '2026-10-01' } });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'backfill', stream: 'sleep', from: '2026-08-31', to: '2026-09-30' });
  });

  it('blocked stream is skipped until blockedUntil', () => {
    const s = states({
      activities: { nextDueAt: null, blockedUntil: iso(10) },
      daily: { nextDueAt: iso(-5) },
    });
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'recent', stream: 'daily' });
  });

  it('everything done and nothing due returns activity_weather', () => {
    const s = states(Object.fromEntries(BACKFILL_ORDER.map((st) => [st, { backfillDone: true }])));
    expect(pickTask(s, now, FLOOR, false)).toEqual({ kind: 'activity_weather' });
  });

  it('auth error returns activity_weather', () => {
    const fresh = states(Object.fromEntries(BACKFILL_ORDER.map((st) => [st, { nextDueAt: null }])));
    expect(pickTask(fresh, now, FLOOR, true)).toEqual({ kind: 'activity_weather' });
  });
});

describe('nextBackoff', () => {
  it('first error waits 15 min', () => {
    expect(nextBackoff(1, now).toISOString()).toBe(iso(15));
  });
  it('third error waits 60 min', () => {
    expect(nextBackoff(3, now).toISOString()).toBe(iso(60));
  });
  it('nextBackoff caps at 24h', () => {
    expect(nextBackoff(10, now).toISOString()).toBe(iso(1440));
  });
});
