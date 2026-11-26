import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export type BadgeTone = 'good' | 'warn' | 'bad' | 'calm' | 'neutral';

/** Each status joins three tokens: the mark on the dot, the ink on the text, the tint behind it. */
const tones: Record<BadgeTone, { pill: string; dot: string }> = {
  good: { pill: 'bg-good-tint text-good-ink', dot: 'bg-good' },
  warn: { pill: 'bg-warn-tint text-warn-ink', dot: 'bg-warn' },
  bad: { pill: 'bg-bad-tint text-bad-ink', dot: 'bg-bad' },
  calm: { pill: 'bg-calm-tint text-calm-ink', dot: 'bg-calm' },
  neutral: { pill: 'bg-raised text-ink-2', dot: 'bg-ink-3' },
};

/** Short status: a dot and two or three words that name the state. The words carry it; the color only reinforces. */
export function Badge({ tone = 'neutral', className, children, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone].pill, className)} {...rest}>
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', tones[tone].dot)} />
      {children}
    </span>
  );
}
