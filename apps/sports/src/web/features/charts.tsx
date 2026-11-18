import type { ReactNode } from 'react';

export const axisProps = {
  stroke: 'var(--color-ink-3)',
  tick: { fill: 'var(--color-ink-3)', fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;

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
