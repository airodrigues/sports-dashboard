import { describe, expect, it } from 'vitest';
import { badge, bestWindow, hourScore, type HourWeather } from '../../src/shared/metrics/outdoor';

const base: HourWeather = {
  time: '2026-11-18T06:00',
  tempC: 19,
  apparentC: 13,
  humidity: 60,
  dewPointC: 10,
  windKmh: 10,
  gustKmh: 15,
  uv: 2,
  rainProb: 0,
  precipMm: 0,
  code: 1,
  isDay: true,
};

describe('hourScore', () => {
  it('ideal hour scores 100', () => expect(hourScore(base)).toBe(100));
  it('apparent 20 °C scores 92', () => expect(hourScore({ ...base, apparentC: 20 })).toBe(92));
  it('dew point 18 °C scores 90', () => expect(hourScore({ ...base, dewPointC: 18 })).toBe(90));
  it('UV 7 scores 90', () => expect(hourScore({ ...base, uv: 7 })).toBe(90));
  it('never below 0', () => expect(hourScore({ ...base, apparentC: 45, rainProb: 100 })).toBe(0));
});

describe('bestWindow', () => {
  const day = { sunrise: '2026-11-18T05:30', sunset: '2026-11-18T18:40' };
  const hours = (good: number[]): HourWeather[] =>
    Array.from({ length: 24 }, (_, h) => ({
      ...base,
      time: `2026-11-18T${String(h).padStart(2, '0')}:00`,
      apparentC: good.includes(h) ? 17 : 30,
      rainProb: good.includes(h) ? 0 : 90,
      windKmh: 8,
      uv: 1,
    }));

  it('finds the 06:00–08:00 block with its summary', () => {
    expect(bestWindow(hours([6, 7]), [day])).toEqual({
      start: '06:00',
      end: '08:00',
      summary: 'Ideal entre 06:00 e 08:00 — 19 °C, vento leve, UV baixo',
    });
  });

  it('ignores night hours even with a high score', () => {
    expect(bestWindow(hours([22, 23]), [day])).toBeNull();
  });

  it('accepts the hour before sunrise', () => {
    expect(bestWindow(hours([5]), [day])?.start).toBe('05:00');
  });

  it('prefers the longest block', () => {
    expect(bestWindow(hours([7, 15, 16, 17]), [day])).toMatchObject({ start: '15:00', end: '18:00' });
  });
});

describe('badge', () => {
  it('maps scores to badges', () => {
    expect(badge(85)).toBe('great');
    expect(badge(65)).toBe('good');
    expect(badge(40)).toBe('poor');
  });
});
