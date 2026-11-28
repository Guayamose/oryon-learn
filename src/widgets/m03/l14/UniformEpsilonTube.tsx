import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Region,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Select,
  Segmented,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { num, sig, PlotText } from './lib';

/*
  Interactivo 1 de m03-l14: el tubo de ε.
  Pregunta: ¿acaba la gráfica entera de f_n dentro de la banda f ± ε, o solo cada punto por separado?
  El lector elige una sucesión, mueve n y ε, y arrastra un punto x₀. Los tramos de f_n fuera del tubo se pintan en
  rojo; el segmento magenta marca dónde se alcanza ‖f_n − f‖∞. El panel inferior muestra, a elegir, el índice
  puntual N(ε, x) (a partir del cual f_m(x) ya no sale del tubo) o la distancia ‖f_n − f‖∞ frente a n.
  Uniforme ⇔ N(ε, x) acotado en x ⇔ ‖f_n − f‖∞ → 0.
*/

type Key = 'pow' | 'powb' | 'bump' | 'sin' | 'hump';

interface Seq {
  label: string;
  tex: string;
  a: number;
  b: number;
  y: [number, number];
  nMin: number;
  f: (n: number, x: number) => number;
  lim: (x: number) => number;
  /** ‖f_n − f‖∞ exacto, dónde se alcanza (si se alcanza) */
  sup: (n: number) => { v: number; at: number | null };
  integral: (n: number) => number;
  limIntegral: number;
  uniform: boolean;
  note: string;
}

const tri = (n: number, x: number) => {
  // joroba triangular de altura n sobre [1/n, 3/n], con pico en 2/n: área 1
  const a = 1 / n;
  const c = 2 / n;
  const b = 3 / n;
  if (x <= a || x >= b) return 0;
  return x <= c ? n * n * (x - a) : n * n * (b - x);
};

const SEQS: Record<Key, Seq> = {
  pow: {
    label: 'xⁿ en [0, 1]',
    tex: 'x^n',
    a: 0,
    b: 1,
    y: [-0.18, 1.18],
    nMin: 1,
    f: (n, x) => x ** n,
    lim: (x) => (x < 1 ? 0 : 1),
    sup: () => ({ v: 1, at: null }),
    integral: (n) => 1 / (n + 1),
    limIntegral: 0,
    uniform: false,
    note: 'Cada $x < 1$ acaba dentro del tubo, pero cerca de $1$ hace falta un $n$ cada vez mayor: $N(\\eps, x)$ no está acotado y el límite, que salta en $x = 1$, ni siquiera es continuo.',
  },
  powb: {
    label: 'xⁿ en [0, 0.9]',
    tex: 'x^n',
    a: 0,
    b: 0.9,
    y: [-0.18, 1.18],
    nMin: 1,
    f: (n, x) => x ** n,
    lim: () => 0,
    sup: (n) => ({ v: 0.9 ** n, at: 0.9 }),
    integral: (n) => 0.9 ** (n + 1) / (n + 1),
    limIntegral: 0,
    uniform: true,
    note: 'Al quitar el entorno de $1$, el peor punto es $x = 0.9$ y $\\norm{f_n - f}_\\infty = 0.9^n \\to 0$: la convergencia es uniforme.',
  },
  bump: {
    label: 'n·x·e^(−nx²) en [0, 1]',
    tex: 'n x e^{-n x^2}',
    a: 0,
    b: 1,
    y: [-0.35, 3.9],
    nMin: 1,
    f: (n, x) => n * x * Math.exp(-n * x * x),
    lim: () => 0,
    sup: (n) => ({ v: Math.sqrt(n / 2) * Math.exp(-0.5), at: 1 / Math.sqrt(2 * n) }),
    integral: (n) => (1 - Math.exp(-n)) / 2,
    limIntegral: 0,
    uniform: false,
    note: 'El límite es la función nula, continua, y aun así el pico crece como $\\sqrt{n/2}\\,e^{-1/2}$ y se pega al origen. Límite continuo no implica convergencia uniforme.',
  },
  sin: {
    label: 'sin(nx)/n en [0, 2π]',
    tex: '\\sin(nx)/n',
    a: 0,
    b: 2 * Math.PI,
    y: [-1.15, 1.15],
    nMin: 1,
    f: (n, x) => Math.sin(n * x) / n,
    lim: () => 0,
    sup: (n) => ({ v: 1 / n, at: Math.PI / (2 * n) }),
    integral: () => 0,
    limIntegral: 0,
    uniform: true,
    note: 'Oscila cada vez más deprisa, pero con amplitud $1/n$: en cuanto $n > 1/\\eps$, toda la gráfica está dentro del tubo, en $[0, 2\\pi]$ y en todo $\\R$.',
  },
  hump: {
    label: 'Joroba móvil (área 1)',
    tex: 'h_n',
    a: 0,
    b: 1,
    y: [-0.9, 10.5],
    nMin: 3,
    f: tri,
    lim: () => 0,
    sup: (n) => ({ v: n, at: 2 / n }),
    integral: () => 1,
    limIntegral: 0,
    uniform: false,
    note: 'En cada $x > 0$ la joroba pasa de largo y $h_n(x) = 0$ para $n > 3/x$; pero su área vale siempre $1$. Límite de las integrales: $1$; integral del límite: $0$.',
  },
};

const NMAX = 200;
const NS = 160; // puntos de la rejilla de N(ε, x)

/** N(ε, x): menor N tal que |f_m(x) − f(x)| < ε para todo m ≥ N (dentro de 1..NMAX; NMAX+1 si no se alcanza). */
function pointwiseN(s: Seq, eps: number, x: number) {
  let last = s.nMin - 1;
  const fx = s.lim(x);
  for (let m = s.nMin; m <= NMAX; m++) if (Math.abs(s.f(m, x) - fx) >= eps) last = m;
  return last + 1;
}

function uniformN(s: Seq, eps: number): number | null {
  if (!s.uniform) return null;
  for (let m = s.nMin; m <= 100000; m++) if (s.sup(m).v < eps) return m; // sup decreciente en n en los dos casos uniformes
  return null;
}

export default function UniformEpsilonTube({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('pow');
  const [n, setN] = useState(8);
  const [eps, setEps] = useState(0.15);
  const [x0, setX0] = useState(0.8);
  const [panel, setPanel] = useState<'N' | 'sup'>('N');
  const s = SEQS[key];
  const nn = Math.max(n, s.nMin);

  const reset = (k: Key = key) => {
    setN(k === 'hump' ? 6 : 8);
    setEps(0.15);
    setX0(k === 'sin' ? 2 : k === 'hump' ? 0.5 : k === 'bump' ? 0.3 : 0.8);
    setPanel('N');
  };

  // tramos de f_n dentro y fuera del tubo
  const runs = useMemo(() => {
    const M = key === 'sin' ? 900 : 700;
    const out: { pts: Vec2[]; outside: boolean }[] = [];
    let cur = null as { pts: Vec2[]; outside: boolean } | null;
    for (let i = 0; i <= M; i++) {
      const x = s.a + ((s.b - s.a) * i) / M;
      const y = s.f(nn, x);
      const o = Math.abs(y - s.lim(x)) >= eps;
      if (!cur || cur.outside !== o) {
        const prev: Vec2 | undefined = cur?.pts[cur.pts.length - 1];
        cur = { pts: prev ? [prev] : [], outside: o };
        out.push(cur);
      }
      cur.pts.push([x, y]);
    }
    return out;
  }, [key, nn, eps]); // eslint-disable-line react-hooks/exhaustive-deps

  const Nx = useMemo(() => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= NS; i++) {
      const x = s.a + ((s.b - s.a) * i) / NS;
      pts.push([x, pointwiseN(s, eps, x)]);
    }
    return pts;
  }, [key, eps]); // eslint-disable-line react-hooks/exhaustive-deps

  const supSeries = useMemo(() => {
    const pts: [number, number][] = [];
    for (let m = s.nMin; m <= 80; m++) pts.push([m, s.sup(m).v]);
    return pts;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // eje logarítmico por décadas enteras que contiene toda la curva (0.9⁸⁰ ≈ 2·10⁻⁴ quedaría fuera de [0.01, 100])
  const supVals = supSeries.map((p) => p[1]);
  const supLo = Math.min(0.01, 10 ** Math.floor(Math.log10(Math.min(...supVals))));
  const supHi = Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(...supVals))));

  const sp = s.sup(nn);
  const inside = sp.v < eps;
  const Nunif = uniformN(s, eps);
  const fx0 = s.f(nn, x0);
  const dev0 = Math.abs(fx0 - s.lim(x0));
  const N0 = pointwiseN(s, eps, x0);
  const peakClipped = sp.at !== null && s.f(nn, sp.at) > s.y[1];

  const plotH = narrow ? 250 : 300;
  const pad = (s.b - s.a) * 0.03;
  const limColor = 'var(--ink-2)';
  const tubeColor = 'var(--viz-3)';

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? "Change $n$ and $\\eps$; drag point $x_0$. Red segments of $f_n$ lie outside the tube $f \\pm \\eps$." : "Mueve $n$ y $\\eps$; arrastra el punto $x_0$. En rojo, los tramos de $f_n$ que se salen del tubo $f \\pm \\eps$."}
      controls={
        <>
          <Select
            label={en ? "Sequence" : "Sucesión"}
            value={key}
            options={(Object.keys(SEQS) as Key[]).map((k) => ({ value: k, label: en ? SEQS[k].label.replace(' en ', ' on ').replace('Joroba móvil (área 1)', 'Moving hump (area 1)') : SEQS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          <Slider label="$n$" value={nn} min={s.nMin} max={80} step={1} onChange={setN} format={(v) => String(v)} color={ROLE.u} />
          <Slider label={en ? "Tube radius $\\eps$" : "Radio del tubo $\\eps$"} value={eps} min={0.02} max={0.5} step={0.01} onChange={setEps} color={tubeColor} />
          <Segmented
            label={en ? "Lower panel" : "Panel inferior"}
            value={panel}
            options={[
              { value: 'N', label: '$N(\\eps, x)$' },
              { value: 'sup', label: '$\\norm{f_n - f}_\\infty$' },
            ]}
            onChange={setPanel}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$\norm{f_n - f}_\infty$" value={sp.at === null ? `${sig(sp.v)} (${en ? 'not attained' : 'no se alcanza'})` : sig(sp.v)} emphasis={inside} />
          <Readout label={en ? "Entire graph inside?" : "¿Toda la gráfica dentro?"} value={inside ? (en ? 'yes' : 'sí') : 'no'} emphasis={inside} />
          <Readout label={en ? "Uniform $N$" : "$N$ uniforme"} value={Nunif === null ? (en ? 'does not exist' : 'no existe') : String(Nunif)} />
          <Readout label="$\abs{f_n(x_0) - f(x_0)}$" value={sig(dev0)} />
          <Readout label="$N(\eps, x_0)$" value={N0 > NMAX ? `> ${NMAX}` : String(N0)} />
          <Readout label="$\int f_n$" value={num(s.integral(nn), 4)} />
          <Readout label={en ? "$\\int f$ (of the limit)" : "$\\int f$ (del límite)"} value={num(s.limIntegral, 0)} />
          <Callout tone={s.uniform ? 'good' : 'warn'}>
            <RichText text={en ? ({ pow: 'Each $x < 1$ eventually enters the tube, but near $1$ ever larger $n$ is needed: $N(\\eps, x)$ is unbounded and the limit, which jumps at $x = 1$, is not even continuous.', powb: 'Removing the neighborhood of $1$ makes $x = 0.9$ the worst point and $\\norm{f_n - f}_\\infty = 0.9^n \\to 0$: convergence is uniform.', bump: 'The limit is the continuous zero function, yet the peak grows like $\\sqrt{n/2}\\,e^{-1/2}$ and approaches the origin. A continuous limit does not imply uniform convergence.', sin: 'It oscillates ever faster, but with amplitude $1/n$: once $n > 1/\\eps$, the entire graph is inside the tube on $[0, 2\\pi]$ and all of $\\R$.', hump: 'At each $x > 0$ the hump passes and $h_n(x) = 0$ for $n > 3/x$; its area remains $1$. Limit of integrals: $1$; integral of limit: $0$.' } as const)[key] : s.note} />
          </Callout>
        </>
      }
    >
      <Plot x={[s.a - pad, s.b + pad]} y={s.y} equal={false} height={plotH} grid="major" ticks ariaLabel={en ? `Graph of f_n with a tube of radius ε around the limit` : `Gráfica de f_n = ${s.label} con el tubo de radio ε alrededor del límite`}>
        {/* tubo */}
        <Region f={(x) => s.lim(x) + eps} g={(x) => s.lim(x) - eps} a={s.a} b={key === 'pow' ? s.b - 1e-9 : s.b} color={tubeColor} opacity={0.16} />
        {key === 'pow' && <Segment from={[1, 1 - eps]} to={[1, 1 + eps]} color={tubeColor} width={6} opacity={0.35} />}
        {/* límite */}
        <Segment from={[s.a, 0]} to={[key === 'pow' ? 1 : s.b, 0]} color={limColor} width={1.75} dashed />
        {key === 'pow' && (
          <>
            <PointMark at={[1, 0]} color={limColor} r={4} hollow />
            <PointMark at={[1, 1]} color={limColor} r={4} />
          </>
        )}
        {/* área bajo f_n */}
        {(key === 'hump' || key === 'bump') && <Region f={(x) => s.f(nn, x)} a={s.a} b={s.b} color={ROLE.u} opacity={0.1} samples={500} />}
        {/* f_n por tramos */}
        {runs.map((r, i) => (
          <Curve key={i} points={r.pts} color={r.outside ? ROLE.v : ROLE.u} width={2.5} />
        ))}
        {/* dónde se alcanza el supremo */}
        {sp.at !== null && (
          <Segment from={[sp.at, s.lim(sp.at)]} to={[sp.at, Math.min(s.f(nn, sp.at), s.y[1])]} color={ROLE.w} width={2.25} />
        )}
        {peakClipped && sp.at !== null && (
          <PlotText at={[sp.at, s.y[1]]} anchor="start" offset={[6, 10]}>
            {`pico de altura ${sig(s.f(nn, sp.at), 3)} ↑`}
          </PlotText>
        )}
        {/* punto de prueba */}
        <Segment from={[x0, s.lim(x0)]} to={[x0, fx0]} color="var(--ink-3)" width={1.25} dashed />
        <Draggable
          value={[x0, Math.min(Math.max(fx0, s.y[0]), s.y[1])]}
          onChange={(p) => setX0(Math.min(s.b, Math.max(s.a, p[0])))}
          constrain={(p) => {
            const x = Math.min(s.b, Math.max(s.a, p[0]));
            return [x, s.f(nn, x)];
          }}
          color={dev0 >= eps ? ROLE.v : ROLE.u}
          r={6}
          label="x_0"
          labelOffset={[8, -22]}
          name={en ? "test point x0" : "punto de prueba x0"}
        />
      </Plot>
      <div style={{ margin: '0.35rem 0 0.25rem' }}>
        <Legend
          items={[
            { label: `$f_n = ${s.tex}$ ${en ? 'inside the tube' : 'dentro del tubo'}`, color: ROLE.u },
            { label: en ? 'outside the tube' : 'fuera del tubo', color: ROLE.v },
            { label: en ? 'limit $f$' : 'límite $f$', color: limColor, kind: 'dash' },
            { label: en ? 'tube $f \\pm \\eps$' : 'tubo $f \\pm \\eps$', color: tubeColor, kind: 'area' },
            ...(sp.at !== null ? [{ label: en ? 'where $\\norm{f_n - f}_\\infty$ is attained' : 'dónde se alcanza $\\norm{f_n - f}_\\infty$', color: ROLE.w }] : []),
          ]}
        />
      </div>
      {panel === 'N' ? (
        <div>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
            <RichText text={en ? `$N(\\eps, x)$: index after which $f_m(x)$ stays inside the tube (clipped at ${NMAX}). The horizontal line is the current $n$.` : `$N(\\eps, x)$: desde qué índice $f_m(x)$ ya no sale del tubo (recortado en ${NMAX}). La recta horizontal es el $n$ actual.`} />
          </div>
          <Plot x={[s.a - pad, s.b + pad]} y={[0, NMAX * 1.08]} equal={false} height={narrow ? 130 : 150} grid="major" ticks yStep={50} ariaLabel={en ? "Pointwise index N(ε, x) versus x" : "Índice puntual N(ε, x) en función de x"}>
            <Curve points={Nx.map(([x, v]) => [x, Math.min(v, NMAX)] as Vec2)} color={ROLE.e1} width={2} />
            {Nx.filter(([, v]) => v > NMAX).map(([x], i) => (
              <PointMark key={i} at={[x, NMAX]} color={ROLE.v} r={2.5} />
            ))}
            <Segment from={[s.a, nn]} to={[s.b, nn]} color={ROLE.u} width={1.5} dashed />
            <PointMark at={[x0, Math.min(N0, NMAX)]} color={ROLE.u} r={4.5} />
          </Plot>
        </div>
      ) : (
        <div>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Uniform distance to the limit versus $n$ (logarithmic scale). Convergence is uniform if the curve falls to 0." : "Distancia uniforme al límite según $n$ (escala logarítmica). Uniforme si la curva baja a 0."} />
          </div>
          <LineChart
            height={narrow ? 170 : 190}
            series={[
              { name: '$\\norm{f_n - f}_\\infty$', points: supSeries, color: ROLE.w },
              { name: '$\\eps$', points: [[s.nMin, eps], [80, eps]], color: 'var(--viz-3)', dashed: true },
            ]}
            x={{ label: 'n', domain: [s.nMin, 80] }}
            y={{ log: true, domain: [supLo, supHi] }}
            marker={nn}
            endDots={false}
          />
        </div>
      )}
    </Widget>
  );
}
