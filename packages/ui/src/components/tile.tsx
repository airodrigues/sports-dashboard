import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

interface TileProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  aside?: ReactNode;
}

/** Bento tile: titled surface with an optional right-aligned aside (filters, links, status). */
export function Tile({ title, aside, className, children, ...rest }: TileProps) {
  return (
    <section className={cn('tile flex flex-col gap-4 p-5', className)} {...rest}>
      {(title || aside) && (
        <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
          {aside && <div className="text-sm whitespace-nowrap text-ink-2">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
