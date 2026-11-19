import { Tile } from '@hub/ui';
import type { BodyDTO } from '../../../shared/api-types';
import { yearByYear } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';

/** Weight at the start → end of each year (dumbbells), and a table with the counts and fat %. */
export function YearByYear({ rows }: { rows: BodyDTO[] }) {
  const years = yearByYear(rows);
  if (years.length === 0) return null;
  const all = years.flatMap((y) => [y.w0, y.w1]);
  const lo = Math.floor(Math.min(...all) / 5) * 5 - 1;
  const hi = Math.ceil(Math.max(...all) / 5) * 5 + 1;
  const W = 420;
  const rowH = 32;
  const x = (v: number) => 56 + ((v - lo) / (hi - lo)) * (W - 72);
  const ticks = Array.from({ length: Math.floor((hi - lo) / 5) + 1 }, (_, i) => Math.ceil(lo / 5) * 5 + i * 5).filter((v) => v <= hi);
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Ano a ano" aside="peso no início → fim de cada ano">
      <svg viewBox={`0 0 ${W} ${years.length * rowH + 22}`} width="100%" className="overflow-visible" style={{ height: 'auto', aspectRatio: `${W} / ${years.length * rowH + 22}` }} role="img" aria-label="Peso no início e no fim de cada ano">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={x(v)} x2={x(v)} y1="0" y2={years.length * rowH} stroke="var(--color-line)" />
            <text x={x(v)} y={years.length * rowH + 15} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">{`${v} kg`}</text>
          </g>
        ))}
        {years.map((y, i) => {
          const yy = i * rowH + 16;
          const color = y.w1 <= y.w0 ? 'var(--color-z3)' : 'var(--color-warn)';
          return (
            <g key={y.year}>
              <text x="0" y={yy + 4} fontSize="12" fill="var(--color-ink-2)">
                {y.year}
              </text>
              <line className="anim-draw" pathLength={1} x1={x(y.w0)} x2={x(y.w1)} y1={yy} y2={yy} stroke={color} strokeWidth="4" strokeLinecap="round" />
              <circle cx={x(y.w0)} cy={yy} r="4" fill="var(--color-ink-3)" />
              <circle cx={x(y.w1)} cy={yy} r="6" fill={color} stroke="var(--color-surface)" strokeWidth="2" />
            </g>
          );
        })}
      </svg>
      <table className="w-full text-sm">
        <thead className="text-xs text-ink-3">
          <tr>
            <th className="py-1.5 text-left font-normal">Ano</th>
            <th className="py-1.5 text-right font-normal">Medições</th>
            <th className="py-1.5 text-right font-normal">Peso</th>
            <th className="py-1.5 text-right font-normal">Gordura %</th>
          </tr>
        </thead>
        <tbody>
          {years.map((y) => (
            <tr key={y.year} className="border-t border-line">
              <td className="py-2 text-ink-2">{y.year}</td>
              <td className="numeral py-2 text-right">{y.n}</td>
              <td className="numeral py-2 text-right">{`${formatNumber(y.w0, 1)} → ${formatNumber(y.w1, 1)}`}</td>
              <td className="numeral py-2 text-right">{`${formatNumber(y.f0, 1)} → ${formatNumber(y.f1, 1)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Tile>
  );
}
