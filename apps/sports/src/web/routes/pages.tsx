import { LayoutChoice } from '../features/settings/LayoutChoice';
import { Daily, BodyFocus, Focus } from '../Focus';
import { Button, Field, Segmented, Sheet, Skeleton, Tile } from '@hub/ui';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BodyDTO, RaceDTO } from '../../shared/api-types';
import { localDate } from '../../shared/dates';
import { formatPace, paceFromTarget } from '../../shared/format';
import { useAnalysis, useCreateBody, useCreateRace, useDeleteBody, useDeleteRace, useUpdateRace, useGeocode, useOverview, useRaces, useSaveSettings, useSettings, useUpdateBody, useBody, useFinance } from '../api';
import { Activities } from '../features/activities/Activities';
import { Analysis } from '../features/analysis/Analysis';
import { AnalysisFilters } from '../features/analysis/AnalysisFilters';
import { BodyForm } from '../features/body/BodyForm';
import { BodyData } from '../features/body/BodyData';
import { BodyKpis } from '../features/body/BodyKpis';
import { BodyVsTraining } from '../features/body/BodyVsTraining';
import { ReferenceRanges } from '../features/body/ReferenceRanges';
import { Segments } from '../features/body/Segments';
import { YearByYear } from '../features/body/YearByYear';
import { BodySummaryCard } from '../features/body/BodySummaryCard';
import { ComparisonTable } from '../features/body/ComparisonTable';
import { FitdaysImport } from '../features/body/FitdaysImport';
import { RecompositionChart } from '../features/body/RecompositionChart';
import { ScoreCard } from '../features/body/ScoreCard';
import { SinceCard } from '../features/body/SinceCard';
import { shortDay } from '../features/body/shared';
import { TrainingEvolution } from '../features/evolution/TrainingEvolution';
import { FinanceImport } from '../features/finance/FinanceImport';
import { FinanceVisibilitySettings } from '../features/settings/FinanceVisibilitySettings';
import { ThemeChoice } from '../features/settings/ThemeChoice';
import { FinanceView } from '../features/finance/FinanceView';
import { AccountView } from '../features/finance/AccountView';
import { FinanceOverview } from '../features/finance/FinanceOverview';
import { FinancePanorama } from '../features/finance/FinancePanorama';
import { colorsFor } from '../features/finance/shared';
import { useFinanceVisibility, withoutInvestmentIncome } from '../features/finance/visibility';
import { RaceCard } from '../features/race/RaceCard';
import { RaceInvite } from '../features/race/RaceInvite';
import { RaceForm } from '../features/races/RaceForm';
import { TopBar } from '../features/topbar/TopBar';
import { StepsCard } from '../features/vitals/StepsCard';
import { Vitals } from '../features/vitals/Vitals';
import { TodayTile, WeatherSection } from '../features/weather/Weather';
import { PasskeySettings } from '../auth/PasskeySettings';
import { SignOutButton } from '../auth/SignOutButton';
import { usePageFirstLoad } from '../lib/motion';
import { formatDuration, formatNumber } from '../lib/ui-format';
import { type DashboardSearch, filterNavigation } from '../search';
import { shortDate, STREAM_LABEL } from '../shell/AppShell';

const nowLocal = () => {
  const d = new Date();
  return `${localDate(d)}T${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).format(d)}`;
};

export function DashboardPage() {
  const search = useSearch({ from: '/' }) as DashboardSearch;
  const navigate = useNavigate({ from: '/' });
  const q = useOverview();
  const o = q.data;
  const set = (patch: Partial<DashboardSearch>) => navigate(filterNavigation(patch));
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
    <div className="flex flex-col gap-5 home" data-animate={animate ? 'on' : 'off'}>
      <TopBar overview={o} />
      {o && <Daily o={o} />}
      {q.isError && !o && <p className="text-sm text-ink-2">{(q.error as Error).message}</p>}
      <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
        {/* The hero and today first, then the five metric tiles; the analysis and the rest follow. */}
        {o ? (
          <>
            {o.race ? <RaceCard race={o.race} /> : <RaceInvite />}
            <TodayTile wide={false} />
            <StepsCard steps={o.vitals.steps} />
            <Vitals vitals={o.vitals} load={o.training.load} />
          </>
        ) : (
          <>
            <Skeleton className="h-80 sm:col-span-2 lg:col-span-7" />
            <Skeleton className="h-80 sm:col-span-2 lg:col-span-5" />
            {/* The five metric tiles: holding their place keeps the analysis from jumping when they arrive. */}
            <Skeleton className="h-56 sm:col-span-1 lg:col-span-4" />
            <Skeleton className="h-56 sm:col-span-1 lg:col-span-4" />
            <Skeleton className="h-56 sm:col-span-1 lg:col-span-4" />
            <Skeleton className="h-56 sm:col-span-1 lg:col-span-6" />
            <Skeleton className="h-56 sm:col-span-2 lg:col-span-6" />
          </>
        )}
        <AnalysisFilters period={search.period} sport={search.sport} onPeriod={(period) => set({ period })} onSport={(sport) => set({ sport })} />
        <Analysis period={search.period} sport={search.sport} />
        {o && (
          <>
            <TrainingEvolution training={o.training} />
            <BodySummaryCard body={o.body} />
          </>
        )}
        <WeatherSection />
        <Activities period={search.period} sport={search.sport} />
      </div>
    </div>
  );
}

export function BodyPage() {
  const list = useBody();
  const rows = useMemo(() => [...(list.data ?? [])].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt)), [list.data]);
  const animate = usePageFirstLoad('body', list.data !== undefined);
  const create = useCreateBody();
  const update = useUpdateBody();
  const del = useDeleteBody();
  const running = useAnalysis('1y', 'running').data?.volume ?? [];
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BodyDTO | null>(null);
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const last = rows.at(-1);
  const openForm = (r: BodyDTO | null) => {
    setEditing(r);
    setFormOpen(true);
  };
  return (
    <div className="flex flex-col gap-5 bio" data-animate={animate ? 'on' : 'off'}>
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h1 className="page-title">Composição corporal</h1>
          <p className="mt-2 text-sm text-ink-2">
            {last ? `Última medição em ${shortDay(last.measuredAt)} às ${last.measuredAt.slice(11, 16)} · ${rows.length} medições desde ${shortDay(rows[0]!.measuredAt)}` : 'Nenhuma medição ainda.'}
          </p>
        </div>
        <Button variant="ghost" onClick={() => openForm(null)}>
          Nova medição
        </Button>
        <a href="#dados" className="inline-flex min-h-10 items-center rounded-[var(--radius-control)] bg-ink px-4 text-sm font-semibold text-bg">
          Importar do Fitdays
        </a>
      </header>
      <BodyFocus m={last} />
      {!list.data ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="stagger grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-12">
          <ScoreCard rows={rows} animate={animate} />
          <SinceCard rows={rows} />
          <BodyKpis rows={rows} />
          <RecompositionChart rows={rows} />
          <ComparisonTable rows={rows} />
          <BodyVsTraining rows={rows} weeks={running} />
          <Segments rows={rows} />
          <YearByYear rows={rows} />
          <ReferenceRanges rows={rows} />
          <Tile id="dados" className="scroll-mt-6 sm:col-span-2 lg:col-span-12" title="Dados">
            <FitdaysImport existing={rows} />
            <BodyData rows={rows} onEdit={(r) => openForm(r)} onDelete={(r) => confirm('Excluir esta medição?') && del.mutate({ id: r.id })} />
          </Tile>
        </div>
      )}
      <Sheet open={formOpen} onOpenChange={setFormOpen} title={editing ? 'Editar medição' : 'Nova medição'} description="Os 11 campos da balança. Medições importadas mantêm os demais dados.">
        {offline && <p className="mb-3 text-sm text-warn-ink">Sem conexão. Para salvar uma medição é preciso estar online.</p>}
        <BodyForm
          key={editing?.id ?? 'new'}
          now={nowLocal()}
          initial={editing ?? undefined}
          submitting={create.isPending || update.isPending || offline}
          onSubmit={(data) => {
            const done = { onSuccess: () => setFormOpen(false) };
            if (editing) update.mutate({ id: editing.id, body: data }, done);
            else create.mutate({ body: data }, done);
          }}
        />
        {(create.isError || update.isError) && <p className="mt-3 text-sm text-bad-ink">Não foi possível salvar. Confira os valores (ou se já existe uma medição nesse minuto) e tente de novo.</p>}
      </Sheet>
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

export function FinancePage() {
  const finance = useFinance();
  const [visibility] = useFinanceVisibility();
  const { hideIncome, hideInvestments } = visibility;
  const data = finance.data;
  const summary = useMemo(() => data && hideInvestments && !hideIncome ? withoutInvestmentIncome(data) : data, [data, hideInvestments, hideIncome]);
  const animate = usePageFirstLoad('finance', finance.data !== undefined);
  const [importOpen, setImportOpen] = useState(false);
  const [tab, setTab] = useState<'overview' | 'card' | 'account' | 'panorama'>('overview');
  // One month for every tab: going back in one tab is seen in the others.
  const [month, setMonth] = useState<string | null>(null);
  const refs = finance.data?.statements.map((s) => s.ref) ?? [];
  const accountRefs = finance.data?.accountMonths.map((m) => m.ref) ?? [];
  const empty = finance.data !== undefined && refs.length === 0 && accountRefs.length === 0;
  // The first import happens in the inline tile: keep it mounted after statements arrive, so a
  // "stopped halfway" message (or the success note) does not vanish with it.
  const firstImport = useRef(false);
  if (empty) firstImport.current = true;
  const inline = firstImport.current;
  return (
    <div className="flex flex-col gap-5 fin" data-animate={animate ? 'on' : 'off'}>
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="mr-auto min-w-0">
          <h1 className="page-title">Financeiro</h1>
          <p className="mt-2 text-sm text-ink-2">
            {finance.data && !empty
              ? `${refs.length} ${refs.length === 1 ? 'fatura' : 'faturas'} do cartão e ${accountRefs.length} ${accountRefs.length === 1 ? 'mês' : 'meses'} da conta, importados do CSV mensal`
              : 'Receitas, cartão de crédito, conta corrente e investimentos, a partir do CSV mensal.'}
          </p>
        </div>
        {!inline && (
          <Button variant="ghost" onClick={() => setImportOpen(true)}>
            Importar CSV
          </Button>
        )}
      </header>
      {finance.isError && !finance.data ? (
        <p role="alert" className="text-sm text-warn-ink">
          Não foi possível carregar o Financeiro. Verifique a conexão e recarregue.
        </p>
      ) : !finance.data ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          {!empty && (
            <Segmented
              label="Seção do Financeiro"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'overview', label: 'Visão geral' },
                { value: 'card', label: 'Cartão' },
                { value: 'account', label: 'Conta' },
                { value: 'panorama', label: 'Panorama' },
              ]}
            />
          )}
          {summary !== data && (tab === 'overview' || tab === 'panorama') && (
            <p className="text-sm text-ink-2">Os totais de receitas e de sobra excluem os rendimentos de investimentos.</p>
          )}
          {tab === 'overview' && <FinanceOverview data={summary ?? finance.data} month={month} onMonth={setMonth} {...visibility} />}
          {tab === 'card' && <FinanceView data={finance.data} month={month} onMonth={setMonth} />}
          {tab === 'account' && <AccountView months={finance.data.accountMonths} colorOf={colorsFor(finance.data)} month={month} onMonth={setMonth} {...visibility} />}
          {tab === 'panorama' && <FinancePanorama data={summary ?? finance.data} {...visibility} />}
          {inline && (
            <Tile title="Importar">
              <FinanceImport existingRefs={refs} existingAccountRefs={accountRefs} />
            </Tile>
          )}
        </>
      )}
      <Sheet open={importOpen} onOpenChange={setImportOpen} title="Importar CSV" description="O CSV mensal no formato financeiro v1. Uma fatura ou um mês já importado é substituído.">
        <FinanceImport existingRefs={refs} existingAccountRefs={accountRefs} />
      </Sheet>
    </div>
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
    <div className="flex flex-col gap-5 races" data-animate={animate ? 'on' : 'off'}>
      <header>
        <h1 className="page-title">Provas</h1>
        <p className="mt-2 text-sm text-ink-2">Cadastre a próxima prova e acompanhe as anteriores.</p>
      </header>
      <Focus label="Provas" poster={['Próximas', active.length, '', 'Calendário']} />
      <div className="stagger grid gap-[18px] lg:grid-cols-12">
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
        {saved && <p className="text-sm text-good-ink">Prova salva. O acompanhamento aparece no topo do painel.</p>}
      </Tile>
      <Tile className="lg:col-span-5" title="Próximas">
        {active.length ? <ul>{active.map((r) => <RaceRow key={r.id} r={r} onEdit={setEditing} />)}</ul> : <p className="text-sm text-ink-2">Nenhuma prova cadastrada.</p>}
      </Tile>
      <Tile className="lg:col-span-12" title="Provas anteriores">
        {done.length ? <ul>{done.map((r) => <RaceRow key={r.id} r={r} onEdit={setEditing} />)}</ul> : <p className="text-sm text-ink-2">As provas passadas aparecem aqui com o resultado comparado ao alvo.</p>}
      </Tile>
      </div>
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
  const header = (
    <header>
      <h1 className="page-title">Configurações</h1>
      <p className="mt-2 text-sm text-ink-2">Clima, chave da Garmin, aparência e sessão deste aparelho.</p>
    </header>
  );
  if (!s.data)
    return (
      <div className="flex flex-col gap-5">
        {header}
        <Skeleton className="h-64" />
      </div>
    );
  const current = s.data;
  return (
    <div className="flex flex-col gap-5 settings" data-animate={animate ? 'on' : 'off'}>
      {header}
      <Focus label="Ajustes" poster={['Configurações', 'SYS', '', 'Preferências']} />
      <div className="stagger grid gap-[18px] lg:grid-cols-12">
      <Tile className="lg:col-span-6" title="Aparência">
        <p className="text-sm text-ink-2">Escolha o tema deste aparelho.</p>
        <ThemeChoice />
        <LayoutChoice />
      </Tile>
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
      <Tile className="lg:col-span-6" title="Financeiro">
        <FinanceVisibilitySettings />
      </Tile>
      <Tile className="lg:col-span-6" title="Sessão">
        <p className="text-sm text-ink-2">Sair encerra a sessão neste aparelho e apaga os dados guardados nele. Para trocar a senha, rode `pnpm set-password` no computador.</p>
        <SignOutButton />
      </Tile>
      <Tile className="lg:col-span-6" title="Entrar com a digital">
        <PasskeySettings />
      </Tile>
      <Tile className="lg:col-span-12" title="Sincronização">
        <ul className="grid gap-2 sm:grid-cols-3">
          {overview.data?.sync.streams.map((st) => (
            <li key={st.stream} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex justify-between">
                <span>{STREAM_LABEL[st.stream] ?? st.stream}</span>
                <span className="numeral text-ink-2">{st.backfillDone ? 'completo' : st.reachedOn ? `desde ${shortDate(st.reachedOn)}` : 'aguardando'}</span>
              </div>
              {st.lastError && <div className="mt-1 text-xs text-bad-ink">{st.lastError}</div>}
            </li>
          ))}
        </ul>
      </Tile>
      </div>
    </div>
  );
}
