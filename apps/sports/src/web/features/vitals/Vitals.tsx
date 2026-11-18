import { Tile } from '@hub/ui';
import { BatteryMedium, HeartPulse, Moon, Wind } from 'lucide-react';
import type { ReactNode } from 'react';
import type { OverviewDTO } from '../../../shared/api-types';
import { formatNumber, LOAD_LABEL } from '../../lib/ui-format';
import { Sparkline } from '../Sparkline';

type VitalsData = OverviewDTO['vitals'];

const hm = (s: number | null) => (s === null ? '—' : `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, '0')}`);
const int = (v: number | null) => (v === null ? '—' : String(Math.round(v)));

function Metric({ icon, title, value, unit, children }: { icon: ReactNode; title: string; value: string; unit?: string; children?: ReactNode }) {
  return (
    <Tile
      className="sm:col-span-1 lg:col-span-3"
      title={
        <span className="inline-flex items-center gap-2 text-ink-2">
          {icon}
          {title}
        </span>
      }
    >
      <div className="flex items-baseline gap-1.5">
        <span className="numeral text-4xl">{value}</span>
        {unit && value !== '—' && <span className="text-sm text-ink-2">{unit}</span>}
      </div>
      {children}
    </Tile>
  );
}

const STAGE_COLORS = { deep: '#3b5bdb', light: '#6f9ff5', rem: '#8f6ff0', awake: '#8e8e9a' };

export function SleepCard({ sleep }: { sleep: VitalsData['sleep'] }) {
  const stages = [
    { key: 'deep', label: 'Profundo', s: sleep.deepS, color: STAGE_COLORS.deep },
    { key: 'light', label: 'Leve', s: sleep.lightS, color: STAGE_COLORS.light },
    { key: 'rem', label: 'REM', s: sleep.remS, color: STAGE_COLORS.rem },
    { key: 'awake', label: 'Acordado', s: sleep.awakeS, color: STAGE_COLORS.awake },
  ];
  return (
    <Metric icon={<Moon size={15} aria-hidden />} title="Sono" value={hm(sleep.totalS)}>
      <div className="text-sm text-ink-2">Score {int(sleep.score)}</div>
      {sleep.totalS !== null && (
        <>
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Fases do sono">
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

export function Vitals({ vitals, load }: { vitals: VitalsData; load: OverviewDTO['training']['load'] }) {
  const bb = vitals.bodyBattery;
  return (
    <>
      <Metric icon={<BatteryMedium size={15} aria-hidden />} title="Body Battery" value={int(bb.latest)}>
        <p className="text-sm text-ink-2">{bodyBatteryText(bb.todayMax, bb.max7dAvg)}</p>
      </Metric>
      <SleepCard sleep={vitals.sleep} />
      <Metric icon={<HeartPulse size={15} aria-hidden />} title="FC de repouso e HRV" value={int(vitals.restingHr.value)} unit="bpm">
        <Sparkline points={vitals.restingHr.series14d.map((p) => p.value)} />
        <p className="text-sm text-ink-2">
          HRV <span className="numeral text-ink">{int(vitals.hrv.value)} ms</span>
          {vitals.hrv.weeklyAvg !== null && `, média de 7 dias ${vitals.hrv.weeklyAvg} ms`}
          {vitals.hrv.status && `, ${HRV_STATUS[vitals.hrv.status] ?? vitals.hrv.status.toLowerCase()}`}
        </p>
        <Sparkline points={vitals.hrv.series14d.map((p) => p.value)} color="var(--color-other)" />
      </Metric>
      <Metric icon={<Wind size={15} aria-hidden />} title="VO2 máx. e carga" value={formatNumber(vitals.vo2max.value, 0)} unit="ml/kg/min">
        <p className="text-sm text-ink-2">
          Carga: <span className="text-ink">{LOAD_LABEL[load.label]}</span>
          {load.ratio !== null && <span className="numeral"> (razão {formatNumber(load.ratio, 2)})</span>}
        </p>
        <p className="text-xs text-ink-3">Estimativa: carga dos últimos 7 dias comparada com a média de 28 dias.</p>
      </Metric>
    </>
  );
}
