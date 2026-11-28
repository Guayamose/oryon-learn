import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Readout, Button, Callout, RichText, Legend, useAnimationFrame, useWidth, r2, rng } from '@/widgets/kit';
import { allPerms, permRank, factorial, cycles } from './lib';

/*
  Interactivo 4 de m01-l11: barajado correcto frente a ingenuo.
  Pregunta: ¿genera el barajado «intercambia cada posición con otra al azar de toda la lista» todas las ordenaciones
  con la misma probabilidad?
  Se baraja la lista [1, …, n] (n = 3 o 4) cientos de miles de veces con Fisher-Yates y con un algoritmo alternativo:
  el ingenuo (j uniforme en [0, n) para cada i) o Fisher-Yates con un error de uno (j en [0, i), que es el algoritmo
  de Sattolo). Las barras muestran la frecuencia de cada una de las n! permutaciones dividida por 1/n!: la uniforme
  es la recta 1. Las marcas son las probabilidades exactas, que se obtienen recorriendo todas las trayectorias de
  elecciones aleatorias: n^n en el ingenuo, n! en Fisher-Yates, (n − 1)! en el de Sattolo.
*/

type Alt = 'naive' | 'sattolo';
const CHI_CRIT: Record<number, number> = { 3: 20.52, 4: 49.73 }; // percentil 99.9 de χ² con n! − 1 grados de libertad
const PER_FRAME = 12000;
const TARGET = 1_000_000;
const INITIAL_RUNS = 30000;

function shuffleInto(kind: 'fy' | Alt, a: number[], u: () => number) {
  const n = a.length;
  for (let i = 0; i < n; i++) a[i] = i;
  if (kind === 'fy') {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(u() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
  } else if (kind === 'naive') {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(u() * n);
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
  } else {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(u() * i);
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
  }
}

/** Probabilidades exactas recorriendo todas las trayectorias de elecciones. */
function exact(kind: 'fy' | Alt, n: number): { probs: number[]; paths: number } {
  const counts = new Array(factorial(n)).fill(0);
  const ranges = kind === 'naive' ? Array(n).fill(n) : Array.from({ length: n - 1 }, (_, t) => (kind === 'fy' ? n - t : n - 1 - t));
  let paths = 0;
  const rec = (a: number[], step: number) => {
    if (step === ranges.length) {
      counts[permRank(a)]++;
      paths++;
      return;
    }
    for (let j = 0; j < ranges[step]; j++) {
      const b = [...a];
      const i = kind === 'naive' ? step : n - 1 - step;
      [b[i], b[j]] = [b[j], b[i]];
      rec(b, step + 1);
    }
  };
  rec(Array.from({ length: n }, (_, i) => i), 0);
  return { probs: counts.map((c) => c / paths), paths };
}

function simulate(n: number, alt: Alt, runs: number, g: { uniform: () => number }, fy: number[], other: number[]) {
  const a = new Array(n);
  for (let s = 0; s < runs; s++) {
    shuffleInto('fy', a, g.uniform);
    fy[permRank(a)]++;
    shuffleInto(alt, a, g.uniform);
    other[permRank(a)]++;
  }
}

const chi2 = (obs: number[], N: number) => {
  const E = N / obs.length;
  return obs.reduce((s, o) => s + ((o - E) * (o - E)) / E, 0);
};

function initialState(n: number, alt: Alt) {
  const g = rng(2024);
  const m = factorial(n);
  const fy = new Array(m).fill(0);
  const other = new Array(m).fill(0);
  simulate(n, alt, INITIAL_RUNS, g, fy, other);
  return { fy, other, N: INITIAL_RUNS, g };
}

export default function ShuffleBias({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(3);
  const [alt, setAlt] = useState<Alt>('naive');
  const [state, setState] = useState(() => initialState(3, 'naive'));
  const [running, setRunning] = useState(false);
  const target = useRef(INITIAL_RUNS);
  const [ref, width] = useWidth<HTMLDivElement>(620, 260);

  const perms = useMemo(() => allPerms(n), [n]);
  const m = perms.length;
  const ex = useMemo(() => exact(alt, n), [alt, n]);
  const exFy = useMemo(() => exact('fy', n), [n]);

  const restart = (nn: number, aa: Alt) => {
    setRunning(false);
    setN(nn);
    setAlt(aa);
    setState(initialState(nn, aa));
    target.current = INITIAL_RUNS;
  };

  useAnimationFrame(() => {
    const left = target.current - state.N;
    if (left <= 0) {
      setRunning(false);
      return;
    }
    const runs = Math.min(PER_FRAME, left);
    const fy = [...state.fy];
    const other = [...state.other];
    simulate(n, alt, runs, state.g, fy, other);
    setState({ fy, other, N: state.N + runs, g: state.g });
  }, running);

  const N = state.N;
  const ratioFy = state.fy.map((c) => (c / N) * m);
  const ratioOt = state.other.map((c) => (c / N) * m);
  const exRatio = ex.probs.map((p) => p * m);
  const yMax = Math.max(1.5, ...exRatio.map((r) => r * 1.12), ...ratioOt.map((r) => r * 1.05));
  const chiFy = chi2(state.fy, N);
  const chiOt = chi2(state.other, N);
  const crit = CHI_CRIT[n];
  const exMax = Math.max(...ex.probs);
  const exMinPos = Math.min(...ex.probs.filter((p) => p > 0));
  const zeroCount = ex.probs.filter((p) => p === 0).length;

  // geometría del gráfico
  const W = Math.max(280, width);
  const H = n === 3 ? 270 : 290;
  const mL = 34;
  const mR = 8;
  const mT = 12;
  const mB = n === 3 ? 42 : 52;
  const plotW = W - mL - mR;
  const plotH = H - mT - mB;
  const gw = plotW / m;
  const bw = Math.min(26, gw * 0.36);
  const X = (i: number) => mL + i * gw + gw / 2;
  const Y = (v: number) => mT + plotH * (1 - v / yMax);
  const yTicks = yMax > 3 ? [0, 1, 2, 3, 4] : [0, 0.5, 1, 1.5];
  const isNCycle = (p: number[]) => cycles(p).length === 1;

  const altName = alt === 'naive' ? (en ? 'naive' : 'ingenuo') : en ? 'off by one' : 'con error de uno';
  const ALT_COLOR = 'var(--viz-8)';

  const status = (() => {
    if (en && alt === 'naive') return `There are $${n}^${n} = ${ex.paths}$ equally likely paths and $${n}! = ${m}$ permutations. To be uniform, each permutation would need $${ex.paths}/${m} = ${(ex.paths / m).toFixed(n === 3 ? 1 : 3)}$ paths: this is not an integer, so the naive algorithm **cannot** be uniform. Exact probabilities range from $${Math.round(exMinPos * ex.paths)}/${ex.paths}$ to $${Math.round(exMax * ex.paths)}/${ex.paths}$.`;
    if (en) return `With $j$ in $[0, i)$ there are only $(${n} - 1)! = ${ex.paths}$ paths and no element is left in place: only the ${ex.paths} cycles of length ${n} occur, each with probability $1/${ex.paths}$. The other ${zeroCount} permutations never occur.`;
    if (alt === 'naive') {
      return `Hay $${n}^${n} = ${ex.paths}$ trayectorias equiprobables y $${n}! = ${m}$ permutaciones. Para ser uniforme, cada permutación debería recibir $${ex.paths}/${m} = ${(ex.paths / m).toFixed(n === 3 ? 1 : 3)}$ trayectorias: no es entero, así que el ingenuo **no puede** ser uniforme. Exactas: entre $${Math.round(exMinPos * ex.paths)}/${ex.paths}$ y $${Math.round(exMax * ex.paths)}/${ex.paths}$.`;
    }
    return `Con $j$ en $[0, i)$ hay solo $(${n} - 1)! = ${ex.paths}$ trayectorias y nunca se deja un elemento en su sitio: salen únicamente los ${ex.paths} ciclos de longitud ${n}, cada uno con probabilidad $1/${ex.paths}$. Las otras ${zeroCount} permutaciones, nunca.`;
  })();

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => restart(3, 'naive')}
      hint={en ? 'Select “Shuffle” to run one million shuffles with each algorithm. The dashed line is the uniform frequency; marks show the alternative algorithm’s exact probability.' : 'Pulsa «Barajar» para lanzar un millón de barajados con cada algoritmo. La recta discontinua es la frecuencia uniforme; las marcas, la probabilidad exacta del algoritmo alternativo.'}
      controls={
        <>
          <Segmented label={en ? 'List length' : 'Longitud de la lista'} options={[{ value: '3', label: '$n = 3$' }, { value: '4', label: '$n = 4$' }]} value={String(n) as '3' | '4'} onChange={(v) => restart(Number(v), alt)} />
          <Segmented
            label={en ? 'Compare Fisher-Yates with' : 'Comparar Fisher-Yates con'}
            options={[
              { value: 'naive', label: en ? 'naive: $j \\in [0, n)$' : 'ingenuo: $j \\in [0, n)$' },
              { value: 'sattolo', label: en ? 'off by one: $j \\in [0, i)$' : 'error de uno: $j \\in [0, i)$' },
            ]}
            value={alt}
            onChange={(v) => restart(n, v as Alt)}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Button
              variant="primary"
              disabled={running}
              onClick={() => {
                target.current = state.N + TARGET;
                setRunning(true);
              }}
            >
              {en ? 'Shuffle 1,000,000 more' : 'Barajar 1 000 000 más'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Shuffles per algorithm' : 'Barajados por algoritmo'} value={String(N).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} emphasis />
          <Readout label={`$\\chi^2$ ${en ? 'for' : 'de'} Fisher-Yates (${en ? '99.9% threshold' : 'umbral 99.9 %'}: ${crit})`} value={chiFy.toFixed(1)} color="var(--viz-1)" />
          <Readout label={`$\\chi^2$ ${en ? (alt === 'naive' ? 'for naive' : 'off by one') : alt === 'naive' ? 'del ingenuo' : 'con el error de uno'}`} value={chiOt >= 1e5 ? chiOt.toExponential(2) : chiOt.toFixed(1)} color={ALT_COLOR} emphasis={chiOt > crit} />
          <Readout label={en ? 'Exact probability, Fisher-Yates' : 'Probabilidad exacta, Fisher-Yates'} value={`1/${Math.round(1 / exFy.probs[0])} ${en ? 'for all' : 'para todas'}`} />
          <Readout
            label={`${en ? 'Exact probability' : 'Probabilidad exacta'}, ${altName}`}
            value={alt === 'naive' ? `${en ? 'from' : 'de'} ${Math.round(exMinPos * ex.paths)}/${ex.paths} ${en ? 'to' : 'a'} ${Math.round(exMax * ex.paths)}/${ex.paths}` : en ? `1/${ex.paths} for ${n}-cycles, 0 otherwise` : `1/${ex.paths} los ${n}-ciclos, 0 el resto`}
          />
          <div style={{ gridColumn: '1 / -1' }}>
            <Callout tone="warn">
              <RichText text={status} />
            </Callout>
          </div>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Relative frequency of each permutation with both algorithms' : 'Frecuencia relativa de cada permutación con los dos algoritmos'} style={{ display: 'block', width: '100%', height: 'auto' }}>
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={mL} x2={W - mR} y1={r2(Y(t))} y2={r2(Y(t))} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={mL - 6} y={r2(Y(t) + 4)} textAnchor="end" style={{ font: '400 11px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {t}
              </text>
            </g>
          ))}
          <text x={10} y={r2(mT + plotH / 2)} textAnchor="middle" transform={`rotate(-90 10 ${r2(mT + plotH / 2)})`} style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'frequency × n!' : 'frecuencia × n!'}
          </text>
          {perms.map((p, i) => {
            const x = X(i);
            const hf = Math.max(0, Y(0) - Y(ratioFy[i]));
            const ho = Math.max(0, Y(0) - Y(ratioOt[i]));
            const cyc = isNCycle(p);
            return (
              <g key={i}>
                <rect x={r2(x - bw - 1)} y={r2(Y(0) - hf)} width={r2(bw)} height={r2(hf)} rx={2} fill="var(--viz-1)" opacity={0.85} />
                <rect x={r2(x + 1)} y={r2(Y(0) - ho)} width={r2(bw)} height={r2(ho)} rx={2} fill={ALT_COLOR} opacity={0.85} />
                {/* probabilidad exacta del alternativo */}
                <line x1={r2(x - 1)} x2={r2(x + bw + 3)} y1={r2(Y(exRatio[i]))} y2={r2(Y(exRatio[i]))} stroke="var(--ink)" strokeWidth={2} />
                {n === 3 ? (
                  <text x={r2(x)} y={r2(Y(0) + 16)} textAnchor="middle" style={{ font: `${cyc ? 700 : 500} 12px var(--font-mono)`, fill: cyc && alt === 'sattolo' ? 'var(--viz-8)' : 'var(--ink-2)' }}>
                    {p.map((v) => v + 1).join('')}
                  </text>
                ) : (
                  <text
                    x={r2(x + 3.5)}
                    y={r2(Y(0) + 6)}
                    textAnchor="end"
                    transform={`rotate(-90 ${r2(x + 3.5)} ${r2(Y(0) + 6)})`}
                    style={{ font: `${cyc ? 700 : 400} ${W < 420 ? 9 : 10.5}px var(--font-mono)`, fill: cyc && alt === 'sattolo' ? 'var(--viz-8)' : 'var(--ink-2)' }}
                  >
                    {p.map((v) => v + 1).join('')}
                  </text>
                )}
                {n === 3 && alt === 'naive' && (
                  <text x={r2(x)} y={r2(Y(0) + 32)} textAnchor="middle" style={{ font: '500 11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {`${Math.round(ex.probs[i] * ex.paths)}/${ex.paths}`}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={mL} x2={W - mR} y1={r2(Y(1))} y2={r2(Y(1))} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 4" />
          <line x1={mL} x2={W - mR} y1={r2(Y(0))} y2={r2(Y(0))} stroke="var(--viz-axis)" strokeWidth={1.25} />
        </svg>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'Fisher-Yates', color: 'var(--viz-1)', kind: 'area' },
              { label: alt === 'naive' ? (en ? 'naive' : 'ingenuo') : en ? 'off by one (Sattolo)' : 'con error de uno (Sattolo)', color: ALT_COLOR, kind: 'area' },
              { label: en ? 'alternative exact probability' : 'probabilidad exacta del alternativo', color: 'var(--ink)', kind: 'line' },
              { label: en ? 'uniform, $1/n!$' : 'uniforme, $1/n!$', color: 'var(--ink-2)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
