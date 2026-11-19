import { Tile } from '@hub/ui';
import type { BodyDTO, BodySegment, SegmentPart } from '../../../shared/api-types';
import { segmentBalance } from '../../../shared/metrics/body-analysis';
import { formatNumber } from '../../lib/ui-format';
import { shortDay } from './shared';

const ABOVE = 'var(--color-z3)';
const STANDARD = 'var(--color-z2)';
const BELOW = 'var(--color-warn)';
const BY_LABEL: Record<string, string> = { alto: ABOVE, high: ABOVE, padrão: STANDARD, normal: STANDARD, standard: STANDARD, baixo: BELOW, low: BELOW };

/** Colour by the scale's own label (Alto / Padrão / Baixo); % of its standard only when there is no label. */
const tone = (s?: BodySegment) => {
  const byLabel = s?.label ? BY_LABEL[s.label.trim().toLowerCase()] : undefined;
  if (byLabel) return byLabel;
  const pct = s?.pct;
  return pct === null || pct === undefined ? 'var(--color-raised)' : pct >= 115 ? ABOVE : pct >= 90 ? STANDARD : BELOW;
};
const kg = (s?: BodySegment) => (s?.kg === null || s?.kg === undefined ? '—' : `${formatNumber(s.kg, 1)} kg`);

function Figure({ m }: { m: Partial<Record<SegmentPart, BodySegment>> }) {
  return (
    <svg viewBox="0 0 160 260" width="140" height="228" role="img" aria-label="Massa muscular por segmento" className="shrink-0">
      <circle cx="80" cy="24" r="16" fill="var(--color-raised)" />
      <rect data-part="trunk" x="52" y="46" width="56" height="88" rx="16" fill={tone(m.trunk)} opacity="0.85" />
      <rect data-part="rightArm" x="22" y="50" width="24" height="84" rx="12" fill={tone(m.rightArm)} opacity="0.85" />
      <rect data-part="leftArm" x="114" y="50" width="24" height="84" rx="12" fill={tone(m.leftArm)} opacity="0.85" />
      <rect data-part="rightLeg" x="54" y="140" width="24" height="110" rx="12" fill={tone(m.rightLeg)} opacity="0.85" />
      <rect data-part="leftLeg" x="82" y="140" width="24" height="110" rx="12" fill={tone(m.leftLeg)} opacity="0.85" />
      <text x="34" y="150" textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">D</text>
      <text x="126" y="150" textAnchor="middle" fontSize="11" fill="var(--color-ink-3)">E</text>
    </svg>
  );
}

function Pair({ label, right, left, balance }: { label: string; right?: BodySegment; left?: BodySegment; balance: number }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="numeral">{`${kg(right)} · ${kg(left)}`}</span>
      </div>
      <div className="text-xs text-ink-3">{`equilíbrio D/E ${balance}%`}</div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-raised" aria-hidden>
        <div className="anim-grow-x h-full rounded-full" style={{ width: `${balance}%`, background: balance >= 95 ? 'var(--color-z3)' : 'var(--color-warn)' }} />
      </div>
    </div>
  );
}

/** Latest measurement's segments: where the muscle is, right/left balance, and fat per segment. */
export function Segments({ rows }: { rows: BodyDTO[] }) {
  const last = rows.at(-1);
  const m = last?.extras?.muscleSegments;
  const bal = segmentBalance(last?.extras ?? null);
  if (!last || !m || !bal) return null;
  const f = last.extras?.fatSegments ?? {};
  return (
    <Tile className="sm:col-span-2 lg:col-span-6" title="Segmentos" aside={`medição de ${shortDay(last.measuredAt)}`}>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <Figure m={m} />
        <div className="flex w-full flex-col gap-3">
          <Pair label="Braços (músculo)" right={m.rightArm} left={m.leftArm} balance={bal.arms} />
          <Pair label="Pernas (músculo)" right={m.rightLeg} left={m.leftLeg} balance={bal.legs} />
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-ink-2">Tronco (músculo)</span>
            <span className="numeral">{kg(m.trunk)}</span>
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Legenda">
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-z3" aria-hidden />acima do padrão</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-z2" aria-hidden />padrão</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-warn" aria-hidden />abaixo</li>
          </ul>
        </div>
      </div>
      {(f.trunk || f.rightArm || f.rightLeg) && (
        <p className="rounded-[14px] bg-raised px-4 py-3 text-sm text-ink-2">
          Gordura por segmento: braços {kg(f.rightArm)} e {kg(f.leftArm)} · tronco {kg(f.trunk)} · pernas {kg(f.rightLeg)} e {kg(f.leftLeg)}.
        </p>
      )}
    </Tile>
  );
}
