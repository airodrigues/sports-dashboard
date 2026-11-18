import { describe, expect, it } from 'vitest';
import { bodyDeltas, type BodyMeasurement } from '../../src/shared/metrics/body';

const m = (measuredAt: string, weightKg: number, fatPct: number | null = null): BodyMeasurement => ({
  id: measuredAt,
  measuredAt,
  weightKg,
  fatPct,
});

describe('bodyDeltas', () => {
  it('single measurement has no deltas', () => {
    const d = bodyDeltas([m('2026-11-15T07:00:00', 74.2)], 'weightKg');
    expect(d).toEqual({ latest: 74.2, vsPrevious: null, vs3Months: null, series: [{ date: '2026-11-15T07:00:00', value: 74.2 }] });
  });

  it('computes deltas vs previous and ~3 months ago', () => {
    const d = bodyDeltas(
      [m('2026-08-16T07:00:00', 76.0), m('2026-11-08T07:00:00', 74.6), m('2026-11-15T07:00:00', 74.2), m('2026-09-20T07:00:00', 75.5)],
      'weightKg',
    );
    expect(d.latest).toBe(74.2);
    expect(d.vsPrevious).toBeCloseTo(-0.4);
    expect(d.vs3Months).toBeCloseTo(-1.8);
    expect(d.series.map((p) => p.value)).toEqual([76.0, 75.5, 74.6, 74.2]);
  });

  it('measurement without the field is skipped, no NaN', () => {
    const d = bodyDeltas([m('2026-11-08T07:00:00', 74.6, 19.2), m('2026-11-15T07:00:00', 74.2, null)], 'fatPct');
    expect(d.latest).toBe(19.2);
    expect(d.vsPrevious).toBeNull();
    expect(JSON.stringify(d)).not.toContain('NaN');
  });

  it('no point within 3 months ± 21 days gives null', () => {
    const d = bodyDeltas([m('2026-10-20T07:00:00', 75), m('2026-11-15T07:00:00', 74)], 'weightKg');
    expect(d.vs3Months).toBeNull();
  });
});
