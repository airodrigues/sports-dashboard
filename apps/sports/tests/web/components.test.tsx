import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopBar } from '../../src/web/features/topbar/TopBar';
import { AnalysisFilters } from '../../src/web/features/analysis/AnalysisFilters';
import { filterNavigation } from '../../src/web/search';
import { ZoneGradientDefs } from '../../src/web/features/charts';
import { RaceEstimateGradient } from '../../src/web/features/race/RaceChart';
import { efDot } from '../../src/web/features/evolution/TrainingEvolution';
import type { ActivityListItem, OverviewDTO, RaceCardDTO, WeatherDTO } from '../../src/shared/api-types';
import { ActivityRows } from '../../src/web/features/activities/ActivityRows';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { BodySummaryCard } from '../../src/web/features/body/BodySummaryCard';
import { BodyForm } from '../../src/web/features/body/BodyForm';
import { RaceCard } from '../../src/web/features/race/RaceCard';
import { RaceInvite } from '../../src/web/features/race/RaceInvite';
import { ringFraction } from '../../src/web/features/race/RaceRing';
import { RaceForm } from '../../src/web/features/races/RaceForm';
import { KeyBanner } from '../../src/web/features/topbar/KeyBanner';
import { loadMarker, SleepCard, Vitals } from '../../src/web/features/vitals/Vitals';
import { RacesPage, SettingsPage } from '../../src/web/routes/pages';
import { StepsCard } from '../../src/web/features/vitals/StepsCard';
import { BADGE, TodayTile } from '../../src/web/features/weather/Weather';
import { ZonesBars } from '../../src/web/features/analysis/ZonesBars';

const race: RaceCardDTO = {
  id: 1,
  name: 'Meia de SP',
  date: '2027-01-04',
  distanceM: 21097.5,
  daysLeft: 47,
  targetS: 6600,
  targetPaceS: 312.84,
  estimateS: 6820,
  estimate4wAgoS: 6970,
  longestRunM: 16000,
  kmAtTargetPaceThisWeek: 8,
  weekly: [],
};


describe('RaceCard', () => {
  it('shows the countdown ring and target time and pace', () => {
    render(<RaceCard race={race} />);
    expect(screen.getByRole('img', { name: 'Faltam 47 dias para a prova' })).toBeInTheDocument();
    expect(screen.getByText('1:50:00 · 5:13/km')).toBeInTheDocument();
    expect(screen.getByText('1:53:40 · 5:23/km')).toBeInTheDocument();
    expect(screen.getByText('Estimativa atual')).toBeInTheDocument();
  });

  it('keeps a worsening trend out of the green on-target pill', () => {
    render(<RaceCard race={{ ...race, estimateS: 6500, estimate4wAgoS: 6400 }} />);
    const pill = screen.getByText(/No ritmo do alvo/);
    expect(pill).not.toHaveTextContent('Piorou');
    expect(screen.getByText(/Piorou 1:40 em 4 semanas/)).toBeInTheDocument();
  });

  it('draws the estimate gradient in user space so a flat line still shows', () => {
    const { container } = render(
      <svg>
        <RaceEstimateGradient id="g" />
      </svg>,
    );
    expect(container.querySelector('linearGradient#g')).toHaveAttribute('gradientUnits', 'userSpaceOnUse');
  });

  it('puts the ring, the name and the numbers in a hero band and keeps the chart outside it', () => {
    const { container } = render(<RaceCard race={race} />);
    const band = container.querySelector<HTMLElement>('.hero-band')!;
    expect(band).not.toBeNull();
    expect(within(band).getByRole('img', { name: 'Faltam 47 dias para a prova' })).toBeInTheDocument();
    expect(within(band).getByRole('heading', { name: 'Meia de SP' })).toBeInTheDocument();
    expect(within(band).getByText('1:50:00 · 5:13/km')).toBeInTheDocument();
    expect(band.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)|text-zones/);
    expect(band.querySelector('figure')).toBeNull();
    expect(container.querySelector('figure')).not.toBeNull();
  });

  it('draws the hero ring in one ink, with no gradient of its own', () => {
    const { container } = render(<RaceCard race={race} />);
    const ring = within(container.querySelector<HTMLElement>('.hero-band')!).getByRole('img', { name: 'Faltam 47 dias para a prova' });
    expect(ring.querySelector('linearGradient')).toBeNull();
    expect([...ring.querySelectorAll('circle')].map((c) => c.getAttribute('stroke'))).toEqual(['currentColor', 'currentColor']);
  });

  it('says the race is today on race day', () => {
    render(<RaceCard race={{ ...race, daysLeft: 0 }} />);
    expect(screen.getByRole('img', { name: 'A prova é hoje' })).toBeInTheDocument();
  });
});

describe('RaceRing', () => {
  it('fills over the 16-week cycle', () => {
    expect(ringFraction(112)).toBe(0);
    expect(ringFraction(56)).toBe(0.5);
    expect(ringFraction(0)).toBe(1);
    expect(ringFraction(200)).toBe(0);
  });
});

describe('RaceInvite', () => {
  it('links to the races page', () => {
    render(<RaceInvite />);
    expect(screen.getByRole('link', { name: 'Cadastrar prova' })).toHaveAttribute('href', '/provas');
  });
});

function inRouter(ui: React.ReactNode) {
  const root = createRootRoute({ component: () => <>{ui}</> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }) });
  return render(<RouterProvider router={router} />);
}

describe('BodySummaryCard', () => {
  const snap = (weightKg: number, fatPct: number | null, subcutaneousFatPct: number | null, muscleKg: number | null, bodyScore: number | null) => ({ weightKg, fatPct, subcutaneousFatPct, muscleKg, bodyScore });
  const body: OverviewDTO['body'] = { latestAt: '2026-11-13T08:10', daysSince: 5, latest: snap(71, 8.8, 6.3, 60.3, 85), previous: snap(70.9, 8.1, 5.8, 60.8, 85) };

  it('shows weight, fat, subcutaneous and muscle with deltas vs previous and links to /composicao', async () => {
    inRouter(<BodySummaryCard body={body} />);
    const card = await screen.findByRole('link', { name: /composição corporal/i });
    expect(card).toHaveAttribute('href', '/composicao');
    expect(within(card).getByText('71,0')).toBeInTheDocument();
    expect(within(card).getByText('8,8')).toBeInTheDocument();
    expect(within(card).getByText('6,3')).toBeInTheDocument();
    expect(within(card).getByText('60,3')).toBeInTheDocument();
    expect(within(card).getByText('+0,1')).toBeInTheDocument();
    expect(within(card).getByText('Pontuação 85/100', { exact: false })).toBeInTheDocument();
    expect(within(card).getByText('última há 5 dias')).toBeInTheDocument();
  });

  it('without measurements invites to import or register', async () => {
    inRouter(<BodySummaryCard body={{ latestAt: null, daysSince: null, latest: null, previous: null }} />);
    expect(await screen.findByRole('link', { name: /importar ou registrar/i })).toHaveAttribute('href', '/composicao');
  });
});

describe('Vitals', () => {
  const vitals: OverviewDTO['vitals'] = {
    bodyBattery: { latest: 27, at: '2026-11-18T10:00:00Z', todayMax: 27, max7dAvg: 60 },
    sleep: { date: '2026-11-18', totalS: 9840, score: 34, deepS: 2700, lightS: 7140, remS: 0, awakeS: 660 },
    restingHr: { value: 61, series14d: [] },
    hrv: { value: 29, weeklyAvg: 32, status: 'BALANCED', series14d: [] },
    vo2max: { value: 50.8, date: '2026-11-17' },
    steps: { today: null, avg7d: null, series7d: [] },
  };
  const load = { acute: 1582, chronicWeekly: 1175, ratio: 1.35, label: 'overload' } as OverviewDTO['training']['load'];

  it('gives each metric its tone and no tertiary text', () => {
    const { container } = render(<Vitals vitals={vitals} load={load} />);
    for (const [title, tone] of [
      ['Body Battery', 'amber'],
      ['Sono', 'violet'],
      ['FC de repouso e HRV', 'pink'],
      ['VO2 máx. e carga', 'green'],
    ] as const)
      expect(screen.getByRole('heading', { name: title }).closest('.tile')).toHaveClass('tile-tone', `tone-${tone}`);
    expect(container.innerHTML).not.toMatch(/text-ink-3/);
  });

  it('draws bars and lines inside the colored tiles in ink, not in a data color', () => {
    const { container } = render(<Vitals vitals={{ ...vitals, restingHr: { value: 61, series14d: [{ date: '2026-11-17', value: 60 }, { date: '2026-11-18', value: 61 }] } }} load={load} />);
    expect(container.innerHTML).not.toMatch(/color-battery|var\(--color-accent\)|var\(--color-other\)/);
    expect(container.querySelector('polyline')).toHaveAttribute('stroke', 'var(--color-ink)');
  });

  it('places the load marker on a 0–1.6 scale', () => {
    expect(loadMarker(1.35)).toBe(0.84375);
    expect(loadMarker(2)).toBe(1);
    expect(loadMarker(null)).toBeNull();
  });

  it('pulses the heart at the resting heart rate', () => {
    const { container } = render(<Vitals vitals={vitals} load={load} />);
    const heart = container.querySelector('.anim-beat') as HTMLElement;
    expect(heart).not.toBeNull();
    expect(heart.style.getPropertyValue('--beat')).toBe('0.984s');
  });

  it('does not pulse without a resting heart rate reading', () => {
    const { container } = render(<Vitals vitals={{ ...vitals, restingHr: { value: null, series14d: [] } }} load={load} />);
    expect(container.querySelector('.anim-beat')).toBeNull();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('StepsCard', () => {
  // Synthetic week, oldest first; the last entry is today.
  const steps = { today: 8412, avg7d: 7960, series7d: [6990, 5210, 11380, 7620, 8650, 7460, 8412].map((value, i) => ({ date: `2026-11-${19 + i}`, value: value as number | null })) };

  it('shows today, seven bars with today marked, and the average without judging it', () => {
    render(<StepsCard steps={steps} />);
    expect(screen.getByRole('heading', { name: 'Passos' })).toBeInTheDocument();
    expect(screen.getByText('8.412')).toBeInTheDocument();
    const bars = screen.getAllByTestId('steps-bar');
    expect(bars).toHaveLength(7);
    expect(bars.at(-1)).toHaveAttribute('data-today');
    expect(bars.filter((b) => b.hasAttribute('data-today'))).toHaveLength(1);
    expect(screen.getByText('Média dos últimos 7 dias: 7.960.')).toBeInTheDocument();
    expect(screen.queryByText(/acima|abaixo/)).toBeNull();
  });

  it('draws each bar in proportion to the best day of the week', () => {
    render(<StepsCard steps={steps} />);
    const bars = screen.getAllByTestId('steps-bar');
    expect(bars[2]).toHaveStyle({ height: '40px' });
    expect(bars[1]).toHaveStyle({ height: `${(5210 / 11380) * 40}px` });
  });

  it('writes the rounded value over each bar and the exact one on hover', () => {
    render(<StepsCard steps={steps} />);
    for (const label of ['7,0k', '5,2k', '11,4k', '7,6k', '8,7k', '7,5k', '8,4k']) expect(screen.getByText(label)).toBeInTheDocument();
    const bars = screen.getAllByTestId('steps-bar');
    expect(bars[0]!.closest('[title]')).toHaveAttribute('title', 'qui, 19/11: 6.990 passos');
    expect(bars[6]!.closest('[title]')).toHaveAttribute('title', 'hoje, 25/11: 8.412 passos');
  });

  it('writes small counts in full and a dash for a day without a reading', () => {
    render(<StepsCard steps={{ ...steps, series7d: steps.series7d.map((p, i) => (i === 0 ? { ...p, value: 850 } : i === 1 ? { ...p, value: null } : p)) }} />);
    expect(screen.getByText('850')).toBeInTheDocument();
    const bars = screen.getAllByTestId('steps-bar');
    expect(bars[1]!.closest('[title]')).toHaveAttribute('title', 'sex, 20/11: sem leitura');
    expect(bars[1]).toHaveStyle({ height: '2px' });
  });

  it('labels the days with the weekday and the last one with hoje', () => {
    render(<StepsCard steps={steps} />);
    expect(screen.getByText('hoje')).toBeInTheDocument();
    expect(screen.getByText('qui')).toBeInTheDocument();
  });

  it('says there is no reading today and still draws the week', () => {
    render(<StepsCard steps={{ ...steps, today: null, series7d: steps.series7d.map((p, i) => (i === 6 ? { ...p, value: null } : p)) }} />);
    // the big number and the label over today's bar
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText('Sem leitura de hoje.')).toBeInTheDocument();
    expect(screen.getAllByTestId('steps-bar')).toHaveLength(7);
  });

  it('survives an overview cached before steps existed', () => {
    render(<StepsCard steps={undefined} />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Sem leitura de hoje.')).toBeInTheDocument();
  });

  it('shows a real zero as 0', () => {
    render(<StepsCard steps={{ ...steps, today: 0 }} />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('is a blue colored tile', () => {
    render(<StepsCard steps={steps} />);
    expect(screen.getByRole('heading', { name: 'Passos' }).closest('.tile')).toHaveClass('tile-tone', 'tone-blue');
  });
});

describe('SleepCard', () => {
  it('renders stage bar proportional to seconds', () => {
    render(<SleepCard sleep={{ date: '2026-11-18', totalS: 25200, score: 82, deepS: 5400, lightS: 13200, remS: 6600, awakeS: 600 }} />);
    expect(screen.getByText('7h00')).toBeInTheDocument();
    expect(screen.getByTestId('stage-deep')).toHaveStyle({ flexGrow: '5400' });
  });

  it("shows '—' when sleep is missing", () => {
    render(<SleepCard sleep={{ date: null, totalS: null, score: null, deepS: null, lightS: null, remS: null, awakeS: null }} />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('ZonesBars', () => {
  it('lists Z1..Z5 in order with zone colors and direct labels', () => {
    render(<ZonesBars zones={{ z1S: 600, z2S: 3600, z3S: 1800, z4S: 600, z5S: 0 }} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((r) => r.getAttribute('data-zone'))).toEqual(['1', '2', '3', '4', '5']);
    expect(rows[1]!.querySelector('[data-bar]')).toHaveClass('bg-z2');
    expect(within(rows[1]!).getByText('1h00')).toBeInTheDocument();
  });
});

describe('ActivityRows', () => {
  const base: ActivityListItem = {
    id: 1,
    name: 'Pedal',
    typeKey: 'cycling',
    group: 'cycling',
    startLocal: '2026-11-15T07:00:00',
    distanceM: 40000,
    durationS: 4800,
    avgHr: 140,
    elevationGainM: 300,
    paceS: null,
    speedKmh: 30,
    weather: null,
  };

  it("cycling row shows km/h not pace and '—' without weather", () => {
    render(<ActivityRows items={[base]} onOpen={() => {}} />);
    expect(screen.getByText('30,0 km/h')).toBeInTheDocument();
    expect(screen.queryByText(/\/km/)).not.toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /pedal/i })).getByText('—')).toBeInTheDocument();
  });

  it('clicking a row opens it', () => {
    const onOpen = vi.fn();
    render(<ActivityRows items={[{ ...base, id: 7, name: 'Longão', group: 'running', paceS: 330, speedKmh: null }]} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /longão/i }));
    expect(onOpen).toHaveBeenCalledWith(7);
  });
});

describe('BodyForm', () => {
  it("accepts '74,2' and submits with only weight", () => {
    const onSubmit = vi.fn();
    render(<BodyForm now="2026-11-18T07:05" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Peso'), { target: { value: '74,2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar medição' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 74.2, fatPct: null, measuredAt: '2026-11-18T07:05' }));
  });

  it('blocks submit without weight', () => {
    const onSubmit = vi.fn();
    render(<BodyForm now="2026-11-18T07:05" onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar medição' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Informe o peso.')).toBeInTheDocument();
  });
});

describe('RaceForm', () => {
  it('typing target 1:50:00 fills pace 5:13', () => {
    render(<RaceForm onSubmit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Tempo-alvo'), { target: { value: '1:50:00' } });
    expect(screen.getByLabelText('Pace-alvo')).toHaveValue('5:13');
  });

  it('typing pace 5:13 fills target 1:50:04', () => {
    render(<RaceForm onSubmit={() => {}} />);
    fireEvent.change(screen.getByLabelText('Pace-alvo'), { target: { value: '5:13' } });
    expect(screen.getByLabelText('Tempo-alvo')).toHaveValue('1:50:04');
  });
});

describe('RaceForm result', () => {
  it('editing a past race offers a result field and submits it', () => {
    const onSubmit = vi.fn();
    render(<RaceForm withResult initial={{ name: 'Meia', date: '2026-10-01', distanceM: 21097.5, targetS: 6600 }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Resultado'), { target: { value: '1:49:10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar prova' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ resultS: 6550 }));
  });
});

describe('chart styling', () => {
  it('ZoneGradientDefs renders the four zone stops bottom to top', () => {
    const { container } = render(
      <svg>
        <ZoneGradientDefs id="t" vertical />
      </svg>,
    );
    const g = container.querySelector('linearGradient#t')!;
    const stops = g.querySelectorAll('stop');
    expect(stops).toHaveLength(4);
    expect([...stops].map((s) => s.getAttribute('stop-color'))).toEqual(['var(--color-z2)', 'var(--color-z3)', 'var(--color-zone-amber)', 'var(--color-z5)']);
    expect(g).toHaveAttribute('x1', '0');
    expect(g).toHaveAttribute('y1', '1');
    expect(g).toHaveAttribute('x2', '0');
    expect(g).toHaveAttribute('y2', '0');
  });
});

describe('TopBar', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the long date and a labeled sync button', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T21:51:00Z'));
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TopBar overview={undefined} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('quarta-feira, 18 de novembro')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sincronizar agora' })).toHaveTextContent('Sincronizar');
    expect(screen.getByRole('button', { name: 'Sincronizar agora' })).toHaveClass('bg-ink', 'min-h-10');
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('page-title');
    // The period and sport filters live with the analysis they filter, not in the header.
    expect(screen.queryByRole('radiogroup', { name: 'Período' })).not.toBeInTheDocument();
  });

  it('shows the sync status in the header for screens without the sidebar', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const sync = { authError: false, keyExpiresOn: null, streams: [{ stream: 'daily', backfillDone: false, progressPct: 8, reachedOn: '2026-09-30', lastRecentAt: '2026-11-18T21:51:00Z', lastError: null }] };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TopBar overview={{ sync, today: '2026-11-18' } as unknown as OverviewDTO} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Sincronizado às 18:51 · histórico: Resumos diários desde 30/09/26 (etapa 1 de 1)')).toBeInTheDocument();
  });
});

describe('analysis filters', () => {
  it('head the analysis section and report period and sport changes', () => {
    const onPeriod = vi.fn();
    const onSport = vi.fn();
    render(<AnalysisFilters period="30d" sport="all" onPeriod={onPeriod} onSport={onSport} />);
    expect(screen.getByRole('heading', { name: 'Análise dos treinos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '1A' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Corrida' }));
    expect(onPeriod).toHaveBeenCalledWith('1y');
    expect(onSport).toHaveBeenCalledWith('running');
  });
});

describe('changing a dashboard filter', () => {
  it('keeps the scroll where the filter is and the period/sport not touched', () => {
    const nav = filterNavigation({ period: '7d' });
    expect(nav).toMatchObject({ replace: true, resetScroll: false });
    expect(nav.search({ period: '30d', sport: 'running' })).toEqual({ period: '7d', sport: 'running' });
  });
});

describe('efficiency chart', () => {
  it('shows a dot when there is a single week, so the chart is not blank', () => {
    expect(efDot(1)).not.toBe(false);
    expect(efDot(5)).toBe(false);
  });
});

describe('TodayTile', () => {
  // Synthetic reading; only the fields the tile draws.
  const weather = {
    city: 'Cidade Teste',
    current: { time: '2026-11-18T18:00', code: 1, tempC: 24, apparentC: 26, humidity: 58, windKmh: 9, rainProb: 10, uv: 3, score: 80 },
    hourly24: [],
    daily7: [],
    window: null,
    badge: 'great',
    fetchedAt: '2026-11-18T21:00:00Z',
  } as unknown as WeatherDTO;

  it('is a calm colored tile with no tertiary text', () => {
    const client = new QueryClient();
    client.setQueryData(['weather'], weather);
    render(
      <QueryClientProvider client={client}>
        <TodayTile wide={false} />
      </QueryClientProvider>,
    );
    const tile = screen.getByRole('heading', { name: 'Hoje para treinar ao ar livre' }).closest('.tile')!;
    expect(tile).toHaveClass('tile-tone', 'tone-calm');
    expect(screen.getByText('24°')).toHaveClass('num-tone');
    // The tint over the tile's wash would drop the verdict below 4.5:1 on the dark theme: no tint here.
    expect(screen.getByText('Ótimo para treinar agora')).toHaveClass('bg-transparent');
    expect(tile.innerHTML).not.toMatch(/text-ink-3/);
  });
});

describe('weather badge', () => {
  it('names each outdoor verdict and gives it a status tone', () => {
    expect(BADGE).toEqual({
      great: { label: 'Ótimo para treinar', tone: 'good' },
      good: { label: 'Bom para treinar', tone: 'warn' },
      poor: { label: 'Ruim para treinar', tone: 'bad' },
    });
  });
});

describe('KeyBanner', () => {
  it('shows expiry banner when key expires in 10 days', () => {
    render(<KeyBanner authError={false} keyExpiresOn="2026-11-28" today="2026-11-18" />);
    expect(screen.getByRole('alert')).toHaveTextContent('expira em 10 dias');
  });
  it('shows rejected-key banner on auth error', () => {
    render(<KeyBanner authError keyExpiresOn={null} today="2026-11-18" />);
    expect(screen.getByRole('alert')).toHaveTextContent('A Garmin recusou a chave');
  });
  it('paints the banner with the warning tint token', () => {
    render(<KeyBanner authError keyExpiresOn={null} today="2026-11-18" />);
    expect(screen.getByRole('alert')).toHaveClass('bg-warn-tint');
  });
  it('renders nothing when all is fine', () => {
    const { container } = render(<KeyBanner authError={false} keyExpiresOn="2027-11-28" today="2026-11-18" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('page headers', () => {
  afterEach(() => vi.unstubAllGlobals());
  const pending = (ui: React.ReactNode) => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    return render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
  };

  it('Provas has a page title and a line of support, like the other pages', () => {
    pending(<RacesPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Provas' })).toHaveClass('page-title');
    expect(screen.getByText('Cadastre a próxima prova e acompanhe as anteriores.')).toBeInTheDocument();
  });

  it('Configurações has them too, even while the settings load', () => {
    pending(<SettingsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toHaveClass('page-title');
    expect(screen.getByText('Clima, chave da Garmin, aparência e sessão deste aparelho.')).toBeInTheDocument();
  });

  it('keeps every tile of Provas neutral', () => {
    const { container } = pending(<RacesPage />);
    expect(container.querySelectorAll('.tile').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.tile-tone, .tile-hero')).toHaveLength(0);
  });
});
