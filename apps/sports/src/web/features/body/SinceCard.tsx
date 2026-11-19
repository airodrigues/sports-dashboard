import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { fatShareSentence, recompositionSentence } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';
import { Delta, metric, shortDay, type MetricKey } from './shared';

const COLS: { k: MetricKey; label: string; unit: string }[] = [
  { k: 'weightKg', label: 'Peso', unit: 'kg' },
  { k: 'fatPct', label: 'Gordura', unit: '%' },
  { k: 'leanMass', label: 'Massa magra', unit: 'kg' },
];

/** The whole history at a glance: first → latest, plus the computed sentences when the data supports them. */
export function SinceCard({ rows }: { rows: BodyDTO[] }) {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last || rows.length < 2) return null;
  const sentences = [fatShareSentence(first, last), recompositionSentence(rows)].filter(Boolean);
  return (
    <Tile className="sm:col-span-2 lg:col-span-8" title={`Desde ${shortDay(first.measuredAt)}`} aside={`${rows.length} medições`}>
      <div className="grid gap-4 sm:grid-cols-3">
        {COLS.map(({ k, label, unit }) => (
          <div key={k}>
            <div className="text-xs text-ink-3">{label}</div>
            <div className="numeral text-[30px] leading-tight">{`${formatNumber(metric(first, k), 1)} → ${formatNumber(metric(last, k), 1)}`}</div>
            <div className="text-xs text-ink-2">
              <Delta k={k} from={first} to={last} /> {unit}
            </div>
          </div>
        ))}
      </div>
      {sentences.length > 0 && (
        <div className="rounded-[14px] bg-raised px-4 py-3 text-sm leading-relaxed text-ink-2">
          {sentences.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
      )}
    </Tile>
  );
}
