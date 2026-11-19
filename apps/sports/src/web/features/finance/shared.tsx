import type { ReactNode } from 'react';
import { FOLD } from '../../../shared/finance/analysis';

/** The six biggest categories overall get the validated categorical slots, in order; the rest share the neutral. */
const SLOTS = ['var(--color-cat1)', 'var(--color-cat2)', 'var(--color-cat3)', 'var(--color-cat4)', 'var(--color-cat5)', 'var(--color-cat6)'];
export const OTHER_COLOR = 'var(--color-cat-other)';

export function categoryColors(main: string[]): (category: string) => string {
  const map = new Map(main.filter((c) => c !== FOLD).map((c, i) => [c, SLOTS[i] ?? OTHER_COLOR]));
  return (category) => map.get(category) ?? OTHER_COLOR;
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden />;
}

/** Spending going up is the warning direction; going down is good. Text carries the sign, color only reinforces. */
export function SpendDelta({ value, children }: { value: number | null; children: ReactNode }) {
  if (value === null) return <span className="text-ink-3">{children}</span>;
  const tone = value > 0.5 ? 'text-warn' : value < -0.5 ? 'text-good' : 'text-ink-2';
  return <span className={tone}>{children}</span>;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
