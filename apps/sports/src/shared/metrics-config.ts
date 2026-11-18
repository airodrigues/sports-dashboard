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
