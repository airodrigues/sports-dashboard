import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FinanceDTO, FinanceEntry, FinanceStatement } from '../../src/shared/finance/types';
import { getDb } from '../../src/worker/db/client';
import { financeAccountEntries, financeBalances, financeEntries, financeStatements, settings } from '../../src/worker/db/schema';
import { eq } from 'drizzle-orm';

const call = (path: string, init?: RequestInit) => exports.default.fetch(`http://x${path}`, init);
const send = (path: string, body: unknown) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Synthetic data only. */
const entry = (amount: number, over: Partial<FinanceEntry> = {}): FinanceEntry => ({
  kind: 'purchase',
  date: '2025-12-20',
  description: 'PADARIA X',
  merchant: 'Padaria X',
  segment: 'supermercado',
  category: 'Mercado',
  installmentN: null,
  installmentTotal: null,
  amount,
  amountUsd: null,
  ...over,
});
const statement = (over: Partial<FinanceStatement> = {}): FinanceStatement => ({
  card: 'Cartão Exemplo',
  ref: '2026-01',
  dueDate: '2026-01-10',
  closingDate: '2026-01-03',
  total: 140,
  prevTotal: 90,
  financed: 0,
  limitTotal: 5000,
  limitAvailable: 4000,
  nextInstallments: 100,
  otherInstallments: 700,
  entries: [entry(40), entry(100, { description: 'LOJA Y 03/10', merchant: 'Loja Y', category: 'Vestuário', installmentN: 3, installmentTotal: 10 }), entry(90, { kind: 'payment', description: 'Pagamento via conta', merchant: null, category: null })],
  ...over,
});

describe('finance routes', () => {
  beforeEach(async () => {
    const db = getDb(env.DB);
    await db.delete(financeEntries);
    await db.delete(financeStatements);
    await db.delete(financeBalances);
    await db.delete(financeAccountEntries);
    await db.update(settings).set({ financeLimitTotal: null }).where(eq(settings.id, 1));
  });

  it('stores a statement with its entries and returns everything on GET', async () => {
    const r = await send('/api/finance/statements', statement());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ref: '2026-01', entries: 3, replaced: false });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.statements).toHaveLength(1);
    expect(all.statements[0]).toMatchObject({ card: 'Cartão Exemplo', ref: '2026-01', total: 140, limitAvailable: 4000 });
    expect(all.statements[0]!.entries.map((e) => e.description)).toEqual(['PADARIA X', 'LOJA Y 03/10', 'Pagamento via conta']);
    expect(all.statements[0]!.entries[1]).toMatchObject({ installmentN: 3, installmentTotal: 10, category: 'Vestuário' });
  });

  it('re-importing the same card and month replaces it (a corrected category, never doubled entries)', async () => {
    await send('/api/finance/statements', statement());
    const fixed = statement({ entries: [entry(40, { category: 'Restaurantes' }), entry(100)] });
    expect(await (await send('/api/finance/statements', fixed)).json()).toEqual({ ref: '2026-01', entries: 2, replaced: true });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.statements).toHaveLength(1);
    expect(all.statements[0]!.entries.map((e) => e.category)).toEqual(['Restaurantes', 'Mercado']);
    expect(await getDb(env.DB).select().from(financeEntries)).toHaveLength(2);
  });

  it('stores a statement bigger than one insert statement can hold', async () => {
    const many = Array.from({ length: 120 }, (_, i) => entry(1, { description: `ITEM ${i}` }));
    expect(await (await send('/api/finance/statements', statement({ entries: many }))).json()).toMatchObject({ entries: 120 });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.statements[0]!.entries).toHaveLength(120);
    expect(all.statements[0]!.entries[119]!.description).toBe('ITEM 119');
  });

  it('rejects an invalid statement', async () => {
    expect((await send('/api/finance/statements', { ...statement(), ref: '2026-1' })).status).toBe(400);
    expect((await send('/api/finance/statements', { ...statement(), total: 'x' })).status).toBe(400);
    expect((await send('/api/finance/statements', statement({ entries: Array.from({ length: 251 }, () => entry(1)) }))).status).toBe(400);
  });

  it('never leaves half a statement when saving fails midway', async () => {
    await env.DB.prepare("CREATE TRIGGER IF NOT EXISTS boom BEFORE INSERT ON finance_entries WHEN NEW.description = 'BOOM' BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    try {
      const bad = [entry(1), entry(1, { description: 'BOOM' })];
      expect((await send('/api/finance/statements', statement({ ref: '2026-02', entries: bad }))).status).toBe(500);
      await send('/api/finance/statements', statement());
      expect((await send('/api/finance/statements', statement({ total: 999, entries: bad }))).status).toBe(500);
      const all = (await (await call('/api/finance')).json()) as FinanceDTO;
      expect(all.statements.map((x) => [x.ref, x.total, x.entries.length])).toEqual([['2026-01', 140, 3]]);
    } finally {
      await env.DB.prepare('DROP TRIGGER IF EXISTS boom').run();
    }
  });

  it('keeps one statement per month even when the card name changes', async () => {
    await send('/api/finance/statements', statement());
    expect(await (await send('/api/finance/statements', statement({ card: 'Cartão Renomeado' }))).json()).toMatchObject({ replaced: true });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.statements.map((x) => [x.ref, x.card])).toEqual([['2026-01', 'Cartão Renomeado']]);
  });

  it('deletes a statement and its entries', async () => {
    await send('/api/finance/statements', statement());
    expect((await call('/api/finance/statements/2026-01', { method: 'DELETE' })).status).toBe(200);
    expect((await call('/api/finance/statements/2026-01', { method: 'DELETE' })).status).toBe(404);
    expect(await getDb(env.DB).select().from(financeEntries)).toHaveLength(0);
    expect(((await (await call('/api/finance')).json()) as FinanceDTO).statements).toHaveLength(0);
  });

  it('caps balances per request so a batch stays within the query budget', async () => {
    const b = (i: number) => ({ kind: 'balance', account: `Conta ${i}`, date: '2026-01-05', startDate: null, amount: i });
    expect((await send('/api/finance/balances', { balances: Array.from({ length: 41 }, (_, i) => b(i)) })).status).toBe(400);
    expect((await send('/api/finance/balances', { balances: Array.from({ length: 40 }, (_, i) => b(i)) })).status).toBe(200);
  });

  it('upserts investment balances by kind, account and date', async () => {
    const b = { kind: 'balance', account: 'Fundo', date: '2026-01-05', startDate: null, amount: 1000 };
    await send('/api/finance/balances', { balances: [b, { ...b, kind: 'yield', startDate: '2025-12-05', amount: 12 }] });
    expect(await (await send('/api/finance/balances', { balances: [{ ...b, amount: 1100 }] })).json()).toEqual({ saved: 1 });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.balances).toEqual([
      { kind: 'balance', account: 'Fundo', date: '2026-01-05', startDate: null, amount: 1100 },
      { kind: 'yield', account: 'Fundo', date: '2026-01-05', startDate: '2025-12-05', amount: 12 },
    ]);
  });

  const acc = (amount: number, over: Record<string, unknown> = {}) => ({ date: '2026-01-10', kind: 'PIX ENVIADO', description: 'FULANO', merchant: 'Barbeiro', category: 'Serviços', nature: 'expense', amount, ...over });

  it('stores a month of the checking account and replaces it on re-import', async () => {
    const first = { ref: '2026-01', entries: [acc(-40), acc(5000, { nature: 'income', category: 'Salário', description: 'EMPRESA' })] };
    expect(await (await send('/api/finance/account', first)).json()).toEqual({ ref: '2026-01', entries: 2, replaced: false });
    expect(await (await send('/api/finance/account', { ref: '2026-01', entries: [acc(-45)] })).json()).toEqual({ ref: '2026-01', entries: 1, replaced: true });
    const all = (await (await call('/api/finance')).json()) as FinanceDTO;
    expect(all.accountMonths).toEqual([{ ref: '2026-01', entries: [{ date: '2026-01-10', kind: 'PIX ENVIADO', description: 'FULANO', merchant: 'Barbeiro', category: 'Serviços', nature: 'expense', amount: -45 }] }]);
  });

  it('rejects account rows outside the month or with an unknown nature', async () => {
    expect((await send('/api/finance/account', { ref: '2026-01', entries: [acc(-1, { date: '2026-02-01' })] })).status).toBe(400);
    expect((await send('/api/finance/account', { ref: '2026-01', entries: [acc(-1, { nature: 'talvez' })] })).status).toBe(400);
  });

  it('deletes a month of the checking account', async () => {
    await send('/api/finance/account', { ref: '2026-01', entries: [acc(-40)] });
    expect((await call('/api/finance/account/2026-01', { method: 'DELETE' })).status).toBe(200);
    expect((await call('/api/finance/account/2026-01', { method: 'DELETE' })).status).toBe(404);
    expect(((await (await call('/api/finance')).json()) as FinanceDTO).accountMonths).toEqual([]);
  });

  it('saves and clears the total credit limit', async () => {
    expect(((await (await call('/api/finance')).json()) as FinanceDTO).limitTotal).toBeNull();
    const put = (body: unknown) => call('/api/finance/limit', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect((await put({ limitTotal: 12345.67 })).status).toBe(200);
    expect(((await (await call('/api/finance')).json()) as FinanceDTO).limitTotal).toBe(12345.67);
    expect((await put({ limitTotal: -1 })).status).toBe(400);
    expect((await put({ limitTotal: null })).status).toBe(200);
    expect(((await (await call('/api/finance')).json()) as FinanceDTO).limitTotal).toBeNull();
  });
});
