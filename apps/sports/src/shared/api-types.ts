/** DTOs shared by the Worker API and the SPA. */
import type { HeatInsight } from './metrics/heat';
import type { StepsSummary } from './metrics/steps';
import type { LoadStatus } from './metrics/load';
import type { DayWeatherDTO, HourWeather, OutdoorBadge, OutdoorWindow } from './metrics/outdoor';
import type { RaceCardData } from './metrics/race';
import type { SplitSummary } from './metrics/types';
import type { SportGroup } from './sports';

export type { HeatInsight, LoadStatus, RaceCardData, SportGroup };

/** The main-panel card's view of one measurement. */
export interface BodySnapshot {
  weightKg: number;
  fatPct: number | null;
  subcutaneousFatPct: number | null;
  muscleKg: number | null;
  bodyScore: number | null;
}

export type Period = '7d' | '30d' | '90d' | '1y';
export type SportFilter = 'all' | 'running' | 'strength' | 'cycling';
export const PERIOD_DAYS: Record<Period, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

export interface SyncStatusDTO {
  /** `reachedOn`: how far back the history of this stream goes so far (YYYY-MM-DD), null before it starts. */
  streams: { stream: string; backfillDone: boolean; progressPct: number; reachedOn: string | null; lastRecentAt: string | null; lastError: string | null }[];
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
  body: { latestAt: string | null; daysSince: number | null; latest: BodySnapshot | null; previous: BodySnapshot | null };
  vitals: {
    bodyBattery: { latest: number | null; at: string | null; todayMax: number | null; max7dAvg: number | null };
    sleep: { date: string | null; totalS: number | null; score: number | null; deepS: number | null; lightS: number | null; remS: number | null; awakeS: number | null };
    restingHr: { value: number | null; series14d: { date: string; value: number }[] };
    hrv: { value: number | null; weeklyAvg: number | null; status: string | null; series14d: { date: string; value: number }[] };
    vo2max: { value: number | null; date: string | null };
    steps: StepsSummary;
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

export type SegmentPart = 'rightArm' | 'leftArm' | 'trunk' | 'rightLeg' | 'leftLeg';
export interface BodySegment {
  kg: number | null;
  pct: number | null;
  label: string | null;
}

/** Everything from the scale that has no column of its own; `raw` keeps the whole original row. */
export interface BodyExtras {
  ranges: Record<string, [number, number]>;
  fatSegments?: Partial<Record<SegmentPart, BodySegment>>;
  muscleSegments?: Partial<Record<SegmentPart, BodySegment>>;
  impedance?: Partial<Record<SegmentPart, { z20: number | null; z100: number | null }>>;
  heartRate?: number | null;
  heartIndex?: number | null;
  raw?: Record<string, string>;
}

/** Numeric fields filled by the Fitdays import (no form field). */
export const IMPORT_ONLY_FIELDS = [
  'subcutaneousFatPct',
  'fatMassKg',
  'fatFreeMassKg',
  'skeletalMuscleKg',
  'muscleRatePct',
  'proteinMassKg',
  'waterKg',
  'asmi',
  'bodyScore',
  'obesityPct',
  'targetWeightKg',
  'weightControlKg',
  'fatControlKg',
  'muscleControlKg',
] as const;
export type ImportOnlyField = (typeof IMPORT_ONLY_FIELDS)[number];

/** The 11 fields of the manual form. */
export const FORM_FIELDS = ['weightKg', 'fatPct', 'visceralFat', 'bmi', 'muscleKg', 'boneKg', 'bmrKcal', 'bodyAge', 'waterPct', 'skeletalMusclePct', 'proteinPct'] as const;
export type FormField = (typeof FORM_FIELDS)[number];

export type ImportRow = { measuredAt: string; weightKg: number; extras: BodyExtras } & Record<Exclude<FormField, 'weightKg'> | ImportOnlyField, number | null>;

export type BodyDTO = {
  id: number;
  measuredAt: string;
  weightKg: number;
  note: string | null;
  source: 'manual' | 'fitdays';
  /** Without `raw` (kept only in the database). Null for manual rows. */
  extras: Omit<BodyExtras, 'raw'> | null;
} & Record<Exclude<FormField, 'weightKg'> | ImportOnlyField, number | null>;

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
