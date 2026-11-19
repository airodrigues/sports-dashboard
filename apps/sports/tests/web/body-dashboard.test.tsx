import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BodyDTO } from '../../src/shared/api-types';
import { BodyKpis } from '../../src/web/features/body/BodyKpis';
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
