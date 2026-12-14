import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { LayoutChoice } from '../../src/web/features/settings/LayoutChoice';
import { BodyFocus, Daily, Focus, Spending } from '../../src/web/Focus';
import { LayoutContext, layoutFor, parseLayouts } from '../../src/web/lib/layout';
import type { BodyDTO, OverviewDTO } from '../../src/shared/api-types';

afterEach(() => vi.unstubAllGlobals());

it('defaults to Gazeta and ignores invalid or unknown preferences', () => {
  for (const value of [null, '{', 'null', '{"default":"x","areas":{"fin":"bad"}}']) {
    expect(layoutFor(parseLayouts(value), '/financeiro')).toBe('gazeta');
  }
});

it('preserves explicit choices when the general layout changes', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, v: string) => store.set(key, v),
  });
  render(<LayoutChoice />);
  fireEvent.change(screen.getByLabelText('Financeiro'), { target: { value: 'zonas' } });
  fireEvent.click(screen.getByRole('radio', { name: /Órbita/ }));
  const prefs = parseLayouts(store.get('sports-layouts') ?? null);
  expect(layoutFor(prefs, '/financeiro')).toBe('zonas');
  expect(layoutFor(prefs, '/composicao')).toBe('orbita');
  expect(layoutFor(prefs, '/')).toBe('orbita');
  fireEvent.change(screen.getByLabelText('Financeiro'), { target: { value: '' } });
  expect(layoutFor(parseLayouts(store.get('sports-layouts') ?? null), '/financeiro')).toBe('orbita');
  expect(store.has('sports-theme')).toBe(false);
});

it('keeps a layout for this session when storage is blocked', () => {
  const blocked = () => {
    throw Error('unavailable');
  };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
  render(<LayoutChoice />);
  fireEvent.click(screen.getByRole('radio', { name: 'Pista' }));
  expect(screen.getByRole('radio', { name: 'Pista' })).toBeChecked();
});

const sampleOverview = {
  today: '2026-12-13',
  race: {
    id: 1,
    name: 'Meia do Parque',
    date: '2027-04-18',
    distanceM: 21100,
    targetS: 5880,
    daysLeft: 28,
    estimateS: 5805,
    estimate4wAgoS: 5935,
    longestRunM: 18400,
    kmAtTargetPaceThisWeek: 11.2,
    weeklyEstimates: [],
  },
  training: {
    weeklyVolume: [],
    load: { acute: 420, chronic: 368, ratio: 1.14, label: 'productive' },
    efficiency: [],
  },
  body: { latestAt: null, daysSince: null, latest: null, previous: null },
  vitals: {
    bodyBattery: { latest: 74, at: null, todayMax: 92, max7dAvg: 86 },
    sleep: { date: '2026-12-13', totalS: 27720, score: 84, deepS: 5880, lightS: 15120, remS: 6720, awakeS: 1080 },
    restingHr: { value: 48, series14d: [] },
    hrv: { value: 68, weeklyAvg: 64, status: 'BALANCED', series14d: [] },
    vo2max: { value: 54, date: '2026-12-12' },
    steps: { today: 8420, avg7d: 9550, series7d: [{ date: '2026-12-12', value: 10200 }, { date: '2026-12-13', value: 8420 }] },
  },
  sync: { streams: [], authError: false, keyExpiresOn: null },
} as unknown as OverviewDTO;

const sampleBody = {
  id: 1,
  measuredAt: '2026-12-13 07:10',
  weightKg: 74.2,
  note: null,
  source: 'fitdays',
  extras: null,
  fatPct: 15.4,
  visceralFat: 6,
  bmi: 23.1,
  muscleKg: 60.4,
  boneKg: 3.1,
  bmrKcal: 1790,
  bodyAge: 29,
  waterPct: 61.8,
  skeletalMusclePct: 48.2,
  proteinPct: 19.1,
  subcutaneousFatPct: 13.1,
  fatMassKg: 11.4,
  fatFreeMassKg: 62.8,
  skeletalMuscleKg: 35.8,
  muscleRatePct: 81.4,
  proteinMassKg: 14.2,
  waterKg: 45.9,
  asmi: 8.1,
  bodyScore: 86,
  obesityPct: 5,
  targetWeightKg: 73,
  weightControlKg: -1.2,
  fatControlKg: -1.2,
  muscleControlKg: 0,
} satisfies BodyDTO;

const sampleSpending = [
  { category: 'Moradia', total: 2100 },
  { category: 'Mercado', total: 1760 },
  { category: 'Saúde', total: 970 },
];

it('accepts Chronograph and Monolith in parseLayouts and LayoutChoice', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, v: string) => store.set(key, v),
  });
  const parsed = parseLayouts('{"default":"chronograph","areas":{"/financeiro":"monolith"}}');
  expect(layoutFor(parsed, '/')).toBe('chronograph');
  expect(layoutFor(parsed, '/financeiro')).toBe('monolith');

  render(<LayoutChoice />);
  fireEvent.click(screen.getByRole('radio', { name: /Chronograph/ }));
  expect(parseLayouts(store.get('sports-layouts') ?? null).default).toBe('chronograph');
  fireEvent.click(screen.getByRole('radio', { name: /Monolith/ }));
  expect(parseLayouts(store.get('sports-layouts') ?? null).default).toBe('monolith');
  expect(store.has('sports-theme')).toBe(false);
});

it('renders Chronograph hardware deck and mixer with real metrics', () => {
  const { container } = render(
    <LayoutContext.Provider value="chronograph">
      <Daily o={sampleOverview} />
      <BodyFocus m={sampleBody} />
      <Spending rows={sampleSpending} colorOf={() => '#ff5c1a'} />
      <Focus label="Provas" poster={['Próximas', 2, '', 'Calendário']} />
    </LayoutContext.Provider>,
  );
  expect(container.querySelector('.chrono-deck')).not.toBeNull();
  expect(container.querySelector('.chrono-ecg canvas')).not.toBeNull();
  expect(container.querySelectorAll('.chrono-led')).toHaveLength(20);
  expect(container.querySelector('.chrono-mixer')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Mercado/ }));
  expect(screen.getAllByText(/1\.760/).length).toBeGreaterThanOrEqual(1);
});

it('renders Monolith Swiss matrix and interactive 100-dot waffle', () => {
  const { container } = render(
    <LayoutContext.Provider value="monolith">
      <Daily o={sampleOverview} />
      <BodyFocus m={sampleBody} />
      <Spending rows={sampleSpending} colorOf={() => '#0047ff'} />
    </LayoutContext.Provider>,
  );
  expect(container.querySelector('.mono-matrix')).not.toBeNull();
  expect(container.querySelectorAll('.mono-waffle-dot')).toHaveLength(100);
  fireEvent.click(screen.getAllByRole('button', { name: /Mercado/ })[0]!);
  expect(screen.getByText(/1\.760/)).toBeInTheDocument();
});

it('keeps Gazeta and Zonas 2 returning null in Focus helpers', () => {
  for (const l of ['gazeta', 'zonas'] as const) {
    const { container } = render(
      <LayoutContext.Provider value={l}>
        <Daily o={sampleOverview} />
        <BodyFocus m={sampleBody} />
        <Spending rows={sampleSpending} colorOf={() => '#000'} />
      </LayoutContext.Provider>,
    );
    expect(container).toBeEmptyDOMElement();
  }
});
