import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { baseline } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';
import { Sparkline } from '../Sparkline';
import { Delta, metric, type MetricKey } from './shared';

const KPIS: { k: MetricKey; label: string; unit: string; color: string }[] = [
  { k: 'weightKg', label: 'Peso', unit: 'kg', color: 'var(--color-ink)' },
  { k: 'fatPct', label: 'Gordura corporal', unit: '%', color: 'var(--color-accent)' },
  { k: 'subcutaneousFatPct', label: 'Gordura subcutânea', unit: '%', color: 'var(--color-z4)' },
  { k: 'muscleKg', label: 'Massa muscular', unit: 'kg', color: 'var(--color-z2)' },
];

const DAY = 864e5;

/** The four headline metrics: value, deltas vs previous / 3 months / 1 year, and a 12-month sparkline. */
export function BodyKpis({ rows }: { rows: BodyDTO[] }) {
  const last = rows.at(-1);
  if (!last) return null;
  const prev = rows.at(-2);
  const m3 = baseline(rows, 91);
  const y1 = baseline(rows, 365);
  const since = Date.parse(`${last.measuredAt}:00Z`) - 365 * DAY;
  const lastYear = rows.filter((r) => Date.parse(`${r.measuredAt}:00Z`) >= since);
  return (
    <>
      {KPIS.map(({ k, label, unit, color }) => (
        <Tile key={k} role="group" aria-label={label} className="sm:col-span-1 lg:col-span-3" title={label}>
          <div className="flex items-baseline gap-1.5">
            <span className="numeral text-[40px] leading-none">{formatNumber(metric(last, k), 1)}</span>
            {metric(last, k) !== null && <span className="text-sm text-ink-2">{unit}</span>}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
            <span>
              vs anterior <Delta k={k} from={prev} to={last} testId="delta-prev" />
            </span>
            <span>
              3 meses <Delta k={k} from={m3} to={last} testId="delta-3m" />
            </span>
            <span>
              1 ano <Delta k={k} from={y1} to={last} testId="delta-1y" />
            </span>
          </div>
          <Sparkline points={lastYear.map((r) => metric(r, k)).filter((v): v is number => v !== null)} color={color} area />
        </Tile>
      ))}
    </>
  );
}
