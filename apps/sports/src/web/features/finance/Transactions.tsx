import { Tile } from '@hub/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import type { FinanceStatement } from '../../../shared/finance/types';
import { request } from '../../api';
import { formatBRL, shortDayBR, shortMonth } from '../../lib/ui-format';
import { Dot } from './shared';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Every charge of the selected statement, with search and a category filter. */
export function Transactions({ statement, colorOf }: { statement: FinanceStatement; colorOf: (c: string) => string }) {
  const searchId = useId();
  const catId = useId();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const qc = useQueryClient();
  const remove = async () => {
    if (!confirm(`Excluir a fatura de ${shortMonth(statement.ref)} e os ${statement.entries.length} lançamentos dela? Para trazê-la de volta, importe o CSV de novo.`)) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await request(`/api/finance/statements/${statement.ref}`, { method: 'DELETE' });
      await qc.invalidateQueries({ queryKey: ['finance'] });
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };
  const charges = statement.entries.filter((e) => e.kind !== 'payment');
  const cats = [...new Set(charges.map((e) => e.category || 'Outros'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const shown = charges
    .filter((e) => (!cat || (e.category || 'Outros') === cat) && (!q || norm(`${e.merchant ?? ''} ${e.description}`).includes(norm(q))))
    .sort((a, b) => b.date.localeCompare(a.date));
  const payments = statement.entries.filter((e) => e.kind === 'payment');
  return (
    <Tile className="sm:col-span-2 lg:col-span-12" title="Lançamentos" aside={`${shown.length} de ${charges.length}`}>
      <div className="flex flex-wrap gap-3">
        <label htmlFor={searchId} className="sr-only">
          Buscar lançamento
        </label>
        <input id={searchId} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar estabelecimento" className="min-h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-raised px-3 text-sm text-ink placeholder:text-ink-3" />
        <label htmlFor={catId} className="sr-only">
          Categoria
        </label>
        <select id={catId} value={cat} onChange={(e) => setCat(e.target.value)} className="min-h-10 rounded-[var(--radius-control)] border border-line bg-raised px-3 text-sm text-ink">
          <option value="">Todas as categorias</option>
          {cats.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-xs text-ink-3">
            <tr>
              <th className="px-1 py-2 text-left font-normal">Data</th>
              <th className="px-1 py-2 text-left font-normal">Estabelecimento</th>
              <th className="px-1 py-2 text-left font-normal">Categoria</th>
              <th className="px-1 py-2 text-right font-normal">Parcela</th>
              <th className="px-1 py-2 text-right font-normal">Valor</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={`${e.date}-${e.description}-${i}`} className="border-t border-line">
                <td className="numeral px-1 py-2 text-ink-2">{shortDayBR(e.date)}</td>
                <td className="px-1 py-2">
                  <span className="text-ink">{e.merchant ?? e.description}</span>
                  {e.merchant && e.merchant !== e.description && <span className="block text-xs text-ink-3">{e.description}</span>}
                </td>
                <td className="px-1 py-2">
                  <span className="inline-flex items-center gap-1.5 text-ink-2">
                    <Dot color={colorOf(e.category || 'Outros')} category={e.category || 'Outros'} />
                    {e.category || 'Outros'}
                  </span>
                </td>
                <td className="numeral px-1 py-2 text-right text-ink-3">{e.installmentN !== null ? `${e.installmentN}/${e.installmentTotal}` : ''}</td>
                <td className={`numeral px-1 py-2 text-right ${e.amount < 0 ? 'text-good-ink' : ''}`}>
                  {formatBRL(e.amount)}
                  {e.amountUsd !== null && <span className="block text-xs text-ink-3">{`US$ ${e.amountUsd.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-3">
          {payments.length > 0 ? `Pagamentos da fatura anterior: ${payments.map((p) => `${formatBRL(p.amount)} em ${shortDayBR(p.date)}`).join(' e ')}.` : ''}
        </p>
        <button type="button" disabled={deleting} onClick={() => void remove()} className="text-xs text-ink-3 underline-offset-2 hover:text-bad-ink hover:underline disabled:opacity-50">
          {`Excluir a fatura de ${shortMonth(statement.ref)}`}
        </button>
      </div>
      {deleteError && (
        <p role="alert" className="text-sm text-warn-ink">
          Não foi possível excluir agora. Verifique a conexão e tente de novo.
        </p>
      )}
    </Tile>
  );
}
