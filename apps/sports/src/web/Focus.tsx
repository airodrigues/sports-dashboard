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
  if (layout === 'chronograph') return <ChronoDaily o={o} />;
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
  if (layout === 'chronograph') return <ChronoBody m={m} />;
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
  if (layout !== 'orbita' && layout !== 'pista' && layout !== 'chronograph' && layout !== 'monolith') return null;
  const positive = rows
    .map((r) => ({ ...r, n: 'total' in r ? r.total : r.amount }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  const sum = positive.reduce((s, r) => s + r.n, 0);
  if (!sum) return null;
  if (layout === 'chronograph') return <ChronoMixer positive={positive} sum={sum} colorOf={colorOf} />;
  if (layout === 'monolith') return <MonoWaffle positive={positive} sum={sum} colorOf={colorOf} />;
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
  if (layout === 'chronograph') return <ChronoPlate label={label} poster={poster} />;
  if (layout === 'monolith') return <MonoMatrix label={label} entries={entries} poster={poster} />;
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

function ecgWave(t: number) {
  const p = ((t % 1) + 1) % 1;
  if (p < 0.12) return Math.sin((p / 0.12) * Math.PI) * 0.16;
  if (p < 0.2) return 0;
  if (p < 0.24) return -0.18;
  if (p < 0.29) return 0.95;
  if (p < 0.34) return -0.32;
  if (p < 0.48) return 0;
  if (p < 0.64) return Math.sin(((p - 0.48) / 0.16) * Math.PI) * 0.26;
  return 0;
}

function EcgCanvas({ bpm }: { bpm: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = cv.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rate = Math.max(35, Math.min(120, bpm ?? 60)) / 60;
    let phase = 0;
    let raf = 0;
    const draw = () => {
      const w = cv.width,
        h = cv.height,
        mid = h * 0.58;
      ctx!.clearRect(0, 0, w, h);
      ctx!.strokeStyle = getComputedStyle(cv).color || '#5eead4';
      ctx!.lineWidth = 1.8;
      ctx!.beginPath();
      for (let x = 0; x < w; x++) {
        const y = mid - ecgWave(x / 90 - phase) * (h * 0.42);
        if (x === 0) ctx!.moveTo(x, y);
        else ctx!.lineTo(x, y);
      }
      ctx!.stroke();
      if (!reduced) {
        phase = (phase + 0.008 * rate) % 1;
        raf = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [bpm]);
  return (
    <div className="chrono-ecg chrono-oled">
      <canvas ref={ref} width={220} height={42} aria-hidden />
    </div>
  );
}

function ChronoDaily({ o }: { o: OverviewDTO }) {
  const v = o.vitals,
    b = v.bodyBattery,
    r = o.race,
    s = v.steps;
  const bbPct = Math.min(100, Math.max(0, b.latest ?? 0));
  const lit = Math.round((bbPct / 100) * 20);
  const ratio = o.training.load.ratio;
  const norm = ratio == null ? 0.5 : Math.min(1, Math.max(0, ratio / 1.6));
  const angle = (-90 + norm * 180) * (Math.PI / 180);
  const nx = 55 + 34 * Math.sin(angle),
    ny = 52 - 34 * Math.cos(angle);
  const frac = r ? ringFraction(r.daysLeft) : 0;
  return (
    <section className="chrono-deck" aria-label="Instrumentos de telemetria">
      <div className="chrono-mod">
        <div className="chrono-head">
          <span>FC REP / HRV</span>
          <b>{v.hrv.value != null ? `${Math.round(v.hrv.value)} MS` : '—'}</b>
        </div>
        <div className="chrono-val">
          {num(v.restingHr.value)} <em>BPM</em>
        </div>
        <EcgCanvas bpm={v.restingHr.value} />
      </div>

      <div className="chrono-mod">
        <div className="chrono-head">
          <span>BODY BATTERY</span>
          <b>PICO {num(b.todayMax)}</b>
        </div>
        <div className="chrono-val">
          {num(b.latest)} <em>/100</em>
        </div>
        <div className="chrono-leds" role="img" aria-label={`Body Battery ${num(b.latest)} de 100`}>
          {Array.from({ length: 20 }, (_, i) => (
            <span key={i} className={`chrono-led ${i < lit ? (i < 6 ? 'is-low' : i < 14 ? 'is-mid' : 'is-hi') : ''}`} />
          ))}
        </div>
      </div>

      <div className="chrono-mod">
        <div className="chrono-head">
          <span>VO2 &amp; CARGA</span>
          <b>{ratio == null ? '—' : `RAZÃO ${formatNumber(ratio, 2)}`}</b>
        </div>
        <div className="chrono-dial-row">
          <div className="chrono-val">
            {num(v.vo2max.value)} <em>ML/KG</em>
          </div>
          <svg viewBox="0 0 110 60" className="chrono-arc" aria-hidden>
            <path d="M 13 52 A 42 42 0 0 1 97 52" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="7" strokeLinecap="round" />
            <path d="M 13 52 A 42 42 0 0 1 83 22" fill="none" stroke="var(--color-good-ink)" strokeWidth="7" strokeLinecap="round" />
            <line x1="55" y1="52" x2={nx.toFixed(1)} y2={ny.toFixed(1)} stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="55" cy="52" r="4" fill="currentColor" />
          </svg>
        </div>
      </div>

      <div className="chrono-mod">
        <div className="chrono-head">
          <span>{r ? 'CRONÓGRAFO' : 'PASSOS HOJE'}</span>
          <b>{r ? r.name : `MÉD ${num(s?.avg7d)}`}</b>
        </div>
        <div className="chrono-dial-row">
          <div className="chrono-val">
            {r ? r.daysLeft : num(s?.today)} <em>{r ? 'DIAS' : 'PASSOS'}</em>
          </div>
          <svg viewBox="0 0 64 64" className="chrono-tachy" aria-hidden>
            <circle cx="32" cy="32" r="25" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="5" />
            <circle
              cx="32"
              cy="32"
              r="25"
              fill="none"
              stroke="var(--brand)"
              strokeWidth="5"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.round((r ? frac : Math.min(1, (s?.today ?? 0) / Math.max(1, s?.avg7d ?? 10000))) * 100)} 100`}
              transform="rotate(-90 32 32)"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}

function ChronoBody({ m }: { m: BodyDTO }) {
  const specs = [
    ['PESO', `${num(m.weightKg, 1)} kg`],
    ['GORDURA', m.fatPct != null ? `${num(m.fatPct, 1)}%` : '—'],
    ['ÁGUA', m.waterPct != null ? `${num(m.waterPct, 1)}%` : '—'],
    ['MÚSCULO', m.muscleKg != null ? `${num(m.muscleKg, 1)} kg` : '—'],
  ];
  return (
    <section className="chrono-deck chrono-body" aria-label="Ficha antropométrica">
      <div className="chrono-oled chrono-score-box">
        <span>SCORE</span>
        <strong>{num(m.bodyScore)}</strong>
        <small>DE 100</small>
      </div>
      <div className="chrono-specs">
        {specs.map(([k, val]) => (
          <div key={k} className="chrono-spec">
            <span>{k}</span>
            <strong>{val}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function ChronoMixer({ positive, sum, colorOf }: { positive: { category: string; n: number }[]; sum: number; colorOf: (c: string) => string }) {
  const [active, setActive] = useState(0);
  const top = positive.slice(0, 6);
  const cur = top[Math.min(active, top.length - 1)] ?? positive[0]!;
  const max = top[0]!.n || 1;
  return (
    <section className="chrono-deck chrono-mixer" aria-label="Mixer de categorias">
      <div className="chrono-mixer-head">
        <span>MIXER DE GASTOS // {cur.category}</span>
        <strong>
          {formatBRL(cur.n)} · {num((100 * cur.n) / sum, 1)}%
        </strong>
      </div>
      <div className="chrono-faders">
        {top.map((r, i) => (
          <button key={r.category} type="button" aria-pressed={i === active} onClick={() => setActive(i)} className="chrono-fader">
            <span className="chrono-fader-name">{r.category}</span>
            <span className="chrono-fader-track">
              <span className="chrono-fader-fill" style={{ width: `${Math.max(4, (r.n / max) * 100)}%`, background: colorOf(r.category) }} />
            </span>
            <span className="chrono-fader-val">{formatBRL(r.n)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ChronoPlate({ label, poster }: { label: string; poster: Poster }) {
  return (
    <section className="chrono-deck chrono-plate" aria-label={label}>
      <div className="chrono-head">
        <span>{label}</span>
        <b>{poster[3]}</b>
      </div>
      <div className="chrono-plate-main">
        <strong>
          {poster[1]} <em>{poster[2]}</em>
        </strong>
        <span>{poster[0]}</span>
      </div>
    </section>
  );
}

function MonoMatrix({ label, entries, poster }: { label: string; entries: Metric[]; poster: Poster }) {
  const [selected, pick] = useState(0);
  const a = entries[Math.min(selected, Math.max(0, entries.length - 1))];
  return (
    <section className="mono-matrix" aria-label={label}>
      <div className="mono-poster">
        <span className="mono-kicker">
          {label} // {poster[3]}
        </span>
        <strong>
          {poster[1]}
          {poster[2] && <em>{poster[2]}</em>}
        </strong>
        <b>{poster[0]}</b>
      </div>
      {entries.length > 0 && a && (
        <div className="mono-inspector">
          <div className="mono-tabs">
            {entries.map(([name], i) => (
              <button key={name} type="button" aria-pressed={i === selected} onClick={() => pick(i)}>
                {name}
              </button>
            ))}
          </div>
          <div className="mono-readout">
            <div>
              <span>{a[0]}</span>
              <strong>
                {a[2]} <em>{a[3]}</em>
              </strong>
            </div>
            <dl>
              <div>
                <dt>{a[4]}</dt>
                <dd>{a[5]}</dd>
              </div>
              <div>
                <dt>{a[6]}</dt>
                <dd>{a[7]}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}

function MonoWaffle({ positive, sum, colorOf }: { positive: { category: string; n: number }[]; sum: number; colorOf: (c: string) => string }) {
  const [selected, pick] = useState(0);
  const dots: { idx: number; cat: string; color: string }[] = [];
  positive.forEach((r, idx) => {
    const count = Math.max(1, Math.round((r.n / sum) * 100));
    for (let k = 0; k < count && dots.length < 100; k++) {
      dots.push({ idx, cat: r.category, color: colorOf(r.category) });
    }
  });
  const last = positive[positive.length - 1]!;
  while (dots.length < 100) dots.push({ idx: positive.length - 1, cat: last.category, color: colorOf(last.category) });
  const cur = positive[Math.min(selected, positive.length - 1)]!;
  return (
    <section className="mono-matrix mono-waffle-wrap" aria-label="Matriz de gastos">
      <div className="mono-waffle-box">
        <span className="mono-kicker">MATRIZ WAFFLE · 100 PONTOS = 100% DOS GASTOS</span>
        <div className="mono-waffle" role="group" aria-label="Distribuição por categoria">
          {dots.map((d, i) => (
            <button
              key={i}
              type="button"
              title={d.cat}
              aria-label={d.cat}
              onClick={() => pick(d.idx)}
              className="mono-waffle-dot"
              style={{ background: d.color, opacity: d.idx === selected ? 1 : 0.72 }}
            />
          ))}
        </div>
      </div>
      <div className="mono-inspector">
        <div className="mono-tabs">
          {positive.slice(0, 6).map((r, i) => (
            <button key={r.category} type="button" aria-pressed={i === selected} onClick={() => pick(i)}>
              {r.category}
            </button>
          ))}
        </div>
        <div className="mono-readout">
          <div>
            <span>{cur.category}</span>
            <strong>{num((100 * cur.n) / sum, 1)}%</strong>
          </div>
          <dl>
            <div>
              <dt>Gasto na categoria</dt>
              <dd>{formatBRL(cur.n)}</dd>
            </div>
            <div>
              <dt>Soma positiva</dt>
              <dd>{formatBRL(sum)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
