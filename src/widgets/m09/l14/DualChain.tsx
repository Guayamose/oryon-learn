import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Arrow, Segment, PointMark, Draggable, InfiniteLine, Select, Slider, Readout, Callout, RichText, LiveTex, ControlGroup, useNarrow, clamp, num, VIZ } from '@/widgets/kit';
import { UNARY, dual, type Dual, type UnaryKey } from './lib';

/*
  Interactivo 2 de m09-l14: el número dual como punto con tangente.
  Pregunta: ¿por qué basta con propagar pares (valor, tangente) para obtener la derivada de una composición?
  El dual u + u̇ε de cada etapa se dibuja sobre la gráfica de la función de esa etapa: el punto (u, g(u)) y el
  triángulo de pendiente cuyo cateto horizontal es la tangente que entra, u̇, y cuyo cateto vertical es la que
  sale, g'(u) u̇. El cateto vertical de una etapa es el horizontal de la siguiente (mismo color): la regla de la
  cadena aparece como una cadena de triángulos. Todo se calcula con los duales de lib.ts, no con fórmulas.
*/

type Key = UnaryKey | 'none';
const OPTS: { value: Key; label: string }[] = [
  { value: 'sin', label: 'sen' },
  { value: 'exp', label: 'exp' },
  { value: 'sq', label: 'u²' },
  { value: 'cube', label: 'u³' },
  { value: 'tanh', label: 'tanh' },
  { value: 'cos', label: 'cos' },
];
// color de la tangente de cada variable: ẋ, u̇₁, u̇₂, u̇₃
const TCOL = [VIZ(2), VIZ(3), VIZ(7), VIZ(5)];
const VAR = ['x', 'u_1', 'u_2', 'u_3'];

const sig = (x: number) => (Math.abs(x) >= 1000 ? x.toExponential(2).replace('-', '−').replace('e+', '·10^') : num(x, Math.abs(x) >= 100 ? 1 : 3));

export default function DualChain({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const opts = OPTS.map((o) => ({ ...o, label: locale === 'en' && o.value === 'sin' ? 'sin' : o.label }));
  const narrow = useNarrow();
  const [a, setA] = useState(1);
  const [b, setB] = useState(1);
  const [g, setG] = useState<Key[]>(['sin', 'exp', 'sq']);

  const stages = g.filter((k): k is UnaryKey => k !== 'none');
  // propagación de duales: d[k] es la variable que entra en la etapa k+1
  const ds = useMemo(() => {
    const out: Dual[] = [dual(a, b)];
    for (const k of stages) out.push(UNARY[k].f(out[out.length - 1]));
    return out;
  }, [a, b, stages.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = ds[ds.length - 1];
  const factors = stages.map((k, i) => UNARY[k].f(dual(ds[i].v, 1)).d);
  const comp = (x: number) => stages.reduce((u, k) => UNARY[k].f(dual(u)).v, x);
  const h = 1e-5;
  const fd = (comp(a + h * b) - comp(a - h * b)) / (2 * h);

  // fórmula de la composición, de dentro hacia fuera
  const texF = stages.reduce((s, k) => UNARY[k].tex(stages.length > 1 && (k === 'sq' || k === 'cube') ? `(${s})` : s), 'x');

  const setStage = (i: number, k: Key) => {
    const n = [...g];
    n[i] = k;
    setG(n);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setA(1);
        setB(1);
        setG(['sin', 'exp', 'sq']);
      }}
      hint={tr("Arrastra el punto o la punta del cateto naranja de la primera gráfica. El cateto vertical de cada etapa reaparece, con el mismo color, como cateto horizontal de la siguiente.", "Drag the point or tip of the orange leg in the first graph. The vertical leg of each stage reappears in the same color as the horizontal leg of the next.")}
      controls={
        <>
          <ControlGroup title={tr("Composición", "Composition")}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.4rem', minWidth: 0 }}>
              <Select label="$g_1$" value={g[0]} options={opts} onChange={(k) => setStage(0, k)} />
              <Select label="$g_2$" value={g[1]} options={[{ value: 'none', label: tr("(nada)", "(none)") }, ...opts]} onChange={(k) => setStage(1, k)} />
              <Select label="$g_3$" value={g[2]} options={[{ value: 'none', label: tr("(nada)", "(none)") }, ...opts]} onChange={(k) => setStage(2, k)} />
            </div>
          </ControlGroup>
          <ControlGroup title={tr("Dual de entrada", "Input dual")}>
            <Slider label="$a$ (primal)" value={a} min={-2} max={2} step={0.05} onChange={setA} color={VIZ(1)} />
            <Slider label={tr("$b$ (tangente)", "$b$ (tangent)")} value={b} min={-1.5} max={1.5} step={0.05} onChange={setB} color={TCOL[0]} />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <LiveTex tex={`F(x) = ${texF}`} />
          <Readout label="$F(a + b\varepsilon)$" value={`${sig(last.v)} + ${sig(last.d)} ε`.replace('+ −', '− ')} emphasis color={TCOL[stages.length]} />
          <Readout label={tr("Regla de la cadena: $b \\cdot \\prod_k g_k'(u_{k-1})$", "Chain rule: $b \\cdot \\prod_k g_k'(u_{k-1})$")} value={sig(b * factors.reduce((p, f) => p * f, 1))} />
          <Readout label={tr("Diferencias centradas de $F$ en la dirección $b$", "Central differences of $F$ in direction $b$")} value={sig(fd)} />
          {b === 0 && (
            <Callout tone="info">
              <RichText text={tr("Con $b = 0$ el dual es un número real: la parte $\\varepsilon$ se queda en 0 en todas las etapas y solo se calcula $F(a)$.", "With $b = 0$ the dual is a real number: the $\\varepsilon$ component stays at 0 in every stage, and only $F(a)$ is computed.")} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `repeat(${stages.length}, minmax(0, 1fr))`, gap: '0.6rem', minWidth: 0 }}>
        {stages.map((k, i) => (
          <StagePanel
            key={i}
            locale={locale}
            k={k}
            i={i}
            u={ds[i]}
            out={ds[i + 1]}
            narrow={narrow}
            onA={i === 0 ? (x) => setA(clamp(Math.round(x * 20) / 20, -2, 2)) : undefined}
            onB={i === 0 ? (x) => setB(clamp(Math.round(x * 20) / 20, -1.5, 1.5)) : undefined}
          />
        ))}
      </div>
    </Widget>
  );
}

function StagePanel({ k, i, u, out, narrow, onA, onB, locale }: { k: UnaryKey; i: number; u: Dual; out: Dual; narrow: boolean; onA?: (x: number) => void; onB?: (x: number) => void; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const f = (x: number) => UNARY[k].f(dual(x)).v;
  const slope = UNARY[k].f(dual(u.v, 1)).d;
  // ventana: fija en la primera etapa (para poder arrastrar) y adaptada al dual en las demás
  const R = i === 0 ? 3.6 : Math.max(1.2, 1.2 * Math.abs(u.d));
  const x0 = i === 0 ? -3.6 : u.v - R;
  const x1 = i === 0 ? 3.6 : u.v + R;
  const ys: number[] = [out.v, out.v + out.d];
  for (let j = 0; j <= 60; j++) ys.push(f(x0 + ((x1 - x0) * j) / 60));
  const finite = ys.filter(Number.isFinite);
  let y0 = Math.min(...finite);
  let y1 = Math.max(...finite);
  // la curva puede dispararse (exp, cubo): recorta a una ventana razonable alrededor del punto y la flecha
  const span = Math.max(1, 3 * Math.abs(out.d), y1 - y0);
  const lo = Math.min(out.v, out.v + out.d) - 0.6 * Math.max(1, Math.abs(out.d));
  const hi = Math.max(out.v, out.v + out.d) + 0.6 * Math.max(1, Math.abs(out.d));
  y0 = Math.max(y0, lo - span);
  y1 = Math.min(y1, hi + span);
  const pad = 0.12 * (y1 - y0 || 1);
  const P: [number, number] = [u.v, out.v];
  const corner: [number, number] = [u.v + u.d, out.v];
  const tip: [number, number] = [u.v + u.d, out.v + out.d];
  const cin = TCOL[i];
  const cout = TCOL[i + 1];
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.2rem' }}>
        <RichText text={`${tr('Etapa', 'Stage')} ${i + 1}: $${VAR[i + 1]} = ${UNARY[k].tex(VAR[i])}$`} />
      </div>
      <Plot x={[x0, x1]} y={[y0 - pad, y1 + pad]} equal={false} height={narrow ? 210 : 250} grid ticks ariaLabel={`${tr('Gráfica de la etapa', 'Plot of stage')} ${i + 1} ${tr('con el dual y su tangente', 'with dual and tangent')}`}>
        <FunctionGraph f={f} color="var(--ink-3)" width={1.75} />
        <InfiniteLine point={P} direction={[1, slope]} color="var(--ink-3)" width={1} dashed opacity={0.6} />
        {Math.abs(u.d) > 1e-9 && (
          <>
            <Segment from={P} to={corner} color={cin} width={3.5} />
            <Segment from={corner} to={tip} color={cout} width={3.5} />
            <Arrow from={P} to={tip} color="var(--ink)" width={2} />
          </>
        )}
        <PointMark at={P} color={VIZ(1)} r={5} />
        {onA && <Draggable value={P} onChange={(p) => onA(p[0])} constrain={(p) => [clamp(p[0], -2, 2), f(clamp(p[0], -2, 2))]} color={VIZ(1)} r={7} name={tr("valor a del dual", "dual value a")} />}
        {onB && <Draggable value={corner} onChange={(p) => onB(p[0] - u.v)} constrain={(p) => [clamp(p[0], u.v - 1.5, u.v + 1.5), out.v]} color={cin} r={6} name={tr("tangente b del dual", "dual tangent b")} />}
      </Plot>
      <div style={{ font: '0.76rem var(--font-mono)', color: 'var(--ink-2)', margin: '0.2rem 0 0 0.2rem', lineHeight: 1.45 }}>
        <span style={{ color: cin, fontWeight: 600 }}>{`${sig(u.v)} ${u.d < 0 ? '−' : '+'} ${sig(Math.abs(u.d))}ε`}</span>
        {' ↦ '}
        <span style={{ color: cout, fontWeight: 600 }}>{`${sig(out.v)} ${out.d < 0 ? '−' : '+'} ${sig(Math.abs(out.d))}ε`}</span>
        <br />
        <span style={{ color: 'var(--ink-3)' }}>{`${tr('pendiente', 'slope')} g′(u) = ${sig(slope)}`}</span>
      </div>
    </div>
  );
}
