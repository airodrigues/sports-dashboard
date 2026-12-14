import {Spending} from '../../Focus';
import { Tile } from '@hub/ui';
import { useMemo } from 'react';
import { recurringCharges } from '../../../shared/finance/analysis';
import { panorama } from '../../../shared/finance/panorama';
import type { FinanceBalance, FinanceDTO } from '../../../shared/finance/types';
import { formatBRL, formatBRLShort, monthLabel, niceStep, shortDayBR, shortMonth } from '../../lib/ui-format';
import { colorsFor, Dot, pct, summaryTileWidth } from './shared';
import type { FinanceVisibility } from './visibility';

const BIG = 'numeral num-kpi';
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const listMonths = (refs: string[]) => refs.map(shortMonth).join(', ');

function latestBalance(balances: FinanceBalance[]): number | null {
  const latest = new Map<string, FinanceBalance>();
  for (const b of balances.filter((x) => x.kind === 'balance')) if (!latest.has(b.account) || latest.get(b.account)!.date < b.date) latest.set(b.account, b);
  return latest.size ? [...latest.values()].reduce((t, b) => t + b.amount, 0) : null;
}

/** Monthly surplus as bars (warning colour when negative) under the running total as a line. */
function SurplusChart({ points }: { points: { ref: string; surplus: number; cumulative: number }[] }) {
  const W = 720;
  const H = 230;
  const LEFT = 58;
  const TOP = 12;
  const BOTTOM = 26;
  const hi = Math.max(1, ...points.map((p) => Math.max(p.cumulative, p.surplus)));
  const lo = Math.min(0, ...points.map((p) => Math.min(p.cumulative, p.surplus)));
  const step = niceStep(hi - lo);
  const top = Math.ceil(hi / step) * step;
  const bottom = Math.floor(lo / step) * step;
  const y = (v: number) => TOP + ((top - v) / (top - bottom || 1)) * (H - TOP - BOTTOM);
  const slot = (W - LEFT) / Math.max(1, points.length);
  const cx = (i: number) => LEFT + i * slot + slot / 2;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${y(p.cumulative).toFixed(1)}`).join(' ');
  const ticks = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <svg className="min-w-[520px]" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ height: 'auto', aspectRatio: `${W} / ${H}` }} role="img" aria-label={`Sobra por mês e acumulada: ${points.map((p) => `${shortMonth(p.ref)} ${formatBRL(p.surplus, true)}, acumulado ${formatBRL(p.cumulative, true)}`).join('; ')}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={W} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--color-line-strong)' : 'var(--color-line)'} />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-ink-3)">
              {formatBRLShort(v)}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const bw = Math.min(30, slot * 0.4);
          const y0 = y(Math.max(0, p.surplus));
          const h = Math.abs(y(p.surplus) - y(0));
          return (
            <g key={p.ref}>
              <rect className="anim-grow-y" x={cx(i) - bw / 2} y={y0} width={bw} height={h} rx="3" fill={p.surplus >= 0 ? 'var(--color-good)' : 'var(--color-warn)'} opacity="0.55" />
              <text x={cx(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">
                {shortMonth(p.ref)}
              </text>
            </g>
          );
        })}
        <path className="anim-draw" pathLength={1} d={line} fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={p.ref} cx={cx(i)} cy={y(p.cumulative)} r="4" fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth="2" />
        ))}
      </svg>
    </div>
  );
}

/** Everything imported so far, as one picture: totals, monthly averages, evolution and highlights. */
export function FinancePanorama({ data, currentRef = thisMonth(), hideIncome = false, hideInvestments = false }: { data: FinanceDTO; currentRef?: string } & Partial<FinanceVisibility>) {
  const p = useMemo(() => panorama(data, currentRef), [data, currentRef]);
  const balance = latestBalance(data.balances);
  const fixed = useMemo(() => recurringCharges(data.statements).reduce((t, r) => t + r.average, 0), [data.statements]);
  const n = p.period.count;
  const span = n === 0 ? '' : p.period.from === p.period.to ? shortMonth(p.period.from!) : `${shortMonth(p.period.from!)} a ${shortMonth(p.period.to!)}`;
  const maxCat = Math.max(1, ...p.categories.map((c) => c.total));
  const colorOf = useMemo(() => colorsFor(data), [data]);
  const incomeTotal = p.income.reduce((t, x) => t + x.amount, 0);
  // A size container, so a KPI number shrinks with its tile instead of being clipped.
  const kpi = `@container ${summaryTileWidth(hideIncome, hideInvestments)}`;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-ink">Panorama de todo o período</h2>
        <p className="text-sm text-ink-3">
          {n === 0 ? 'Nenhum mês completo ainda: um mês entra quando tem a fatura do cartão e o extrato da conta, e já terminou.' : `Base: ${n} ${n === 1 ? 'mês completo' : 'meses completos'} (${span}), com fatura e extrato.`}
          {p.period.skipped.length > 0 && ` Fora do cálculo: ${listMonths(p.period.skipped)} (falta um dos lados ou o mês ainda não terminou).`}
        </p>
      </div>
      {n > 0 && (
        <>
        <Spending rows={p.categories} colorOf={colorOf} />
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
          {!hideIncome && (
            <Tile className={kpi} title="Receitas" data-testid="pano-income">
              <p className={BIG}>{formatBRL(p.totals.income)}</p>
              <p className="text-sm text-ink-3">{`média ${formatBRL(p.averages.income)} por mês`}</p>
            </Tile>
          )}
          {/* One compact hero per tab: the surplus; with income hidden, spending takes it. */}
          <Tile hero={hideIncome} className={kpi} title="Gastos" data-testid="pano-spending">
            <p className={BIG}>{formatBRL(p.totals.spending)}</p>
            <p className={hideIncome ? 'text-sm font-medium' : 'text-sm text-ink-3'}>{`média ${formatBRL(p.averages.spending)} por mês`}</p>
            <p className={hideIncome ? 'text-sm font-medium' : 'text-sm text-ink-3'}>{`cartão ${pct(p.totals.spending ? p.totals.card / p.totals.spending : 0)} · conta ${pct(p.totals.spending ? p.totals.account / p.totals.spending : 0)}`}</p>
          </Tile>
          {!hideIncome && (
            <Tile hero className={kpi} title="Sobrou" data-testid="pano-surplus">
              <p className={BIG}>{formatBRL(p.totals.surplus)}</p>
              <p className="text-sm font-medium">{`média ${formatBRL(p.averages.surplus)} por mês`}</p>
              {p.savingsRate !== null && <p className="text-sm font-medium">{`${pct(p.savingsRate)} da receita`}</p>}
            </Tile>
          )}
          {!hideInvestments && (
            <Tile className={kpi} title="Investimentos" data-testid="pano-invested">
              <p className={BIG}>{balance === null ? '—' : formatBRL(balance, true)}</p>
              <p className="text-sm text-ink-3">{`aplicados no período ${formatBRL(p.totals.invested)}`}</p>
              <p className="text-sm text-ink-3">{`média ${formatBRL(p.averages.invested)} por mês`}</p>
            </Tile>
          )}

          {!hideIncome && (
            <>
              <Tile className="sm:col-span-2 lg:col-span-7" title="Sobra mês a mês" aside="barras: sobra do mês · linha: acumulado">
                <SurplusChart points={p.cumulative} />
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3" aria-label="Quanto da receita sobrou em cada mês">
                  {p.months.map((m) => (
                    <li key={m.ref}>
                      <span className="text-ink-2">{shortMonth(m.ref)}</span> {m.savingsRate === null ? '—' : pct(m.savingsRate)}
                    </li>
                  ))}
                </ul>
              </Tile>

              <Tile className="sm:col-span-2 lg:col-span-5" title="Receitas no período" aside={formatBRL(incomeTotal, true)}>
                <ul className="flex flex-col gap-2.5">
                  {p.income.map((x) => (
                    <li key={x.category} className="flex flex-col gap-1 text-sm">
                      <span className="flex justify-between gap-3">
                        <span className="text-ink">{x.category}</span>
                        <span className="numeral font-semibold">{formatBRL(x.amount, x.amount >= 100)}</span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                        <span className="anim-grow-x block h-full rounded-full bg-good" style={{ width: `${incomeTotal ? (Math.max(0, x.amount) / incomeTotal) * 100 : 0}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </Tile>
            </>
          )}

          <Tile className="sm:col-span-2 lg:col-span-7" title="Gastos por categoria no período" aside="total · média por mês" role="region" aria-label="Gastos por categoria no período">
            <ul className="flex flex-col gap-2.5">
              {p.categories.slice(0, 12).map((c) => (
                <li key={c.category} className="flex flex-col gap-1 text-sm">
                  <span className="flex items-center gap-2">
                    <Dot color={colorOf(c.category)} category={c.category} />
                    <span className="min-w-0 flex-1 truncate text-ink">{c.category}</span>
                    <span className="text-xs text-ink-3">{pct(c.share)}</span>
                    <span className="numeral w-24 text-right font-semibold">{formatBRL(c.total, true)}</span>
                    <span className="numeral w-24 text-right text-ink-3">{`${formatBRL(c.monthly, true)}/mês`}</span>
                  </span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
                    <span className="anim-grow-x block h-full rounded-full" data-cat={c.category} style={{ width: `${(c.total / maxCat) * 100}%`, background: colorOf(c.category) }} />
                  </span>
                </li>
              ))}
            </ul>
            {p.categories.length > 12 && <p className="text-xs text-ink-3">{`e mais ${p.categories.length - 12} categorias menores.`}</p>}
          </Tile>

          <Tile className="sm:col-span-2 lg:col-span-5" title="Destaques">
            <dl className="flex flex-col text-sm">
              {p.highlights.priciestMonth && (
                <div className="flex justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
                  <dt className="text-ink-2">Mês mais caro</dt>
                  <dd className="text-right">
                    <span className="numeral font-semibold">{formatBRL(p.highlights.priciestMonth.spending, true)}</span>
                    <span className="block text-xs text-ink-3 first-letter:uppercase">{monthLabel(p.highlights.priciestMonth.ref)}</span>
                  </dd>
                </div>
              )}
              {!hideIncome && p.highlights.bestMonth && (
                <div className="flex justify-between gap-3 border-t border-line py-2.5">
                  <dt className="text-ink-2">Maior sobra</dt>
                  <dd className="text-right">
                    <span className="numeral font-semibold">{formatBRL(p.highlights.bestMonth.surplus, true)}</span>
                    <span className="block text-xs text-ink-3 first-letter:uppercase">{monthLabel(p.highlights.bestMonth.ref)}</span>
                  </dd>
                </div>
              )}
              {p.highlights.biggestPurchase && (
                <div className="flex justify-between gap-3 border-t border-line py-2.5">
                  <dt className="text-ink-2">Maior compra ou parcela</dt>
                  <dd className="text-right">
                    <span className="numeral font-semibold">{formatBRL(p.highlights.biggestPurchase.amount)}</span>
                    <span className="block text-xs text-ink-3">{`${p.highlights.biggestPurchase.label} · ${shortDayBR(p.highlights.biggestPurchase.date)}`}</span>
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3 border-t border-line py-2.5">
                <dt className="text-ink-2">Gastos que se repetem</dt>
                <dd className="text-right">
                  <span className="numeral font-semibold">{`${formatBRL(fixed, true)}/mês`}</span>
                  {!hideIncome && p.averages.income > 0 && <span className="block text-xs text-ink-3">{`${pct(fixed / p.averages.income)} da receita média`}</span>}
                </dd>
              </div>
              {p.highlights.committed !== null && (
                <div className="flex justify-between gap-3 border-t border-line py-2.5">
                  <dt className="text-ink-2">Parcelas já contratadas</dt>
                  <dd className="text-right">
                    <span className="numeral font-semibold">{formatBRL(p.highlights.committed, true)}</span>
                    <span className="block text-xs text-ink-3">nas próximas faturas</span>
                  </dd>
                </div>
              )}
            </dl>
          </Tile>
        </div>
        </>
      )}
    </div>
  );
}
