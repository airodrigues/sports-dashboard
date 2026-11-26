import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

/**
 * The hero as a band at the top of a neutral tile, for a tile that also holds a chart:
 * the band takes the zone gradient and the chart stays readable below it.
 * Put it first inside a `Tile`; it bleeds to the tile's edges. Children get no text color class.
 */
export function HeroBand({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('hero-band -mx-5 -mt-5 p-5 lg:p-7', className)} {...rest} />;
}
