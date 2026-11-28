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
  Segmented,
  Readout,
  Callout,
  RichText,
  Legend,
  useNarrow,
  ROLE,
  type Vec2,
} from '@/widgets/kit';
import { num, sig, px } from './lib';

/*
  Interactivo 3 de m03-l14: converge la función, no la derivada.
  Pregunta: si f_n → f uniformemente, ¿se acercan también las derivadas?
  Dos ejemplos: f_n = sin(n²x)/n (‖f_n‖∞ = 1/n → 0, ‖f_n'‖∞ = n → ∞) y f_n = √(x² + 1/n²) (converge
  uniformemente a |x|, que no es derivable en 0; las derivadas tienden puntualmente a sign x, sin uniformidad).
  Arriba f_n con su recta tangente en x₀; abajo f_n'. Dos indicadores en escala logarítmica comparan en paralelo
  la distancia uniforme de las funciones y la de las derivadas.
*/

type Key = 'osc' | 'abs';

interface Ex {
  label: string;
  a: number;
  b: number;
  nMax: number;
  yTop: [number, number];
  yBot: [number, number];
  f: (n: number, x: number) => number;
  df: (n: number, x: number) => number;
  lim: (x: number) => number;
  dlim: (x: number) => number;
  supF: (n: number) => number;
  supD: (n: number) => number;
  fTex: string;
  dTex: string;
  note: string;
}

const EX: Record<Key, Ex> = {
  osc: {
    label: '$\\sin(n^2 x)/n$',
    a: 0,
    b: 1,
    nMax: 20,
    yTop: [-1.15, 1.15],
    yBot: [-22, 22],
    f: (n, x) => Math.sin(n * n * x) / n,
    df: (n, x) => n * Math.cos(n * n * x),
    lim: () => 0,
    dlim: () => 0,
    supF: (n) => 1 / n,
    supD: (n) => n,
    fTex: '\\sin(n^2 x)/n',
    dTex: 'n\\cos(n^2 x)',
    note: 'Amplitud $1/n$, pendiente hasta $n$: el cociente es $n^2$. Uniformemente cerca de $0$ no dice nada de las derivadas.',
  },
  abs: {
    label: '$\\sqrt{x^2 + 1/n^2}$',
    a: -1,
    b: 1,
    nMax: 40,
    yTop: [-0.12, 1.5],
    yBot: [-1.35, 1.35],
    f: (n, x) => Math.sqrt(x * x + 1 / (n * n)),
    df: (n, x) => x / Math.sqrt(x * x + 1 / (n * n)),
    lim: (x) => Math.abs(x),
    dlim: (x) => Math.sign(x),
    supF: (n) => 1 / n,
    supD: () => 1,
    fTex: '\\sqrt{x^2 + 1/n^2}',
    dTex: 'x/\\sqrt{x^2 + 1/n^2}',
    note: 'Cada $f_n$ es $C^\\infty$ y $\\norm{f_n - \\abs{x}}_\\infty = 1/n$, pero el límite no es derivable en $0$ (ni está en $C^1$, así que la distancia $C^1$ no tiene sentido). Las derivadas tienden a $\\operatorname{sign} x$ punto a punto, con distancia uniforme $1$ para todo $n$.',
  },
};

/** Barra horizontal en escala logarítmica de 10^lo a 10^hi. */
function LogGauge({ label, value, color, lo = -2, hi = 2 }: { label: string; value: number; color: string; lo?: number; hi?: number }) {
  const frac = Math.min(1, Math.max(0, (Math.log10(Math.max(value, 10 ** lo)) - lo) / (hi - lo)));
  const narrow = useNarrow();
  const ticks = [];
  // en móvil, una marca de cada dos décadas: si no, las etiquetas se pisan
  for (let k = lo; k <= hi; k += narrow ? 2 : 1) ticks.push(k);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 4.2rem) minmax(0, 1fr) minmax(0, 3.2rem)' : 'minmax(0, 7.5rem) minmax(0, 1fr) minmax(0, 3.6rem)', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
        <RichText text={label} />
      </div>
      <div style={{ position: 'relative', height: 26, minWidth: 0 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 4, height: 10, borderRadius: 5, background: 'var(--viz-grid)' }} />
        <div style={{ position: 'absolute', left: 0, top: 4, height: 10, borderRadius: 5, width: `${px(frac * 100)}%`, background: color, transition: 'width 120ms ease-out' }} />
        {ticks.map((k) => (
          <span
            key={k}
            style={{
              position: 'absolute',
              left: `${px(((k - lo) / (hi - lo)) * 100)}%`,
              top: 15,
              transform: k === lo ? 'none' : k === hi ? 'translateX(-100%)' : 'translateX(-50%)',
              font: '400 0.68rem var(--font-sans)',
              color: 'var(--ink-3)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {k === 0 ? '1' : k === 1 ? '10' : `10${k < 0 ? '⁻' : ''}${['⁰', '¹', '²', '³'][Math.abs(k)]}`}
          </span>
        ))}
      </div>
      <div style={{ font: '600 0.85rem var(--font-sans)', color: 'var(--ink)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{sig(value, 3)}</div>
    </div>
  );
}

export default function DerivativeLimitFailure({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('osc');
  const [n, setN] = useState(6);
  const [x0, setX0] = useState(0.4);
  const e = EX[key];
  const nn = Math.min(n, e.nMax);

  const reset = (k: Key = key) => {
    setN(k === 'osc' ? 6 : 5);
    setX0(k === 'osc' ? 0.4 : 0.12);
  };

  const samples = key === 'osc' ? Math.max(600, Math.min(2400, nn * nn * 6)) : 600;
  const fPts = useMemo(() => {
    const out: Vec2[] = [];
    for (let i = 0; i <= samples; i++) {
      const x = e.a + ((e.b - e.a) * i) / samples;
      out.push([x, e.f(nn, x)]);
    }
    return out;
  }, [key, nn, samples]); // eslint-disable-line react-hooks/exhaustive-deps
  const dPts = useMemo(() => {
    const out: Vec2[] = [];
    for (let i = 0; i <= samples; i++) {
      const x = e.a + ((e.b - e.a) * i) / samples;
      out.push([x, e.df(nn, x)]);
    }
    return out;
  }, [key, nn, samples]); // eslint-disable-line react-hooks/exhaustive-deps

  const fx0 = e.f(nn, x0);
  const dx0 = e.df(nn, x0);
  const supF = e.supF(nn);
  const supD = e.supD(nn);
  // tangente en x0: segmento de semilongitud horizontal h, recortado verticalmente
  const h = (e.b - e.a) * 0.06;
  const tan: [Vec2, Vec2] = [
    [x0 - h, fx0 - h * dx0],
    [x0 + h, fx0 + h * dx0],
  ];
  const span = e.yTop[1] - e.yTop[0];
  const clipT = (p: Vec2): Vec2 => {
    const lo = e.yTop[0] - span;
    const hi = e.yTop[1] + span;
    return [p[0], Math.min(hi, Math.max(lo, p[1]))];
  };
  const pad = (e.b - e.a) * 0.02;

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? "Increase $n$ and observe both indicators. Drag $x_0$ to see the tangent line of $f_n$ there." : "Sube $n$ y observa los dos indicadores. Arrastra $x_0$ para ver la recta tangente de $f_n$ en ese punto."}
      controls={
        <>
          <Segmented
            label={en ? "Sequence" : "Sucesión"}
            value={key}
            options={(Object.keys(EX) as Key[]).map((k) => ({ value: k, label: EX[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          <Slider label="$n$" value={nn} min={1} max={e.nMax} step={1} onChange={setN} format={(v) => String(v)} color={ROLE.u} />
        </>
      }
      readouts={
        <>
          <Readout label="$\norm{f_n - f}_\infty$" value={sig(supF, 3)} />
          <Readout label="$\norm{f_n' - g}_\infty$" value={key === 'abs' ? (en ? '1 (not attained)' : '1 (no se alcanza)') : sig(supD, 3)} emphasis />
          <Readout label={en ? "Distance in the $C^1$ norm" : "Distancia en la norma $C^1$"} value={key === 'osc' ? sig(supF + supD, 3) : (en ? 'undefined' : 'no definida')} />
          <Readout label="$f_n'(x_0)$" value={num(dx0, 3)} />
          <Readout label="$g(x_0)$" value={num(e.dlim(x0), 0)} />
          <Callout tone="warn">
            <RichText text={en ? ({ osc: 'Amplitude $1/n$, slope up to $n$: the ratio is $n^2$. Uniform closeness to $0$ says nothing about derivatives.', abs: 'Each $f_n$ is $C^\\infty$ and $\\norm{f_n - \\abs{x}}_\\infty = 1/n$, but the limit is not differentiable at $0$ (nor in $C^1$, so the $C^1$ distance is undefined). The derivatives tend to $\\operatorname{sign} x$ pointwise, with uniform distance $1$ for every $n$.' } as const)[key] : e.note} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.35rem', marginBottom: '0.6rem', minWidth: 0 }}>
        <LogGauge label="$\norm{f_n - f}_\infty$" value={supF} color={ROLE.u} />
        <LogGauge label="$\norm{f_n' - g}_\infty$" value={key === 'abs' ? 1 : supD} color={ROLE.v} />
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={`$f_n(x) = ${e.fTex}$ ${en ? 'and its limit' : 'y su límite'} $f$`} />
      </div>
      <Plot x={[e.a - pad, e.b + pad]} y={e.yTop} equal={false} height={narrow ? 170 : 200} grid="major" ticks ariaLabel={en ? "Graph of f_n and its uniform limit" : "Gráfica de f_n y de su límite uniforme"}>
        <Region f={(x) => e.lim(x) + supF} g={(x) => e.lim(x) - supF} a={e.a} b={e.b} color={ROLE.u} opacity={0.1} />
        <Curve points={Array.from({ length: 201 }, (_, i) => { const x = e.a + ((e.b - e.a) * i) / 200; return [x, e.lim(x)] as Vec2; })} color="var(--ink-2)" width={1.75} dashed />
        <Curve points={fPts} color={ROLE.u} width={key === 'osc' && nn > 12 ? 1.5 : 2.25} />
        <Segment from={clipT(tan[0])} to={clipT(tan[1])} color={ROLE.v} width={2.25} />
        <Draggable
          value={[x0, fx0]}
          onChange={(p) => setX0(Math.min(e.b, Math.max(e.a, p[0])))}
          constrain={(p) => {
            const x = Math.min(e.b, Math.max(e.a, p[0]));
            return [x, e.f(nn, x)];
          }}
          color={ROLE.u}
          r={6}
          label="x_0"
          labelOffset={[8, -24]}
          name={en ? "point x0" : "punto x0"}
        />
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.1rem 0.25rem' }}>
        <RichText text={`$f_n'(x) = ${e.dTex}$ ${en ? 'and' : 'y'} ${key === 'osc' ? "$g = f' = 0$" : en ? '$g = \\operatorname{sign} x$, its pointwise limit' : '$g = \\operatorname{sign} x$, su límite puntual'}`} />
      </div>
      <Plot x={[e.a - pad, e.b + pad]} y={e.yBot} equal={false} height={narrow ? 150 : 175} grid="major" ticks ariaLabel={en ? "Graph of the derivative of f_n" : "Gráfica de la derivada de f_n"}>
        {key === 'osc' ? (
          <Segment from={[e.a, 0]} to={[e.b, 0]} color="var(--ink-2)" width={1.75} dashed />
        ) : (
          <>
            <Segment from={[e.a, -1]} to={[0, -1]} color="var(--ink-2)" width={1.75} dashed />
            <Segment from={[0, 1]} to={[e.b, 1]} color="var(--ink-2)" width={1.75} dashed />
            <PointMark at={[0, 0]} color="var(--ink-2)" r={3.5} />
          </>
        )}
        <Curve points={dPts} color={ROLE.v} width={key === 'osc' && nn > 12 ? 1.25 : 2} opacity={0.9} />
        <Segment from={[x0, e.yBot[0]]} to={[x0, e.yBot[1]]} color="var(--ink-3)" width={1} dashed />
        <PointMark at={[x0, dx0]} color={ROLE.v} r={5} />
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: '$f_n$', color: ROLE.u },
            { label: en ? 'limit $f$ and its derivative (or pointwise limit $g$)' : 'límite $f$ y su derivada (o límite puntual $g$)', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? '$f_n\'$ and tangent at $x_0$' : '$f_n\'$ y tangente en $x_0$', color: ROLE.v },
            { label: en ? 'band $f \\pm \\norm{f_n - f}_\\infty$' : 'banda $f \\pm \\norm{f_n - f}_\\infty$', color: ROLE.u, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
