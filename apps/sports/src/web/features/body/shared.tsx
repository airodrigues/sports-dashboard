import type { BodyDTO } from '../../../shared/api-types';
import { DIRECTION, leanMass, fatMass } from '../../../shared/metrics/body-analysis';
import { formatDelta } from '../../lib/ui-format';

export type MetricKey = keyof BodyDTO | 'leanMass' | 'fatMass';

/** Value of a metric for one measurement, including the derived lean and fat mass. */
export function metric(m: BodyDTO | null | undefined, key: MetricKey): number | null {
  if (!m) return null;
  if (key === 'leanMass') return leanMass(m);
  if (key === 'fatMass') return fatMass(m);
  const v = m[key as keyof BodyDTO];
  return typeof v === 'number' ? v : null;
}

export function trend(key: MetricKey, d: number | null, digits = 1): 'good' | 'bad' | 'flat' {
  const dir = DIRECTION[key] ?? 0;
  if (d === null || dir === 0 || Number(d.toFixed(digits)) === 0) return 'flat';
  return d * dir > 0 ? 'good' : 'bad';
}

const TREND_CLASS = { good: 'text-good-ink', bad: 'text-bad-ink', flat: 'text-ink-2' } as const;

/**
 * A signed change, coloured by whether it is better or worse for that metric (the sign is always shown).
 * `plain` drops the colour, for a hero, where every text takes the hero ink.
 */
export function Delta({ k, from, to, digits = 1, testId, plain = false }: { k: MetricKey; from: BodyDTO | null | undefined; to: BodyDTO | null | undefined; digits?: number; testId?: string; plain?: boolean }) {
  const a = metric(from, k);
  const b = metric(to, k);
  const d = a !== null && b !== null ? b - a : null;
  const t = trend(k, d, digits);
  return (
    <span data-testid={testId} data-trend={t} className={plain ? 'numeral font-bold' : `numeral font-bold ${TREND_CLASS[t]}`}>
      {formatDelta(d, digits)}
    </span>
  );
}

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' });
export const shortDay = (iso: string) => dateFmt.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)).replace('.', '');
