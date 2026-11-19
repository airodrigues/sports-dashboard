import { Tile } from '@hub/ui';
import { useEffect, useRef, useState } from 'react';
import type { monthlySeries } from '../../../shared/finance/analysis';
import { formatBRL, formatBRLShort, monthLabel, niceStep, shortMonth } from '../../lib/ui-format';
import { Dot } from './shared';

const W = 720;
const H = 240;
const LEFT = 58;
const BOTTOM = 26;
const TOP = 10;

/** Every statement as a stacked bar (biggest categories + "Outras"); the selected one is full strength. Tap a bar to open it. */
export function MonthlyChart({ series, selected, onSelect, colorOf }: { series: ReturnType<typeof monthlySeries>; selected: string; onSelect: (ref: string) => void; colorOf: (c: string) => string }) {
  const [hover, setHover] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // On a phone the chart scrolls sideways: start at the newest statements.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  const { months, categories } = series;
  const max = Math.max(1, ...months.map((m) => Math.max(m.total, Object.values(m.parts).reduce((t, v) => t + Math.max(0, v), 0))));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
  const slot = (W - LEFT) / Math.max(1, months.length);
  const bw = Math.min(48, slot * 0.62);
  const shown = months.find((m) => m.ref === (hover ?? selected));
  return (
    <Tile className="sm:col-span-2 lg:col-span-7" title="Evolução das faturas" aside="por categoria">
      <div ref={scroller} className="-mx-1 overflow-x-auto px-1">
        <svg className="min-w-[560px]" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Total de cada fatura por categoria, de ${shortMonth(months[0]!.ref)} a ${shortMonth(months.at(-1)!.ref)}`}>
          {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
              <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
                {formatBRLShort(v)}
              </text>
            </g>
          ))}
          {months.map((m, i) => {
            const x = LEFT + i * slot + (slot - bw) / 2;
            let acc = 0;
            const active = m.ref === selected || m.ref === hover;
            return (
              <g
                key={m.ref}
                className="cursor-pointer"
                opacity={active ? 1 : 0.45}
                onMouseEnter={() => setHover(m.ref)}
                onMouseLeave={() => setHover(null)}
                onClick={() => onSelect(m.ref)}
              >
                <rect x={LEFT + i * slot} y={TOP} width={slot} height={H - TOP - BOTTOM} fill="transparent" />
                {categories.map((c) => {
                  const v = Math.max(0, m.parts[c] ?? 0);
                  if (v <= 0) return null;
                  const y0 = y(acc + v);
                  const h = y(acc) - y0;
                  acc += v;
                  return <rect key={c} data-cat={c} className="anim-grow-y" style={{ animationDelay: `${0.05 * i}s` }} x={x} y={y0} width={bw} height={Math.max(0, h - 2)} rx={acc === v ? 0 : 3} fill={colorOf(c)} />;
                })}
                <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={active ? 'var(--color-ink)' : 'var(--color-ink-3)'} fontWeight={m.ref === selected ? 700 : 400}>
                  {shortMonth(m.ref)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {shown && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-raised px-4 py-3 text-sm" aria-live="polite">
          <p className="flex justify-between gap-3">
            <span className="font-semibold text-ink">{monthLabel(shown.ref)}</span>
            <span className="numeral font-semibold">{formatBRL(shown.total)}</span>
          </p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {categories.map((c) => (
              <li key={c} className="flex items-center gap-1.5 whitespace-nowrap text-ink-2">
                <Dot color={colorOf(c)} category={c} />
                {c}
                <span className="numeral text-ink">{formatBRL(shown.parts[c] ?? 0, true)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tile>
  );
}
