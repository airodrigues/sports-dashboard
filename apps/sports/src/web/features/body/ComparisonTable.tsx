import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { baseline } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';
import { Delta, metric, type MetricKey } from './shared';

const ROWS: { k: MetricKey; label: string; digits: number }[] = [
  { k: 'weightKg', label: 'Peso', digits: 1 },
  { k: 'fatPct', label: 'Gordura', digits: 1 },
  { k: 'subcutaneousFatPct', label: 'Subcutânea', digits: 1 },
  { k: 'muscleKg', label: 'Massa muscular', digits: 1 },
  { k: 'leanMass', label: 'Massa magra', digits: 1 },
  { k: 'visceralFat', label: 'Visceral', digits: 0 },
  { k: 'waterPct', label: 'Água', digits: 1 },
];

/** Current values against the previous measurement, 3 months and 1 year ago (green = better for that metric). */
export function ComparisonTable({ rows }: { rows: BodyDTO[] }) {
  const last = rows.at(-1);
  if (!last || rows.length < 2) return null;
  const cols = [rows.at(-2), baseline(rows, 91), baseline(rows, 365)];
  const shown = ROWS.filter(({ k }) => metric(last, k) !== null);
  return (
    <Tile className="sm:col-span-2 lg:col-span-4" title="Comparação">
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[300px] text-sm">
          <thead className="text-xs text-ink-3">
            <tr>
              <th className="px-1 py-1.5 text-left font-normal">
                <span className="sr-only">Métrica</span>
              </th>
              {['Atual', 'Anterior', '3 meses', '1 ano'].map((h) => (
                <th key={h} className="px-1 py-1.5 text-right font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ k, label, digits }) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="px-1 py-2 text-left font-normal text-ink-2">
                  {label}
                </th>
                <td className="numeral px-1 py-2 text-right">{formatNumber(metric(last, k), digits)}</td>
                {cols.map((base, i) => (
                  <td key={i} className="px-1 py-2 text-right">
                    <Delta k={k} from={base} to={last} digits={digits} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-3">Verde: melhorou para essa métrica. Rosa: piorou.</p>
    </Tile>
  );
}
