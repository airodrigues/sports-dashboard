import { Skeleton, Tile } from '@hub/ui';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun } from 'lucide-react';
import type { HeatInsight, WeatherDTO } from '../../../shared/api-types';
import { useAnalysis, useWeather } from '../../api';
import { formatNumber, formatPace, weatherLabel } from '../../lib/ui-format';

export function WeatherIcon({ code, size = 18 }: { code: number; size?: number }) {
  const Icon =
    code === 0
      ? Sun
      : code <= 2
        ? CloudSun
        : code === 3
          ? Cloud
          : code <= 48
            ? CloudFog
            : code <= 57
              ? CloudDrizzle
              : code >= 71 && code <= 77
                ? Snowflake
                : code < 95
                  ? CloudRain
                  : CloudLightning;
  return <Icon size={size} aria-label={weatherLabel(code)} />;
}

export const BADGE: Record<WeatherDTO['badge'], { label: string; cls: string }> = {
  great: { label: 'Ótimo para treinar', cls: 'text-good border-good/40 bg-good/10' },
  good: { label: 'Bom para treinar', cls: 'text-warn border-warn/40 bg-warn/10' },
  poor: { label: 'Ruim para treinar', cls: 'text-bad border-bad/40 bg-bad/10' },
};

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });

/** Indices of the contiguous ideal block inside the 24h list (HH:mm can repeat across two days). */
function windowIndices(w: WeatherDTO): Set<number> {
  const out = new Set<number>();
  if (!w.window) return out;
  const start = w.hourly24.findIndex((h) => h.time.slice(11, 16) === w.window!.start);
  for (let i = start; i >= 0 && i < w.hourly24.length && w.hourly24[i]!.time.slice(11, 16) !== w.window.end; i++) out.add(i);
  return out;
}

function Hourly24({ w }: { w: WeatherDTO }) {
  const temps = w.hourly24.map((h) => h.tempC);
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const ideal = windowIndices(w);
  return (
    <div className="-mx-1 overflow-x-auto pb-1">
      <ol className="flex min-w-max gap-1 px-1" aria-label="Próximas 24 horas">
        {w.hourly24.map((h, i) => {
          const isIdeal = ideal.has(i);
          const height = 8 + ((h.tempC - min) / (max - min || 1)) * 36;
          return (
            <li
              key={h.time}
              className={`flex w-12 flex-col items-center gap-1.5 rounded-lg py-2 text-xs ${isIdeal ? 'bg-good/10 ring-1 ring-good/40' : ''}`}
              aria-label={`${h.time.slice(11, 16)}, ${Math.round(h.tempC)} graus, umidade ${h.humidity}%${isIdeal ? ', janela ideal' : ''}`}
            >
              <span className="text-ink-3">{h.time.slice(11, 13)}h</span>
              <WeatherIcon code={h.code} size={16} />
              <span className="flex h-11 items-end">
                <span className="w-1.5 rounded-t-[3px] bg-ink-3" style={{ height }} aria-hidden />
              </span>
              <span className="numeral text-sm text-ink">{Math.round(h.tempC)}°</span>
              <span className="numeral text-ink-3">{h.humidity}%</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function HeatCard({ heat }: { heat: HeatInsight | undefined }) {
  if (!heat) return <Skeleton className="h-24" />;
  if ('insufficient' in heat)
    return <p className="text-sm text-ink-2">Ainda não há corridas suficientes em dias quentes (25 °C ou mais) e amenos (12 a 22 °C) para comparar. São necessárias pelo menos 5 de cada.</p>;
  const paceDiff = heat.hot.avgPaceS - heat.mild.avgPaceS;
  const hrDiff = heat.hot.avgHr - heat.mild.avgHr;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        Nos dias quentes você corre <span className="numeral">{formatNumber(Math.abs(paceDiff), 0)} s/km</span> {paceDiff >= 0 ? 'mais devagar' : 'mais rápido'} com{' '}
        <span className="numeral">{formatNumber(Math.abs(hrDiff), 0)} bpm</span> {hrDiff >= 0 ? 'a mais' : 'a menos'}.
      </p>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {(['mild', 'hot'] as const).map((k) => (
          <div key={k} className="rounded-lg border border-line p-3">
            <dt className="text-ink-2">{k === 'hot' ? `Quentes (${heat.hot.count})` : `Amenos (${heat.mild.count})`}</dt>
            <dd className="numeral text-lg">{formatPace(heat[k].avgPaceS)}/km</dd>
            <dd className="numeral text-ink-2">{Math.round(heat[k].avgHr)} bpm</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function WeatherSection() {
  const q = useWeather();
  const heat = useAnalysis('1y', 'running').data?.heat;
  const w = q.data;
  return (
    <>
      <Tile
        className="sm:col-span-2 lg:col-span-8"
        title={w ? `Próximas 24 horas em ${w.city}` : 'Próximas 24 horas'}
        aside={w?.window ? <span className="text-good">{w.window.summary}</span> : w ? 'Sem janela boa nas próximas horas' : undefined}
      >
        {q.isError ? (
          <p className="text-sm text-ink-2">Não foi possível carregar a previsão agora. Ela volta na próxima atualização.</p>
        ) : w ? (
          <>
            <Hourly24 w={w} />
            <ol className="grid grid-cols-7 gap-1 border-t border-line pt-3 text-center text-xs" aria-label="Próximos 7 dias">
              {w.daily7.map((d) => (
                <li key={d.date} className="flex flex-col items-center gap-1">
                  <span className="text-ink-3">{weekday.format(new Date(`${d.date}T00:00:00Z`))}</span>
                  <WeatherIcon code={d.code} size={16} />
                  <span className="numeral text-ink">{Math.round(d.maxC)}°</span>
                  <span className="numeral text-ink-3">{Math.round(d.minC)}°</span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <Skeleton className="h-44" />
        )}
      </Tile>
      <Tile className="lg:col-span-4" title="Calor e desempenho">
        <HeatCard heat={heat} />
      </Tile>
    </>
  );
}

/** Compact "today" tile: current conditions + the best outdoor window. Sits beside the race card. */
export function TodayTile({ wide }: { wide: boolean }) {
  const q = useWeather();
  const w = q.data;
  return (
    <Tile className={wide ? 'sm:col-span-2 lg:col-span-12' : 'sm:col-span-2 lg:col-span-4'} title="Hoje para treinar ao ar livre" aside={w?.city}>
      {q.isError ? (
        <p className="text-sm text-ink-2">Previsão indisponível no momento.</p>
      ) : !w ? (
        <Skeleton className="h-32" />
      ) : (
        <div className={wide ? 'flex flex-wrap items-center gap-x-10 gap-y-4' : 'flex flex-col gap-4'}>
          <div className="flex items-center gap-4">
            <WeatherIcon code={w.current.code} size={34} />
            <div>
              <div className="numeral text-4xl">{Math.round(w.current.tempC)} °C</div>
              <div className="text-sm text-ink-2">
                {weatherLabel(w.current.code)}, sensação {Math.round(w.current.apparentC)} °C
              </div>
            </div>
          </div>
          <span className={`self-start rounded-full border px-3 py-1 text-sm ${BADGE[w.badge].cls}`}>{BADGE[w.badge].label} agora</span>
          <p className="text-base">{w.window ? w.window.summary : 'Nenhuma janela boa nas próximas 24 horas.'}</p>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-ink-3">Umidade</dt>
              <dd className="numeral">{w.current.humidity}%</dd>
            </div>
            <div>
              <dt className="text-ink-3">Vento</dt>
              <dd className="numeral">{Math.round(w.current.windKmh)} km/h</dd>
            </div>
            <div>
              <dt className="text-ink-3">UV</dt>
              <dd className="numeral">{formatNumber(w.current.uv, 0)}</dd>
            </div>
          </dl>
        </div>
      )}
    </Tile>
  );
}
