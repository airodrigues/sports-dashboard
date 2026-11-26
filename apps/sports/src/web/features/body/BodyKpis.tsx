import { Tile, type Tone } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { baseline } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';
import { Sparkline } from '../Sparkline';
import { Delta, metric, type MetricKey } from './shared';

/** Each headline metric is a colored tile; the tone follows the color the metric always had (weight, once neutral, takes calm). */
const KPIS: { k: MetricKey; label: string; unit: string; tone: Tone }[] = [
  { k: 'weightKg', label: 'Peso', unit: 'kg', tone: 'calm' },
  { k: 'fatPct', label: 'Gordura corporal', unit: '%', tone: 'pink' },
  { k: 'subcutaneousFatPct', label: 'Gordura subcutânea', unit: '%', tone: 'amber' },
  { k: 'muscleKg', label: 'Massa muscular', unit: 'kg', tone: 'blue' },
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
      {KPIS.map(({ k, label, unit, tone }) => (
        <Tile key={k} tone={tone} role="group" aria-label={label} className="sm:col-span-1 lg:col-span-3" title={label}>
          <div className="flex items-baseline gap-1.5">
            <span className="numeral num-tone">{formatNumber(metric(last, k), 1)}</span>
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
          <Sparkline points={lastYear.map((r) => metric(r, k)).filter((v): v is number => v !== null)} color="var(--color-ink)" area />
        </Tile>
      ))}
    </>
  );
}
