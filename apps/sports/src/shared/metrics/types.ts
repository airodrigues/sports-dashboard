export interface SplitSummary {
  splitType: string;
  distance: number | null;
  duration: number | null;
}

/** Minimal activity shape the derived metrics need (one row of `activities`). */
export interface RunInput {
  id: number;
  startLocal: string;
  distanceM: number;
  durationS: number;
  avgSpeedMps: number | null;
  avgHr: number | null;
  fastest5kS: number | null;
  fastest10kS: number | null;
  fastest21kS: number | null;
  splitSummaries: SplitSummary[] | null;
}

export interface RaceInput {
  id: number;
  name: string;
  date: string;
  distanceM: number;
  targetS: number;
}
