import { describe, expect, it } from 'vitest';
import { stepsSummary } from '../../src/shared/metrics/steps';

// Synthetic week: eight days ending on "today", one of them without a reading.
const rows = [
  { date: '2026-11-18', steps: 6990 },
  { date: '2026-11-19', steps: 5210 },
  { date: '2026-11-20', steps: 11380 },
  { date: '2026-11-21', steps: 7620 },
  { date: '2026-11-22', steps: 8650 },
  { date: '2026-11-23', steps: null },
  { date: '2026-11-24', steps: 7460 },
  { date: '2026-11-25', steps: 8412 },
];

describe('stepsSummary', () => {
  it('gives today, the seven days up to today and the average of the seven complete days before', () => {
    const s = stepsSummary(rows, '2026-11-25');
    expect(s.today).toBe(8412);
    expect(s.series7d.map((p) => p.date)).toEqual(['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25']);
    expect(s.series7d[4]).toEqual({ date: '2026-11-23', value: null });
    expect(s.series7d[6]).toEqual({ date: '2026-11-25', value: 8412 });
    // (6990 + 5210 + 11380 + 7620 + 8650 + 7460) / 6: the day without a reading is left out, today is not counted.
    expect(s.avg7d).toBe(7885);
  });

  it('has no today and no average when there is nothing to read, and still seven dated slots', () => {
    const s = stepsSummary([], '2026-11-25');
    expect(s.today).toBeNull();
    expect(s.avg7d).toBeNull();
    expect(s.series7d).toHaveLength(7);
    expect(s.series7d.at(-1)).toEqual({ date: '2026-11-25', value: null });
  });

  it('keeps a real zero as zero', () => {
    expect(stepsSummary([{ date: '2026-11-25', steps: 0 }], '2026-11-25').today).toBe(0);
  });

  it('leaves today out of the average, so a partial day does not pull it down', () => {
    const s = stepsSummary([{ date: '2026-11-24', steps: 8000 }, { date: '2026-11-25', steps: 100 }], '2026-11-25');
    expect(s.avg7d).toBe(8000);
  });

  it('ignores rows older than the eight days it reads', () => {
    const s = stepsSummary([{ date: '2026-11-10', steps: 30000 }, { date: '2026-11-24', steps: 8000 }], '2026-11-25');
    expect(s.avg7d).toBe(8000);
    expect(s.series7d.every((p) => p.date >= '2026-11-19')).toBe(true);
  });
});
