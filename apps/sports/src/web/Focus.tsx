import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { BodyDTO, OverviewDTO } from '../shared/api-types';
import { useLayout } from './lib/layout';
import { ringFraction, RACE_CYCLE_DAYS } from './features/race/RaceRing';
import { useState, useRef, useEffect } from 'react';
import {
  ChevronRight,
  ArrowDownRight,
  Moon,
  BatteryMedium,
  Flag,
  Footprints,
  Activity,
  Scale,
  Droplets,
  HeartPulse,
  CircleDot,
} from 'lucide-react';
import { formatBRL, formatNumber, formatHm } from './lib/ui-format';

type Metric = [
  name: string,
  percent: number | null,
  value: string | number,
  unit: string,
  firstLabel: string,
  firstValue: string,
  secondLabel: string,
  secondValue: string,
  icon: LucideIcon,
  color?: string,
];
type Poster = [title: string, value: string | number, unit: string, caption: string];
type Category = { category: string } & ({ total: number } | { amount: number });

const num = (v: number | null | undefined, d = 0) => (v == null ? '—' : formatNumber(v, d));
const ramp = ['#42cfef', '#9278fe', '#f17da4', '#23c0a1'];
export function Daily({ o }: { o: OverviewDTO }) {
  const layout = useLayout();
  if (layout === 'gazeta' || layout === 'zonas') return null;
  const v = o.vitals,
    b = v.bodyBattery,
    r = o.race,
    s = v.steps;
  const peak = Math.max(0, ...(s?.series7d ?? []).map((x) => x.value || 0));
  return (
    <Focus
      label="Hoje"
      entries={[
        [
          'Body Battery',
          b.latest,
          num(b.latest),
          'de 100',
          'Pico de hoje',
          num(b.todayMax),
          'Média dos picos · 7 dias',
          num(b.max7dAvg),
          BatteryMedium,
        ],
        [
          'Sono',
          v.sleep.score,
          num(v.sleep.score),
          'de 100',
          'Tempo de sono',
          formatHm(v.sleep.totalS),
          'Sono profundo',
          formatHm(v.sleep.deepS),
          Moon,
        ],
        [
          'Passos',
          peak && s?.today != null ? (100 * s.today) / peak : null,
          num(s?.today),
          'passos hoje',
          'Maior contagem · 7 dias',
          num(peak || null),
          'Média anterior · 7 dias',
          num(s?.avg7d),
          Footprints,
        ],
        ...(r
          ? [
              [
                'Prova',
                100 * ringFraction(r.daysLeft),
                r.daysLeft,
                'dias para a prova',
                r.name,
                new Date(r.date + 'T12:00').toLocaleDateString('pt-BR'),
                'Ciclo de preparação',
                RACE_CYCLE_DAYS / 7 + ' semanas',
                Flag,
              ] as Metric,
            ]
          : []),
      ]}
      poster={r ? [r.name, r.daysLeft, 'DIAS', 'Próxima prova'] : ['Passos', num(s?.today), 'HOJE', 'Movimento']}
    />
  );
}
export function BodyFocus({ m }: { m?: BodyDTO }) {
  const layout = useLayout();
  if (!m || layout === 'gazeta' || layout === 'zonas') return null;
  return (
    <Focus
      label="Bioimpedância"
      poster={['Peso atual', num(m.weightKg, 1), 'KG', 'Composição corporal']}
      entries={(
        [
          [
            'Pontuação',
            m.bodyScore,
            num(m.bodyScore),
            'de 100',
            'Idade corporal',
            num(m.bodyAge),
            'Peso',
            num(m.weightKg, 1) + ' kg',
            Activity,
          ],
          [
            'Gordura',
            m.fatPct,
            num(m.fatPct, 1) + '%',
            'do peso',
            'Massa gorda',
            num(m.fatMassKg, 1) + ' kg',
            'Subcutânea',
            num(m.subcutaneousFatPct, 1) + '%',
            Scale,
          ],
          [
            'Água',
            m.waterPct,
            num(m.waterPct, 1) + '%',
            'do peso',
            'Água corporal',
            num(m.waterKg, 1) + ' kg',
            'Peso',
            num(m.weightKg, 1) + ' kg',
            Droplets,
          ],
          [
            'Músculo',
            m.skeletalMusclePct,
            num(m.skeletalMusclePct, 1) + '%',
            'músculo esquelético',
            'Músculo esquelético',
            num(m.skeletalMuscleKg, 1) + ' kg',
            'Massa muscular',
            num(m.muscleKg, 1) + ' kg',
            HeartPulse,
          ],
        ] as Metric[]
      ).filter((a) => a[1] != null)}
    />
  );
}
export function Spending({ rows, colorOf }: { rows: Category[]; colorOf: (name: string) => string }) {
  const layout = useLayout();
  if (layout !== 'orbita' && layout !== 'pista') return null;
  const positive = rows
    .map((r) => ({ ...r, n: 'total' in r ? r.total : r.amount }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  const sum = positive.reduce((s, r) => s + r.n, 0);
  if (!sum) return null;
  const entries: Metric[] = positive.map((r) => [
    r.category,
    (100 * r.n) / sum,
    num((100 * r.n) / sum, 1) + '%',
    'dos gastos positivos',
    'Gasto na categoria',
    formatBRL(r.n),
    'Soma das categorias positivas',
    formatBRL(sum),
    CircleDot,
    colorOf(r.category),
  ]);
  return (
    <Focus label="Categorias" entries={entries} poster={[positive[0]!.category, entries[0]![2], '', 'Maior fatia dos gastos positivos']} />
  );
}
export function Focus({ label, entries = [], poster }: { label: string; entries?: Metric[]; poster: Poster }) {
  const layout = useLayout();
  const [selected, pick] = useState<string>();
  const idx = Math.max(
    0,
    entries.findIndex((entry) => entry[0] === selected),
  );
  if (layout === 'zonas' || layout === 'gazeta') return null;
  const a = entries[idx],
    pct = Math.min(100, Math.max(0, a?.[1] ?? 0));
  const tone = a?.[9] ?? ramp[idx % 4];
  return (
    <>
      {layout === 'orbita' && a && (
        <section className="orbit" style={{ '--glow': tone } as CSSProperties}>
          <div className="choices">
            <small>{label}</small>
            {entries.map(([name, , , , , , , , Icon, c], i) => (
              <button key={name} aria-pressed={idx === i} style={{ '--hue': c ?? ramp[i % 4] } as CSSProperties} onClick={() => pick(name)}>
                <Icon size={19} />
                {name}
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
          <div className="dial" aria-live="polite">
            <svg viewBox="-210 -210 420 420" fill="none" aria-hidden>
              {[202, 186, 154, 125].map((r) => (
                <circle key={r} r={r} stroke="currentColor" opacity=".13" />
              ))}
              {Array.from({ length: 120 }, (_, i) => (
                <path
                  key={i}
                  d={'M0 -185V-' + (i % 5 === 0 ? 167 : 177)}
                  stroke={i < 1.2 * pct ? tone : 'currentColor'}
                  opacity={i < 1.2 * pct ? 1 : 0.22}
                  strokeWidth={i % 5 === 0 ? 2.6 : 1.3}
                  transform={'rotate(' + 3 * i + ')'}
                />
              ))}
              <circle r="142" stroke="currentColor" opacity=".08" strokeWidth="11" />
              <circle
                className="arc"
                r="142"
                pathLength="100"
                stroke={tone}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={pct + ' 100'}
                transform="rotate(-90)"
              />
              <circle r="8" cy="-142" fill={tone} stroke="white" strokeWidth="3" transform={'rotate(' + 3.6 * pct + ')'} />
              <circle r="3" cx="-202" fill={tone} />
              <circle r="3" cx="202" fill={tone} />
            </svg>
            <div>
              <span>{a[0]}</span>
              <b>{a[2]}</b>
              <em>{a[3]}</em>
            </div>
          </div>
          <div className="notes">
            <div>
              {a[4]}
              <b>{a[5]}</b>
            </div>
            <div>
              {a[6]}
              <b>{a[7]}</b>
            </div>
          </div>
        </section>
      )}
      {layout === 'pista' && (
        <div className="print">
          <Index />
          <small>
            <ArrowDownRight />
            {poster[3]}
          </small>
          <strong data-long={String(poster[1]).length > 4 || undefined}>
            {poster[1]} <em>{poster[2]}</em>
          </strong>
          <b>{poster[0]}</b>
          <svg viewBox="0 0 520 295" preserveAspectRatio="xMidYMid slice" aria-hidden>
            {Array.from({ length: 13 }, (_, i) => (
              <rect
                key={i}
                x={-36 + i * 10}
                y={16 + i * 10}
                width={592 - i * 20}
                height={300 - i * 20}
                rx={150 - i * 10}
                transform="rotate(-28 260 145)"
                stroke="currentColor"
                fill="none"
                strokeWidth={i === 9 ? 14 : 3}
              />
            ))}
          </svg>
        </div>
      )}
    </>
  );
}
function Index() {
  const ref = useRef<HTMLDivElement>(null);
  const [heads, set] = useState<HTMLElement[]>([]);
  useEffect(() => {
    const area = ref.current?.closest('main');
    if (!area) return;
    let timer: ReturnType<typeof setTimeout>;
    const scan = () => {
      clearTimeout(timer);
      timer = setTimeout(() => set(Array.from(area.querySelectorAll<HTMLElement>('.stagger h2')).filter((h) => h.textContent)), 45);
    };
    const observer = new MutationObserver((ms) => {
      if (ms.some((m) => !ref.current?.contains(m.target))) scan();
    });
    observer.observe(area, { childList: true, subtree: true, characterData: true });
    scan();
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  return (
    <div className="idx" ref={ref}>
      {heads.map((h, i) => (
        <button
          key={i}
          onClick={() => {
            const t = h.closest<HTMLElement>('.tile') || h;
            t.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
            t.setAttribute('tabindex', '-1');
            t.focus({ preventScroll: true });
          }}
        >
          <span>{String(i + 1).padStart(2, '0')}</span>
          {h.textContent}
          <ChevronRight size={15} />
        </button>
      ))}
    </div>
  );
}
