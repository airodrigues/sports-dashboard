import { Button, Field } from '@hub/ui';
import { type FormEvent, useState } from 'react';
import { RACE } from '../../../shared/metrics-config';
import type { RaceInput } from '../../api';
import { formatDuration, formatPace, paceFromTarget, parseDecimal, parseDurationInput, parsePaceInput, targetFromPace } from '../../lib/ui-format';

interface RaceFormProps {
  initial?: Partial<RaceInput>;
  /** Show the result field (editing a race that already happened). */
  withResult?: boolean;
  submitting?: boolean;
  onSubmit: (data: RaceInput) => void;
}

/** Target time and target pace stay in sync: typing either fills the other. */
export function RaceForm({ initial, withResult, submitting, onSubmit }: RaceFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [date, setDate] = useState(initial?.date ?? '');
  const [km, setKm] = useState(String((initial?.distanceM ?? RACE.halfMarathonM) / 1000).replace('.', ','));
  const [target, setTarget] = useState(initial?.targetS ? formatDuration(initial.targetS) : '');
  const [pace, setPace] = useState(initial?.targetS ? formatPace(paceFromTarget(initial.targetS, initial.distanceM ?? RACE.halfMarathonM)) : '');
  const [result, setResult] = useState(initial?.resultS ? formatDuration(initial.resultS) : '');
  const [error, setError] = useState<string | null>(null);

  const distanceM = (parseDecimal(km) ?? 0) * 1000;

  function onTarget(v: string) {
    setTarget(v);
    const s = parseDurationInput(v);
    if (s !== null && distanceM > 0) setPace(formatPace(paceFromTarget(s, distanceM)));
  }

  function onPace(v: string) {
    setPace(v);
    const p = parsePaceInput(v);
    if (p !== null && distanceM > 0) setTarget(formatDuration(targetFromPace(p, distanceM)));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const targetS = parseDurationInput(target);
    if (!name.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || distanceM <= 0 || targetS === null) {
      setError('Preencha nome, data, distância e tempo-alvo (h:mm:ss).');
      return;
    }
    const resultS = withResult && result.trim() ? parseDurationInput(result) : null;
    if (withResult && result.trim() && resultS === null) {
      setError('Resultado no formato h:mm:ss.');
      return;
    }
    onSubmit({ name: name.trim(), date, distanceM, targetS, ...(withResult ? { resultS } : {}) });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da prova" value={name} onChange={(e) => setName(e.target.value)} placeholder="Meia Maratona de São Paulo" />
        <Field label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Field label="Distância" suffix="km" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Tempo-alvo" placeholder="1:50:00" inputMode="numeric" value={target} onChange={(e) => onTarget(e.target.value)} />
          <Field label="Pace-alvo" placeholder="5:13" suffix="/km" inputMode="numeric" value={pace} onChange={(e) => onPace(e.target.value)} />
        </div>
        {withResult && <Field label="Resultado" placeholder="1:49:10" inputMode="numeric" value={result} onChange={(e) => setResult(e.target.value)} hint="Preenchido sozinho quando a corrida da prova sincroniza; você pode corrigir." />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad-ink">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={submitting} className="self-start">
        Salvar prova
      </Button>
    </form>
  );
}
