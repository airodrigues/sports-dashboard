import { describe, expect, it } from 'vitest';
import { fetchForecast, geocode, weatherAt } from '../../src/worker/weather/openmeteo';
import { json, mockFetch } from './helpers';

const now = new Date('2026-11-18T12:00:00Z');

function hourlyDay(date: string) {
  const time = Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, '0')}:00`);
  return {
    hourly: {
      time,
      temperature_2m: time.map((_, h) => 10 + h),
      apparent_temperature: time.map((_, h) => 9 + h),
      relative_humidity_2m: time.map(() => 70),
      dew_point_2m: time.map(() => 12),
      wind_speed_10m: time.map(() => 5),
      weather_code: time.map(() => 2),
    },
  };
}

describe('weatherAt', () => {
  it('uses the archive API for an activity 200 days old', async () => {
    const f = mockFetch(() => json(hourlyDay('2026-05-02')));
    await weatherAt(-23.5, -46.6, '2026-05-02T09:30:00Z', now, f.fn);
    expect(new URL(f.calls[0]!.url).host).toBe('archive-api.open-meteo.com');
  });

  it('uses the forecast API for an activity 10 days old and picks the local start hour', async () => {
    const f = mockFetch(() => json(hourlyDay('2026-11-08')));
    const w = await weatherAt(-23.5, -46.6, '2026-11-08T09:30:00Z', now, f.fn); // 06:30 in São Paulo
    const url = new URL(f.calls[0]!.url);
    expect(url.host).toBe('api.open-meteo.com');
    expect(url.searchParams.get('start_date')).toBe('2026-11-08');
    expect(url.searchParams.get('timezone')).toBe('America/Sao_Paulo');
    expect(w).toEqual({ tempC: 16, apparentC: 15, humidity: 70, dewPointC: 12, windKmh: 5, code: 2 });
  });

  it('throws when the API fails so callers can retry later', async () => {
    const f = mockFetch(() => new Response('x', { status: 500 }));
    await expect(weatherAt(-23.5, -46.6, '2026-11-08T09:30:00Z', now, f.fn)).rejects.toThrow();
  });
});

describe('geocode', () => {
  it('maps Open-Meteo results', async () => {
    const f = mockFetch(() =>
      json({ results: [{ name: 'São Paulo', admin1: 'São Paulo', country: 'Brasil', latitude: -23.55, longitude: -46.63 }] }),
    );
    expect(await geocode('sao paulo', f.fn)).toEqual([{ name: 'São Paulo', admin1: 'São Paulo', country: 'Brasil', lat: -23.55, lon: -46.63 }]);
    const url = new URL(f.calls[0]!.url);
    expect(url.searchParams.get('language')).toBe('pt');
    expect(url.searchParams.get('count')).toBe('5');
  });

  it('returns empty list when nothing is found', async () => {
    const f = mockFetch(() => json({}));
    expect(await geocode('zzz', f.fn)).toEqual([]);
  });
});

describe('fetchForecast', () => {
  it('maps hourly and daily arrays', async () => {
    const time = ['2026-11-18T06:00', '2026-11-18T07:00'];
    const f = mockFetch(() =>
      json({
        current: { time: '2026-11-18T09:00', temperature_2m: 21, apparent_temperature: 20, relative_humidity_2m: 65, dew_point_2m: 14, wind_speed_10m: 9, wind_gusts_10m: 20, uv_index: 3, precipitation_probability: 10, weather_code: 1, is_day: 1 },
        hourly: {
          time,
          temperature_2m: [18, 19],
          apparent_temperature: [17, 18],
          relative_humidity_2m: [80, 75],
          dew_point_2m: [14, 14],
          wind_speed_10m: [5, 6],
          wind_gusts_10m: [9, 10],
          uv_index: [0, 1],
          precipitation_probability: [0, 5],
          precipitation: [0, 0],
          weather_code: [1, 2],
          is_day: [1, 1],
        },
        daily: {
          time: ['2026-11-18'],
          temperature_2m_max: [27],
          temperature_2m_min: [17],
          precipitation_probability_max: [40],
          uv_index_max: [9],
          weather_code: [3],
          sunrise: ['2026-11-18T05:12'],
          sunset: ['2026-11-18T18:31'],
        },
      }),
    );
    const fc = await fetchForecast(-23.5, -46.6, f.fn);
    expect(fc.current.tempC).toBe(21);
    expect(fc.hourly[1]).toMatchObject({ time: '2026-11-18T07:00', tempC: 19, rainProb: 5, isDay: true });
    expect(fc.daily[0]).toMatchObject({ date: '2026-11-18', maxC: 27, sunrise: '2026-11-18T05:12' });
    expect(new URL(f.calls[0]!.url).searchParams.get('forecast_days')).toBe('7');
  });
});
