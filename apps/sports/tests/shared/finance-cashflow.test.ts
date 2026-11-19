import { describe, expect, it } from 'vitest';
import { accountRanking, cashflow, combinedSpending, incomeBreakdown, spendingOrder } from '../../src/shared/finance/cashflow';
import type { AccountEntry, AccountMonth, FinanceStatement } from '../../src/shared/finance/types';

/** Synthetic data only. */
const a = (category: string, amount: number, nature: AccountEntry['nature'], over: Partial<AccountEntry> = {}): AccountEntry => ({
  date: '2026-01-10', kind: 'PIX', description: category.toUpperCase(), merchant: category, category, nature, amount, ...over,
});
const month = (ref: string, entries: AccountEntry[]): AccountMonth => ({ ref, entries: entries.map((e) => ({ ...e, date: `${ref}-10` })) });
const bill = (ref: string, total: number, categories: Record<string, number>): FinanceStatement => ({
  card: 'Cartão', ref, dueDate: `${ref}-20`, closingDate: null, total, prevTotal: null, financed: 0, limitTotal: null, limitAvailable: null, nextInstallments: null, otherInstallments: null,
  entries: Object.entries(categories).map(([category, amount]) => ({ kind: 'purchase', date: `${ref}-01`, description: category, merchant: category, segment: null, category, installmentN: null, installmentTotal: null, amount, amountUsd: null })),
});

const months = [
  month('2026-01', [a('Salário', 5000, 'income'), a('Investimentos', -2000, 'transfer'), a('Cartão de crédito', -900, 'transfer'), a('Moradia', -700, 'expense'), a('Serviços', -40, 'expense')]),
  month('2026-02', [a('Salário', 5000, 'income'), a('Rendimentos', 0.5, 'income'), a('Investimentos', 300, 'transfer'), a('Moradia', -700, 'expense'), a('Outros', -100, 'expense'), a('Outros', 60, 'expense')]),
];
const statements = [bill('2026-01', 900, { Mercado: 600, Restaurantes: 300 }), bill('2026-02', 1200, { Mercado: 800, Restaurantes: 400 })];

describe('cashflow', () => {
  it('nets each month: income minus the card bill due that month minus account spending; transfers never count', () => {
    expect(cashflow(statements, months)).toEqual([
      { ref: '2026-01', income: 5000, cardBill: 900, accountSpending: 740, spending: 1640, surplus: 3360, savingsRate: 0.672, invested: 2000, missing: null },
      { ref: '2026-02', income: 5000.5, cardBill: 1200, accountSpending: 740, spending: 1940, surplus: 3060.5, savingsRate: 0.612, invested: -300, missing: null },
    ]);
  });

  it('keeps months that only one source has, without a surplus it cannot know', () => {
    const r = cashflow([bill('2025-12', 500, { Mercado: 500 })], months.slice(0, 1));
    expect(r.map((m) => [m.ref, m.income, m.cardBill, m.surplus, m.savingsRate, m.missing])).toEqual([
      ['2025-12', 0, 500, null, null, 'account'],
      ['2026-01', 5000, 0, null, null, 'card'],
    ]);
  });

  it('counts the card by its charges, so a prepaid or financed balance is neither missed nor counted twice', () => {
    const prepaid = { ...bill('2026-01', 250, { Mercado: 750 }), financed: -500 };
    expect(cashflow([prepaid], months.slice(0, 1))[0]).toMatchObject({ cardBill: 750, spending: 1490, surplus: 3510 });
  });

  it('recognises the investments category whatever its case or singular form', () => {
    const m = month('2026-01', [a('Salário', 100, 'income'), a('investimento', -30, 'transfer'), a('INVESTIMENTOS', -20, 'transfer')]);
    expect(cashflow([bill('2026-01', 0, {})], [m])[0]!.invested).toBe(50);
  });

  it('splits income by kind', () => {
    expect(incomeBreakdown(months[1]!)).toEqual([{ category: 'Salário', amount: 5000 }, { category: 'Rendimentos', amount: 0.5 }]);
  });

  it('ranks account spending by category, refunds netted, against the earlier average', () => {
    expect(accountRanking(months, '2026-02')).toEqual([
      { category: 'Moradia', amount: 700, share: 700 / 740, average: 700, delta: 0, count: 1 },
      { category: 'Outros', amount: 40, share: 40 / 740, average: null, delta: null, count: 2 },
    ]);
  });

  it('leaves a category that only got money back out of the ranking, so shares add up to 100%', () => {
    const m = month('2026-03', [a('Serviços', -40, 'expense'), a('Assinaturas', -60, 'expense'), a('Outros', 77.5, 'expense')]);
    const rows = accountRanking([m], '2026-03');
    expect(rows.map((r) => [r.category, r.amount, r.share])).toEqual([['Assinaturas', 60, 0.6], ['Serviços', 40, 0.4]]);
  });

  it('orders every spending category by its all-time total, card and account together', () => {
    expect(spendingOrder(statements, months)).toEqual(['Mercado', 'Moradia', 'Restaurantes', 'Outros', 'Serviços']);
  });

  it('adds card and account spending by category for the whole month', () => {
    expect(combinedSpending(statements[1], months[1])).toEqual([
      { category: 'Mercado', card: 800, account: 0, total: 800 },
      { category: 'Moradia', card: 0, account: 700, total: 700 },
      { category: 'Restaurantes', card: 400, account: 0, total: 400 },
      { category: 'Outros', card: 0, account: 40, total: 40 },
    ]);
  });
});
