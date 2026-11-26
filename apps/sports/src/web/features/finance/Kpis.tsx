import { Tile } from '@hub/ui';
import type { MonthSummary } from '../../../shared/finance/analysis';
import type { FinanceBalance, FinanceStatement } from '../../../shared/finance/types';
import { formatBRL, monthName, shortDayBR } from '../../lib/ui-format';
import { SpendDelta } from './shared';

/** The card tab has three KPIs per row. */
const KPI = 'sm:col-span-1 lg:col-span-4';

/**
 * The amount the bank asks for (headline) and the month's spending, which is what the comparisons use.
 * They differ when a balance was financed from the previous bill or part of it was prepaid.
 */
export function TotalKpi({ m, s, prevRef, months }: { m: MonthSummary; s: FinanceStatement; prevRef: string | null; months: number }) {
  const change = m.previous ? (m.total - m.previous) / m.previous : null;
  const sign = change === null ? '' : change > 0 ? '+' : change < 0 ? '−' : '';
  const differs = Math.abs(s.total - m.total) >= 0.01;
  const financed = s.financed ?? 0;
  return (
    <Tile className={KPI} title="Total da fatura" data-testid="kpi-total">
      <p className="numeral text-[34px] leading-none font-extrabold tracking-[-0.02em]">{formatBRL(s.total)}</p>
      <div className="flex flex-col gap-0.5 text-sm">
        {differs && (
          <span className="text-ink-2">
            {`gastos de ${formatBRL(m.total)}`}
            {financed > 0 && ` + ${formatBRL(financed)} financiados da fatura anterior`}
            {financed < 0 && ` − pagamento antecipado de ${formatBRL(-financed)}`}
          </span>
        )}
        {change !== null && prevRef && (
          <SpendDelta value={m.total - m.previous!}>{`gastos ${sign}${Math.abs(Math.round(change * 100))}% vs ${monthName(prevRef)}`}</SpendDelta>
        )}
        {m.average !== null && <span className="text-ink-3">{`média ${formatBRL(m.average)} de gastos (${months} ${months === 1 ? 'fatura' : 'faturas'} antes)`}</span>}
      </div>
    </Tile>
  );
}

/** New purchases vs parcels of older purchases: how much of the bill was decided this month. */
export function CompositionKpi({ m }: { m: MonthSummary }) {
  const base = Math.max(1, m.newPurchases + m.installments);
  const newShare = m.newPurchases / base;
  return (
    <Tile className={KPI} title="Compras novas × parcelas">
      <div className="flex h-3 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Compras novas ${formatBRL(m.newPurchases)}, parcelas de compras antigas ${formatBRL(m.installments)}`}>
        <div className="anim-grow-x h-full" style={{ width: `${newShare * 100}%`, background: 'var(--color-ink-2)' }} />
        <div className="h-full border-l-2 border-surface" style={{ width: `${(1 - newShare) * 100}%`, background: 'var(--color-ink-3)' }} />
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="flex items-center gap-1.5 text-ink-3">
            <span className="size-2 rounded-full" style={{ background: 'var(--color-ink-2)' }} aria-hidden />
            novas
          </dt>
          <dd className="numeral font-semibold">{formatBRL(m.newPurchases)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-ink-3">
            <span className="size-2 rounded-full" style={{ background: 'var(--color-ink-3)' }} aria-hidden />
            parcelas antigas
          </dt>
          <dd className="numeral font-semibold">{formatBRL(m.installments)}</dd>
        </div>
      </dl>
      {(m.refunds < 0 || m.iof > 0) && (
        <p className="text-xs text-ink-3">{[m.refunds < 0 && `estornos ${formatBRL(m.refunds)}`, m.iof > 0 && `IOF ${formatBRL(m.iof)}`].filter(Boolean).join(' · ')}</p>
      )}
    </Tile>
  );
}

/** What is already committed to the next statements (the bank's own numbers when available). */
export function CommitmentKpi({ s, projected12 }: { s: FinanceStatement; projected12: number }) {
  const next = s.nextInstallments;
  const all = next !== null && s.otherInstallments !== null ? next + s.otherInstallments : null;
  return (
    <Tile className={KPI} title="Parcelas já contratadas">
      <p className="numeral text-[34px] leading-none font-extrabold tracking-[-0.02em]">{formatBRL(next ?? projected12, true)}</p>
      <p className="text-sm text-ink-2">{next !== null ? 'na próxima fatura' : 'nos próximos 12 meses'}</p>
      {all !== null && <p className="text-sm text-ink-3">{`${formatBRL(all)} no total, em todas as próximas faturas`}</p>}
    </Tile>
  );
}

/** Latest balance per account, the yield the bank reported and, when given, the month's net amount applied. */
export function InvestmentsKpi({ balances, invested, className = 'sm:col-span-1 lg:col-span-3' }: { balances: FinanceBalance[]; invested?: number; className?: string }) {
  const latest = new Map<string, FinanceBalance>();
  for (const b of balances.filter((x) => x.kind === 'balance')) if (!latest.has(b.account) || latest.get(b.account)!.date < b.date) latest.set(b.account, b);
  const total = [...latest.values()].reduce((t, b) => t + b.amount, 0);
  const yields = balances.filter((x) => x.kind === 'yield').sort((a, b) => a.date.localeCompare(b.date));
  const y = yields.at(-1);
  const base = y ? (latest.get(y.account)?.amount ?? 0) - y.amount : 0;
  return (
    <Tile className={className} title="Investimentos" data-testid="kpi-invested">
      {latest.size === 0 ? (
        <p className="text-sm text-ink-2">Nenhum saldo importado. Inclua linhas "investimento" no CSV.</p>
      ) : (
        <>
          <p className="numeral text-[34px] leading-none font-extrabold tracking-[-0.02em]">{formatBRL(total, true)}</p>
          {y && (
            <p className="text-sm">
              <span className="text-good-ink">{`+${formatBRL(y.amount)}`}</span>
              <span className="text-ink-3">{` ${base > 0 ? `(${(Math.round((y.amount / base) * 1000) / 10).toLocaleString('pt-BR')}%) ` : ''}desde ${y.startDate ? shortDayBR(y.startDate) : '—'}`}</span>
            </p>
          )}
          <p className="text-xs text-ink-3">{`saldo em ${shortDayBR([...latest.values()].map((b) => b.date).sort().at(-1)!)}`}</p>
        </>
      )}
      {invested !== undefined && (
        <p className="text-sm text-ink-2">{invested >= 0 ? `aplicados no mês ${formatBRL(invested)}` : `resgatados no mês ${formatBRL(-invested)}`}</p>
      )}
    </Tile>
  );
}
