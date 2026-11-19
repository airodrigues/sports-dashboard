import { Segmented, Tile } from '@hub/ui';
import { useState } from 'react';
import type { BodyDTO } from '../../../shared/api-types';
import { fatMass, leanMass, segmentsByGap } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';

type Range = '1y' | '2y' | 'all';
const RANGES: { value: Range; label: string }[] = [
  { value: '1y', label: '1A' },
  { value: '2y', label: '2A' },
  { value: 'all', label: 'Tudo' },
];
const DAY = 864e5;
const W = 900;
const H = 260;
const TOP = 16;
const BASE = 228;
const LEFT = 40;
const ts = (s: string) => Date.parse(`${s.slice(0, 16)}:00Z`);

/**
 * Weight split into lean mass (blue) and fat mass (pink), stacked from zero, with the weight line on top.
 * Gaps over 60 days break the areas: no invented data between distant weigh-ins.
 */
export function RecompositionChart({ rows }: { rows: BodyDTO[] }) {
  const [range, setRange] = useState<Range>('all');
  const last = rows.at(-1);
  if (!last) return null;
  const from = range === 'all' ? -Infinity : ts(last.measuredAt) - (range === '1y' ? 365 : 730) * DAY;
  const pts = rows
    .filter((r) => ts(r.measuredAt) >= from)
    .map((r) => ({ t: r.measuredAt, w: r.weightKg, fat: fatMass(r), lean: leanMass(r) }))
    .filter((p): p is { t: string; w: number; fat: number; lean: number } => p.fat !== null && p.lean !== null);
  if (pts.length === 0) return null;

  const t0 = ts(pts[0]!.t);
  const t1 = ts(pts.at(-1)!.t);
  const x = (t: string) => (t1 === t0 ? (LEFT + W) / 2 : LEFT + ((ts(t) - t0) / (t1 - t0)) * (W - LEFT - 10));
  const maxW = Math.ceil(Math.max(...pts.map((p) => p.w)) / 10) * 10;
  const y = (v: number) => BASE - (v / maxW) * (BASE - TOP);
  const segs = segmentsByGap(pts);
  const years = [...new Set(pts.map((p) => p.t.slice(0, 4)))];
  const months = range !== 'all' && t1 - t0 < 800 * DAY;
  const ticks = months
    ? Array.from({ length: 7 }, (_, i) => new Date(t0 + ((t1 - t0) * i) / 6).toISOString().slice(0, 10))
    : years.map((yr) => `${yr}-07-01`);
  const tickLabel = (d: string) => (months ? new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }).replace('.', '') : d.slice(0, 4));

  return (
    <Tile
      className="sm:col-span-2 lg:col-span-8"
      title="Recomposição: o que é gordura e o que é massa magra"
      aside={<Segmented label="Período da recomposição" value={range} options={RANGES} onChange={setRange} />}
    >
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Legenda">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-z2/80" aria-hidden />
          Massa magra
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-z5/85" aria-hidden />
          Massa gorda
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full bg-ink" aria-hidden />
          Peso total
        </li>
        <li className="text-ink-3">Vãos são períodos sem medição</li>
      </ul>
      <figure className="min-w-0" aria-label={`Peso de ${formatNumber(pts[0]!.w, 1)} kg para ${formatNumber(pts.at(-1)!.w, 1)} kg, dividido em massa magra e massa gorda`}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="overflow-visible" preserveAspectRatio="none" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }}>
          {Array.from({ length: maxW / 10 + 1 }, (_, i) => i * 10)
            .filter((v) => v % 20 === 0 || maxW <= 60)
            .map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
                <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
                  {v}
                </text>
              </g>
            ))}
          {ticks.map((d) => (
            <text key={d} x={x(`${d}T12:00`)} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">
              {tickLabel(d)}
            </text>
          ))}
          {segs.map((g) => {
            if (g.length === 1) {
              const p = g[0]!;
              return (
                <g key={p.t} data-testid="recomp-seg">
                  <line x1={x(p.t)} x2={x(p.t)} y1={BASE} y2={y(p.lean)} stroke="var(--color-z2)" strokeWidth="4" opacity="0.7" />
                  <line x1={x(p.t)} x2={x(p.t)} y1={y(p.lean)} y2={y(p.w)} stroke="var(--color-z5)" strokeWidth="4" opacity="0.85" />
                  <circle cx={x(p.t)} cy={y(p.w)} r="3.5" fill="var(--color-ink)" />
                </g>
              );
            }
            const leanTop = g.map((p) => `${x(p.t).toFixed(1)},${y(p.lean).toFixed(1)}`);
            const wTop = g.map((p) => `${x(p.t).toFixed(1)},${y(p.w).toFixed(1)}`);
            return (
              <g key={g[0]!.t} data-testid="recomp-seg">
                <path d={`M${x(g[0]!.t)},${BASE} L${leanTop.join(' L')} L${x(g.at(-1)!.t)},${BASE} Z`} fill="var(--color-z2)" opacity="0.55" />
                <path d={`M${leanTop.join(' L')} L${[...wTop].reverse().join(' L')} Z`} fill="var(--color-z5)" opacity="0.75" />
                <path className="anim-draw" pathLength={1} d={`M${wTop.join(' L')}`} fill="none" stroke="var(--color-ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
      </figure>
    </Tile>
  );
}
