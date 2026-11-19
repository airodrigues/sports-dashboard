import { Tile } from '@hub/ui';
import type { ActiveInstallment, RecurringCharge } from '../../../shared/finance/analysis';
import { formatBRL, formatBRLShort, shortMonth } from '../../lib/ui-format';
import { Dot, pct } from './shared';

/** Active installments (biggest remaining first) and what is already committed for each of the next 12 statements. */
export function Installments({ active, projection, colorOf }: { active: ActiveInstallment[]; projection: { ref: string; amount: number }[]; colorOf: (c: string) => string }) {
  const committed = projection.reduce((t, p) => t + p.amount, 0);
  const max = Math.max(1, ...projection.map((p) => p.amount));
  const W = 560;
  const H = 120;
  const bw = (W / projection.length) * 0.66;
  return (
    <Tile className="sm:col-span-2 lg:col-span-7" title="Parcelamentos" aside={`${formatBRL(committed, true)} nos próximos 12 meses`}>
      {active.length === 0 ? (
        <p className="text-sm text-ink-2">Nenhuma compra parcelada em andamento nesta fatura.</p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Parcelas já contratadas por mês: ${projection.map((p) => `${shortMonth(p.ref)} ${formatBRL(p.amount, true)}`).join(', ')}`}>
            {projection.map((p, i) => {
              const x = (i * W) / projection.length + (W / projection.length - bw) / 2;
              const h = (p.amount / max) * (H - 36);
              return (
                <g key={p.ref}>
                  <rect className="anim-grow-y" style={{ animationDelay: `${0.04 * i}s` }} x={x} y={H - 18 - h} width={bw} height={h} rx="3" fill="var(--color-cat4)" opacity={0.35 + 0.65 * (p.amount / max)} />
                  {p.amount > 0 && (
                    <text x={x + bw / 2} y={H - 22 - h} textAnchor="middle" fontSize="10" fill="var(--color-ink-2)">
                      {formatBRLShort(p.amount).replace('R$ ', '')}
                    </text>
                  )}
                  <text x={x + bw / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--color-ink-3)">
                    {shortMonth(p.ref).slice(0, 3)}
                  </text>
                </g>
              );
            })}
          </svg>
          <ul className="flex flex-col">
            {active.slice(0, 6).map((a, i) => (
              <li key={`${a.merchant}-${i}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-line py-2 text-sm first:border-t-0">
                <span className="flex min-w-0 items-center gap-2">
                  <Dot color={colorOf(a.category)} />
                  <span className="truncate text-ink">{a.merchant}</span>
                  <span className="shrink-0 text-xs text-ink-3">{`${a.n}/${a.m}`}</span>
                </span>
                <span className="numeral text-right">{`${formatBRL(a.amount)}/mês`}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <span className="anim-grow-x block h-full rounded-full" style={{ width: pct(a.n / a.m), background: colorOf(a.category) }} />
                </span>
                <span className="text-right text-xs text-ink-3">{`termina em ${shortMonth(a.endsRef)} · faltam ${formatBRL(a.amount * a.remaining, true)}`}</span>
              </li>
            ))}
          </ul>
          {active.length > 6 && <p className="text-xs text-ink-3">{`e mais ${active.length - 6} parcelamentos menores.`}</p>}
        </>
      )}
    </Tile>
  );
}

/** Same merchant, close values, 3+ statements: subscriptions, bills and habits the card pays almost every month. */
export function FixedCharges({ items, colorOf }: { items: RecurringCharge[]; colorOf: (c: string) => string }) {
  const monthly = items.reduce((t, i) => t + i.average, 0);
  return (
    <Tile className="sm:col-span-2 lg:col-span-5" title="Gastos que se repetem" aside={`cerca de ${formatBRL(monthly, true)} por mês`}>
      {items.length === 0 ? (
        <p className="text-sm text-ink-2">Aparecem quando o mesmo estabelecimento cobra um valor parecido em 3 faturas ou mais.</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((i) => (
            <li key={i.merchant} className="flex items-center gap-2 border-t border-line py-2 text-sm first:border-t-0">
              <Dot color={colorOf(i.category)} />
              <span className="min-w-0 flex-1 truncate text-ink">{i.merchant}</span>
              <span className="text-xs text-ink-3">{`${i.months} faturas`}</span>
              <span className="numeral w-24 text-right">{formatBRL(i.average)}</span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

/** Where the money went in the recent statements, by merchant. */
export function TopMerchants({ items, span, colorOf }: { items: { merchant: string; category: string; total: number; count: number }[]; span: string; colorOf: (c: string) => string }) {
  const max = Math.max(1, ...items.map((i) => i.total));
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Onde mais gastou" aside={span}>
      <ul className="flex flex-col gap-2.5">
        {items.map((i) => (
          <li key={i.merchant} className="flex flex-col gap-1 text-sm">
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-ink">{i.merchant}</span>
              <span className="text-xs text-ink-3">{`${i.count}×`}</span>
              <span className="numeral w-24 text-right font-semibold">{formatBRL(i.total, true)}</span>
            </span>
            <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
              <span className="anim-grow-x block h-full rounded-full" style={{ width: `${(Math.max(0, i.total) / max) * 100}%`, background: colorOf(i.category) }} />
            </span>
          </li>
        ))}
      </ul>
    </Tile>
  );
}

/** Limit used at each closing, plus international spending and IOF. */
export function LimitCard({ series, intl }: { series: { ref: string; used: number; total: number; pct: number }[]; intl: { count: number; usd: number; brl: number; iof: number } }) {
  const W = 520;
  const H = 130;
  const last = series.at(-1);
  const x = (i: number) => 8 + (i * (W - 16)) / Math.max(1, series.length - 1);
  const y = (p: number) => 10 + (1 - p) * (H - 34);
  const d = series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.pct).toFixed(1)}`).join(' ');
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Uso do limite" aside={last ? `${pct(last.pct)} no último fechamento` : undefined}>
      {series.length > 0 && (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Limite usado: ${series.map((s) => `${shortMonth(s.ref)} ${pct(s.pct)}`).join(', ')}`}>
            {[0, 0.5, 1].map((p) => (
              <g key={p}>
                <line x1={0} x2={W} y1={y(p)} y2={y(p)} stroke="var(--color-line)" />
                <text x={W} y={y(p) - 3} textAnchor="end" fontSize="10" fill="var(--color-ink-3)">
                  {pct(p)}
                </text>
              </g>
            ))}
            <path className="anim-draw" pathLength={1} d={d} fill="none" stroke="var(--color-cat1)" strokeWidth="2" strokeLinejoin="round" />
            {series.map((s, i) => (
              <g key={s.ref}>
                <circle cx={x(i)} cy={y(s.pct)} r="4" fill="var(--color-cat1)" stroke="var(--color-surface)" strokeWidth="2" />
                <text x={x(i)} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--color-ink-3)">
                  {shortMonth(s.ref).slice(0, 3)}
                </text>
              </g>
            ))}
          </svg>
          {last && <p className="text-sm text-ink-2">{`Usados ${formatBRL(last.used, true)} de ${formatBRL(last.total, true)}.`}</p>}
        </>
      )}
      <p className="rounded-[14px] bg-raised px-4 py-3 text-sm text-ink-2">
        {intl.count === 0
          ? 'Nenhuma compra internacional no período.'
          : `${intl.count} ${intl.count === 1 ? 'compra internacional' : 'compras internacionais'}: US$ ${intl.usd.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${formatBRL(intl.brl)}) e ${formatBRL(intl.iof)} de IOF.`}
      </p>
    </Tile>
  );
}
