import { Tile } from '@hub/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { request } from '../../api';
import type { ActiveInstallment, paidInstallments, RecurringCharge } from '../../../shared/finance/analysis';
import { formatBRL, formatBRLShort, parseMoney, shortMonth } from '../../lib/ui-format';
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
                  <rect className="anim-grow-y" style={{ animationDelay: `${0.04 * i}s` }} x={x} y={H - 18 - h} width={bw} height={h} rx="3" fill="var(--color-ink-3)" opacity={0.35 + 0.65 * (p.amount / max)} />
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
                  <Dot color={colorOf(a.category)} category={a.category} />
                  <span className="truncate text-ink">{a.merchant}</span>
                  <span className="shrink-0 text-xs text-ink-3">{`${a.n}/${a.m}`}</span>
                </span>
                <span className="numeral text-right">{`${formatBRL(a.amount)}/mês`}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <span className="anim-grow-x block h-full rounded-full" data-cat={a.category} style={{ width: pct(a.n / a.m), background: colorOf(a.category) }} />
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
              <Dot color={colorOf(i.category)} category={i.category} />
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

/**
 * The mirror of "Parcelamentos": what was already paid in installments, month by month, and each installment purchase
 * with the parcels paid, the amount paid and the whole purchase. One-off purchases never appear here.
 */
export function PaidInstallments({ data, colorOf }: { data: ReturnType<typeof paidInstallments>; colorOf: (c: string) => string }) {
  const { perMonth, totalPaid } = data;
  // Exactly the purchases "Parcelamentos" lists, in the same order, seen from the past.
  const items = data.items.filter((i) => i.current);
  const max = Math.max(1, ...perMonth.map((p) => p.amount));
  const W = 560;
  const H = 120;
  const bw = (W / Math.max(1, perMonth.length)) * 0.66;
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Parcelas já pagas" aside={`${formatBRL(totalPaid, true)} pagos nas compras em andamento`} role="region" aria-label="Parcelas já pagas">
      {items.length === 0 ? (
        <p className="text-sm text-ink-2">Nenhuma compra parcelada em andamento nesta fatura.</p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Parcelas pagas por mês: ${perMonth.map((p) => `${shortMonth(p.ref)} ${formatBRL(p.amount, true)}`).join(', ')}`}>
            {perMonth.map((p, i) => {
              const x = (i * W) / perMonth.length + (W / perMonth.length - bw) / 2;
              const h = (p.amount / max) * (H - 36);
              return (
                <g key={p.ref}>
                  <rect className="anim-grow-y" style={{ animationDelay: `${0.04 * i}s` }} x={x} y={H - 18 - h} width={bw} height={h} rx="3" fill="var(--color-ink-3)" opacity={0.35 + 0.65 * (p.amount / max)} />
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
            {items.slice(0, 6).map((a, i) => (
              <li key={`${a.merchant}-${i}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-line py-2 text-sm first:border-t-0">
                <span className="flex min-w-0 items-center gap-2">
                  <Dot color={colorOf(a.category)} category={a.category} />
                  <span className="truncate text-ink">{a.merchant}</span>
                  <span className="shrink-0 text-xs text-ink-3">{`${a.n}/${a.m}`}</span>
                </span>
                <span className="numeral text-right">{`${formatBRL(a.paid)} pagos de ${formatBRL(a.total)}`}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                  <span className="anim-grow-x block h-full rounded-full" data-cat={a.category} style={{ width: pct(a.n / a.m), background: colorOf(a.category) }} />
                </span>
                <span className="text-right text-xs text-ink-3">{`${a.n} de ${a.m} parcelas · ${formatBRL(a.amount)}/mês`}</span>
              </li>
            ))}
          </ul>
          {items.length > 6 && <p className="text-xs text-ink-3">{`e mais ${items.length - 6} parcelamentos menores.`}</p>}

        </>
      )}
    </Tile>
  );
}

/** Owner's total limit (all cards + account): an inline form that saves it. */
function LimitEditor({ value, onClose }: { value: number | null; onClose: () => void }) {
  const id = useId();
  const qc = useQueryClient();
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (limitTotal: number | null) => {
    setSaving(true);
    setError(null);
    try {
      await request('/api/finance/limit', { method: 'PUT', body: JSON.stringify({ limitTotal }) });
      await qc.invalidateQueries({ queryKey: ['finance'] });
      onClose();
    } catch {
      setError('Não foi possível salvar agora. Verifique a conexão e tente de novo.');
    } finally {
      setSaving(false);
    }
  };
  const parsed = parseMoney(text);
  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-[14px] bg-raised px-4 py-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed !== null && parsed > 0) void save(parsed);
        else setError('Informe o limite em reais, por exemplo 50.000,00.');
      }}
    >
      <label htmlFor={id} className="flex min-w-40 flex-1 flex-col gap-1 text-ink-2">
        Limite total (R$)
        <input id={id} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="min-h-10 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-ink" />
      </label>
      <button type="submit" disabled={saving} className="min-h-10 rounded-[12px] bg-ink px-4 font-semibold text-bg disabled:opacity-50">
        Salvar
      </button>
      {value !== null && (
        <button type="button" disabled={saving} onClick={() => void save(null)} className="min-h-10 px-2 text-ink-2 hover:text-ink">
          Usar o limite da fatura
        </button>
      )}
      <button type="button" onClick={onClose} className="min-h-10 px-2 text-ink-3 hover:text-ink">
        Cancelar
      </button>
      {error && (
        <p role="alert" className="w-full text-warn-ink">
          {error}
        </p>
      )}
    </form>
  );
}

/**
 * Limit used at each closing, measured against the owner's total limit (all cards and the account) when set,
 * otherwise against the card's own limit; plus international spending and IOF.
 */
export function LimitCard({
  series: raw,
  intl,
  limitTotal,
}: {
  series: { ref: string; used: number; total: number; pct: number }[];
  intl: { count: number; usd: number; brl: number; iof: number };
  limitTotal: number | null;
}) {
  const [editing, setEditing] = useState(false);
  const series = limitTotal ? raw.map((s) => ({ ...s, total: limitTotal, pct: Math.round((s.used / limitTotal) * 1000) / 1000 })) : raw;
  const W = 520;
  const H = 130;
  const last = series.at(-1);
  const x = (i: number) => 8 + (i * (W - 16)) / Math.max(1, series.length - 1);
  // Above 100% (a total limit lowered below what was used) the axis grows instead of the line leaving the chart.
  const top = Math.max(1, ...series.map((s) => s.pct));
  const y = (p: number) => 10 + (1 - p / top) * (H - 34);
  const d = series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.pct).toFixed(1)}`).join(' ');
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Uso do limite" aside={last ? `${pct(last.pct)} no último fechamento` : undefined} role="region" aria-label="Uso do limite">
      {series.length > 0 && (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Limite usado: ${series.map((s) => `${shortMonth(s.ref)} ${pct(s.pct)}`).join(', ')}`}>
            {[0, top / 2, top].map((p) => (
              <g key={p}>
                <line x1={0} x2={W} y1={y(p)} y2={y(p)} stroke="var(--color-line)" />
                <text x={W} y={y(p) - 3} textAnchor="end" fontSize="10" fill="var(--color-ink-3)">
                  {pct(p)}
                </text>
              </g>
            ))}
            <path className="anim-draw" pathLength={1} d={d} fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
            {series.map((s, i) => (
              <g key={s.ref}>
                <circle cx={x(i)} cy={y(s.pct)} r="4" fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth="2" />
                <text x={x(i)} y={H - 4} textAnchor="middle" fontSize="10" fill="var(--color-ink-3)">
                  {shortMonth(s.ref).slice(0, 3)}
                </text>
              </g>
            ))}
          </svg>
        </>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        {last && (
          <p className="text-ink-2">
            {limitTotal
              ? `Limite usado informado na fatura: ${formatBRL(last.used, true)}, de ${formatBRL(last.total, true)} de limite total.`
              : `Usados ${formatBRL(last.used, true)} de ${formatBRL(last.total, true)} (limite do cartão).`}
          </p>
        )}
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="text-ink-2 underline-offset-2 hover:text-ink hover:underline">
            Ajustar limite total
          </button>
        )}
      </div>
      {editing && <LimitEditor value={limitTotal} onClose={() => setEditing(false)} />}
      <p className="rounded-[14px] bg-raised px-4 py-3 text-sm text-ink-2">
        {intl.count === 0
          ? 'Nenhuma compra internacional no período.'
          : `${intl.count} ${intl.count === 1 ? 'compra internacional' : 'compras internacionais'}: US$ ${intl.usd.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} (${formatBRL(intl.brl)}) e ${formatBRL(intl.iof)} de IOF.`}
      </p>
    </Tile>
  );
}
