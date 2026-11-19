/** A row already stored, as far as the import decision needs it. */
export type StoredRow = { id: number; measuredAt: string; source: 'manual' | 'fitdays' | string };

export type ImportAction<R> = { kind: 'insert'; row: R } | { kind: 'enrich'; row: R; target: StoredRow } | { kind: 'skip'; row: R };

export const ENRICH_WINDOW_MIN = 30;
const minuteOf = (s: string) => s.slice(0, 16);
const minutes = (s: string) => Date.parse(`${minuteOf(s)}:00Z`) / 60_000;

/**
 * Decides what each file row does; the server and the preview share it so they never disagree.
 * 1. A minute already stored from the scale is skipped; a manual row at that exact minute is enriched.
 * 2. Otherwise the closest unclaimed manual row within ±30 min is enriched (and takes the scale's minute).
 * 3. Otherwise the row is new. Repeated minutes inside the file count once.
 */
export function planImport<R extends { measuredAt: string }>(rows: R[], existing: StoredRow[]): ImportAction<R>[] {
  const byMinute = new Map(existing.map((e) => [minuteOf(e.measuredAt), e]));
  const claimed = new Set<number>();
  const seen = new Set<string>();
  const unique = rows.filter((r) => !seen.has(r.measuredAt) && seen.add(r.measuredAt));
  const actions = new Map<R, ImportAction<R>>();

  for (const r of unique) {
    const same = byMinute.get(r.measuredAt);
    if (!same) continue;
    if (same.source === 'manual') {
      claimed.add(same.id);
      actions.set(r, { kind: 'enrich', row: r, target: same });
    } else actions.set(r, { kind: 'skip', row: r });
  }

  const manual = existing.filter((e) => e.source === 'manual');
  for (const r of unique) {
    if (actions.has(r)) continue;
    const at = minutes(r.measuredAt);
    const match = manual
      .filter((m) => !claimed.has(m.id) && Math.abs(minutes(m.measuredAt) - at) <= ENRICH_WINDOW_MIN)
      .sort((a, b) => Math.abs(minutes(a.measuredAt) - at) - Math.abs(minutes(b.measuredAt) - at))[0];
    if (match) {
      claimed.add(match.id);
      actions.set(r, { kind: 'enrich', row: r, target: match });
    } else actions.set(r, { kind: 'insert', row: r });
  }
  return unique.map((r) => actions.get(r)!);
}
