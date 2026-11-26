import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BodyDTO } from '../../src/shared/api-types';
import { BodyData } from '../../src/web/features/body/BodyData';
import { BodyKpis } from '../../src/web/features/body/BodyKpis';
import { BodyVsTraining } from '../../src/web/features/body/BodyVsTraining';
import { ReferenceRanges } from '../../src/web/features/body/ReferenceRanges';
import { Segments } from '../../src/web/features/body/Segments';
import { YearByYear } from '../../src/web/features/body/YearByYear';
import { ComparisonTable } from '../../src/web/features/body/ComparisonTable';
import { RecompositionChart } from '../../src/web/features/body/RecompositionChart';
import { ScoreCard } from '../../src/web/features/body/ScoreCard';
import { SinceCard } from '../../src/web/features/body/SinceCard';

let id = 0;
export function b(measuredAt: string, over: Partial<BodyDTO> = {}): BodyDTO {
  return {
    id: ++id, measuredAt, weightKg: 71, note: null, source: 'fitdays', extras: null,
    fatPct: null, visceralFat: null, bmi: null, muscleKg: null, boneKg: null, bmrKcal: null, bodyAge: null, waterPct: null, skeletalMusclePct: null, proteinPct: null,
    subcutaneousFatPct: null, fatMassKg: null, fatFreeMassKg: null, skeletalMuscleKg: null, muscleRatePct: null, proteinMassKg: null, waterKg: null, asmi: null,
    bodyScore: null, obesityPct: null, targetWeightKg: null, weightControlKg: null, fatControlKg: null, muscleControlKg: null,
    ...over,
  };
}

const history = [
  b('2020-11-04T12:01', { weightKg: 82.9, fatPct: 18.9, muscleKg: 63.1 }),
  b('2021-02-01T07:00', { weightKg: 79, fatPct: 17, muscleKg: 61 }),
  b('2026-08-14T07:00', { weightKg: 71.8, fatPct: 9.5, muscleKg: 61.6, subcutaneousFatPct: 6.8 }),
  b('2026-11-06T07:17', { weightKg: 71.6, fatPct: 9.4, muscleKg: 60.8, subcutaneousFatPct: 6.8, bodyScore: 85 }),
  b('2026-11-13T08:10', { weightKg: 71, fatPct: 8.8, fatMassKg: 6.2, muscleKg: 60.3, subcutaneousFatPct: 6.3, bodyScore: 85, bodyAge: 43, visceralFat: 1, bmrKcal: 1767 }),
];

describe('ScoreCard', () => {
  it('is hidden without a body score', () => {
    const { container } = render(<ScoreCard rows={[b('2020-11-04T12:01')]} animate={false} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('shows the score out of 100 with body age, visceral and BMR', () => {
    render(<ScoreCard rows={history} animate={false} />);
    expect(screen.getByRole('img', { name: 'Pontuação corporal 85 de 100' })).toBeInTheDocument();
    expect(screen.getByText(/Idade corporal 43/)).toBeInTheDocument();
  });
});

describe('ScoreCard as the hero of Composição', () => {
  it('paints the body score as the hero, in one ink', () => {
    render(<ScoreCard rows={history} animate={false} />);
    const hero = screen.getByRole('heading', { name: 'Pontuação corporal' }).closest('.tile')!;
    expect(hero).toHaveClass('tile-hero');
    expect(hero.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)/);
  });

  it('draws the ring in the hero ink, with no gradient of its own', () => {
    render(<ScoreCard rows={history} animate={false} />);
    const ring = screen.getByRole('img', { name: 'Pontuação corporal 85 de 100' });
    expect(ring.querySelector('linearGradient')).toBeNull();
    expect([...ring.querySelectorAll('circle')].map((c) => c.getAttribute('stroke'))).toEqual(['currentColor', 'currentColor']);
    expect(screen.getByText('85').parentElement).toHaveClass('num-hero');
    // narrow tile: the facts go under the ring instead of being squeezed beside it
    expect(ring.parentElement).toHaveClass('flex-wrap');
  });

  it('still shows the one-year change, with its sign', () => {
    const rows = [b('2025-11-01T07:00', { bodyScore: 80 }), ...history];
    render(<ScoreCard rows={rows} animate={false} />);
    expect(screen.getByText('+5')).toBeInTheDocument();
  });
});

describe('BodyKpis as colored tiles', () => {
  it('colors the four headline metrics, each with its tone', () => {
    const { container } = render(<BodyKpis rows={history} />);
    for (const [label, tone] of [
      ['Peso', 'calm'],
      ['Gordura corporal', 'pink'],
      ['Gordura subcutânea', 'amber'],
      ['Massa muscular', 'blue'],
    ] as const)
      expect(screen.getByRole('group', { name: label })).toHaveClass('tile-tone', `tone-${tone}`);
    expect(container.querySelectorAll('.tile-tone')).toHaveLength(4);
    expect(container.innerHTML).not.toMatch(/text-ink-3/);
  });

  it('writes the number big and draws the trend line in ink', () => {
    const { container } = render(<BodyKpis rows={history} />);
    expect(within(screen.getByRole('group', { name: 'Peso' })).getByText('71,0')).toHaveClass('num-tone');
    for (const line of container.querySelectorAll('polyline')) expect(line).toHaveAttribute('stroke', 'var(--color-ink)');
  });

  it('keeps the better/worse colors of the deltas inside the colored tiles', () => {
    render(<BodyKpis rows={history} />);
    const fat = screen.getByRole('group', { name: 'Gordura corporal' });
    expect(within(fat).getByTestId('delta-prev')).toHaveClass('text-good-ink');
    const muscle = screen.getByRole('group', { name: 'Massa muscular' });
    expect(within(muscle).getByTestId('delta-prev')).toHaveClass('text-bad-ink');
  });
});

describe('SinceCard', () => {
  it('shows first → last weight and the fat-share sentence', () => {
    render(<SinceCard rows={history} />);
    expect(screen.getByText('82,9 → 71,0')).toBeInTheDocument();
    expect(screen.getByText('Dos 11,9 kg que saíram, 80% foram gordura.')).toBeInTheDocument();
  });
});

describe('BodyKpis', () => {
  it('shows vs anterior / 3 meses / 1 ano with — when there is no baseline', () => {
    render(<BodyKpis rows={history} />);
    const weight = screen.getByRole('group', { name: 'Peso' });
    expect(within(weight).getByText('71,0')).toBeInTheDocument();
    expect(within(weight).getByTestId('delta-prev')).toHaveTextContent('−0,6');
    expect(within(weight).getByTestId('delta-3m')).toHaveTextContent('−0,8');
    expect(within(weight).getByTestId('delta-1y')).toHaveTextContent('—');
  });
});

describe('ComparisonTable', () => {
  it('marks a fat drop as good and a muscle drop as bad', () => {
    render(<ComparisonTable rows={history} />);
    const fat = screen.getByRole('row', { name: /Gordura/ });
    expect(within(fat).getAllByText('−0,6')[0]).toHaveAttribute('data-trend', 'good');
    const muscle = screen.getByRole('row', { name: /Massa muscular/ });
    expect(within(muscle).getAllByText('−0,5')[0]).toHaveAttribute('data-trend', 'bad');
  });
});

describe('RecompositionChart', () => {
  it('renders one area group per period without gaps over 60 days', () => {
    render(<RecompositionChart rows={history} />);
    expect(screen.getAllByTestId('recomp-seg')).toHaveLength(4); // 2020-11 | 2021-02 (89 days) | 2026-08 | 2026-11 (84 days)
  });
});

describe('BodyVsTraining', () => {
  it('shows the computed sentence when the pattern is clear', () => {
    const add = (iso: string, d: number) => new Date(Date.parse(`${iso}:00Z`) + d * 864e5).toISOString().slice(0, 16);
    const mondays = Array.from({ length: 13 }, (_, i) => add('2026-08-17T07:00', i * 7));
    let fat = 12;
    const rows = mondays.map((m, i) => {
      const r = b(m, { fatPct: Number(fat.toFixed(2)) });
      fat += i % 2 ? 0.2 : -0.3;
      return r;
    });
    const weeks = mondays.slice(0, 12).map((m, i) => ({ weekStart: m.slice(0, 10), running: i % 2 ? 20 : 80 }));
    render(<BodyVsTraining rows={rows} weeks={weeks} now={new Date('2026-11-18T12:00:00Z')} />);
    expect(screen.getByText('Nos períodos com mais km por semana, sua gordura tende a cair.')).toBeInTheDocument();
  });
});

describe('Segments', () => {
  const seg = (kg: number) => ({ kg, pct: 121.6, label: 'Alto' });
  it('is hidden when the latest measurement has no segments', () => {
    const { container } = render(<Segments rows={[b('2026-11-13T08:10')]} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('shows the right/left balance', () => {
    const extras = { ranges: {}, muscleSegments: { rightArm: seg(3.8), leftArm: seg(3.8), trunk: seg(28.2), rightLeg: seg(10.6), leftLeg: seg(10.6) }, fatSegments: { trunk: { kg: 3.8, pct: 90, label: 'Padrão' } } };
    render(<Segments rows={[b('2026-11-13T08:10', { extras })]} />);
    expect(screen.getAllByText('equilíbrio D/E 100%')).toHaveLength(2);
  });
  it('colours each segment by the label the scale gave it', () => {
    const m = { rightArm: seg(3.8), leftArm: { kg: 3.8, pct: 120, label: 'Padrão' }, trunk: { kg: 28.2, pct: 113.6, label: 'Alto' }, rightLeg: { kg: 10, pct: 95, label: 'Baixo' }, leftLeg: seg(10.6) };
    const { container } = render(<Segments rows={[b('2026-11-13T08:10', { extras: { ranges: {}, muscleSegments: m } })]} />);
    const fill = (part: string) => container.querySelector(`[data-part="${part}"]`)?.getAttribute('fill');
    expect(fill('trunk')).toBe('var(--color-z3)');
    expect(fill('leftArm')).toBe('var(--color-z2)');
    expect(fill('rightLeg')).toBe('var(--color-warn)');
  });
});

describe('YearByYear', () => {
  it('lists one row per year', () => {
    render(<YearByYear rows={history} />);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3); // header + 2020, 2021, 2026
  });
});

describe('ReferenceRanges', () => {
  it('lists only metrics that have a range in the latest measurement', () => {
    const extras = { ranges: { weightKg: [56, 75.7] as [number, number], boneKg: [3.2, 4] as [number, number] } };
    render(<ReferenceRanges rows={[b('2026-11-13T08:10', { boneKg: 4.3, extras })]} />);
    expect(screen.getByText('Peso')).toBeInTheDocument();
    expect(screen.getByText('Massa óssea')).toBeInTheDocument();
    expect(screen.queryByText('Massa muscular')).not.toBeInTheDocument();
  });
});

describe('BodyData', () => {
  it('shows the latest 20 and "Ver todas" reveals the rest', () => {
    const many = Array.from({ length: 25 }, (_, i) => b(`2026-0${(i % 9) + 1}-${String(i + 1).padStart(2, '0')}T07:00`));
    render(<BodyData rows={many} onEdit={() => {}} onDelete={() => {}} />);
    expect(screen.getAllByRole('button', { name: 'Editar medição' })).toHaveLength(20);
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas (25)' }));
    expect(screen.getAllByRole('button', { name: 'Editar medição' })).toHaveLength(25);
  });
});

describe('BodyVsTraining gaps', () => {
  it('breaks the fat line where measurements are more than 60 days apart', () => {
    const rows = [b('2026-05-01T07:00', { fatPct: 9 }), b('2026-05-20T07:00', { fatPct: 8.6 }), b('2026-08-05T07:00', { fatPct: 10 }), b('2026-08-20T07:00', { fatPct: 11 })];
    render(<BodyVsTraining rows={rows} weeks={[]} now={new Date('2026-11-18T12:00:00Z')} />);
    expect(screen.getAllByTestId('bvt-fat-seg')).toHaveLength(2);
  });
});
