export type GarminStream = 'activities' | 'daily' | 'sleep' | 'hrv' | 'body_battery' | 'vo2max';
export type DailyStream = Exclude<GarminStream, 'activities'>;

export const BACKFILL_ORDER: GarminStream[] = ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max'];
