import { asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { FINANCE_LIMITS as L } from '../../shared/finance/csv';
import type { AccountMonth, FinanceDTO } from '../../shared/finance/types';
import { getDb } from '../db/client';
import { financeAccountEntries, financeBalances, financeEntries, financeStatements, settings } from '../db/schema';
import type { Env } from '../env';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().finite().min(-10_000_000).max(10_000_000);
const text = (max: number) => z.string().max(max);

const Entry = z.object({
  kind: z.enum(['purchase', 'iof', 'payment']),
  date: isoDate,
  description: text(L.description),
  merchant: text(L.merchant).nullable(),
  segment: text(L.segment).nullable(),
  category: text(L.category).nullable(),
  installmentN: z.number().int().min(1).max(999).nullable(),
  installmentTotal: z.number().int().min(1).max(999).nullable(),
  amount: money,
  amountUsd: money.nullable(),
});

/**
 * One statement per request keeps each call within D1's per-invocation query limit on the free plan (assumed 50):
 * 1 select + 1 batch (upsert + delete + up to 32 inserts of 8 rows).
 */
const Statement = z.object({
  card: text(L.card).min(1),
  ref: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dueDate: isoDate,
  closingDate: isoDate.nullable(),
  total: money,
  prevTotal: money.nullable(),
  financed: money.nullable(),
  limitTotal: money.nullable(),
  limitAvailable: money.nullable(),
  nextInstallments: money.nullable(),
  otherInstallments: money.nullable(),
  entries: z.array(Entry).max(L.entriesPerStatement),
});

const REF = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const AccountEntry = z.object({
  date: isoDate,
  kind: text(L.segment),
  description: text(L.description),
  merchant: text(L.merchant).nullable(),
  category: text(L.category).nullable(),
  nature: z.enum(['income', 'expense', 'transfer']),
  amount: money,
});
const AccountMonthInput = z
  .object({ ref: REF, entries: z.array(AccountEntry).max(L.entriesPerStatement) })
  .refine((m) => m.entries.every((e) => e.date.slice(0, 7) === m.ref), { message: 'date outside the month' });
/** An account row binds 8 parameters: 12 rows per insert stay under D1's 100. */
const ACCOUNT_ROWS_PER_INSERT = 12;
const LimitInput = z.object({ limitTotal: z.number().finite().positive().max(100_000_000).nullable() });

const Balance = z.object({ kind: z.enum(['balance', 'yield']), account: text(L.account).min(1), date: isoDate, startDate: isoDate.nullable(), amount: money });
const Balances = z.object({ balances: z.array(Balance).min(1).max(L.balancesPerRequest) });

/** D1 allows 100 bound parameters per statement; an entry row binds 12 (11 values + the ref in the id lookup). */
const ROWS_PER_INSERT = 8;

async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T> | null> {
  try {
    const r = schema.safeParse(await req.json());
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export const financeRoutes = new Hono<{ Bindings: Env }>()
  .get('/finance', async (c) => {
    const db = getDb(c.env.DB);
    const [statements, entries, balances, account, [config]] = await Promise.all([
      db.select().from(financeStatements).orderBy(asc(financeStatements.ref)),
      db.select().from(financeEntries).orderBy(asc(financeEntries.id)),
      db.select().from(financeBalances).orderBy(asc(financeBalances.date), asc(financeBalances.kind)),
      db.select().from(financeAccountEntries).orderBy(asc(financeAccountEntries.ref), asc(financeAccountEntries.id)),
      db.select({ limitTotal: settings.financeLimitTotal }).from(settings).where(eq(settings.id, 1)),
    ]);
    const accountMonths: AccountMonth[] = [];
    for (const { id: _id, ref, ...e } of account) {
      if (accountMonths.at(-1)?.ref !== ref) accountMonths.push({ ref, entries: [] });
      accountMonths.at(-1)!.entries.push(e);
    }
    const byStatement = new Map<number, FinanceDTO['statements'][number]['entries']>();
    for (const { id: _id, statementId, ...e } of entries) {
      const list = byStatement.get(statementId) ?? [];
      list.push(e);
      byStatement.set(statementId, list);
    }
    const dto: FinanceDTO = {
      statements: statements.map((s) => ({ ...s, entries: byStatement.get(s.id) ?? [] })),
      balances: balances.map(({ id: _id, ...b }) => b),
      accountMonths,
      limitTotal: config?.limitTotal ?? null,
    };
    return c.json(dto);
  })
  .post('/finance/statements', async (c) => {
    const data = await body(c.req.raw, Statement);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const db = getDb(c.env.DB);
    const { entries, ...head } = data;
    const [existing] = await db.select({ id: financeStatements.id }).from(financeStatements).where(eq(financeStatements.ref, head.ref));
    const values = { ...head, importedAt: new Date().toISOString() };
    // Header, old entries and new entries change in ONE batch (a D1 batch is a transaction): never half a statement.
    // The new header's id is not known before the batch, so entries look it up by ref.
    const statementId = sql<number>`(select id from finance_statements where ref = ${head.ref})`;
    const statements: unknown[] = [
      db.insert(financeStatements).values(values).onConflictDoUpdate({ target: financeStatements.ref, set: values }),
      db.delete(financeEntries).where(eq(financeEntries.statementId, statementId)),
    ];
    for (let i = 0; i < entries.length; i += ROWS_PER_INSERT) {
      statements.push(db.insert(financeEntries).values(entries.slice(i, i + ROWS_PER_INSERT).map((e) => ({ ...e, statementId }))));
    }
    await db.batch(statements as [never, ...never[]]);
    return c.json({ ref: head.ref, entries: entries.length, replaced: Boolean(existing) });
  })
  .delete('/finance/statements/:ref', async (c) => {
    const db = getDb(c.env.DB);
    const ref = c.req.param('ref');
    const [row] = await db.select({ id: financeStatements.id }).from(financeStatements).where(eq(financeStatements.ref, ref));
    if (!row) return c.json({ error: 'not_found' }, 404);
    await db.batch([db.delete(financeEntries).where(eq(financeEntries.statementId, row.id)), db.delete(financeStatements).where(eq(financeStatements.id, row.id))]);
    return c.json({ ok: true });
  })
  .post('/finance/account', async (c) => {
    const data = await body(c.req.raw, AccountMonthInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const db = getDb(c.env.DB);
    const [existing] = await db.select({ id: financeAccountEntries.id }).from(financeAccountEntries).where(eq(financeAccountEntries.ref, data.ref)).limit(1);
    // The whole month is replaced in one batch (a transaction): never half a month.
    const statements: unknown[] = [db.delete(financeAccountEntries).where(eq(financeAccountEntries.ref, data.ref))];
    for (let i = 0; i < data.entries.length; i += ACCOUNT_ROWS_PER_INSERT) {
      statements.push(db.insert(financeAccountEntries).values(data.entries.slice(i, i + ACCOUNT_ROWS_PER_INSERT).map((e) => ({ ...e, ref: data.ref }))));
    }
    await db.batch(statements as [never, ...never[]]);
    return c.json({ ref: data.ref, entries: data.entries.length, replaced: Boolean(existing) });
  })
  .delete('/finance/account/:ref', async (c) => {
    const db = getDb(c.env.DB);
    const ref = c.req.param('ref');
    const [row] = await db.select({ id: financeAccountEntries.id }).from(financeAccountEntries).where(eq(financeAccountEntries.ref, ref)).limit(1);
    if (!row) return c.json({ error: 'not_found' }, 404);
    await db.delete(financeAccountEntries).where(eq(financeAccountEntries.ref, ref));
    return c.json({ ok: true });
  })
  .put('/finance/limit', async (c) => {
    const data = await body(c.req.raw, LimitInput);
    if (!data) return c.json({ error: 'invalid' }, 400);
    await getDb(c.env.DB).update(settings).set({ financeLimitTotal: data.limitTotal }).where(eq(settings.id, 1));
    return c.json(data);
  })
  .post('/finance/balances', async (c) => {
    const data = await body(c.req.raw, Balances);
    if (!data) return c.json({ error: 'invalid' }, 400);
    const db = getDb(c.env.DB);
    await db.batch(
      data.balances.map((b) =>
        db
          .insert(financeBalances)
          .values(b)
          .onConflictDoUpdate({ target: [financeBalances.kind, financeBalances.account, financeBalances.date], set: { amount: b.amount, startDate: b.startDate } }),
      ) as [never, ...never[]],
    );
    return c.json({ saved: data.balances.length });
  });
