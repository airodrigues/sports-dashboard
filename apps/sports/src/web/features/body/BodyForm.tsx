import { Button, Field } from '@hub/ui';
import { type FormEvent, useState } from 'react';
import type { BodyInput } from '../../api';
import { parseDecimal } from '../../lib/ui-format';

/** Field order follows the Relaxmedic Bodyscan Pro box / Fitdays screen. */
export const BODY_FIELDS = [
  { key: 'weightKg', label: 'Peso', suffix: 'kg' },
  { key: 'fatPct', label: 'Gordura corporal', suffix: '%' },
  { key: 'visceralFat', label: 'Gordura visceral', suffix: '' },
  { key: 'bmi', label: 'IMC', suffix: '' },
  { key: 'muscleKg', label: 'Massa muscular', suffix: 'kg' },
  { key: 'boneKg', label: 'Massa óssea', suffix: 'kg' },
  { key: 'bmrKcal', label: 'Taxa metabólica basal', suffix: 'kcal' },
  { key: 'bodyAge', label: 'Idade corporal', suffix: 'anos' },
  { key: 'waterPct', label: 'Água corporal', suffix: '%' },
  { key: 'skeletalMusclePct', label: 'Músculo esquelético', suffix: '%' },
  { key: 'proteinPct', label: 'Taxa de proteína', suffix: '%' },
] as const;

type NumKey = (typeof BODY_FIELDS)[number]['key'];

interface BodyFormProps {
  now: string;
  initial?: Partial<BodyInput>;
  submitting?: boolean;
  onSubmit: (data: BodyInput) => void;
}

export function BodyForm({ now, initial, submitting, onSubmit }: BodyFormProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(BODY_FIELDS.map((f) => [f.key, initial?.[f.key] == null ? '' : String(initial[f.key]).replace('.', ',')])),
  );
  const [measuredAt, setMeasuredAt] = useState(initial?.measuredAt?.slice(0, 16) ?? now);
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const weightKg = parseDecimal(values.weightKg ?? '');
    if (weightKg === null) {
      setError('Informe o peso.');
      return;
    }
    const nums = Object.fromEntries(BODY_FIELDS.map((f) => [f.key, parseDecimal(values[f.key] ?? '')])) as Record<NumKey, number | null>;
    onSubmit({ ...nums, weightKg, measuredAt, note: note.trim() || null });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {BODY_FIELDS.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            suffix={f.suffix}
            inputMode="decimal"
            autoComplete="off"
            value={values[f.key]}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            aria-invalid={f.key === 'weightKg' && error ? true : undefined}
          />
        ))}
        <Field label="Data e hora" type="datetime-local" value={measuredAt} onChange={(e) => setMeasuredAt(e.target.value)} className="col-span-2 sm:col-span-1" />
      </div>
      <Field label="Observação" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />
      {error && (
        <p role="alert" className="text-sm text-bad-ink">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={submitting} className="self-start">
        Salvar medição
      </Button>
    </form>
  );
}
