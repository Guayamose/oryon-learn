import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Button, rng, useWidth, useNarrow, r2, pct } from '@/widgets/kit';
import { logBinomPmf, poissonDraw, Z95 } from './lib';

/*
  Interactivo 4 de m09-l18: contar sucesos raros.
  Pregunta: ¿cuántas muestras hacen falta para estimar una probabilidad p pequeña y qué dice el intervalo cuando
  no aparece ningún suceso?
  Arriba, la distribución exacta de p̂/p con K ~ Bin(N, p) (masa binomial con log Γ). Abajo, 30 réplicas
  simuladas con rng(seed): K se toma de Poi(Np), que dista de Bin(N, p) como mucho p en variación total
  (Barbour y Hall, 1984), y cada una dibuja su intervalo de Wald p̂ ± 1.96·√(p̂(1 − p̂)/N), dividido por p.
*/

const RMAX = 3;
const BINS = 60;
const REPS = 30;
const C_OK = 'var(--viz-1)';
const C_ZERO = 'var(--viz-8)';

const sup = (e: number) => String(e).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]);
const pow10 = (e: number) => {
  let ex = Math.floor(e + 1e-9);
  let m = 10 ** (e - ex);
  if (Number(m.toFixed(1)) >= 10) {
    m /= 10;
    ex += 1;
  }
  return Math.abs(m - 1) < 0.05 ? `10${sup(ex)}` : `${m.toFixed(1)}·10${sup(ex)}`;
};

function Bars({ mass, zero, locale }: { mass: number[]; zero: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, w] = useWidth<HTMLDivElement>(560, 240);
  const H = 150;
  const L = 8;
  const R = 8;
  const T = 8;
  const B = 22;
  const max = Math.max(zero, ...mass, 1e-12);
  const bw = (w - L - R) / BINS;
  const X = (r: number) => r2(L + (r / RMAX) * (w - L - R));
  const Y = (m: number) => r2(T + (1 - m / max) * (H - T - B));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg width={w} height={H} role="img" aria-label={tr("Distribución de la estimación relativa", "Distribution of the relative estimate")}>
        {mass.map((m, j) =>
          m > 0 && j > 0 ? <rect key={j} x={r2(L + j * bw + 0.5)} y={Y(m)} width={r2(Math.max(1, bw - 1))} height={r2(H - B - Y(m))} fill={C_OK} opacity={0.75} /> : null,
        )}
        {zero > 0 && <rect x={r2(L + 0.5)} y={Y(zero)} width={r2(Math.max(2, bw - 1))} height={r2(H - B - Y(zero))} fill={C_ZERO} />}
        <line x1={L} x2={w - R} y1={H - B} y2={H - B} stroke="var(--viz-axis)" strokeWidth={1} />
        <line x1={X(1)} x2={X(1)} y1={T} y2={H - B} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.5} />
        {[0, 1, 2, 3].map((v) => (
          <text key={v} x={X(v)} y={H - 6} textAnchor={v === 0 ? 'start' : v === 3 ? 'end' : 'middle'} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {v === 1 ? 'p̂ = p' : `${v}p`}
          </text>
        ))}
      </svg>
    </div>
  );
}

function Intervals({ reps, locale }: { reps: { r: number; lo: number; hi: number }[]; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, w] = useWidth<HTMLDivElement>(560, 240);
  const rowH = 6;
  const T = 4;
  const H = T + reps.length * rowH + 6;
  const L = 8;
  const R = 8;
  const X = (r: number) => r2(L + (Math.min(RMAX, Math.max(0, r)) / RMAX) * (w - L - R));
  return (
    <div ref={ref} style={{ minWidth: 0 }}>
      <svg width={w} height={H} role="img" aria-label={tr("Intervalos de 30 réplicas", "Intervals from 30 replicates")}>
        <line x1={X(1)} x2={X(1)} y1={0} y2={H - 4} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.5} />
        {reps.map((q, i) => {
          const y = r2(T + i * rowH + rowH / 2);
          const zero = q.r === 0;
          const col = zero ? C_ZERO : q.lo <= 1 && q.hi >= 1 ? C_OK : 'var(--viz-2)';
          return (
            <g key={i}>
              {!zero && <line x1={X(q.lo)} x2={X(q.hi)} y1={y} y2={y} stroke={col} strokeWidth={2} strokeLinecap="round" />}
              <circle cx={X(q.r)} cy={y} r={2.4} fill={col} />
            </g>
          );
        })}
      </svg>
      <div style={{ font: '11px var(--font-sans)', color: 'var(--ink-3)' }}>{tr("Rojo: ningún suceso (intervalo [0, 0]); naranja: intervalo que no contiene p.", "Red: no events (interval [0, 0]); orange: interval that does not contain p.")}</div>
    </div>
  );
}

export default function RareEventCounter({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [lp, setLp] = useState(-4);
  const [lN, setLN] = useState(4);
  const [seed, setSeed] = useState(1);
  const p = 10 ** lp;
  const N = Math.round(10 ** lN);
  const lam = N * p;

  const dist = useMemo(() => {
    const mass = new Array(BINS).fill(0);
    let zero = 0;
    const sd = Math.sqrt(lam * (1 - p));
    const kmax = Math.min(N, Math.ceil(lam + 10 * sd + 10));
    const kmin = Math.max(0, Math.floor(lam - 10 * sd - 10));
    for (let k = kmin; k <= kmax; k++) {
      const m = Math.exp(logBinomPmf(k, N, p));
      if (k === 0) {
        zero = m;
        continue;
      }
      const r = k / lam;
      if (r >= RMAX) continue;
      mass[Math.min(BINS - 1, Math.floor((r / RMAX) * BINS))] += m;
    }
    return { mass, zero };
  }, [N, p, lam]);

  const reps = useMemo(() => {
    const g = rng(4243 + seed);
    return Array.from({ length: REPS }, () => {
      const K = poissonDraw(lam, g.uniform, () => g.normal());
      const ph = K / N;
      const h = Z95 * Math.sqrt((ph * (1 - ph)) / N);
      return { r: ph / p, lo: (ph - h) / p, hi: (ph + h) / p };
    });
  }, [lam, N, p, seed]);

  const relErr = Math.sqrt((1 - p) / lam);
  const p0 = Math.exp(N * Math.log1p(-p));
  const n10 = (1 - p) / (0.01 * p);
  const nZero = reps.filter((q) => q.r === 0).length;

  return (
    <Widget locale={locale}
      onReset={() => {
        setLp(-4);
        setLN(4);
        setSeed(1);
      }}
      hint={tr("Empieza con Np = 1: una de cada tres réplicas no ve ningún suceso y declara p̂ = 0 con un intervalo de anchura cero. Sube N hasta Np = 100 y mira cómo la distribución se concentra en torno a p con un 10 % de anchura.", "Start with Np = 1: one in three replicates sees no events and reports p̂ = 0 with a zero-width interval. Raise N to Np = 100 and see the distribution concentrate around p with 10% width.")}
      controls={
        <>
          <Slider label={tr("Probabilidad $p$", "Probability $p$")} value={lp} min={-7} max={-2} step={0.25} onChange={setLp} format={(v) => pow10(v)} />
          <Slider label={tr("Muestras $N$", "Samples $N$")} value={lN} min={2} max={9} step={0.25} onChange={setLN} format={(v) => pow10(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr('Otras réplicas', 'Other replicates')} ({seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Sucesos esperados Np", "Expected events Np")} value={lam < 1000 ? (lam < 10 ? lam.toFixed(2) : lam.toFixed(0)) : pow10(Math.log10(lam))} emphasis />
          <Readout label={tr("Error relativo √((1 − p)/(Np))", "Relative error √((1 − p)/(Np))")} value={relErr > 100 ? '> 100' : relErr.toFixed(3)} color={relErr > 0.3 ? C_ZERO : undefined} />
          <Readout label={tr("P(ningún suceso) = (1 − p)^N", "P(no events) = (1 − p)^N")} value={pct(p0, 1)} color={p0 > 0.05 ? C_ZERO : undefined} />
          <Readout label={tr("N para un 10 % de error relativo", "N for 10% relative error")} value={pow10(Math.log10(n10))} />
          <Readout label={tr("Réplicas sin ningún suceso", "Replicates with no events")} value={`${nZero} ${tr('de', 'of')} ${REPS}`} />
          <Callout tone={lam < 10 ? 'warn' : 'good'}>
            <RichText
              text={
                locale === 'en' ? (lam < 10 ? `With $Np = ${lam.toFixed(2)}$ the estimator is almost always 0 or several times $p$. If it is 0, the rule of three gives the 95% upper bound: $p \\le 3/N$, here ${pow10(Math.log10(3 / N))}.` : `With $Np = ${lam >= 1000 ? `10^{${Math.log10(lam).toFixed(2)}}` : lam.toFixed(0)}$ relative error is $${relErr.toFixed(3)}$: about $100/p$ attempts are needed for 10%.`) : lam < 10
                  ? `Con $Np = ${lam.toFixed(2)}$ el estimador es casi siempre 0 o varias veces $p$. Si sale 0, la regla del tres da la cota superior al 95 %: $p \\le 3/N$, aquí ${pow10(Math.log10(3 / N))}.`
                  : `Con $Np = ${lam >= 1000 ? `10^{${Math.log10(lam).toFixed(2)}}` : lam.toFixed(0)}$ el error relativo es $${relErr.toFixed(3)}$: hacen falta unos $100/p$ intentos para un 10 %.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.4rem' }}>
        <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>{tr("Distribución exacta de la estimación p̂, en unidades de p (rojo: p̂ = 0)", "Exact distribution of estimate p̂ in units of p (red: p̂ = 0)")}</div>
        <Bars mass={dist.mass} zero={dist.zero} locale={locale} />
        <div style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)', marginTop: narrow ? 4 : 8 }}>{tr("Intervalos al 95 % de 30 réplicas, en unidades de p", "95% intervals from 30 replicates, in units of p")}</div>
        <Intervals reps={reps} locale={locale} />
      </div>
    </Widget>
  );
}
