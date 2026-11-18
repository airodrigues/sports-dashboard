import { OUTDOOR } from '../metrics-config';

export interface HourWeather {
  /** Local time, "YYYY-MM-DDTHH:mm". */
  time: string;
  tempC: number;
  apparentC: number;
  humidity: number;
  dewPointC: number;
  windKmh: number;
  gustKmh: number;
  uv: number;
  rainProb: number;
  precipMm: number;
  code: number;
  isDay: boolean;
}

export interface Daylight {
  sunrise: string;
  sunset: string;
}

export interface OutdoorWindow {
  start: string;
  end: string;
  summary: string;
}

export type OutdoorBadge = 'great' | 'good' | 'poor';

export function hourScore(h: Pick<HourWeather, 'apparentC' | 'dewPointC' | 'windKmh' | 'rainProb' | 'uv'>): number {
  const o = OUTDOOR;
  const outOfRange = h.apparentC < o.apparentMin ? o.apparentMin - h.apparentC : h.apparentC > o.apparentMax ? h.apparentC - o.apparentMax : 0;
  let score = 100;
  score -= o.perDegreeOut * outOfRange;
  score -= o.perDewDegree * Math.max(0, h.dewPointC - o.dewMax);
  score -= o.perKmh * Math.max(0, h.windKmh - o.windMaxKmh);
  score -= o.perRainPct * Math.max(0, h.rainProb - o.rainProbMax);
  if (h.uv >= o.uvFrom) score -= o.perUv * (h.uv - (o.uvFrom - 1));
  return Math.round(Math.min(100, Math.max(0, score)));
}

export function badge(score: number): OutdoorBadge {
  return score >= OUTDOOR.badgeGreat ? 'great' : score >= OUTDOOR.badgeGood ? 'good' : 'poor';
}

const shiftHours = (localTime: string, hours: number) => {
  const d = new Date(`${localTime}:00Z`);
  d.setUTCHours(d.getUTCHours() + hours);
  return d.toISOString().slice(0, 16);
};

function inDaylight(time: string, days: Daylight[]): boolean {
  return days.some((d) => time >= shiftHours(d.sunrise, -OUTDOOR.preSunriseH) && time < d.sunset);
}

const windLabel = (kmh: number) => (kmh < 10 ? 'vento leve' : kmh < 20 ? 'vento moderado' : 'vento forte');
const uvLabel = (uv: number) => (uv < 3 ? 'UV baixo' : uv < 6 ? 'UV moderado' : 'UV alto');

/** Longest run of consecutive daylight hours scoring ≥ windowMinScore (ties → higher mean score). */
export function bestWindow(hours: HourWeather[], days: Daylight[]): OutdoorWindow | null {
  let best: HourWeather[] = [];
  let bestMean = -1;
  let current: HourWeather[] = [];
  const consider = () => {
    if (current.length < OUTDOOR.minWindowH) return;
    const mean = current.reduce((s, h) => s + hourScore(h), 0) / current.length;
    if (current.length > best.length || (current.length === best.length && mean > bestMean)) {
      best = current;
      bestMean = mean;
    }
  };
  for (const h of hours) {
    if (inDaylight(h.time, days) && hourScore(h) >= OUTDOOR.windowMinScore) current = [...current, h];
    else {
      consider();
      current = [];
    }
  }
  consider();
  if (best.length === 0) return null;

  const start = best[0]!.time.slice(11, 16);
  const end = shiftHours(best.at(-1)!.time, 1).slice(11, 16);
  const temp = Math.round(best.reduce((s, h) => s + h.tempC, 0) / best.length);
  const wind = Math.max(...best.map((h) => h.windKmh));
  const uv = Math.max(...best.map((h) => h.uv));
  return { start, end, summary: `Ideal entre ${start} e ${end} — ${temp} °C, ${windLabel(wind)}, ${uvLabel(uv)}` };
}

export interface DayWeatherDTO {
  date: string;
  maxC: number;
  minC: number;
  rainProbMax: number;
  uvMax: number;
  code: number;
  sunrise: string;
  sunset: string;
}
