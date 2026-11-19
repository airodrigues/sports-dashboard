import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { BodyDTO } from '../../../shared/api-types';
import { formatNumber } from '../../lib/ui-format';
import { shortDay } from './shared';

const COLS: { key: keyof BodyDTO; label: string; digits: number; unit: string }[] = [
  { key: 'weightKg', label: 'Peso', digits: 1, unit: 'kg' },
  { key: 'fatPct', label: 'Gordura', digits: 1, unit: '%' },
  { key: 'subcutaneousFatPct', label: 'Subcutânea', digits: 1, unit: '%' },
  { key: 'muscleKg', label: 'Músculo', digits: 1, unit: 'kg' },
  { key: 'bodyScore', label: 'Pontuação', digits: 0, unit: '' },
];
const PAGE = 20;

/** Measurement history (newest first): the latest 20, then "Ver todas". `rows` are ascending. */
export function BodyData({ rows, onEdit, onDelete }: { rows: BodyDTO[]; onEdit: (r: BodyDTO) => void; onDelete: (r: BodyDTO) => void }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="text-sm text-ink-2">Nenhuma medição ainda.</p>;
  const newest = [...rows].reverse();
  const shown = all ? newest : newest.slice(0, PAGE);
  return (
    <div className="flex flex-col gap-2">
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="text-xs text-ink-3">
            <tr>
              <th className="px-1 py-2 text-left font-normal">Data</th>
              {COLS.map((c) => (
                <th key={c.key} className="px-1 py-2 text-right font-normal">
                  {c.label}
                </th>
              ))}
              <th className="px-1 py-2 text-right font-normal">Origem</th>
              <th>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="numeral px-1 py-2">{`${shortDay(r.measuredAt)} ${r.measuredAt.slice(11, 16)}`}</td>
                {COLS.map((c) => {
                  const v = r[c.key] as number | null;
                  return (
                    <td key={c.key} className="numeral px-1 py-2 text-right">
                      {v === null ? '—' : `${formatNumber(v, c.digits)}${c.unit ? ` ${c.unit}` : ''}`}
                    </td>
                  );
                })}
                <td className="px-1 py-2 text-right text-xs text-ink-3">{r.source === 'fitdays' ? 'Fitdays' : 'manual'}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  <button aria-label="Editar medição" onClick={() => onEdit(r)} className="inline-grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised">
                    <Pencil size={15} />
                  </button>
                  <button aria-label="Excluir medição" onClick={() => onDelete(r)} className="inline-grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised">
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && rows.length > PAGE && (
        <button className="self-start text-sm text-ink-2 hover:text-ink" onClick={() => setAll(true)}>
          {`Ver todas (${rows.length})`}
        </button>
      )}
    </div>
  );
}
