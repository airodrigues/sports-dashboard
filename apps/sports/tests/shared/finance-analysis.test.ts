import { describe, expect, it } from 'vitest';
import {
  activeInstallments,
  addMonths,
  categoryRanking,
  installmentProjection,
  internationalSummary,
  limitSeries,
  monthlySeries,
  monthSummary,
  paidInstallments,
  recurringCharges,
  topMerchants,
} from '../../src/shared/finance/analysis';
import type { FinanceEntry, FinanceStatement } from '../../src/shared/finance/types';

/** Synthetic data only. */
const e = (category: string, amount: number, over: Partial<FinanceEntry> = {}): FinanceEntry => ({
  kind: 'purchase',
  date: '2026-01-05',
  description: (over.merchant ?? category).toUpperCase(),
  merchant: category,
  segment: null,
  category,
  installmentN: null,
  installmentTotal: null,
  amount,
  amountUsd: null,
  ...over,
});
const st = (ref: string, entries: FinanceEntry[], over: Partial<FinanceStatement> = {}): FinanceStatement => ({
  card: 'Cartão',
  ref,
  dueDate: `${ref}-10`,
  closingDate: `${ref}-03`,
  total: Math.round(entries.filter((x) => x.kind !== 'payment').reduce((t, x) => t + x.amount, 0) * 100) / 100,
  prevTotal: null,
  financed: 0,
  limitTotal: 10000,
  limitAvailable: 8000,
  nextInstallments: null,
  otherInstallments: null,
  entries,
  ...over,
});

const months = [
  st('2026-01', [e('Mercado', 400), e('Restaurantes', 100), e('Assinaturas', 20, { merchant: 'Streaming' }), e('Contas', 50, { merchant: 'Telefone' })]),
  st('2026-02', [e('Mercado', 500), e('Restaurantes', 300), e('Assinaturas', 20, { merchant: 'Streaming' }), e('Contas', 50, { merchant: 'Telefone' })]),
  st('2026-03', [
    e('Mercado', 600),
    e('Restaurantes', 50),
    e('Assinaturas', 20, { merchant: 'Streaming' }),
    e('Contas', 55, { merchant: 'Telefone' }),
    e('Eletrônicos', 100, { merchant: 'Loja', installmentN: 2, installmentTotal: 4 }),
    e('Vestuário', 60, { merchant: 'Roupa', installmentN: 1, installmentTotal: 3 }),
    e('Vestuário', -30, { merchant: 'Roupa' }),
    e('Taxas', 3, { kind: 'iof', merchant: null }),
    e('Assinaturas', 58, { merchant: 'Serviço US', amountUsd: 10 }),
    { ...e('', 900, { kind: 'payment', merchant: null }), category: null },
  ], { limitAvailable: 7000, nextInstallments: 160, financed: 0 }),
];

describe('finance analysis', () => {
  it('adds months to a YYYY-MM reference across years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
  });

  it('summarises the month: total vs previous and average, new purchases vs older installments', () => {
    expect(monthSummary(months, '2026-03')).toEqual({
      ref: '2026-03',
      total: 916,
      previous: 870,
      average: 720,
      newPurchases: 843,
      installments: 100,
      refunds: -30,
      iof: 3,
    });
  });

  it('ranks the month by category with share and difference from the earlier months', () => {
    const r = categoryRanking(months, '2026-03');
    expect(r[0]).toEqual({ category: 'Mercado', amount: 600, share: 600 / 916, average: 450, delta: 150, count: 1 });
    expect(r.find((x) => x.category === 'Restaurantes')).toMatchObject({ amount: 50, average: 200, delta: -150 });
    expect(r.find((x) => x.category === 'Eletrônicos')).toMatchObject({ average: null, delta: null });
    expect(r.map((x) => x.category)).not.toContain(null);
  });

  it('stacks each month by the biggest categories and folds the rest into Demais', () => {
    const s = monthlySeries(months, 2);
    expect(s.categories).toEqual(['Mercado', 'Restaurantes', 'Demais']);
    expect(s.months[2]).toEqual({ ref: '2026-03', total: 916, parts: { Mercado: 600, Restaurantes: 50, Demais: 266 } });
  });

  it('lists active installments with when each one ends, and projects the next months', () => {
    const latest = months[2]!;
    expect(activeInstallments(latest)).toEqual([
      { merchant: 'Loja', category: 'Eletrônicos', n: 2, m: 4, amount: 100, remaining: 2, endsRef: '2026-05' },
      { merchant: 'Roupa', category: 'Vestuário', n: 1, m: 3, amount: 60, remaining: 2, endsRef: '2026-05' },
    ]);
    expect(installmentProjection(latest, 3)).toEqual([
      { ref: '2026-04', amount: 160 },
      { ref: '2026-05', amount: 160 },
      { ref: '2026-06', amount: 0 },
    ]);
  });

  it('looks back at installment purchases: parcels paid, amount paid and the whole purchase, never one-off purchases', () => {
    const inst = (merchant: string, n: number, m: number, amount: number, date = '2025-11-10') =>
      e('Eletrônicos', amount, { merchant, date, installmentN: n, installmentTotal: m });
    const hist = [
      st('2026-01', [inst('Notebook', 2, 4, 101), inst('Fone', 3, 3, 50, '2025-10-01'), e('Mercado', 300, { merchant: 'Feira' })]),
      st('2026-02', [inst('Notebook', 3, 4, 100), e('Mercado', 200, { merchant: 'Feira' })]),
      st('2026-03', [inst('Notebook', 4, 4, 100), inst('TV', 1, 10, 200, '2026-02-20')]),
    ];
    const r = paidInstallments(hist, '2026-03');
    expect(r.items).toEqual([
      // parcel 1 of the notebook is older than the data: counted from the statement's own counter (n), at 100
      // only purchases still running after the picked statement are "current" (the same ones Parcelamentos lists);
      // the notebook's last parcel is in it, so it is finished like the older Fone
      { merchant: 'TV', category: 'Eletrônicos', n: 1, m: 10, amount: 200, paid: 200, total: 2000, finished: false, lastRef: '2026-03', current: true },
      { merchant: 'Notebook', category: 'Eletrônicos', n: 4, m: 4, amount: 100, paid: 401, total: 401, finished: true, lastRef: '2026-03', current: false },
      { merchant: 'Fone', category: 'Eletrônicos', n: 3, m: 3, amount: 50, paid: 150, total: 150, finished: true, lastRef: '2026-01', current: false },
    ]);
    expect(r.totalPaid).toBe(200);
    // parcels of the listed purchases only, mirroring the projection of Parcelamentos
    expect(r.perMonth).toEqual([{ ref: '2026-01', amount: 0 }, { ref: '2026-02', amount: 0 }, { ref: '2026-03', amount: 200 }]);
  });

  it('keeps two installment purchases of the same merchant and day apart (different statement text)', () => {
    const ml = (description: string, amount: number) => e('Compras online', amount, { merchant: 'Mercado Livre', description, date: '2026-06-18', installmentN: 5, installmentTotal: 10 });
    const r = paidInstallments([st('2026-10', [ml('MERCADOLIVRE*E', 299.8), ml('MERCADOLIVRE*M', 165.25)])], '2026-10');
    expect(r.items.map((i) => [i.merchant, i.amount, i.paid])).toEqual([['Mercado Livre', 299.8, 1499], ['Mercado Livre', 165.25, 826.25]]);
  });

  it('finds fixed charges: same merchant in 3+ statements with a stable value, never installments', () => {
    expect(recurringCharges(months)).toEqual([
      { merchant: 'Telefone', category: 'Contas', months: 3, average: 50, last: 55 },
      { merchant: 'Streaming', category: 'Assinaturas', months: 3, average: 20, last: 20 },
    ]);
  });

  it('keeps a fixed charge when two of its charges land in the same statement', () => {
    const fee = (ref: string, n = 1) => st(ref, Array.from({ length: n }, () => e('Educação', 480, { merchant: 'Curso' })));
    expect(recurringCharges([fee('2026-01'), fee('2026-02', 2), fee('2026-03'), fee('2026-04')])).toEqual([
      { merchant: 'Curso', category: 'Educação', months: 4, average: 480, last: 480 },
    ]);
  });

  it('drops a charge that stopped: absent from the last two statements', () => {
    const sub = (ref: string, on: boolean) => st(ref, on ? [e('Assinaturas', 30, { merchant: 'Cancelada' })] : [e('Mercado', 10)]);
    expect(recurringCharges([sub('2026-01', true), sub('2026-02', true), sub('2026-03', true), sub('2026-04', false), sub('2026-05', false)])).toEqual([]);
  });

  it('values a frequent charge per statement, not per charge', () => {
    const week = (ref: string) => st(ref, Array.from({ length: 4 }, () => e('Transporte', 50, { merchant: 'Estacionamento' })));
    expect(recurringCharges([week('2026-01'), week('2026-02'), week('2026-03')])).toEqual([
      { merchant: 'Estacionamento', category: 'Transporte', months: 3, average: 200, last: 50 },
    ]);
  });

  it('ranks merchants over the statements given', () => {
    expect(topMerchants(months, 2)).toEqual([
      { merchant: 'Mercado', category: 'Mercado', total: 1500, count: 3 },
      { merchant: 'Restaurantes', category: 'Restaurantes', total: 450, count: 3 },
    ]);
  });

  it('tracks limit usage and international spending', () => {
    expect(limitSeries(months).at(-1)).toEqual({ ref: '2026-03', used: 3000, total: 10000, pct: 0.3 });
    expect(internationalSummary(months)).toEqual({ count: 1, usd: 10, brl: 58, iof: 3 });
  });
});
