import { FileUp, LoaderCircle } from 'lucide-react';
import { useId, useState, type DragEvent } from 'react';
import type { BodyDTO, ImportRow } from '../../../shared/api-types';
import { FitdaysFormatError, readFitdaysFile } from '../../../shared/fitdays';
import { planImport } from '../../../shared/fitdays/plan';
import { ApiError, useImportBody } from '../../api';

/** What the import will do, from the same rule the server applies (`planImport`). */
export function previewImport(rows: ImportRow[], existing: BodyDTO[]): { fresh: number; enrich: number; skip: number; from: string; to: string } {
  const plan = planImport(rows, existing);
  const n = (k: 'insert' | 'enrich' | 'skip') => plan.filter((a) => a.kind === k).length;
  const sorted = rows.map((r) => r.measuredAt).sort();
  return { fresh: n('insert'), enrich: n('enrich'), skip: n('skip'), from: sorted[0] ?? '', to: sorted.at(-1) ?? '' };
}

/** "1 medição" / "2 medições". */
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const short = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '—');

function readBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer().then((b) => new Uint8Array(b));
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(new Uint8Array(fr.result as ArrayBuffer));
    fr.onerror = () => reject(fr.error);
    fr.readAsArrayBuffer(file);
  });
}

type Parsed = { name: string; rows: ImportRow[]; invalid: number };

/** Drop zone + file picker for the Fitdays export; shows what will happen before writing anything. */
export function FitdaysImport({ existing }: { existing: BodyDTO[] }) {
  const inputId = useId();
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const mutation = useImportBody();

  async function take(file: File | undefined) {
    if (!file) return;
    setError(null);
    setDone(null);
    setParsed(null);
    try {
      const { rows, invalid } = readFitdaysFile(await readBytes(file));
      setParsed({ name: file.name, rows, invalid });
    } catch (e) {
      setError(e instanceof FitdaysFormatError ? e.message : 'Não foi possível ler o arquivo.');
    }
  }

  const p = parsed ? previewImport(parsed.rows, existing) : null;
  const count = p ? p.fresh + p.enrich : 0;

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
          <p className="font-semibold text-ink">Importar do Fitdays</p>
          <p className="text-sm text-ink-2">Arraste o arquivo exportado (tudo ou uma medição). Medições já registradas são puladas.</p>
        </div>
        <label htmlFor={inputId} className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">
          Escolher arquivo
        </label>
        <input
          id={inputId}
          type="file"
          accept=".csv,.xls,.txt,text/csv,application/vnd.ms-excel"
          className="sr-only"
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-[#fb7185]">
          {error}
        </p>
      )}

      {parsed && p && (
        <div className="flex flex-wrap items-center gap-3 rounded-[14px] bg-raised p-3.5 text-sm">
          <p className="min-w-0 flex-1 text-ink-2">
            <span className="font-semibold text-ink">{parsed.name}</span> · {n(parsed.rows.length, 'medição', 'medições')} no arquivo · {n(p.fresh, 'nova', 'novas')} · {n(p.enrich, 'completada', 'completadas')} · {n(p.skip, 'já registrada', 'já registradas')}
            {parsed.invalid > 0 && ` · ${parsed.invalid} inválidas`} · de {short(p.from)} a {short(p.to)}
          </p>
          <button
            type="button"
            disabled={count === 0 || mutation.isPending}
            onClick={() =>
              mutation.mutate(parsed.rows, {
                onSuccess: (r) => {
                  setError(null);
                  setDone(r.inserted + r.enriched === 1 ? 'Importada 1 medição.' : `Importadas ${r.inserted + r.enriched} medições.`);
                  setParsed(null);
                },
                onError: (e) =>
                  setError(
                    e instanceof ApiError && e.status === 400
                      ? 'O servidor recusou os dados deste arquivo. Exporte de novo no Fitdays e tente outra vez.'
                      : 'Não foi possível importar agora. Verifique a conexão e tente de novo.',
                  ),
              })
            }
            className="inline-flex min-h-10 items-center gap-2 rounded-[12px] bg-ink px-4 font-semibold text-bg disabled:opacity-50"
          >
            {mutation.isPending && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
            {`Importar ${n(count, 'medição', 'medições')}`}
          </button>
        </div>
      )}

      {done && (
        <p role="status" className="text-sm text-[#5fd393]">
          {done}
        </p>
      )}
    </div>
  );
}
