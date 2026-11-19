import { describe, expect, it } from 'vitest';
import { panorama } from '../../src/shared/finance/panorama';
import type { AccountEntry, FinanceDTO, FinanceEntry, FinanceStatement } from '../../src/shared/finance/types';

/** Synthetic data only. */
const purchase = (category: string, amount: number, merchant = category, over: Partial<FinanceEntry> = {}): FinanceEntry => ({
  kind: 'purchase', date: '2026-01-05', description: merchant.toUpperCase(), merchant, segment: null, category, installmentN: null, installmentTotal: null, amount, amountUsd: null, ...over,
});
const statement = (ref: string, entries: FinanceEntry[], over: Partial<FinanceStatement> = {}): FinanceStatement & { id: number; importedAt: string } => ({
  id: 1, importedAt: '', card: 'Cartão', ref, dueDate: `${ref}-10`, closingDate: null, total: entries.reduce((t, e) => t + e.amount, 0), prevTotal: null, financed: 0,
  limitTotal: null, limitAvailable: null, nextInstallments: null, otherInstallments: null, entries, ...over,
});
const mov = (ref: string, category: string, amount: number, nature: AccountEntry['nature'], merchant = category): AccountEntry => ({
  date: `${ref}-15`, kind: 'PIX', description: merchant.toUpperCase(), merchant, category, nature, amount,
});

const data: FinanceDTO = {
  statements: [
    statement('2026-01', [purchase('Mercado', 400), purchase('Eletrônicos', 1200, 'TV', { installmentN: 1, installmentTotal: 10 })]),
    statement('2026-02', [purchase('Mercado', 600)], { nextInstallments: 120, otherInstallments: 960 }),
    statement('2026-03', [purchase('Mercado', 300)]),
    statement('2025-12', [purchase('Mercado', 999)]),
  ],
  accountMonths: [
    { ref: '2026-01', entries: [mov('2026-01', 'Salário', 5000, 'income'), mov('2026-01', 'Moradia', -700, 'expense'), mov('2026-01', 'Investimentos', -2000, 'transfer')] },
    { ref: '2026-02', entries: [mov('2026-02', 'Salário', 5000, 'income'), mov('2026-02', 'Receita pontual', 500, 'income'), mov('2026-02', 'Moradia', -700, 'expense'), mov('2026-02', 'Investimentos', -3000, 'transfer')] },
    { ref: '2026-03', entries: [mov('2026-03', 'Moradia', -700, 'expense')] },
  ],
  balances: [{ kind: 'balance', account: 'Fundo', date: '2026-02-28', startDate: null, amount: 9000 }],
  limitTotal: null,
};

describe('panorama', () => {
  // "today" is in March: March is still in progress, December has no account statement.
  const p = panorama(data, '2026-03');

  it('uses only finished months that have both the card and the account', () => {
    expect(p.months.map((m) => m.ref)).toEqual(['2026-01', '2026-02']);
    expect(p.period).toEqual({ from: '2026-01', to: '2026-02', count: 2, skipped: ['2025-12', '2026-03'] });
  });

  it('adds up and averages income, spending, surplus and investments', () => {
    expect(p.totals).toEqual({ income: 10500, spending: 3600, card: 2200, account: 1400, surplus: 6900, invested: 5000 });
    expect(p.averages).toEqual({ income: 5250, spending: 1800, card: 1100, account: 700, surplus: 3450, invested: 2500 });
    expect(p.savingsRate).toBeCloseTo(6900 / 10500, 6);
  });

  it('ranks spending categories over the whole period with the monthly average', () => {
    expect(p.categories).toEqual([
      { category: 'Moradia', total: 1400, monthly: 700, share: 1400 / 3600 },
      { category: 'Eletrônicos', total: 1200, monthly: 600, share: 1200 / 3600 },
      { category: 'Mercado', total: 1000, monthly: 500, share: 1000 / 3600 },
    ]);
  });

  it('splits income by kind and accumulates the surplus month by month', () => {
    expect(p.income).toEqual([{ category: 'Salário', amount: 10000 }, { category: 'Receita pontual', amount: 500 }]);
    expect(p.cumulative).toEqual([{ ref: '2026-01', surplus: 2700, cumulative: 2700 }, { ref: '2026-02', surplus: 4200, cumulative: 6900 }]);
  });

  it('picks the highlights', () => {
    expect(p.highlights).toEqual({
      priciestMonth: { ref: '2026-01', spending: 2300 },
      bestMonth: { ref: '2026-02', surplus: 4200 },
      biggestPurchase: { date: '2026-01-05', label: 'TV', category: 'Eletrônicos', amount: 1200 },
      committed: 1080,
    });
  });

  it('is empty-safe when there is no complete month', () => {
    const empty = panorama({ statements: [], accountMonths: [], balances: [], limitTotal: null }, '2026-03');
    expect(empty.period.count).toBe(0);
    expect(empty.averages.income).toBe(0);
    expect(empty.savingsRate).toBeNull();
    expect(empty.highlights.biggestPurchase).toBeNull();
  });
});
