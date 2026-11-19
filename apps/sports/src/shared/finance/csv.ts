import { parseCsv } from '../fitdays/csv';
import type { AccountEntry, AccountMonth, AccountNature, FinanceBalance, FinanceEntry, FinanceImport, FinanceStatement } from './types';

export class FinanceFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FinanceFormatError';
  }
}

export type StatementCheck = { ref: string; expected: number; computed: number; ok: boolean };

const COLUMNS = ['tipo', 'fatura', 'data', 'descricao', 'estabelecimento', 'segmento', 'categoria', 'parcela', 'valor', 'valor_usd', 'inicio', 'natureza'] as const;
const NATURE: Record<string, AccountNature> = { receita: 'income', gasto: 'expense', movimentacao: 'transfer', 'movimentação': 'transfer' };
type Col = (typeof COLUMNS)[number];

const SUMMARY: Record<string, keyof FinanceStatement> = {
  fatura_anterior: 'prevTotal',
  saldo_financiado: 'financed',
  limite_total: 'limitTotal',
  limite_disponivel: 'limitAvailable',
  parcelas_proxima_fatura: 'nextInstallments',
  parcelas_demais_faturas: 'otherInstallments',
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Limits shared with the API (src/worker/routes/finance.ts): the import must never fail halfway on a 400. */
export const FINANCE_LIMITS = { entriesPerStatement: 250, balancesPerRequest: 40, description: 200, merchant: 120, segment: 60, category: 60, card: 80, account: 120 } as const;
const REF = /^\d{4}-(0[1-9]|1[0-2])$/;

function isoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
}

/**
 * Reads the "financeiro v1" CSV (see docs/superpowers/specs/2026-11-18-financeiro-design.md).
 * Throws FinanceFormatError when the columns are missing; bad lines go to `errors` with their line number.
 * `checks` compares each statement's entries (+ financed balance) with its total.
 */
export function parseFinanceCsv(text: string): { data: FinanceImport; errors: string[]; checks: StatementCheck[] } {
  if (text.includes('\uFFFD')) {
    throw new FinanceFormatError('O arquivo parece ter sido salvo com outra codificação (acentos trocados por "�"). Salve como "CSV UTF-8" ou peça o CSV de novo.');
  }
  const grid = parseCsv(text);
  const header = (grid[0] ?? []).map((h) => h.trim().toLowerCase());
  if (!(['tipo', 'fatura', 'data', 'valor'] as const).every((c) => header.includes(c))) {
    throw new FinanceFormatError('Este arquivo não parece ser o CSV do Financeiro (faltam as colunas tipo, fatura, data e valor).');
  }
  const idx = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<Col, number>;
  const errors: string[] = [];
  const statements = new Map<string, FinanceStatement>();
  const pending: { line: number; ref: string; entry: FinanceEntry }[] = [];
  const pendingSummary: { line: number; ref: string; key: string; date: string; value: number | null }[] = [];
  const balances: FinanceBalance[] = [];
  const accountMonths = new Map<string, AccountEntry[]>();

  grid.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.every((c) => c.trim() === '')) return;
    const get = (c: Col) => (idx[c] >= 0 ? (cells[idx[c]] ?? '').trim() : '');
    const fail = (msg: string) => void errors.push(`Linha ${line}: ${msg}`);
    const num = (c: Col, required: boolean): number | null | undefined => {
      const raw = get(c);
      if (raw === '') return required ? (fail(`falta o ${c}.`), undefined) : null;
      if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) return fail(`${c} ambíguo "${raw}" (use ${raw.replace(/\./g, '')}.00).`), undefined;
      const n = Number(raw.includes(',') && !raw.includes('.') ? raw.replace(',', '.') : raw);
      return Number.isFinite(n) ? n : (fail(`${c} inválido "${raw}".`), undefined);
    };
    const date = (c: Col, required: boolean): string | null | undefined => {
      const raw = get(c);
      if (raw === '') return required ? (fail(`falta a ${c}.`), undefined) : null;
      return isoDate(raw) ? raw : (fail(`data inválida "${raw}".`), undefined);
    };
    const long = (c: Col, max: number) => get(c).length > max && (fail(`${c} com mais de ${max} caracteres.`), true);
    const tipo = get('tipo').toLowerCase();
    const ref = get('fatura');

    if (tipo === 'fatura') {
      const dueDate = date('data', true);
      const total = num('valor', true);
      if (!REF.test(ref)) return fail(`fatura inválida "${ref}" (use AAAA-MM).`);
      if (long('descricao', FINANCE_LIMITS.card)) return;
      if (dueDate === undefined || total === undefined || total === null || dueDate === null) return;
      statements.set(ref, {
        card: get('descricao') || 'Cartão',
        ref,
        dueDate,
        closingDate: null,
        total,
        prevTotal: null,
        financed: null,
        limitTotal: null,
        limitAvailable: null,
        nextInstallments: null,
        otherInstallments: null,
        entries: [],
      });
      return;
    }
    if (tipo === 'resumo') {
      const key = get('descricao');
      if (key === 'fechamento') {
        const d = date('data', true);
        if (d) pendingSummary.push({ line, ref, key, date: d, value: null });
        return;
      }
      if (!SUMMARY[key]) return fail(`resumo desconhecido "${key}".`);
      const v = num('valor', true);
      if (v !== undefined) pendingSummary.push({ line, ref, key, date: '', value: v });
      return;
    }
    if (tipo === 'lancamento' || tipo === 'iof' || tipo === 'pagamento') {
      const d = date('data', true);
      const amount = num('valor', true);
      const usd = num('valor_usd', false);
      const parc = get('parcela');
      const pm = /^(\d{1,3})\/(\d{1,3})$/.exec(parc);
      if (parc && (!pm || Number(pm[1]) < 1 || Number(pm[1]) > Number(pm[2]))) return fail(`parcela inválida "${parc}" (use n/m).`);
      if (long('descricao', FINANCE_LIMITS.description) || long('estabelecimento', FINANCE_LIMITS.merchant) || long('segmento', FINANCE_LIMITS.segment) || long('categoria', FINANCE_LIMITS.category)) return;
      if (!d || amount === undefined || amount === null || usd === undefined) return;
      pending.push({
        line,
        ref,
        entry: {
          kind: tipo === 'lancamento' ? 'purchase' : tipo === 'iof' ? 'iof' : 'payment',
          date: d,
          description: get('descricao'),
          merchant: get('estabelecimento') || null,
          segment: get('segmento') || null,
          category: get('categoria') || (tipo === 'iof' ? 'Taxas' : null),
          installmentN: pm ? Number(pm[1]) : null,
          installmentTotal: pm ? Number(pm[2]) : null,
          amount,
          amountUsd: usd,
        },
      });
      return;
    }
    if (tipo === 'conta') {
      const d = date('data', true);
      const amount = num('valor', true);
      const rawNature = get('natureza').toLowerCase();
      if (!REF.test(ref)) return fail(`mês inválido "${ref}" na coluna fatura (use AAAA-MM).`);
      if (!rawNature) return fail('falta a natureza (receita, gasto ou movimentacao).');
      const nature = NATURE[rawNature];
      if (!nature) return fail(`natureza inválida "${get('natureza')}" (receita, gasto ou movimentacao).`);
      if (long('descricao', FINANCE_LIMITS.description) || long('estabelecimento', FINANCE_LIMITS.merchant) || long('segmento', FINANCE_LIMITS.segment) || long('categoria', FINANCE_LIMITS.category)) return;
      if (!d || amount === undefined || amount === null) return;
      if (d.slice(0, 7) !== ref) return fail(`a data ${d} não é do mês ${ref}.`);
      const list = accountMonths.get(ref) ?? [];
      list.push({ date: d, kind: get('segmento'), description: get('descricao'), merchant: get('estabelecimento') || null, category: get('categoria') || null, nature, amount });
      accountMonths.set(ref, list);
      return;
    }
    if (tipo === 'investimento' || tipo === 'rendimento') {
      const d = date('data', true);
      const start = date('inicio', false);
      const amount = num('valor', true);
      const account = get('descricao');
      if (!account) return fail('falta a descricao (nome da conta).');
      if (long('descricao', FINANCE_LIMITS.account)) return;
      if (!d || start === undefined || amount === undefined || amount === null) return;
      balances.push({ kind: tipo === 'investimento' ? 'balance' : 'yield', account, date: d, startDate: start, amount });
      return;
    }
    fail(`tipo desconhecido "${get('tipo')}".`);
  });

  const missing = (line: number, ref: string) => errors.push(`Linha ${line}: a fatura ${ref} não tem a linha "fatura".`);
  for (const p of pendingSummary) {
    const s = statements.get(p.ref);
    if (!s) missing(p.line, p.ref);
    else if (p.key === 'fechamento') s.closingDate = p.date;
    else (s as Record<string, unknown>)[SUMMARY[p.key]!] = p.value;
  }
  for (const p of pending) {
    const s = statements.get(p.ref);
    if (!s) missing(p.line, p.ref);
    else s.entries.push(p.entry);
  }
  errors.sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]));
  for (const st of statements.values()) {
    if (st.entries.length > FINANCE_LIMITS.entriesPerStatement) errors.push(`A fatura ${st.ref} tem ${st.entries.length} lançamentos; o limite por fatura é ${FINANCE_LIMITS.entriesPerStatement}.`);
  }
  for (const [ref, list] of accountMonths) {
    if (list.length > FINANCE_LIMITS.entriesPerStatement) errors.push(`O mês ${ref} da conta tem ${list.length} movimentos; o limite por mês é ${FINANCE_LIMITS.entriesPerStatement}.`);
  }
  const months: AccountMonth[] = [...accountMonths].sort((a, b) => a[0].localeCompare(b[0])).map(([ref, entries]) => ({ ref, entries }));

  const checks = [...statements.values()].map((s) => {
    const computed = round2(s.entries.filter((e) => e.kind !== 'payment').reduce((t, e) => t + e.amount, 0) + (s.financed ?? 0));
    return { ref: s.ref, expected: s.total, computed, ok: Math.abs(computed - s.total) < 0.005 };
  });
  return { data: { statements: [...statements.values()], balances, accountMonths: months }, errors, checks };
}
