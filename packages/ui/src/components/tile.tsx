import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/** The color of a colored tile. Each maps to a data token in tokens.css (`.tone-*`). */
export type Tone = 'blue' | 'green' | 'amber' | 'violet' | 'pink' | 'calm';

interface TileProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  aside?: ReactNode;
  /** Colored tile: for a tile that shows one number. The color is decoration; title and icon name the metric. */
  tone?: Tone;
  /** Hero: the zone gradient with one dark ink. At most one per screen. Wins over `tone`. */
  hero?: boolean;
}

/**
 * Bento tile: titled surface with an optional right-aligned aside (filters, links, status).
 * Neutral by default; `tone` colors it, `hero` paints it with the zone gradient.
 * Inside a hero every text inherits the hero ink: give children no text color class.
 */
export function Tile({ title, aside, tone, hero = false, className, children, ...rest }: TileProps) {
  return (
    <section className={cn('tile flex flex-col gap-4 p-5', hero ? 'tile-hero' : tone && `tile-tone tone-${tone}`, className)} {...rest}>
      {(title || aside) && (
        <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {title && <h2 className={cn('text-[15px] font-semibold', !hero && 'text-ink')}>{title}</h2>}
          {aside && <div className={cn('text-sm whitespace-nowrap', !hero && 'text-ink-2')}>{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
