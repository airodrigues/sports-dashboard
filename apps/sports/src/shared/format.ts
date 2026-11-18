const pad = (n: number) => String(n).padStart(2, '0');

/** Seconds per km → "m:ss". */
export function formatPace(sPerKm: number): string {
  const s = Math.round(sPerKm);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** Seconds → "h:mm:ss" (or "m:ss" under one hour). */
export function formatDuration(totalS: number): string {
  const s = Math.round(totalS);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export function paceFromTarget(targetS: number, distanceM: number): number {
  return targetS / (distanceM / 1000);
}

export function targetFromPace(paceS: number, distanceM: number): number {
  return Math.round((paceS * distanceM) / 1000);
}
