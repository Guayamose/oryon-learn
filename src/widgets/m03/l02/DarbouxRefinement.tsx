import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  PointMark,
  Segment,
  Draggable,
  Slider,
  Segmented,
  Select,
  Button,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  ControlGroup,
  useNarrow,
  num,
  ROLE,
} from '@/widgets/kit';
import { Rects, Dots, PlotText, type RectSpec } from './lib';

/*
  Interactivo 1 de m03-l02: sumas de Darboux que se cierran.
  Pregunta: ¿cuándo se puede encerrar el área bajo f entre dos escaleras tan juntas como se quiera?
  El lector refina la partición de [0, 1] (uniforme con un deslizador, o libre arrastrando los puntos y refinando
  donde más aporta) y ve la suma inferior (azul) y la diferencia U − L (naranja). Con f continua o monótona la
  diferencia se cierra; con la función de Dirichlet se queda en 1 para toda partición; con la de Thomae se cierra
  pese a tener una discontinuidad en cada racional. Debajo, U − L frente a n para particiones uniformes.
  Los ínfimos y supremos de cada subintervalo se calculan exactamente (puntos críticos, monotonía o aritmética de
  denominadores), no por muestreo.
*/

type FnKey = 'smooth' | 'monotone' | 'osc' | 'thomae' | 'dirichlet';

interface FnSpec {
  label: string;
  /** [ínfimo, supremo] de f en [a, b] */
  bounds: (a: number, b: number) => [number, number];
  exact: number | null;
}

// f continua: 0.45 + 0.35 sen(2πx) + 0.25x, con puntos críticos en cos(2πx) = −0.25/(0.7π)
const smooth = (x: number) => 0.45 + 0.35 * Math.sin(2 * Math.PI * x) + 0.25 * x;
const cAc = Math.acos(-0.25 / (0.7 * Math.PI)) / (2 * Math.PI);
const CRIT = [cAc, 1 - cAc];

// monótona creciente con dos saltos (continua por la derecha)
const J1 = 0.35;
const J2 = 0.72;
const mono = (x: number) => 0.12 + 0.4 * x + (x >= J1 ? 0.22 : 0) + (x >= J2 ? 0.18 : 0);

// oscilante: 0.5 + 0.4 sen(1/x), con f(0) = 0.5
const osc = (x: number) => (x <= 0 ? 0.5 : 0.5 + 0.4 * Math.sin(1 / x));
function sinRange(u0: number, u1: number): [number, number] {
  if (!Number.isFinite(u1) || u1 - u0 >= 2 * Math.PI) return [-1, 1];
  const hit = (c: number) => Math.ceil((u0 - c) / (2 * Math.PI)) <= Math.floor((u1 - c) / (2 * Math.PI));
  const lo = hit(-Math.PI / 2) ? -1 : Math.min(Math.sin(u0), Math.sin(u1));
  const hi = hit(Math.PI / 2) ? 1 : Math.max(Math.sin(u0), Math.sin(u1));
  return [lo, hi];
}

/** menor denominador q de un racional p/q en [a, b] (supremo de Thomae = 1/q) */
function minDen(a: number, b: number): number {
  for (let q = 1; q < 100000; q++) if (Math.ceil(a * q - 1e-9) <= Math.floor(b * q + 1e-9)) return q;
  return 100000;
}

const FNS: Record<FnKey, FnSpec> = {
  smooth: {
    label: 'Continua',
    bounds: (a, b) => {
      const v = [smooth(a), smooth(b), ...CRIT.filter((c) => c > a && c < b).map(smooth)];
      return [Math.min(...v), Math.max(...v)];
    },
    exact: 0.45 + 0.125,
  },
  monotone: {
    label: 'Monótona con saltos',
    bounds: (a, b) => [mono(a), mono(b)],
    exact: 0.12 + 0.2 + 0.22 * (1 - J1) + 0.18 * (1 - J2),
  },
  osc: {
    label: '0.5 + 0.4 sen(1/x)',
    bounds: (a, b) => {
      const [lo, hi] = sinRange(1 / b, a <= 0 ? Infinity : 1 / a);
      return [0.5 + 0.4 * lo, 0.5 + 0.4 * hi];
    },
    exact: 0.5 + 0.4 * 0.5040670619069283,
  },
  thomae: {
    label: 'Thomae (1/q en p/q)',
    bounds: (a, b) => [0, 1 / minDen(a, b)],
    exact: 0,
  },
  dirichlet: {
    label: 'Dirichlet (1 en ℚ)',
    bounds: () => [0, 1],
    exact: null,
  },
};

const NOTES: Record<FnKey, string> = {
  smooth: 'Continua en $[0, 1]$, luego uniformemente continua: en intervalos cortos $M_i - m_i$ es pequeño a la vez en todos y $U - L \\to 0$.',
  monotone: 'Monótona: $U - L = \\sum_i (f(x_i) - f(x_{i-1}))\\,\\Delta x_i \\le (f(1) - f(0))\\,\\|P\\|$. Los saltos no impiden que se cierre.',
  osc: 'Infinitas oscilaciones junto a 0, pero una sola discontinuidad: el primer intervalo aporta como mucho $0.8\\,\\Delta x_1$ y el resto es continuo.',
  thomae: 'Discontinua en cada racional y continua en cada irracional. Aun así $U - L \\to 0$: solo hay un número finito de racionales con $1/q \\ge \\varepsilon$.',
  dirichlet: 'Cada intervalo contiene racionales e irracionales: $m_i = 0$ y $M_i = 1$ siempre, así que $L = 0$, $U = 1$ y la diferencia nunca baja de 1.',
};

const INIT_FREE = [0, 0.22, 0.5, 0.8, 1];
const NMAX = 256;

function sums(spec: FnSpec, pts: number[]) {
  let L = 0;
  let U = 0;
  let mesh = 0;
  const lows: RectSpec[] = [];
  const gaps: RectSpec[] = [];
  const contrib: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const [m, M] = spec.bounds(a, b);
    L += m * (b - a);
    U += M * (b - a);
    mesh = Math.max(mesh, b - a);
    lows.push({ x0: a, x1: b, y0: 0, y1: m });
    gaps.push({ x0: a, x1: b, y0: m, y1: M });
    contrib.push((M - m) * (b - a));
  }
  return { L, U, mesh, lows, gaps, contrib };
}

const uniform = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** puntos (p/q, 1/q) de la función de Thomae con q ≤ Q */
function thomaePoints(Q: number) {
  const out: { at: [number, number]; r: number }[] = [];
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  for (let q = 1; q <= Q; q++)
    for (let p = 0; p <= q; p++) if (gcd(p, q) === 1) out.push({ at: [p / q, 1 / q], r: Math.max(1.1, 3.6 - q * 0.08) });
  return out;
}
const THOMAE = thomaePoints(48);

export default function DarbouxRefinement({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labelsEn: Record<FnKey, string> = { smooth: 'Continuous', monotone: 'Monotone with jumps', osc: '0.5 + 0.4 sin(1/x)', thomae: 'Thomae (1/q at p/q)', dirichlet: 'Dirichlet (1 on ℚ)' };
  const notesEn: Record<FnKey, string> = {
    smooth: 'Continuous on $[0, 1]$, hence uniformly continuous: on short intervals $M_i - m_i$ is simultaneously small and $U - L \\to 0$.',
    monotone: 'Monotone: $U - L = \\sum_i (f(x_i) - f(x_{i-1}))\\,\\Delta x_i \\le (f(1) - f(0))\\,\\|P\\|$. Jumps do not prevent the gap from closing.',
    osc: 'Infinitely many oscillations near 0 but just one discontinuity: the first interval contributes at most $0.8\\,\\Delta x_1$ and the rest is continuous.',
    thomae: 'Discontinuous at every rational and continuous at every irrational. Nevertheless $U - L \\to 0$: only finitely many rationals have $1/q \\ge \\varepsilon$.',
    dirichlet: 'Every interval contains rationals and irrationals: always $m_i = 0$ and $M_i = 1$, so $L = 0$, $U = 1$, and the gap never drops below 1.',
  };
  const [fn, setFn] = useState<FnKey>('smooth');
  const [mode, setMode] = useState<'uniform' | 'free'>('uniform');
  const [n, setN] = useState(6);
  const [free, setFree] = useState<number[]>(INIT_FREE);
  const [history, setHistory] = useState<number[][]>([]);
  const narrow = useNarrow();
  const spec = FNS[fn];

  const pts = mode === 'uniform' ? uniform(n) : free;
  const S = useMemo(() => sums(spec, pts), [spec, pts]);
  const gap = S.U - S.L;

  // U − L para particiones uniformes, n = 1..NMAX (escala log-log)
  const curve = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 1; k <= NMAX; k = k < 16 ? k + 1 : Math.ceil(k * 1.08)) {
      const s = sums(spec, uniform(k));
      out.push([k, Math.max(1e-4, s.U - s.L)]);
    }
    return out;
  }, [spec]);

  const prevGap = history.length ? (() => {
    const s = sums(spec, history[history.length - 1]);
    return s.U - s.L;
  })() : null;

  const refine = () => {
    let best = 0;
    for (let i = 1; i < S.contrib.length; i++) if (S.contrib[i] > S.contrib[best]) best = i;
    const a = free[best];
    const b = free[best + 1];
    const next = [...free.slice(0, best + 1), (a + b) / 2, ...free.slice(best + 1)];
    setHistory((h) => [...h, free]);
    setFree(next);
  };
  const undo = () => {
    if (!history.length) return;
    setFree(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };
  const reset = () => {
    setFn('smooth');
    setMode('uniform');
    setN(6);
    setFree(INIT_FREE);
    setHistory([]);
  };

  const yTop = 1.12;
  const handleY = -0.075;
  const showHandles = mode === 'free' && free.length <= 40;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Refine the partition and observe the orange area: it is exactly $U - L$. Try Dirichlet and Thomae.' : 'Refina la partición y mira el área naranja: es exactamente $U - L$. Prueba Dirichlet y Thomae.'}
      controls={
        <>
          <Select label={en ? 'Function' : 'Función'} value={fn} options={(Object.keys(FNS) as FnKey[]).map((k) => ({ value: k, label: en ? labelsEn[k] : FNS[k].label }))} onChange={(k) => { setFn(k); setHistory([]); }} />
          <Segmented
            label={en ? 'Partition' : 'Partición'}
            value={mode}
            options={[
              { value: 'uniform', label: en ? 'Uniform' : 'Uniforme' },
              { value: 'free', label: en ? 'Free' : 'Libre' },
            ]}
            onChange={(m) => setMode(m)}
          />
          {mode === 'uniform' ? (
            <Slider label={en ? 'Subintervals $n$' : 'Subintervalos $n$'} value={n} min={1} max={128} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          ) : (
            <ControlGroup title={en ? 'Free partition' : 'Partición libre'}>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button variant="primary" onClick={refine} disabled={free.length > 200}>
                  {en ? 'Refine largest contribution' : 'Refinar donde más aporta'}
                </Button>
                <Button onClick={undo} disabled={!history.length}>
                  {en ? 'Undo' : 'Deshacer'}
                </Button>
              </div>
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Subintervals' : 'Subintervalos'} value={String(pts.length - 1)} />
          <Readout label={en ? 'Mesh $\\|P\\|$' : 'Diámetro $\\|P\\|$'} value={num(S.mesh, 4)} />
          <Readout label={en ? 'Lower sum $L(f, P)$' : 'Suma inferior $L(f, P)$'} value={num(S.L, 4)} color={ROLE.u} />
          <Readout label={en ? 'Upper sum $U(f, P)$' : 'Suma superior $U(f, P)$'} value={num(S.U, 4)} />
          <Readout label="$U - L$" value={num(gap, 4)} color={ROLE.e1} emphasis />
          {mode === 'free' && prevGap !== null && <Readout label={en ? '$U - L$ before refining' : '$U - L$ antes de refinar'} value={num(prevGap, 4)} />}
          {fn === 'monotone' && <Readout label={en ? 'Bound $(f(1) - f(0))\\,\\|P\\|$' : 'Cota $(f(1) - f(0))\\,\\|P\\|$'} value={num((mono(1) - mono(0)) * S.mesh, 4)} />}
          <Readout label="$\int_0^1 f$" value={spec.exact === null ? (en ? 'does not exist' : 'no existe') : num(spec.exact, 4)} />
          <Callout tone={fn === 'dirichlet' ? 'warn' : 'info'}>
            <RichText text={en ? notesEn[fn] : NOTES[fn]} />
          </Callout>
        </>
      }
    >
      <Plot x={[-0.04, 1.04]} y={[-0.15, yTop + 0.06]} equal={false} height={narrow ? 270 : 340} grid={false} xStep={0.25} yStep={0.25} ariaLabel={en ? 'Lower and upper Darboux sums of f on [0, 1]' : 'Sumas de Darboux inferior y superior de f en [0, 1]'}>
        <Rects rects={S.lows} fill={ROLE.u} fillOpacity={0.26} stroke={ROLE.u} strokeWidth={pts.length > 60 ? 0 : 1} strokeOpacity={0.55} />
        <Rects rects={S.gaps} fill={ROLE.e1} fillOpacity={0.3} stroke={ROLE.e1} strokeWidth={pts.length > 60 ? 0 : 1} strokeOpacity={0.7} />
        {fn === 'smooth' && <FunctionGraph f={smooth} domain={[0, 1]} color="var(--ink)" width={2} />}
        {fn === 'monotone' && (
          <>
            <FunctionGraph f={mono} domain={[0, J1 - 1e-9]} color="var(--ink)" width={2} samples={20} />
            <FunctionGraph f={mono} domain={[J1, J2 - 1e-9]} color="var(--ink)" width={2} samples={20} />
            <FunctionGraph f={mono} domain={[J2, 1]} color="var(--ink)" width={2} samples={20} />
            <PointMark at={[J1, mono(J1 - 1e-9)]} color="var(--ink)" r={3.5} hollow />
            <PointMark at={[J1, mono(J1)]} color="var(--ink)" r={3.5} />
            <PointMark at={[J2, mono(J2 - 1e-9)]} color="var(--ink)" r={3.5} hollow />
            <PointMark at={[J2, mono(J2)]} color="var(--ink)" r={3.5} />
          </>
        )}
        {fn === 'osc' && <FunctionGraph f={osc} domain={[0.004, 1]} color="var(--ink)" width={1.5} samples={2400} />}
        {fn === 'thomae' && (
          <>
            <Segment from={[0, 0]} to={[1, 0]} color="var(--ink)" width={1.5} dashed />
            <Dots points={THOMAE} color="var(--ink)" />
          </>
        )}
        {fn === 'dirichlet' && (
          <>
            <Segment from={[0, 1]} to={[1, 1]} color="var(--ink)" width={1.5} dashed />
            <Segment from={[0, 0]} to={[1, 0]} color="var(--ink)" width={1.5} dashed />
            <PlotText at={[0.5, 1]} offset={[0, -11]}>
              {en ? 'f = 1 on rationals' : 'f = 1 en los racionales'}
            </PlotText>
            <PlotText at={[0.5, 0]} offset={[0, -11]}>
              {en ? 'f = 0 on irrationals' : 'f = 0 en los irracionales'}
            </PlotText>
          </>
        )}
        {/* marcas de la partición */}
        {pts.length <= 130 &&
          pts.map((x, i) => <Segment key={i} from={[x, -0.025]} to={[x, 0.025]} color="var(--ink-2)" width={1} />)}
        {showHandles &&
          free.slice(1, -1).map((x, j) => {
            const i = j + 1;
            return (
              <Draggable
                key={i}
                value={[x, handleY]}
                r={6}
                color={ROLE.w}
                name={en ? `partition point x${i}` : `punto x${i} de la partición`}
                constrain={(p) => {
                  const lo = free[i - 1] + 0.004;
                  const hi = free[i + 1] - 0.004;
                  return [Math.min(hi, Math.max(lo, p[0])), handleY];
                }}
                onChange={(p) => {
                  const next = [...free];
                  next[i] = p[0];
                  setFree(next);
                }}
              />
            );
          })}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'lower sum $L$: rectangles of height $m_i$' : 'suma inferior $L$: rectángulos de altura $m_i$', color: ROLE.u, kind: 'area' },
            { label: en ? '$U - L$: bands between $m_i$ and $M_i$' : '$U - L$: franjas entre $m_i$ y $M_i$', color: ROLE.e1, kind: 'area' },
            ...(mode === 'free' ? [{ label: en ? 'draggable points' : 'puntos arrastrables', color: ROLE.w, kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          <RichText text={en ? '$U - L$ with $n$ equal subintervals (logarithmic scales)' : '$U - L$ con $n$ subintervalos iguales (escalas logarítmicas)'} />
        </div>
        <LineChart
          height={narrow ? 190 : 210}
          marker={mode === 'uniform' ? n : undefined}
          series={[
            { name: en ? 'U − L, uniform partition' : 'U − L, partición uniforme', points: curve, color: ROLE.e1 },
            { name: en ? 'reference 1/n' : 'referencia 1/n', points: [[1, 1], [NMAX, 1 / NMAX]], color: 'var(--ink-3)', dashed: true },
            ...(mode === 'free' ? [{ name: en ? 'your partition' : 'tu partición', points: [[pts.length - 1, Math.max(1e-4, gap)]] as [number, number][], color: ROLE.w }] : []),
          ]}
          x={{ label: 'n', domain: [1, NMAX], log: true }}
          y={{ label: 'U − L', domain: [1e-3, 2], log: true }}
        />
      </div>
    </Widget>
  );
}
