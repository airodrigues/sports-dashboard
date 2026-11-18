/** Every tunable constant from the spec (§8.2, §9) lives here. */

export const SYNC = {
  recentDays: 3,
  intervalsMin: { activities: 60, daily: 180, sleep: 180, hrv: 180, body_battery: 180, vo2max: 720 },
  windowDays: { daily: 365, sleep: 31, hrv: 31, body_battery: 31, vo2max: 31 },
  activitiesPageSize: 99,
  recentActivitiesLimit: 20,
  weatherPerRun: 5,
  tokenRefreshMarginMin: 10,
  backoffBaseMin: 15,
  backoffMaxMin: 1440,
} as const;

export const LOAD = { acuteDays: 7, chronicDays: 28, minHistoryDays: 21, recoveryBelow: 0.8, maintenanceBelow: 1.0, productiveUpTo: 1.3 } as const;

export const RIEGEL = { exponent: 1.06, windowWeeks: 6, minWholeRunM: 5000 } as const;

export const EF = { minRunM: 3000 } as const;

export const RACE = {
  halfMarathonM: 21097.5,
  paceToleranceSPerKm: 5,
  longRunDays: 28,
  resultMinFraction: 0.95,
  chartWeeks: 12,
  activeSplitType: 'INTERVAL_ACTIVE',
} as const;

export const HEAT = { hotMinC: 25, mildMinC: 12, mildMaxC: 22, minRunsPerGroup: 5 } as const;

export const OUTDOOR = {
  apparentMin: 8,
  apparentMax: 18,
  perDegreeOut: 4,
  dewMax: 16,
  perDewDegree: 5,
  windMaxKmh: 20,
  perKmh: 2,
  rainProbMax: 30,
  perRainPct: 1,
  uvFrom: 6,
  perUv: 5,
  preSunriseH: 1,
  windowMinScore: 70,
  minWindowH: 1,
  badgeGreat: 80,
  badgeGood: 60,
} as const;

export const WEATHER = { cacheMinutes: 30, forecastPastDaysMax: 90 } as const;

export const BODY ={ threeMonthsDays: 91, toleranceDays: 21 } as const;
