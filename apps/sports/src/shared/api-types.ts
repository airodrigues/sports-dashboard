/** DTOs shared by the Worker API and the SPA. */
import type { BodyDelta, BodyField } from './metrics/body';
import type { HeatInsight } from './metrics/heat';
import type { LoadStatus } from './metrics/load';
import type { DayWeatherDTO, HourWeather, OutdoorBadge, OutdoorWindow } from './metrics/outdoor';
import type { RaceCardData } from './metrics/race';
import type { SplitSummary } from './metrics/types';
import type { SportGroup } from './sports';

export type { BodyDelta, BodyField, HeatInsight, LoadStatus, RaceCardData, SportGroup };

export type Period = '7d' | '30d' | '90d' | '1y';
export type SportFilter = 'all' | 'running' | 'strength' | 'cycling';
export const PERIOD_DAYS: Record<Period, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

export interface SyncStatusDTO {
  streams: { stream: string; backfillDone: boolean; progressPct: number; lastRecentAt: string | null; lastError: string | null }[];
  authError: boolean;
  keyExpiresOn: string | null;
}

export interface WeatherDTO {
  city: string;
  current: Omit<HourWeather, 'precipMm'> & { score: number };
  hourly24: (HourWeather & { score: number })[];
  daily7: DayWeatherDTO[];
  window: OutdoorWindow | null;
  badge: OutdoorBadge;
  fetchedAt: string;
}

export interface WeekVolume {
  weekStart: string;
  /** km */
  running: number;
  /** km */
  cycling: number;
  /** km */
  other: number;
  /** minutes */
  strengthMin: number;
  /** 4-week moving average of total km */
  movingAvg4w: number;
}

export interface RaceCardDTO extends RaceCardData {
  id: number;
  name: string;
  date: string;
  distanceM: number;
}

export interface OverviewDTO {
  today: string;
  race: RaceCardDTO | null;
  training: { weeklyVolume: WeekVolume[]; load: LoadStatus; efficiency: { weekStart: string; ef: number | null }[] };
  body: { latestAt: string | null; daysSince: number | null; main: Record<'weightKg' | 'fatPct' | 'muscleKg' | 'visceralFat', BodyDelta>; others: Partial<Record<BodyField, BodyDelta>> };
  vitals: {
    bodyBattery: { latest: number | null; at: string | null; todayMax: number | null; max7dAvg: number | null };
    sleep: { date: string | null; totalS: number | null; score: number | null; deepS: number | null; lightS: number | null; remS: number | null; awakeS: number | null };
    restingHr: { value: number | null; series14d: { date: string; value: number }[] };
    hrv: { value: number | null; weeklyAvg: number | null; status: string | null; series14d: { date: string; value: number }[] };
    vo2max: { value: number | null; date: string | null };
  };
  sync: SyncStatusDTO;
}

export interface AnalysisDTO {
  volume: WeekVolume[];
  paceVsHr: { date: string; paceS: number; avgHr: number }[];
  zones: { z1S: number; z2S: number; z3S: number; z4S: number; z5S: number };
  heat: HeatInsight;
}

export interface ActivityListItem {
  id: number;
  name: string | null;
  typeKey: string;
  group: SportGroup;
  startLocal: string;
  distanceM: number;
  durationS: number;
  avgHr: number | null;
  elevationGainM: number | null;
  /** s/km, running only */
  paceS: number | null;
  /** km/h, cycling only */
  speedKmh: number | null;
  weather: { tempC: number | null; code: number | null } | null;
}

export interface ActivityDetailDTO extends ActivityListItem {
  maxHr: number | null;
  trainingLoad: number | null;
  aerobicTe: number | null;
  anaerobicTe: number | null;
  vo2max: number | null;
  zones: { z1S: number | null; z2S: number | null; z3S: number | null; z4S: number | null; z5S: number | null };
  fastest: { k1: number | null; k5: number | null; k10: number | null; k21: number | null };
  splitSummaries: SplitSummary[] | null;
  weatherFull: { tempC: number | null; apparentC: number | null; humidity: number | null; dewPointC: number | null; windKmh: number | null; code: number | null } | null;
}

export interface BodyDTO {
  id: number;
  measuredAt: string;
  weightKg: number;
  fatPct: number | null;
  visceralFat: number | null;
  bmi: number | null;
  muscleKg: number | null;
  boneKg: number | null;
  bmrKcal: number | null;
  bodyAge: number | null;
  waterPct: number | null;
  skeletalMusclePct: number | null;
  proteinPct: number | null;
  note: string | null;
}

export interface RaceDTO {
  id: number;
  name: string;
  date: string;
  distanceM: number;
  targetS: number;
  location: string | null;
  status: 'active' | 'done';
  resultS: number | null;
  resultActivityId: number | null;
}

export interface SettingsDTO {
  cityName: string;
  lat: number;
  lon: number;
  garminKeyExpiresOn: string | null;
  backfillDailyYears: number;
}
