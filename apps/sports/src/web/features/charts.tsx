import type { ReactNode } from 'react';

export const axisProps = {
  stroke: 'var(--color-ink-3)',
  tick: { fill: 'var(--color-ink-3)', fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;

/** Heart-rate-zone gradient stops (decorative): the same tokens and offsets as --gradient-zones. */
export const ZONE_STOPS = [
  ['0%', 'var(--color-z2)'],
  ['35%', 'var(--color-z3)'],
  ['68%', 'var(--color-zone-amber)'],
  ['100%', 'var(--color-z5)'],
] as const;

/** The four `<stop>`s of the zone gradient, for any `<linearGradient>`. */
export function ZoneStops() {
  return (
    <>
      {ZONE_STOPS.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </>
  );
}

/** `<defs>` with the zone gradient; `vertical` runs bottom → top (for bars). */
export function ZoneGradientDefs({ id, vertical = false }: { id: string; vertical?: boolean }) {
  const dir = vertical ? { x1: '0', y1: '1', x2: '0', y2: '0' } : { x1: '0', y1: '0', x2: '1', y2: '0' };
  return (
    <defs>
      <linearGradient id={id} {...dir}>
        <ZoneStops />
      </linearGradient>
    </defs>
  );
}

const dm = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDate = (iso: string) => dm.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

interface TooltipPayload {
  name?: string;
  value?: number | null;
  color?: string;
  dataKey?: string | number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: unknown;
  format: (v: number, key: string) => ReactNode;
  labelFormat?: (label: unknown) => string;
}

/** Shared dark tooltip: values in ink; a color swatch carries series identity. */
export function ChartTooltip({ active, payload, label, format, labelFormat }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm shadow-xl">
      <div className="mb-1 text-ink-2">{labelFormat ? labelFormat(label) : typeof label === 'string' ? shortDate(label) : String(label ?? '')}</div>
      {payload
        .filter((p) => p.value !== null && p.value !== undefined)
        .map((p) => (
          <div key={String(p.dataKey)} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
            <span className="text-ink-2">{p.name}</span>
            <span className="numeral ml-auto pl-4 text-ink">{format(p.value as number, String(p.dataKey))}</span>
          </div>
        ))}
    </div>
  );
}
