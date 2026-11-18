import { Button, Field, Skeleton, Tile } from '@hub/ui';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BodyDTO, RaceDTO } from '../../shared/api-types';
import { localDate } from '../../shared/dates';
import { formatPace, paceFromTarget } from '../../shared/format';
import { useCreateBody, useCreateRace, useDeleteBody, useDeleteRace, useUpdateRace, useGeocode, useOverview, useRaces, useSaveSettings, useSettings, useUpdateBody, useBody } from '../api';
import { Activities } from '../features/activities/Activities';
import { Analysis } from '../features/analysis/Analysis';
import { BodyForm, BODY_FIELDS } from '../features/body/BodyForm';
import { BodyEvolution } from '../features/evolution/BodyEvolution';
import { TrainingEvolution } from '../features/evolution/TrainingEvolution';
import { RaceCard } from '../features/race/RaceCard';
import { RaceInvite } from '../features/race/RaceInvite';
import { RaceForm } from '../features/races/RaceForm';
import { TopBar } from '../features/topbar/TopBar';
import { Vitals } from '../features/vitals/Vitals';
import { TodayTile, WeatherSection } from '../features/weather/Weather';
import { logout, notifyUnauthorized } from '../auth/session';
import { usePageFirstLoad } from '../lib/motion';
import { persister, queryClient } from '../query';

/** Ends the session and wipes this device's cached data before showing the login. */
async function signOut() {
  await logout();
  queryClient.clear();
  await persister.removeClient();
  notifyUnauthorized();
}
import { formatDuration, formatNumber } from '../lib/ui-format';
import type { DashboardSearch } from '../search';

const nowLocal = () => {
  const d = new Date();
  return `${localDate(d)}T${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(d)}`;
};

export function DashboardPage() {
  const search = useSearch({ from: '/' }) as DashboardSearch;
  const navigate = useNavigate({ from: '/' });
  const q = useOverview();
  const o = q.data;
  const set = (patch: Partial<DashboardSearch>) => navigate({ search: (s: DashboardSearch) => ({ ...s, ...patch }), replace: true });
  const animate = usePageFirstLoad('dashboard', o !== undefined);
  const rhr = o?.vitals.restingHr.value;
  useEffect(() => {
    if (!rhr) return;
    try {
      localStorage.setItem('sports-rhr', String(Math.round(rhr)));
    } catch {
      /* storage unavailable: the login beats at 60 bpm */
    }
  }, [rhr]);
  return (
    <div className="flex flex-col gap-5" data-animate={animate ? 'on' : 'off'}>
      <TopBar overview={o} period={search.period} sport={search.sport} onPeriod={(period) => set({ period })} onSport={(sport) => set({ sport })} />
      {q.isError && !o && <p className="text-sm text-ink-2">{(q.error as Error).message}</p>}
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        {o ? (
          <>
            {o.race ? <RaceCard race={o.race} /> : <RaceInvite />}
            <TodayTile wide={false} />
            <TrainingEvolution training={o.training} />
            <BodyEvolution body={o.body} />
            <Vitals vitals={o.vitals} load={o.training.load} />
          </>
        ) : (
          <>
            <Skeleton className="h-80 sm:col-span-2 lg:col-span-7" />
            <Skeleton className="h-80 sm:col-span-2 lg:col-span-5" />
          </>
        )}
        <Analysis period={search.period} sport={search.sport} />
        <WeatherSection />
        <Activities period={search.period} sport={search.sport} />
      </div>
    </div>
  );
}

function BodyHistory({ rows, onEdit }: { rows: BodyDTO[]; onEdit: (r: BodyDTO) => void }) {
  const del = useDeleteBody();
  const cols = BODY_FIELDS.slice(0, 5);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="text-xs text-ink-3">
          <tr>
            <th className="py-2 text-left font-normal">Data</th>
            {cols.map((c) => (
              <th key={c.key} className="py-2 text-right font-normal">
                {c.label}
              </th>
            ))}
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <td className="numeral py-2">{r.measuredAt.replace('T', ' ').slice(0, 16)}</td>
              {cols.map((c) => (
                <td key={c.key} className="numeral py-2 text-right">
                  {formatNumber(r[c.key], 1)}
                </td>
              ))}
              <td className="py-1 text-right whitespace-nowrap">
                <button aria-label="Editar medição" onClick={() => onEdit(r)} className="inline-grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised">
                  <Pencil size={15} />
                </button>
                <button
                  aria-label="Excluir medição"
                  onClick={() => confirm('Excluir esta medição?') && del.mutate({ id: r.id })}
                  className="inline-grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised"
                >
                  <Trash2 size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BodyPage() {
  const list = useBody();
  const animate = usePageFirstLoad('body', list.data !== undefined);
  const create = useCreateBody();
  const update = useUpdateBody();
  const overview = useOverview();
  const [editing, setEditing] = useState<BodyDTO | null>(null);
  const [saved, setSaved] = useState(false);
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  return (
    <div className="stagger grid gap-[18px] lg:grid-cols-12" data-animate={animate ? 'on' : 'off'}>
      <Tile className="lg:col-span-7" title={editing ? 'Editar medição' : 'Nova medição'}>
        {offline && <p className="text-sm text-warn">Sem conexão. Você pode ver os dados, mas para salvar uma medição é preciso estar online.</p>}
        <BodyForm
          key={editing?.id ?? 'new'}
          now={nowLocal()}
          initial={editing ?? undefined}
          submitting={create.isPending || update.isPending || offline}
          onSubmit={(data) => {
            const done = { onSuccess: () => (setSaved(true), setEditing(null)) };
            if (editing) update.mutate({ id: editing.id, body: data }, done);
            else create.mutate({ body: data }, done);
          }}
        />
        {saved && <p className="text-sm text-good">Medição salva.</p>}
        {(create.isError || update.isError) && <p className="text-sm text-bad">Não foi possível salvar. Confira os valores e tente de novo.</p>}
      </Tile>
      {overview.data && <BodyEvolution body={overview.data.body} />}
      <Tile className="lg:col-span-12" title="Histórico">
        {list.data ? list.data.length ? <BodyHistory rows={list.data} onEdit={setEditing} /> : <p className="text-sm text-ink-2">Nenhuma medição ainda.</p> : <Skeleton className="h-40" />}
      </Tile>
    </div>
  );
}

function RaceRow({ r, onEdit }: { r: RaceDTO; onEdit: (r: RaceDTO) => void }) {
  const del = useDeleteRace();
  const diff = r.resultS !== null ? r.resultS - r.targetS : null;
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-3 border-t border-line py-3">
      <div>
        <div>{r.name}</div>
        <div className="text-sm text-ink-2">
          {r.date} · alvo {formatDuration(r.targetS)} ({formatPace(paceFromTarget(r.targetS, r.distanceM))}/km)
          {r.resultS !== null && ` · resultado ${formatDuration(r.resultS)} (${diff! <= 0 ? `${formatDuration(-diff!)} abaixo do alvo` : `${formatDuration(diff!)} acima do alvo`})`}
          {r.status === 'done' && r.resultS === null && ' · sem resultado encontrado'}
        </div>
      </div>
      <div className="flex">
      <button aria-label={`Editar ${r.name}`} onClick={() => onEdit(r)} className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised">
        <Pencil size={15} />
      </button>
      <button aria-label={`Excluir ${r.name}`} onClick={() => confirm(`Excluir a prova ${r.name}?`) && del.mutate({ id: r.id })} className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised">
        <Trash2 size={15} />
      </button>
      </div>
    </li>
  );
}

export function RacesPage() {
  const races = useRaces();
  const animate = usePageFirstLoad('races', races.data !== undefined);
  const create = useCreateRace();
  const update = useUpdateRace();
  const [editing, setEditing] = useState<RaceDTO | null>(null);
  const [saved, setSaved] = useState(false);
  const today = localDate(new Date());
  const active = races.data?.filter((r) => r.status === 'active') ?? [];
  const done = races.data?.filter((r) => r.status === 'done') ?? [];
  return (
    <div className="stagger grid gap-[18px] lg:grid-cols-12" data-animate={animate ? 'on' : 'off'}>
      <Tile className="lg:col-span-7" title={editing ? `Editar ${editing.name}` : 'Nova prova'} aside={editing ? <button className="min-h-11" onClick={() => setEditing(null)}>Cancelar</button> : undefined}>
        <RaceForm
          key={editing?.id ?? 'new'}
          initial={editing ?? undefined}
          withResult={!!editing && editing.date < today}
          submitting={create.isPending || update.isPending}
          onSubmit={(data) => {
            const done = { onSuccess: () => (setSaved(true), setEditing(null)) };
            if (editing) update.mutate({ id: editing.id, body: data }, done);
            else create.mutate({ body: data }, done);
          }}
        />
        {saved && <p className="text-sm text-good">Prova salva. O acompanhamento aparece no topo do painel.</p>}
      </Tile>
      <Tile className="lg:col-span-5" title="Próximas">
        {active.length ? <ul>{active.map((r) => <RaceRow key={r.id} r={r} onEdit={setEditing} />)}</ul> : <p className="text-sm text-ink-2">Nenhuma prova cadastrada.</p>}
      </Tile>
      <Tile className="lg:col-span-12" title="Provas anteriores">
        {done.length ? <ul>{done.map((r) => <RaceRow key={r.id} r={r} onEdit={setEditing} />)}</ul> : <p className="text-sm text-ink-2">As provas passadas aparecem aqui com o resultado comparado ao alvo.</p>}
      </Tile>
    </div>
  );
}

export function SettingsPage() {
  const s = useSettings();
  const animate = usePageFirstLoad('settings', s.data !== undefined);
  const save = useSaveSettings();
  const overview = useOverview();
  const [q, setQ] = useState('');
  const geo = useGeocode(q);
  const [expires, setExpires] = useState<string | null>(null);
  if (!s.data) return <Skeleton className="h-64" />;
  const current = s.data;
  return (
    <div className="stagger grid gap-[18px] lg:grid-cols-12" data-animate={animate ? 'on' : 'off'}>
      <Tile className="lg:col-span-6" title="Cidade do clima" aside={current.cityName}>
        <Field label="Buscar cidade" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Campinas" />
        <ul>
          {geo.data?.map((g) => (
            <li key={`${g.lat},${g.lon}`}>
              <button
                className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-raised"
                onClick={() => save.mutate({ body: { ...current, cityName: g.name, lat: g.lat, lon: g.lon } }, { onSuccess: () => setQ('') })}
              >
                {g.name} <span className="text-ink-2">{[g.admin1, g.country].filter(Boolean).join(', ')}</span>
              </button>
            </li>
          ))}
        </ul>
      </Tile>
      <Tile className="lg:col-span-6" title="Chave da Garmin">
        <p className="text-sm text-ink-2">Informe a validade que você escolheu ao criar a chave. O painel avisa 14 dias antes de expirar.</p>
        <Field label="Válida até" type="date" value={expires ?? current.garminKeyExpiresOn ?? ''} onChange={(e) => setExpires(e.target.value)} />
        <Button onClick={() => save.mutate({ body: { ...current, garminKeyExpiresOn: expires || null } })} className="self-start">
          Salvar validade
        </Button>
      </Tile>
      <Tile className="lg:col-span-6" title="Sessão">
        <p className="text-sm text-ink-2">Sair encerra a sessão neste aparelho e apaga os dados guardados nele. Para trocar a senha, rode `pnpm set-password` no computador.</p>
        <Button variant="ghost" className="self-start" onClick={() => void signOut()}>
          Sair
        </Button>
      </Tile>
      <Tile className="lg:col-span-12" title="Sincronização">
        <ul className="grid gap-2 sm:grid-cols-3">
          {overview.data?.sync.streams.map((st) => (
            <li key={st.stream} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex justify-between">
                <span>{STREAM_LABEL[st.stream] ?? st.stream}</span>
                <span className="numeral text-ink-2">{st.progressPct}%</span>
              </div>
              {st.lastError && <div className="mt-1 text-xs text-bad">{st.lastError}</div>}
            </li>
          ))}
        </ul>
      </Tile>
    </div>
  );
}

const STREAM_LABEL: Record<string, string> = {
  activities: 'Atividades',
  daily: 'Resumos diários',
  sleep: 'Sono',
  hrv: 'HRV',
  body_battery: 'Body Battery',
  vo2max: 'VO2 máx.',
};
