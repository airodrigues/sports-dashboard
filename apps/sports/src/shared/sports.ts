export type SportGroup = 'running' | 'strength' | 'cycling' | 'other';

const GROUPS: Record<string, SportGroup> = {
  running: 'running',
  treadmill_running: 'running',
  trail_running: 'running',
  track_running: 'running',
  strength_training: 'strength',
  cycling: 'cycling',
  indoor_cycling: 'cycling',
  virtual_ride: 'cycling',
  mountain_biking: 'cycling',
  road_biking: 'cycling',
  gravel_cycling: 'cycling',
};

export const TYPES_BY_GROUP: Record<Exclude<SportGroup, 'other'>, string[]> = {
  running: Object.keys(GROUPS).filter((k) => GROUPS[k] === 'running'),
  strength: Object.keys(GROUPS).filter((k) => GROUPS[k] === 'strength'),
  cycling: Object.keys(GROUPS).filter((k) => GROUPS[k] === 'cycling'),
};

export function sportGroupOf(typeKey: string): SportGroup {
  return GROUPS[typeKey] ?? 'other';
}
