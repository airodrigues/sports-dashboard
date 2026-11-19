import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { formatNumber } from '../../lib/ui-format';
import { metric, shortDay, type MetricKey } from './shared';

const LABELS: Partial<Record<MetricKey, { label: string; unit: string }>> = {
  weightKg: { label: 'Peso', unit: 'kg' },
  fatMassKg: { label: 'Massa gorda', unit: 'kg' },
  muscleKg: { label: 'Massa muscular', unit: 'kg' },
  skeletalMuscleKg: { label: 'Músculo esquelético', unit: 'kg' },
  waterKg: { label: 'Água corporal', unit: 'kg' },
  proteinMassKg: { label: 'Massa protéica', unit: 'kg' },
  boneKg: { label: 'Massa óssea', unit: 'kg' },
};

/** Each metric that came with a normal range from the scale, with a marker inside that range. */
export function ReferenceRanges({ rows }: { rows: BodyDTO[] }) {
  const last = rows.at(-1);
  const ranges = last?.extras?.ranges ?? {};
  const items = Object.entries(ranges)
    .filter(([k]) => LABELS[k as MetricKey] && metric(last, k as MetricKey) !== null)
    .map(([k, r]) => ({ k: k as MetricKey, r, v: metric(last, k as MetricKey)!, ...LABELS[k as MetricKey]! }));
  if (!last || items.length === 0) return null;
  return (
    <Tile className="sm:col-span-2 lg:col-span-12" title="Dentro da faixa de referência" aside={`faixas da balança · ${shortDay(last.measuredAt)}`}>
      <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ k, r, v, label, unit }) => {
          const span = r[1] - r[0];
          const lo = Math.min(v, r[0] - span * 0.6);
          const hi = Math.max(v, r[1] + span * 0.6);
          const p = (n: number) => ((n - lo) / (hi - lo || 1)) * 100;
          const where = v < r[0] ? 'abaixo da faixa' : v > r[1] ? 'acima da faixa' : 'dentro da faixa';
          return (
            <li key={k}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-ink-2">{label}</span>
                <span className="numeral">{`${formatNumber(v, 1)} ${unit}`}</span>
              </div>
              <div className="relative mt-1.5 h-2 rounded-full bg-raised" role="img" aria-label={`${label}: ${formatNumber(v, 1)} ${unit}, ${where} (${formatNumber(r[0], 1)}–${formatNumber(r[1], 1)})`}>
                <div className="absolute inset-y-0 rounded-full bg-good/35" style={{ left: `${p(r[0])}%`, width: `${p(r[1]) - p(r[0])}%` }} />
                <div className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-ink" style={{ left: `${p(v)}%` }} />
              </div>
              <div className="mt-1 text-xs text-ink-3">{`faixa normal ${formatNumber(r[0], 1)}–${formatNumber(r[1], 1)} · ${where}`}</div>
            </li>
          );
        })}
      </ul>
    </Tile>
  );
}
