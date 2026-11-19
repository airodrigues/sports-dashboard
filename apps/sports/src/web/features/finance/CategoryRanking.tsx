import { Tile } from '@hub/ui';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { CategoryRow } from '../../../shared/finance/analysis';
import { formatBRL, shortDayBR } from '../../lib/ui-format';
import { Dot, pct, SpendDelta } from './shared';

const VISIBLE = 7;

/** One purchase or movement shown under an open category. */
export type RankingItem = { key: string; date: string; label: string; tag?: string; amount: number };

/** The month's categories, biggest first, with share and difference from their recent average. Tap to see what is inside. */
export function CategoryRanking({
  rows,
  itemsOf,
  colorOf,
  title = 'Gastos por categoria',
  aside = 'vs média das faturas anteriores',
  className = 'sm:col-span-2 lg:col-span-5',
}: {
  rows: CategoryRow[];
  itemsOf: (category: string) => RankingItem[];
  colorOf: (c: string) => string;
  title?: string;
  aside?: string;
  className?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, VISIBLE);
  const isOpenFor = (c: string) => open === c;
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <Tile className={className} title={title} aside={aside} role="region" aria-label={title}>
      <ul className="flex flex-col">
        {shown.map((r) => {
          const items = isOpenFor(r.category) ? itemsOf(r.category) : [];
          const isOpen = open === r.category;
          return (
            <li key={r.category} className="border-t border-line first:border-t-0">
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.category)} className="flex w-full flex-col gap-1.5 py-2.5 text-left">
                <span className="flex w-full items-center gap-2 text-sm">
                  <Dot color={colorOf(r.category)} category={r.category} />
                  <span className="min-w-0 truncate font-medium text-ink">{r.category}</span>
                  <span className="text-xs text-ink-3">{pct(r.share)}</span>
                  <span className="numeral ml-auto font-semibold">{formatBRL(r.amount)}</span>
                  <ChevronDown size={15} className={`text-ink-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                </span>
                <span className="flex w-full items-center gap-3">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
                    <span className="anim-grow-x block h-full rounded-full" data-cat={r.category} style={{ width: `${(Math.max(0, r.amount) / max) * 100}%`, background: colorOf(r.category) }} />
                  </span>
                  <span className="w-28 text-right text-xs">
                    <SpendDelta value={r.delta}>{r.delta === null ? 'nova' : `${r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}${formatBRL(Math.abs(r.delta), true)}`}</SpendDelta>
                  </span>
                </span>
              </button>
              {isOpen && (
                <ul className="mb-2.5 flex flex-col gap-1 rounded-[12px] bg-raised px-3 py-2 text-sm">
                  {items.map((e) => (
                    <li key={e.key} className="flex items-baseline gap-2">
                      <span className="numeral w-[4.5rem] shrink-0 text-xs text-ink-3">{shortDayBR(e.date)}</span>
                      <span className="min-w-0 flex-1 truncate text-ink-2">{e.label}</span>
                      {e.tag && <span className="text-xs text-ink-3">{e.tag}</span>}
                      <span className="numeral">{formatBRL(e.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {!all && rows.length > VISIBLE && (
        <button type="button" onClick={() => setAll(true)} className="self-start text-sm text-ink-2 hover:text-ink">
          {`Ver as outras ${rows.length - VISIBLE} ${rows.length - VISIBLE === 1 ? 'categoria' : 'categorias'}`}
        </button>
      )}
    </Tile>
  );
}
