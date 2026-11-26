import { Tile, type Tone } from '@hub/ui';
import { BatteryMedium, HeartPulse, Moon, Wind } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { OverviewDTO } from '../../../shared/api-types';
import { beatSeconds, CountUp, useFirstLoad } from '../../lib/motion';
import { formatHm, formatNumber, LOAD_LABEL } from '../../lib/ui-format';
import { Sparkline } from '../Sparkline';

type VitalsData = OverviewDTO['vitals'];

const hm = formatHm;
const int = (v: number | null) => (v === null ? '—' : String(Math.round(v)));

/** Position of the load ratio on a 0–1.6 gauge (≥ 1.6 pins to the end). */
export function loadMarker(ratio: number | null): number | null {
  if (ratio === null) return null;
  return Math.min(1, Math.max(0, ratio / 1.6));
}

export function Chip({ children, beat }: { children: ReactNode; beat?: number | null }) {
  return (
    <span
      className={`grid size-[34px] shrink-0 place-items-center rounded-[var(--radius-chip)] bg-[color-mix(in_srgb,var(--tone)_40%,transparent)] text-ink ${beat ? 'anim-beat' : ''}`}
      style={beat ? ({ '--beat': `${beat}s` } as CSSProperties) : undefined}
    >
      {children}
    </span>
  );
}

/** A colored tile for one metric: icon chip, title, the number, and a line that says what it means today. */
function Metric({ icon, title, aside, value, unit, tone, className, children }: { icon: ReactNode; title: string; aside?: ReactNode; value: ReactNode; unit?: string; tone: Tone; className: string; children?: ReactNode }) {
  return (
    <Tile
      tone={tone}
      className={className}
      title={
        <span className="inline-flex items-center gap-2.5">
          {icon}
          {title}
        </span>
      }
      aside={aside}
    >
      <div className="flex items-baseline gap-1.5">
        <span className="numeral num-tone">{value}</span>
        {unit && value !== '—' && <span className="text-sm text-ink-2">{unit}</span>}
      </div>
      {children}
    </Tile>
  );
}

/** Five metric tiles on the Painel: three across, then two (StepsCard takes the first third). */
const THIRD = 'sm:col-span-1 lg:col-span-4';
const HALF = 'sm:col-span-1 lg:col-span-6';

const STAGE_COLORS = { deep: 'var(--color-sleep-deep)', light: 'var(--color-sleep-light)', rem: 'var(--color-sleep-rem)', awake: 'var(--color-sleep-awake)' };

export function SleepCard({ sleep }: { sleep: VitalsData['sleep'] }) {
  const stages = [
    { key: 'deep', label: 'Profundo', s: sleep.deepS, color: STAGE_COLORS.deep },
    { key: 'light', label: 'Leve', s: sleep.lightS, color: STAGE_COLORS.light },
    { key: 'rem', label: 'REM', s: sleep.remS, color: STAGE_COLORS.rem },
    { key: 'awake', label: 'Acordado', s: sleep.awakeS, color: STAGE_COLORS.awake },
  ];
  return (
    <Metric tone="violet" className={THIRD} icon={<Chip><Moon size={15} aria-hidden /></Chip>} title="Sono" aside={sleep.score === null ? undefined : `score ${sleep.score}`} value={hm(sleep.totalS)}>
      {sleep.totalS !== null && (
        <>
          <div className="anim-grow-x flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Fases do sono">
            {stages.map((st) => (
              <div key={st.key} data-testid={`stage-${st.key}`} style={{ flexGrow: st.s ?? 0, background: st.color }} />
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-ink-2">
            {stages.map((st) => (
              <li key={st.key} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: st.color }} aria-hidden />
                {st.label}
                <span className="numeral ml-auto text-ink">{hm(st.s)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Metric>
  );
}

const HRV_STATUS: Record<string, string> = { BALANCED: 'equilibrado', UNBALANCED: 'desequilibrado', LOW: 'baixo', POOR: 'baixo' };

function bodyBatteryText(todayMax: number | null, avg: number | null): string {
  if (todayMax === null) return 'Sem leitura recente.';
  if (avg === null) return `Pico de hoje ${todayMax}.`;
  const diff = Math.round(todayMax - avg);
  if (diff === 0) return `Pico de hoje ${todayMax}, igual à média de 7 dias.`;
  return `Pico de hoje ${todayMax}, ${Math.abs(diff)} ${diff > 0 ? 'acima' : 'abaixo'} da média de 7 dias.`;
}

const LOAD_TEXT: Record<string, string> = { recovery: 'text-calm-ink', maintenance: 'text-ink', productive: 'text-good-ink', overload: 'text-bad-ink', insufficient: 'text-ink-2' };

export function Vitals({ vitals, load }: { vitals: VitalsData; load: OverviewDTO['training']['load'] }) {
  const animate = useFirstLoad('dashboard');
  const bb = vitals.bodyBattery;
  const marker = loadMarker(load.ratio);
  const count = (v: number | null) => (v === null ? '—' : <CountUp value={Math.round(v)} animate={animate} />);
  return (
    <>
      <Metric tone="amber" className={THIRD} icon={<Chip><BatteryMedium size={15} aria-hidden /></Chip>} title="Body Battery" value={count(bb.latest)}>
        {bb.latest !== null && (
          <div className="h-3 overflow-hidden rounded-full bg-track" aria-hidden>
            <div className="anim-grow-x h-full rounded-full bg-ink" style={{ width: `${Math.min(100, Math.max(0, bb.latest))}%` }} />
          </div>
        )}
        <p className="text-sm text-ink-2">{bodyBatteryText(bb.todayMax, bb.max7dAvg)}</p>
      </Metric>
      <SleepCard sleep={vitals.sleep} />
      <Metric
        tone="pink"
        className={HALF}
        icon={<Chip beat={beatSeconds(vitals.restingHr.value)}><HeartPulse size={15} aria-hidden /></Chip>}
        title="FC de repouso e HRV"
        value={count(vitals.restingHr.value)}
        unit="bpm"
      >
        <Sparkline points={vitals.restingHr.series14d.map((p) => p.value)} color="var(--color-ink)" area />
        <p className="text-sm text-ink-2">
          HRV <span className="numeral text-ink">{int(vitals.hrv.value)} ms</span>
          {vitals.hrv.weeklyAvg !== null && `, média de 7 dias ${vitals.hrv.weeklyAvg} ms`}
          {vitals.hrv.status && `, ${HRV_STATUS[vitals.hrv.status] ?? vitals.hrv.status.toLowerCase()}`}
        </p>
        <Sparkline points={vitals.hrv.series14d.map((p) => p.value)} color="var(--color-ink-2)" area />
      </Metric>
      <Metric tone="green" className={`${HALF} sm:col-span-2`} icon={<Chip><Wind size={15} aria-hidden /></Chip>} title="VO2 máx. e carga" value={count(vitals.vo2max.value)} unit="ml/kg/min">
        {marker !== null && (
          <div className="relative h-4" aria-hidden>
            <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full opacity-85" style={{ background: 'var(--gradient-zones)' }} />
            <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-bg bg-ink" style={{ left: `${marker * 100}%` }} />
          </div>
        )}
        <p className="text-sm text-ink-2">
          Carga: <span className={`font-semibold ${LOAD_TEXT[load.label] ?? 'text-ink'}`}>{LOAD_LABEL[load.label]}</span>
          {load.ratio !== null && <span className="numeral"> (razão {formatNumber(load.ratio, 2)})</span>}
        </p>
        <p className="text-xs text-ink-2">Estimativa: carga dos últimos 7 dias comparada com a média de 28 dias.</p>
      </Metric>
    </>
  );
}
