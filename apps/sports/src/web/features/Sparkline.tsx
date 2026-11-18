import { useId } from 'react';

/** Tiny trend line; decorative (values are always shown as text beside it). `area` fills under the line. */
export function Sparkline({ points, color = 'var(--color-ink-2)', area = false }: { points: number[]; color?: string; area?: boolean }) {
  const id = useId();
  if (points.length < 2) return <div className="h-6" aria-hidden />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => `${(i / (points.length - 1)) * 100},${22 - ((p - min) / span) * 20}`);
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 w-full overflow-visible" aria-hidden>
      {area && (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.3} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <polygon points={`0,24 ${xy.join(' ')} 100,24`} fill={`url(#${id})`} />
        </>
      )}
      <polyline points={xy.join(' ')} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
