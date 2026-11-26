import { useQueryClient } from '@tanstack/react-query';
import { FileUp, LoaderCircle } from 'lucide-react';
import { useId, useState, type DragEvent } from 'react';
import { FINANCE_LIMITS, FinanceFormatError, parseFinanceCsv, type StatementCheck } from '../../../shared/finance/csv';
import type { FinanceImport as FinanceImportData } from '../../../shared/finance/types';
import { ApiError, request } from '../../api';
import { formatBRL, shortMonth } from '../../lib/ui-format';

function readBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer().then((b) => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error);
    fr.readAsArrayBuffer(file);
  });
}

/** UTF-8 when valid; otherwise Windows-1252, what Excel on Windows writes for "CSV (separado por vírgulas)". */
async function readText(file: File): Promise<string> {
  const bytes = await readBytes(file);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

type Parsed = { name: string; data: FinanceImportData; errors: string[]; checks: StatementCheck[] };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Drop zone for the monthly "financeiro v1" CSV: preview per statement, then one request per statement. */
/** "1 fatura e 2 saldos" with the participle agreeing with the first item. */
function summary(parts: { n: number; one: string; many: string; feminine: boolean }[]): { verb: string; text: string } {
  const shown = parts.filter((x) => x.n > 0);
  const first = shown[0] ?? { n: 0, feminine: true };
  const verb = `Importad${first.feminine ? 'a' : 'o'}${first.n === 1 ? '' : 's'}`;
  const items = shown.map((x) => plural(x.n, x.one, x.many));
  const text = items.length > 1 ? `${items.slice(0, -1).join(', ')} e ${items.at(-1)}` : (items[0] ?? '');
  return { verb, text };
}

export function FinanceImport({ existingRefs, existingAccountRefs = [], onDone }: { existingRefs: string[]; existingAccountRefs?: string[]; onDone?: () => void }) {
  const inputId = useId();
  const qc = useQueryClient();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function take(file: File | undefined) {
    if (!file) return;
    setError(null);
    setDone(null);
    setParsed(null);
    try {
      const { data, errors, checks } = parseFinanceCsv(await readText(file));
      setParsed({ name: file.name, data, errors, checks });
    } catch (e) {
      setError(e instanceof FinanceFormatError ? e.message : 'Não foi possível ler o arquivo.');
    }
  }

  async function save(p: Parsed) {
    setError(null);
    const { statements, balances, accountMonths } = p.data;
    let saved = 0;
    let savedMonths = 0;
    let current = '';
    try {
      for (const s of statements) {
        current = `a fatura ${shortMonth(s.ref)}`;
        setProgress(`Importando ${shortMonth(s.ref)} (${saved + 1} de ${statements.length})…`);
        await request('/api/finance/statements', { method: 'POST', body: JSON.stringify(s) });
        saved++;
      }
      for (const m of accountMonths) {
        current = `a conta de ${shortMonth(m.ref)}`;
        setProgress(`Importando a conta de ${shortMonth(m.ref)} (${savedMonths + 1} de ${accountMonths.length})…`);
        await request('/api/finance/account', { method: 'POST', body: JSON.stringify(m) });
        savedMonths++;
      }
      current = 'os saldos de investimento';
      const per = FINANCE_LIMITS.balancesPerRequest;
      for (let i = 0; i < balances.length; i += per) {
        setProgress('Importando saldos…');
        await request('/api/finance/balances', { method: 'POST', body: JSON.stringify({ balances: balances.slice(i, i + per) }) });
      }
      const { verb, text } = summary([
        { n: saved, one: 'fatura', many: 'faturas', feminine: true },
        { n: savedMonths, one: 'mês da conta', many: 'meses da conta', feminine: false },
        { n: balances.length, one: 'saldo', many: 'saldos', feminine: false },
      ]);
      setDone(`${verb} ${text}.`);
      setParsed(null);
      onDone?.();
    } catch (e) {
      const done = summary([
        { n: saved, one: 'fatura', many: 'faturas', feminine: true },
        { n: savedMonths, one: 'mês da conta', many: 'meses da conta', feminine: false },
      ]);
      const head = saved + savedMonths > 0 ? `Parou depois de ${done.text} ${done.verb.toLowerCase()}. ` : '';
      setError(
        e instanceof ApiError && e.status === 400
          ? `${head}O servidor recusou ${current}: confira essa parte do CSV e importe de novo.`
          : saved + savedMonths > 0
            ? `${head}Verifique a conexão e importe de novo: o que já entrou é substituído, não duplicado.`
            : 'Não foi possível importar agora. Verifique a conexão e tente de novo.',
      );
    } finally {
      setProgress(null);
      await qc.invalidateQueries({ queryKey: ['finance'] });
    }
  }

  const n = parsed?.data.statements.length ?? 0;
  const nm = parsed?.data.accountMonths.length ?? 0;
  const canImport = parsed !== null && parsed.errors.length === 0 && (n > 0 || nm > 0 || parsed.data.balances.length > 0) && progress === null;
  const label = summary([
    { n, one: 'fatura', many: 'faturas', feminine: true },
    { n: nm, one: 'mês da conta', many: 'meses da conta', feminine: false },
  ]).text;

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={`flex flex-wrap items-center gap-4 rounded-2xl border-[1.5px] border-dashed p-4 transition-colors ${over ? 'border-accent bg-accent/10' : 'border-accent/45 bg-accent/5'}`}
      >
        <FileUp size={28} className="text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Importar CSV do mês</p>
          <p className="text-sm text-ink-2">Arraste o CSV gerado a partir dos prints da fatura e do extrato. Uma fatura ou um mês já importado é substituído, nunca duplicado.</p>
        </div>
        <label htmlFor={inputId} className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">
          Escolher arquivo CSV
        </label>
        <input
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-bad-ink">
          {error}
        </p>
      )}

      {parsed && (
        <div className="flex flex-col gap-3 rounded-[14px] bg-raised p-3.5 text-sm">
          <p className="font-semibold text-ink">{parsed.name}</p>
          {n > 0 && (
            <ul className="flex flex-col gap-1 text-ink-2">
              {parsed.data.statements.map((s) => {
                const check = parsed.checks.find((c) => c.ref === s.ref)!;
                const count = s.entries.filter((e) => e.kind !== 'payment').length;
                return (
                  <li key={s.ref} className="flex flex-wrap gap-x-1.5">
                    <span className="font-semibold text-ink">{shortMonth(s.ref)}</span>
                    <span>
                      · {formatBRL(s.total)} · {plural(count, 'lançamento', 'lançamentos')} ·{' '}
                      {check.ok ? <span className="text-good-ink">confere com o total</span> : <span className="text-warn-ink">não confere: soma {formatBRL(check.computed)}</span>}
                      {existingRefs.includes(s.ref) && ' · substitui a importada'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {nm > 0 && (
            <ul className="flex flex-col gap-1 text-ink-2">
              {parsed.data.accountMonths.map((m) => {
                const inflow = m.entries.filter((e) => e.amount > 0).reduce((t, e) => t + e.amount, 0);
                const outflow = -m.entries.filter((e) => e.amount < 0).reduce((t, e) => t + e.amount, 0);
                return (
                  <li key={m.ref} className="flex flex-wrap gap-x-1.5">
                    <span className="font-semibold text-ink">{`conta ${shortMonth(m.ref)}`}</span>
                    <span>
                      · {plural(m.entries.length, 'movimento', 'movimentos')} · entradas {formatBRL(inflow)} · saídas {formatBRL(outflow)}
                      {existingAccountRefs.includes(m.ref) && ' · substitui o importado'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {parsed.data.balances.length > 0 && <p className="text-ink-2">{plural(parsed.data.balances.length, 'saldo de investimento', 'saldos de investimento')}</p>}
          {parsed.errors.length > 0 && (
            <ul className="flex flex-col gap-1 text-warn-ink" aria-label="Erros no arquivo">
              {parsed.errors.slice(0, 12).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {parsed.errors.length > 12 && <li>{`e mais ${parsed.errors.length - 12}.`}</li>}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canImport}
              onClick={() => void save(parsed)}
              className="inline-flex min-h-10 items-center gap-2 rounded-[12px] bg-ink px-4 font-semibold text-bg disabled:opacity-50"
            >
              {progress !== null && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
              {label ? `Importar ${label}` : 'Importar saldos'}
            </button>
            {progress && <span className="text-ink-2" role="status">{progress}</span>}
          </div>
        </div>
      )}

      {done && (
        <p role="status" className="text-sm text-good-ink">
          {done}
        </p>
      )}
    </div>
  );
}
