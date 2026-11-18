import { describe, expect, it } from 'vitest';
import { weekStart } from '../../src/shared/dates';
import { formatDuration, formatPace, paceFromTarget, targetFromPace } from '../../src/shared/format';
import { efficiency, weeklyEfficiency } from '../../src/shared/metrics/efficiency';
import { heatInsight } from '../../src/shared/metrics/heat';
import { loadStatus } from '../../src/shared/metrics/load';
import { kmAtTargetPace, longestRun, matchRaceResult, raceCard } from '../../src/shared/metrics/race';
import { raceEstimate, riegel, weeklyEstimates } from '../../src/shared/metrics/riegel';
import type { RaceInput, RunInput } from '../../src/shared/metrics/types';
import { sportGroupOf } from '../../src/shared/sports';

const HALF = 21097.5;

function run(over: Partial<RunInput>): RunInput {
  return {
    id: 1,
    startLocal: '2026-11-16T07:00:00',
    distanceM: 10000,
    durationS: 3300,
    avgSpeedMps: 10000 / 3300,
    avgHr: 150,
    fastest5kS: null,
    fastest10kS: null,
    fastest21kS: null,
    splitSummaries: null,
    ...over,
  };
}

describe('riegel', () => {
  it('5 km in 25:00 predicts ~1:55:00 for a half', () => {
    expect(riegel(1500, 5000, HALF)).toBeCloseTo(6900, -1);
  });
  it('10 km in 50:00 predicts ~1:50:19 for a half', () => {
    expect(riegel(3000, 10000, HALF)).toBeCloseTo(6619, -1);
  });
});

describe('raceEstimate', () => {
  it('picks the best (lowest) prediction and ignores runs older than 6 weeks', () => {
    const runs = [
      run({ id: 1, startLocal: '2026-11-10T07:00:00', fastest5kS: 1500 }), // ~6900
      run({ id: 2, startLocal: '2026-11-12T07:00:00', fastest10kS: 3000 }), // ~6619
      run({ id: 3, startLocal: '2026-09-01T07:00:00', fastest5kS: 1200 }), // too old
    ];
    expect(raceEstimate(runs, '2026-11-18', HALF)).toBeCloseTo(6619, -1);
  });

  it('falls back to whole run only when >= 5000 m and no fastest splits', () => {
    expect(raceEstimate([run({ distanceM: 4000, durationS: 1200 })], '2026-11-18', HALF)).toBeNull();
    expect(raceEstimate([run({ distanceM: 5000, durationS: 1500 })], '2026-11-18', HALF)).toBeCloseTo(6900, -1);
  });

  it('weeklyEstimates uses the 6 weeks ending on each week Sunday', () => {
    const runs = [run({ startLocal: '2026-11-17T07:00:00', fastest5kS: 1500 })];
    const res = weeklyEstimates(runs, ['2026-11-09', '2026-11-16'], HALF);
    expect(res[0]).toEqual({ weekStart: '2026-11-09', estimateS: null });
    expect(res[1]!.estimateS).toBeCloseTo(6900, -1);
  });
});

describe('loadStatus', () => {
  const day = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;
  // today = 2026-11-28; acute window 11-22..11-28, chronic window 11-01..11-28
  const build = (acute: number, older: number) => [
    { date: day(25), load: acute },
    { date: day(10), load: older },
  ];
  const first = '2026-10-01';

  it('ratio 1.25 is productive', () => {
    const s = loadStatus(build(350, 770), day(28), first);
    expect(s.acute).toBe(350);
    expect(s.chronicWeekly).toBe(280);
    expect(s.ratio).toBeCloseTo(1.25);
    expect(s.label).toBe('productive');
  });
  it('ratio 0.75 is recovery', () => {
    expect(loadStatus(build(210, 910), day(28), first).label).toBe('recovery');
  });
  it('ratio 1.0 is productive', () => {
    expect(loadStatus(build(280, 840), day(28), first).label).toBe('productive');
  });
  it('ratio 0.9 is maintenance', () => {
    expect(loadStatus(build(252, 868), day(28), first).label).toBe('maintenance');
  });
  it('ratio 1.4 is overload', () => {
    expect(loadStatus(build(392, 728), day(28), first).label).toBe('overload');
  });
  it('20 days of history is insufficient', () => {
    const s = loadStatus(build(350, 770), day(28), day(8));
    expect(s.label).toBe('insufficient');
    expect(s.ratio).toBeNull();
  });
});

describe('efficiency', () => {
  it('3.0 m/s at 150 bpm is 1.2', () => {
    expect(efficiency(3.0, 150)).toBeCloseTo(1.2);
  });
  it('weekly median ignores short runs and runs without HR', () => {
    const runs = [
      run({ startLocal: '2026-11-16T07:00:00', avgSpeedMps: 3.0, avgHr: 150 }), // 1.2
      run({ startLocal: '2026-11-17T07:00:00', avgSpeedMps: 3.3, avgHr: 150 }), // 1.32
      run({ startLocal: '2026-11-18T07:00:00', avgSpeedMps: 3.6, avgHr: 150 }), // 1.44
      run({ startLocal: '2026-11-18T18:00:00', distanceM: 2000, avgSpeedMps: 5, avgHr: 100 }),
      run({ startLocal: '2026-11-19T07:00:00', avgHr: null }),
    ];
    expect(weeklyEfficiency(runs, ['2026-11-16'])[0]!.ef).toBeCloseTo(1.32);
  });
});

describe('format', () => {
  it('target 1:50:00 in a half is 5:13/km', () => {
    expect(formatPace(paceFromTarget(6600, HALF))).toBe('5:13');
    expect(formatDuration(6600)).toBe('1:50:00');
  });
  it('pace 5:13 over a half is 6604 s', () => {
    expect(targetFromPace(313, HALF)).toBe(6604);
    expect(formatDuration(6604)).toBe('1:50:04');
  });
  it('durations under one hour have no hour part', () => {
    expect(formatDuration(2730)).toBe('45:30');
  });
});

describe('race card', () => {
  const race: RaceInput = { id: 1, name: 'Meia de SP', date: '2027-01-04', distanceM: HALF, targetS: 6600 };

  it('kmAtTargetPace counts runs at target + 5 s/km and excludes slower', () => {
    const runs = [
      run({ startLocal: '2026-11-16T07:00:00', distanceM: 8000, durationS: 8 * 318 }),
      run({ startLocal: '2026-11-17T07:00:00', distanceM: 6000, durationS: 6 * 319 }),
    ];
    expect(kmAtTargetPace(runs, 313, '2026-11-18')).toBeCloseTo(8);
  });

  it('kmAtTargetPace uses active interval splits when present', () => {
    const runs = [
      run({
        distanceM: 10000,
        durationS: 3500,
        splitSummaries: [
          { splitType: 'INTERVAL_ACTIVE', distance: 4000, duration: 4 * 300 },
          { splitType: 'INTERVAL_RECOVERY', distance: 1000, duration: 400 },
        ],
      }),
    ];
    expect(kmAtTargetPace(runs, 313, '2026-11-18')).toBeCloseTo(4);
  });

  it('longest run looks at the last 28 days', () => {
    const runs = [run({ startLocal: '2026-11-01T07:00:00', distanceM: 16000 }), run({ startLocal: '2026-10-01T07:00:00', distanceM: 20000 })];
    expect(longestRun(runs, '2026-11-18')).toBe(16000);
  });

  it('raceCard computes days left, target pace and estimate 4 weeks ago', () => {
    const runs = [run({ startLocal: '2026-11-17T07:00:00', fastest10kS: 3000 }), run({ startLocal: '2026-10-19T07:00:00', fastest5kS: 1500 })];
    const card = raceCard(race, runs, '2026-11-18');
    expect(card.daysLeft).toBe(47);
    expect(card.targetPaceS).toBeCloseTo(312.8, 0);
    expect(card.estimateS).toBeCloseTo(6619, -1);
    expect(card.estimate4wAgoS).toBeCloseTo(6900, -1);
    expect(card.weekly).toHaveLength(12);
    expect(card.weekly.at(-1)!.weekStart).toBe('2026-11-16');
  });

  it('matchRaceResult finds a 21.0 km run on race day and ignores 15 km', () => {
    const runs = [
      run({ id: 7, startLocal: '2027-01-04T07:00:00', distanceM: 15000, durationS: 4500 }),
      run({ id: 8, startLocal: '2027-01-04T07:00:00', distanceM: 21010, durationS: 6700 }),
    ];
    expect(matchRaceResult(race, runs)).toEqual({ activityId: 8, resultS: 6700 });
    expect(matchRaceResult(race, [runs[0]!])).toBeNull();
  });
});

describe('heatInsight', () => {
  it('4 hot runs is insufficient', () => {
    const r = (tempC: number) => ({ tempC, avgSpeedMps: 3, avgHr: 150 });
    expect(heatInsight([r(28), r(28), r(28), r(28), r(15), r(15), r(15), r(15), r(15)])).toEqual({ insufficient: true });
  });
  it('compares hot and mild groups', () => {
    const hot = Array.from({ length: 5 }, () => ({ tempC: 28, avgSpeedMps: 3, avgHr: 160 }));
    const mild = Array.from({ length: 5 }, () => ({ tempC: 16, avgSpeedMps: 3.2, avgHr: 150 }));
    const res = heatInsight([...hot, ...mild, { tempC: null, avgSpeedMps: 3, avgHr: 150 }]);
    expect('insufficient' in res).toBe(false);
    if (!('insufficient' in res)) {
      expect(res.hot.count).toBe(5);
      expect(res.mild.avgHr).toBe(150);
      expect(res.hot.avgPaceS).toBeCloseTo(333.3, 0);
    }
  });
});

describe('weekStart and sport groups', () => {
  it('Sunday 23:30 belongs to the week starting the previous Monday', () => {
    expect(weekStart('2026-11-15T23:30:00')).toBe('2026-11-09');
    expect(weekStart('2026-11-16T00:10:00')).toBe('2026-11-16');
  });
  it('maps Garmin type keys to sport groups', () => {
    expect(sportGroupOf('treadmill_running')).toBe('running');
    expect(sportGroupOf('strength_training')).toBe('strength');
    expect(sportGroupOf('indoor_cycling')).toBe('cycling');
    expect(sportGroupOf('yoga')).toBe('other');
  });
});
