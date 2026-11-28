import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, InfiniteLine, FunctionGraph, PointMark, Select, Readout, Callout, RichText, Legend, LiveTex, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { PlotText, rootsIn } from './lib';

/*
  Interactivo 4 de m03-l01: valor medio, secantes y tangentes paralelas.
  Pregunta: ¿dónde está el punto c del teorema del valor medio, y qué pasa si falla una hipótesis?
  El lector arrastra los extremos a y b sobre la gráfica. Se dibujan la secante y la tangente en cada c ∈ (a, b) con
  f′(c) = (f(b) − f(a))/(b − a). Abajo, f′ y el nivel de la pendiente de la secante: cada corte es un c. Con la
  parábola c es siempre el punto medio; con la cúbica hay dos; con la onda, varios; con |x| y 0 ∈ (a, b), puede no
  haber ninguno, porque f′ salta por encima del nivel sin tomarlo; con √x en [0, b] el teorema se cumple aunque f′(0) no exista.
*/

type Key = 'cubic' | 'wave' | 'parabola' | 'abs' | 'sqrt';

interface MSpec {
  label: string;
  tex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  dom: [number, number];
  view: { x: [number, number]; y: [number, number] };
  dView: [number, number];
  a0: number;
  b0: number;
  kink?: number; // punto sin derivada
}

const SPECS: Record<Key, MSpec> = {
  cubic: {
    label: 'x³ − 3x',
    tex: 'x^3 - 3x',
    f: (x) => x ** 3 - 3 * x,
    df: (x) => 3 * x * x - 3,
    dom: [-2.3, 2.3],
    view: { x: [-2.6, 2.6], y: [-3.4, 3.4] },
    dView: [-3.6, 8],
    a0: -2,
    b0: 2,
  },
  wave: {
    label: 'sin(3x) + x/2',
    tex: '\\sin(3x) + x/2',
    f: (x) => Math.sin(3 * x) + x / 2,
    df: (x) => 3 * Math.cos(3 * x) + 0.5,
    dom: [-3, 3],
    view: { x: [-3.2, 3.2], y: [-2.8, 2.8] },
    dView: [-3, 4],
    a0: -2.6,
    b0: 2.4,
  },
  parabola: {
    label: 'x²/2',
    tex: 'x^2/2',
    f: (x) => 0.5 * x * x,
    df: (x) => x,
    dom: [-2.5, 2.5],
    view: { x: [-2.8, 2.8], y: [-0.8, 3.6] },
    dView: [-2.8, 2.8],
    a0: -1.5,
    b0: 2.2,
  },
  abs: {
    label: '|x| (falla en 0)',
    tex: '|x|',
    f: Math.abs,
    df: (x) => (x > 0 ? 1 : x < 0 ? -1 : NaN),
    dom: [-2.5, 2.5],
    view: { x: [-2.8, 2.8], y: [-0.8, 2.8] },
    dView: [-1.6, 1.6],
    a0: -1,
    b0: 2,
    kink: 0,
  },
  sqrt: {
    label: '√x (f′(0) no existe)',
    tex: '\\sqrt{x}',
    f: (x) => Math.sqrt(Math.max(0, x)),
    df: (x) => (x > 0 ? 0.5 / Math.sqrt(x) : NaN),
    dom: [0, 4],
    view: { x: [-0.4, 4.4], y: [-0.5, 2.4] },
    dView: [0, 2],
    a0: 0,
    b0: 4,
  },
};

export default function MeanValueSecant({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('cubic');
  const S = SPECS[key];
  const [ab, setAb] = useState<[number, number]>([S.a0, S.b0]);
  const [a, b] = ab[0] <= ab[1] ? ab : [ab[1], ab[0]];
  const fa = S.f(a);
  const fb = S.f(b);
  const s = b - a > 1e-6 ? (fb - fa) / (b - a) : S.df(a);

  const kinkInside = S.kink !== undefined && S.kink > a && S.kink < b;
  // |x| con [a, b] a un solo lado del pico es una recta: f′ − s se anula idénticamente y todo c sirve
  const linear = key === 'abs' && !kinkInside && b - a > 1e-6;

  const cs = useMemo(() => {
    if (b - a < 1e-6 || linear) return [];
    const g = (x: number) => S.df(x) - s;
    // tramos sin el punto anguloso (f′ no está definida allí)
    if (kinkInside) return [...rootsIn(g, a, S.kink! - 1e-9, 800), ...rootsIn(g, S.kink! + 1e-9, b, 800)];
    return rootsIn(g, a, b, 1600);
  }, [S, a, b, s, linear, kinkInside]);
  const reset = (k: Key = key) => setAb([SPECS[k].a0, SPECS[k].b0]);

  const status = (() => {
    if (b - a < 1e-6) return { tone: 'info' as const, text: en ? 'Separate $a$ and $b$.' : 'Separa $a$ y $b$.' };
    if (linear) return { tone: 'info' as const, text: en ? 'With $a$ and $b$ on the same side of $0$, $|x|$ is linear on $[a, b]$: the secant is the graph and **every** $c \\in (a, b)$ works. Move an endpoint across $0$.' : 'Con $a$ y $b$ al mismo lado de $0$, $|x|$ es una recta en $[a, b]$: la secante es la propia gráfica y **todo** $c \\in (a, b)$ sirve. Lleva un extremo al otro lado de $0$.' };
    if (cs.length === 0 && kinkInside)
      return { tone: 'warn' as const, text: en ? `No $c$: the secant slope is $${num(s, 3)}$ and $f'$ is only $\\pm 1$. An assumption fails: $|x|$ is not differentiable at $0 \\in (a, b)$, and $f'$ jumps from $-1$ to $1$ without intermediate values.` : `Ningún $c$: la pendiente de la secante es $${num(s, 3)}$ y $f'$ solo vale $\\pm 1$. Falla una hipótesis: $|x|$ no es derivable en $0 \\in (a, b)$, y $f'$ salta de $-1$ a $1$ sin pasar por los valores intermedios.` };
    if (key === 'parabola') return { tone: 'good' as const, text: en ? `For a parabola, $c$ is always the midpoint: $f'(c) = c = (a + b)/2 = ${num((a + b) / 2, 3)}$.` : `Con una parábola, $c$ es siempre el punto medio: $f'(c) = c = (a + b)/2 = ${num((a + b) / 2, 3)}$.` };
    if (key === 'sqrt' && a < 1e-6) return { tone: 'good' as const, text: en ? 'The theorem requires differentiability only on the open interval $(a, b)$: $f\'(0)$ need not exist.' : 'El teorema solo pide derivabilidad en el abierto $(a, b)$: que $f\'(0)$ no exista no estorba.' };
    if (cs.length > 1) return { tone: 'good' as const, text: en ? `${cs.length} points $c$: the theorem guarantees at least one, not exactly one.` : `${cs.length} puntos $c$: el teorema garantiza al menos uno, no uno solo.` };
    if (cs.length === 1) return { tone: 'good' as const, text: en ? 'Exactly one $c$ in this interval.' : 'Un único $c$ en este intervalo.' };
    return { tone: 'info' as const, text: en ? 'No crossings detected (tangency).' : 'Sin cortes detectados (tangencia).' };
  })();

  const cons = (p: Vec2): Vec2 => {
    const x = Math.min(S.dom[1], Math.max(S.dom[0], p[0]));
    return [x, S.f(x)];
  };
  const L = 0.9; // semilongitud de los segmentos tangentes (en x)
  const big = 50;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? 'Drag endpoints $a$ and $b$ along the graph. Each tangent parallel to the secant marks a $c$; below, these are crossings of $f\'$ with the secant slope.' : 'Arrastra los extremos $a$ y $b$ sobre la gráfica. Cada tangente paralela a la secante marca un $c$; abajo, son los cortes de $f\'$ con la pendiente de la secante.'}
      controls={
        <>
          <Select
            label={en ? 'Function' : 'Función'}
            value={key}
            options={(Object.keys(SPECS) as Key[]).map((k) => ({ value: k, label: en ? SPECS[k].label.replace('falla en', 'fails at').replace('no existe', 'does not exist') : SPECS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
        </>
      }
      readouts={
        <>
          <Readout label="$a$, $b$" value={`${num(a, 2)},  ${num(b, 2)}`} />
          <Readout label={en ? 'Secant slope' : 'Pendiente de la secante'} value={num(s, 4)} />
          <Readout label={en ? 'Points $c$ with matching $f\'(c)$' : 'Puntos $c$ con $f\'(c)$ igual'} value={linear ? (en ? 'all' : 'todos') : cs.length === 0 ? (en ? 'none' : 'ninguno') : cs.length <= 2 ? cs.map((c) => num(c, 3)).join(', ') : `${cs.length} ${en ? 'points' : 'puntos'}`} emphasis={cs.length === 0 && kinkInside} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ padding: '0 0.25rem 0.3rem', overflowX: 'auto', overflowY: 'hidden' }}>
        <LiveTex
          tex={
            narrow
              ? `\\begin{gathered} f(x) = ${S.tex} \\\\ \\frac{f(b) - f(a)}{b - a} = ${num(s, 3).replace('−', '-')} \\end{gathered}`
              : `f(x) = ${S.tex},\\qquad \\frac{f(b) - f(a)}{b - a} = ${num(s, 3).replace('−', '-')}`
          }
        />
      </div>
      <Plot x={S.view.x} y={S.view.y} equal={false} height={narrow ? 260 : 330} grid ariaLabel={en ? 'Graph of f with secant from a to b and parallel tangents' : 'Gráfica de f con la secante entre a y b y las tangentes paralelas'}>
        {b - a > 1e-6 && <InfiniteLine point={[a, fa]} direction={[1, s]} color={ROLE.e3} width={1.25} dashed opacity={0.75} />}
        <FunctionGraph f={S.f} domain={S.dom} color={ROLE.u} width={2.5} samples={600} />
        <Segment from={[a, fa]} to={[b, fb]} color={ROLE.e3} width={2.5} />
        {cs.map((c, i) => {
          const fc = S.f(c);
          return (
            <g key={i}>
              <Segment from={[c - L, fc - s * L]} to={[c + L, fc + s * L]} color={ROLE.w} width={2.25} />
              <Segment from={[c, fc]} to={[c, -big]} color={ROLE.w} width={1} dashed opacity={0.6} />
              <PointMark at={[c, fc]} color={ROLE.w} r={5} />
            </g>
          );
        })}
        {cs.length <= 3 &&
          cs.map((c, i) => (
            <PlotText key={`t${i}`} at={[c, S.f(c)]} offset={[0, S.f(c) > (S.view.y[0] + S.view.y[1]) / 2 ? 18 : -16]} style={{ fill: ROLE.w }}>
              {`c${cs.length > 1 ? `${'₁₂₃'[i]}` : ''}`}
            </PlotText>
          ))}
        <Draggable value={[ab[0], S.f(ab[0])]} onChange={(p) => setAb([p[0], ab[1]])} constrain={cons} color={ROLE.u} r={7} label="a" labelOffset={[-6, 12]} name={en ? 'endpoint a' : 'extremo a'} />
        <Draggable value={[ab[1], S.f(ab[1])]} onChange={(p) => setAb([ab[0], p[0]])} constrain={cons} color={ROLE.u} r={7} label="b" labelOffset={[-6, 12]} name={en ? 'endpoint b' : 'extremo b'} />
      </Plot>
      <div style={{ marginTop: '0.45rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          <RichText text={en ? '$f\'(x)$ on $(a, b)$ and secant slope: each crossing is a $c$' : '$f\'(x)$ en $(a, b)$ y la pendiente de la secante: cada corte es un $c$'} />
        </div>
        <Plot x={S.view.x} y={S.dView} equal={false} height={narrow ? 120 : 140} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? 'Derivative of f versus the secant slope' : 'Derivada de f frente a la pendiente de la secante'}>
          <Segment from={[S.view.x[0], 0]} to={[S.view.x[1], 0]} color="var(--viz-axis)" width={1.25} />
          <FunctionGraph f={S.df} domain={[S.dom[0] + 1e-6, S.dom[1]]} color="var(--ink-3)" width={1.5} samples={600} />
          <FunctionGraph f={S.df} domain={[a + 1e-6, b - 1e-6]} color={ROLE.w} width={2.5} samples={600} />
          {key === 'abs' && (
            <>
              <PointMark at={[0, -1]} color={ROLE.w} r={4} hollow />
              <PointMark at={[0, 1]} color={ROLE.w} r={4} hollow />
            </>
          )}
          <Segment from={[a, s]} to={[b, s]} color={ROLE.e3} width={2} dashed />
          <Segment from={[a, S.dView[0]]} to={[a, S.dView[1]]} color={ROLE.u} width={1} opacity={0.5} />
          <Segment from={[b, S.dView[0]]} to={[b, S.dView[1]]} color={ROLE.u} width={1} opacity={0.5} />
          {cs.map((c, i) => (
            <PointMark key={i} at={[c, s]} color={ROLE.w} r={4.5} />
          ))}
          <PlotText at={[b, s]} anchor="end" offset={[-6, s > (S.dView[0] + S.dView[1]) / 2 ? 12 : -11]} style={{ fontWeight: 500, fontSize: 11.5, fill: ROLE.e3 }}>
            {`pendiente ${num(s, 2)}`}
          </PlotText>
          {S.dView[0] < 0 && S.dView[1] > 0 && (
            <PlotText at={[S.view.x[0], 0]} anchor="start" offset={[4, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              0
            </PlotText>
          )}
        </Plot>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: '$f$', color: ROLE.u, kind: 'line' },
            { label: en ? 'secant' : 'secante', color: ROLE.e3, kind: 'line' },
            { label: en ? 'parallel tangents and $f\'$' : 'tangentes paralelas y $f\'$', color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
