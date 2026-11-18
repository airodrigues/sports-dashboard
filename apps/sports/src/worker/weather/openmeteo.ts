import { daysBetween, localDate, TIME_ZONE } from '../../shared/dates';
import { WEATHER } from '../../shared/metrics-config';
import type { HourWeather } from '../../shared/metrics/outdoor';

type Fetch = typeof fetch;

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';

const HOURLY = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'dew_point_2m',
  'wind_speed_10m',
  'wind_gusts_10m',
  'uv_index',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'is_day',
];
const DAILY = ['temperature_2m_max', 'temperature_2m_min', 'precipitation_probability_max', 'uv_index_max', 'weather_code', 'sunrise', 'sunset'];

export interface DayWeather {
  date: string;
  maxC: number;
  minC: number;
  rainProbMax: number;
  uvMax: number;
  code: number;
  sunrise: string;
  sunset: string;
}

export interface ForecastDTO {
  current: Omit<HourWeather, 'precipMm'> & { precipMm?: number };
  hourly: HourWeather[];
  daily: DayWeather[];
}

export interface ActivityWeather {
  tempC: number | null;
  apparentC: number | null;
  humidity: number | null;
  dewPointC: number | null;
  windKmh: number | null;
  code: number | null;
}

type Arrays = Record<string, Array<number | string | null> | undefined>;
const num = (v: unknown, fallback = 0) => (typeof v === 'number' ? v : fallback);
const at = (a: Arrays, key: string, i: number) => a[key]?.[i] ?? null;

function url(base: string, params: Record<string, string | number>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  return u.href;
}

export async function fetchForecast(lat: number, lon: number, fetchImpl: Fetch = fetch): Promise<ForecastDTO> {
  const res = await fetchImpl(
    url(FORECAST, {
      latitude: lat,
      longitude: lon,
      current: HOURLY.filter((v) => v !== 'precipitation').join(','),
      hourly: HOURLY.join(','),
      daily: DAILY.join(','),
      timezone: TIME_ZONE,
      forecast_days: 7,
    }),
  );
  if (!res.ok) throw new Error(`Open-Meteo forecast ${res.status}`);
  const body = (await res.json()) as { current: Record<string, unknown>; hourly: Arrays; daily: Arrays };
  const c = body.current;
  const h = body.hourly;
  const d = body.daily;
  return {
    current: {
      time: String(c.time),
      tempC: num(c.temperature_2m),
      apparentC: num(c.apparent_temperature),
      humidity: num(c.relative_humidity_2m),
      dewPointC: num(c.dew_point_2m),
      windKmh: num(c.wind_speed_10m),
      gustKmh: num(c.wind_gusts_10m),
      uv: num(c.uv_index),
      rainProb: num(c.precipitation_probability),
      code: num(c.weather_code),
      isDay: c.is_day === 1,
    },
    hourly: (h.time ?? []).map((t, i) => ({
      time: String(t),
      tempC: num(at(h, 'temperature_2m', i)),
      apparentC: num(at(h, 'apparent_temperature', i)),
      humidity: num(at(h, 'relative_humidity_2m', i)),
      dewPointC: num(at(h, 'dew_point_2m', i)),
      windKmh: num(at(h, 'wind_speed_10m', i)),
      gustKmh: num(at(h, 'wind_gusts_10m', i)),
      uv: num(at(h, 'uv_index', i)),
      rainProb: num(at(h, 'precipitation_probability', i)),
      precipMm: num(at(h, 'precipitation', i)),
      code: num(at(h, 'weather_code', i)),
      isDay: at(h, 'is_day', i) === 1,
    })),
    daily: (d.time ?? []).map((t, i) => ({
      date: String(t),
      maxC: num(at(d, 'temperature_2m_max', i)),
      minC: num(at(d, 'temperature_2m_min', i)),
      rainProbMax: num(at(d, 'precipitation_probability_max', i)),
      uvMax: num(at(d, 'uv_index_max', i)),
      code: num(at(d, 'weather_code', i)),
      sunrise: String(at(d, 'sunrise', i) ?? ''),
      sunset: String(at(d, 'sunset', i) ?? ''),
    })),
  };
}

export async function geocode(q: string, fetchImpl: Fetch = fetch): Promise<{ name: string; admin1: string; country: string; lat: number; lon: number }[]> {
  const res = await fetchImpl(url(GEOCODE, { name: q, count: 5, language: 'pt', format: 'json' }));
  if (!res.ok) return [];
  const body = (await res.json()) as { results?: Array<Record<string, unknown>> };
  return (body.results ?? []).map((r) => ({
    name: String(r.name ?? ''),
    admin1: String(r.admin1 ?? ''),
    country: String(r.country ?? ''),
    lat: num(r.latitude),
    lon: num(r.longitude),
  }));
}

function localHour(instant: Date): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(instant);
  return Number(h);
}

/** Weather at the local start hour of an activity: forecast API (recent days) or archive API (older). */
export async function weatherAt(lat: number, lon: number, startUtc: string, now: Date, fetchImpl: Fetch = fetch): Promise<ActivityWeather | null> {
  const instant = new Date(startUtc.endsWith('Z') || /[+-]\d\d:?\d\d$/.test(startUtc) ? startUtc : `${startUtc}Z`);
  const date = localDate(instant);
  const recent = daysBetween(date, localDate(now)) <= WEATHER.forecastPastDaysMax;
  const res = await fetchImpl(
    url(recent ? FORECAST : ARCHIVE, {
      latitude: lat,
      longitude: lon,
      start_date: date,
      end_date: date,
      hourly: 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,wind_speed_10m,weather_code',
      timezone: TIME_ZONE,
    }),
  );
  if (!res.ok) return null;
  const h = ((await res.json()) as { hourly?: Arrays }).hourly;
  if (!h) return null;
  const i = localHour(instant);
  const n = (k: string) => {
    const v = at(h, k, i);
    return typeof v === 'number' ? v : null;
  };
  return {
    tempC: n('temperature_2m'),
    apparentC: n('apparent_temperature'),
    humidity: n('relative_humidity_2m'),
    dewPointC: n('dew_point_2m'),
    windKmh: n('wind_speed_10m'),
    code: n('weather_code'),
  };
}
