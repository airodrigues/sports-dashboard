import { describe, expect, it } from 'vitest';
import type { BodyDTO } from '../../src/shared/api-types';
import {
  baseline,
  bodyVsTraining,
  fatMass,
  fatShareSentence,
  leanMass,
  NEUTRAL_TRAINING_SENTENCE,
  recompositionSentence,
  segmentBalance,
  segmentsByGap,
  yearByYear,
} from '../../src/shared/metrics/body-analysis';

let id = 0;
function b(measuredAt: string, over: Partial<BodyDTO> = {}): BodyDTO {
  return {
    id: ++id, measuredAt, weightKg: 71, note: null, source: 'fitdays', extras: null,
    fatPct: null, visceralFat: null, bmi: null, muscleKg: null, boneKg: null, bmrKcal: null, bodyAge: null, waterPct: null, skeletalMusclePct: null, proteinPct: null,
    subcutaneousFatPct: null, fatMassKg: null, fatFreeMassKg: null, skeletalMuscleKg: null, muscleRatePct: null, proteinMassKg: null, waterKg: null, asmi: null,
    bodyScore: null, obesityPct: null, targetWeightKg: null, weightControlKg: null, fatControlKg: null, muscleControlKg: null,
    ...over,
  };
}
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}:00Z`) + d * 864e5).toISOString().slice(0, 16);

describe('fat and lean mass', () => {
  it('uses the measured fat mass, or derives it from weight and fat %', () => {
    expect(fatMass(b('2026-11-13T08:10', { weightKg: 71, fatPct: 8.8, fatMassKg: 6.2 }))).toBe(6.2);
    expect(fatMass(b('2020-11-04T12:01', { weightKg: 80, fatPct: 20 }))).toBe(16);
    expect(fatMass(b('2020-11-04T12:01', { weightKg: 80 }))).toBeNull();
    expect(leanMass(b('2020-11-04T12:01', { weightKg: 80, fatPct: 20 }))).toBe(64);
  });
});

describe('baseline', () => {
  const rows = [b('2025-11-10T07:00'), b('2026-08-10T07:00'), b('2026-08-16T07:00'), b('2026-11-08T07:00'), b('2026-11-13T08:10')];
  it('picks the closest measurement to the target within ±21 days, never the latest', () => {
    expect(baseline(rows, 91)?.measuredAt).toBe('2026-08-16T07:00');
    expect(baseline(rows, 365)?.measuredAt).toBe('2025-11-10T07:00');
    expect(baseline(rows, 3)?.measuredAt).toBe('2026-11-08T07:00');
  });
  it('prefers the earlier one on a tie and returns null when none is close', () => {
    const tie = [b('2026-08-11T08:10'), b('2026-08-17T08:10'), b('2026-11-13T08:10')];
    expect(baseline(tie, 91)?.measuredAt).toBe('2026-08-11T08:10');
    expect(baseline([b('2026-01-01T07:00'), b('2026-11-13T08:10')], 91)).toBeNull();
    expect(baseline([b('2026-11-13T08:10')], 91)).toBeNull();
  });
});

describe('segmentsByGap', () => {
  it('splits at gaps longer than 60 days only', () => {
    const pts = [{ t: '2026-01-01T07:00' }, { t: '2026-03-01T07:00' }, { t: '2026-05-01T07:00' }];
    expect(segmentsByGap(pts).map((s) => s.length)).toEqual([2, 1]); // Jan→Mar = 59 days, Mar→May = 61 days
  });
});

describe('fatShareSentence', () => {
  it('says how much of the weight change was fat', () => {
    const first = b('2020-11-04T12:01', { weightKg: 82.9, fatPct: 18.9 });
    const last = b('2026-11-13T08:10', { weightKg: 71, fatPct: 8.8, fatMassKg: 6.2 });
    expect(fatShareSentence(first, last)).toBe('Dos 11,9 kg que saíram, 80% foram gordura.');
    expect(fatShareSentence(last, first)).toMatch(/^Dos 11,9 kg que entraram, \d+% foram gordura\.$/);
  });
  it('states both changes when the fat share would fall outside 0–100%', () => {
    const at = (d: string, weightKg: number, fatMassKg: number) => b(d, { weightKg, fatPct: 10, fatMassKg });
    expect(fatShareSentence(at('2026-01-01T07:00', 74, 10), at('2026-06-01T07:00', 72, 7))).toBe('O peso caiu 2,0 kg e a massa gorda caiu 3,0 kg.');
    expect(fatShareSentence(at('2026-01-01T07:00', 74, 7), at('2026-06-01T07:00', 72, 7.5))).toBe('O peso caiu 2,0 kg e a massa gorda subiu 0,5 kg.');
  });
  it('stays silent for changes under 1 kg or without fat data', () => {
    expect(fatShareSentence(b('2026-01-01T07:00', { weightKg: 71, fatPct: 9 }), b('2026-02-01T07:00', { weightKg: 71.5, fatPct: 9 }))).toBeNull();
    expect(fatShareSentence(b('2026-01-01T07:00', { weightKg: 75 }), b('2026-02-01T07:00', { weightKg: 71, fatPct: 9 }))).toBeNull();
  });
});

describe('recompositionSentence', () => {
  it('appears when muscle rose with a stable weight in the last 6 months', () => {
    const rows = [b('2026-05-20T07:00', { weightKg: 71.3, muscleKg: 59.6 }), b('2026-11-13T08:10', { weightKg: 71, muscleKg: 60.3 })];
    expect(recompositionSentence(rows)).toMatch(/recomposição/);
  });
  it('is absent when weight moved or muscle did not rise enough', () => {
    expect(recompositionSentence([b('2026-06-01T07:00', { weightKg: 73, muscleKg: 59 }), b('2026-11-13T08:10', { weightKg: 71, muscleKg: 60.3 })])).toBeNull();
    expect(recompositionSentence([b('2026-06-01T07:00', { weightKg: 71, muscleKg: 60 }), b('2026-11-13T08:10', { weightKg: 71, muscleKg: 60.3 })])).toBeNull();
  });
});

describe('bodyVsTraining', () => {
  const now = new Date('2026-11-18T12:00:00Z');
  const mondays = Array.from({ length: 13 }, (_, i) => addDays('2026-08-17T07:00', i * 7));
  const weeks = mondays.slice(0, 12).map((m, i) => ({ weekStart: m.slice(0, 10), running: i % 2 ? 20 : 80 }));
  const series = (delta: (i: number) => number) => {
    let fat = 12;
    return mondays.map((m, i) => {
      const row = b(m, { fatPct: Number(fat.toFixed(2)) });
      fat += delta(i);
      return row;
    });
  };

  it('finds a clear pattern: fat falls in weeks with more km', () => {
    const r = bodyVsTraining(series((i) => (i % 2 ? 0.2 : -0.3)), weeks, now);
    expect(r.pairs).toBe(12);
    expect(r.r!).toBeLessThanOrEqual(-0.4);
    expect(r.sentence).toBe('Nos períodos com mais km por semana, sua gordura tende a cair.');
  });

  it('stays neutral without a pattern', () => {
    const r = bodyVsTraining(series((i) => (Math.floor(i / 2) % 2 ? -0.3 : 0.2)), weeks, now);
    expect(Math.abs(r.r ?? 0)).toBeLessThan(0.4);
    expect(r.sentence).toBe(NEUTRAL_TRAINING_SENTENCE);
  });

  it('ignores pairs more than 60 days apart and needs at least 8 pairs', () => {
    const sparse = [b('2026-01-05T07:00', { fatPct: 12 }), b('2026-04-06T07:00', { fatPct: 10 }), b('2026-07-06T07:00', { fatPct: 9 })];
    const r = bodyVsTraining(sparse, [{ weekStart: '2026-01-05', running: 50 }], now);
    expect(r.pairs).toBe(0);
    expect(r.sentence).toBe(NEUTRAL_TRAINING_SENTENCE);
  });
});

describe('yearByYear', () => {
  it('groups first and last of each year', () => {
    const rows = [b('2024-01-10T07:00', { weightKg: 75, fatPct: 14 }), b('2024-12-20T07:00', { weightKg: 71, fatPct: 9 }), b('2025-03-01T07:00', { weightKg: 72 })];
    expect(yearByYear(rows)).toEqual([
      { year: '2024', n: 2, w0: 75, w1: 71, f0: 14, f1: 9 },
      { year: '2025', n: 1, w0: 72, w1: 72, f0: null, f1: null },
    ]);
  });
});

describe('segmentBalance', () => {
  it('compares right and left muscle mass', () => {
    const seg = (kg: number) => ({ kg, pct: 120, label: 'Alto' });
    expect(segmentBalance({ ranges: {}, muscleSegments: { rightArm: seg(3.8), leftArm: seg(3.8), rightLeg: seg(10.6), leftLeg: seg(10) } })).toEqual({ arms: 100, legs: 94 });
    expect(segmentBalance(null)).toBeNull();
    expect(segmentBalance({ ranges: {} })).toBeNull();
  });
});
