import type { ReactNode } from 'react';
import { FOLD } from '../../../shared/finance/analysis';
import { spendingOrder } from '../../../shared/finance/cashflow';
import type { FinanceDTO } from '../../../shared/finance/types';

/** The eight biggest categories get the validated categorical slots, in order; the rest share the neutral. */
const SLOTS = ['var(--color-cat1)', 'var(--color-cat2)', 'var(--color-cat3)', 'var(--color-cat4)', 'var(--color-cat5)', 'var(--color-cat6)', 'var(--color-cat7)', 'var(--color-cat8)'];
export const OTHER_COLOR = 'var(--color-cat-other)';

export function categoryColors(main: string[]): (category: string) => string {
  const map = new Map(main.filter((c) => c !== FOLD).map((c, i) => [c, SLOTS[i] ?? OTHER_COLOR]));
  return (category) => map.get(category) ?? OTHER_COLOR;
}

/** One colour per category for the whole Financeiro: card and account, all time. */
export function colorsFor(data: Pick<FinanceDTO, 'statements' | 'accountMonths'>): (category: string) => string {
  return categoryColors(spendingOrder(data.statements, data.accountMonths));
}

export function Dot({ color, category }: { color: string; category?: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-[3px]" data-cat={category} style={{ background: color }} aria-hidden />;
}

/**
 * Spending going up is the warning direction; going down is good. Text carries the sign, color only reinforces.
 * `plain` drops the color, for a hero, where every text takes the hero ink.
 */
export function SpendDelta({ value, children, plain = false }: { value: number | null; children: ReactNode; plain?: boolean }) {
  if (plain) return <span>{children}</span>;
  if (value === null) return <span className="text-ink-3">{children}</span>;
  const tone = value > 0.5 ? 'text-warn-ink' : value < -0.5 ? 'text-good-ink' : 'text-ink-2';
  return <span className={tone}>{children}</span>;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;

const SUMMARY_TILE_WIDTHS = ['sm:col-span-2 lg:col-span-12', 'lg:col-span-6', 'lg:col-span-4', 'lg:col-span-3'] as const;

export function summaryTileWidth(hideIncome: boolean, hideInvestments: boolean) {
  // Spending is always visible. Income and surplus are shown together.
  return SUMMARY_TILE_WIDTHS[2 * Number(!hideIncome) + Number(!hideInvestments)];
}

/** The month a tab shows: the one picked in any tab if it has it, else its closest earlier month, else its default. */
export function pickRef(refs: string[], wanted: string | null | undefined, fallback: string): string {
  if (!wanted) return fallback;
  if (refs.includes(wanted)) return wanted;
  return [...refs].sort().filter((r) => r < wanted).at(-1) ?? fallback;
}

/** Month picked shared between the Financeiro tabs when the page passes it; local state otherwise (tests, standalone). */
export type MonthProps = { month?: string | null; onMonth?: (ref: string) => void };
