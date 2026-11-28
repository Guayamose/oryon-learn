import { useMemo, useRef, useState } from 'react';
import { Widget, Plot, Polygon, Draggable, Segment, Curve, Region, FunctionGraph, PointMark, Slider, Select, Button, Readout, Callout, RichText, Legend, useNarrow, useAnimationFrame, num, ROLE, type Vec2 } from '@/widgets/kit';
import { PlotText, sigmoid, softplus, gelu, dgelu, prefersReducedMotion } from './lib';

/*
  Interactivo 3 de m03-l01: el cono de Lipschitz.
  Pregunta: ¿qué mide la constante de Lipschitz y cómo se calcula?
  Un doble cono vertical de pendiente L, con el vértice en un punto de la gráfica que arrastra el lector, marca la
  región prohibida {|y − f(x₀)| > L|x − x₀|}. f es L-Lipschitz si la gráfica nunca entra en el cono, con el vértice
  donde sea. Abajo, |f′| y el nivel L: todo vértice donde |f′| > L falla (y puede fallar alguno vecino). Al barrer el vértice, el
  récord del L mínimo por vértice converge a sup|f′| (1/4 en la sigmoide, 1 en tanh); con √x no hay L que valga.
*/

type Key = 'sigmoid' | 'tanh' | 'softplus' | 'relu' | 'gelu' | 'sqrt';

interface LSpec {
  label: string;
  f: (x: number) => number;
  df: (x: number) => number;
  dom: [number, number];
  view: { x: [number, number]; y: [number, number] };
  lip: number; // sup |f'| exacto (Infinity si no es Lipschitz)
  lipTex: string;
  x0: number;
  L0: number;
  dMax: number; // techo del panel de |f'|
}

const SPECS: Record<Key, LSpec> = {
  sigmoid: {
    label: 'Sigmoide σ',
    f: sigmoid,
    df: (x) => sigmoid(x) * (1 - sigmoid(x)),
    dom: [-6, 6],
    view: { x: [-6, 6], y: [-1.4, 2.4] },
    lip: 0.25,
    lipTex: '1/4',
    x0: -2,
    L0: 0.4,
    dMax: 0.5,
  },
  tanh: {
    label: 'tanh',
    f: Math.tanh,
    df: (x) => 1 - Math.tanh(x) ** 2,
    dom: [-6, 6],
    view: { x: [-6, 6], y: [-2, 2] },
    lip: 1,
    lipTex: '1',
    x0: -1.5,
    L0: 1.3,
    dMax: 1.6,
  },
  softplus: {
    label: 'Softplus',
    f: softplus,
    df: sigmoid,
    dom: [-6, 6],
    view: { x: [-6, 6], y: [-1.5, 5] },
    lip: 1,
    lipTex: '1 (sin alcanzarse)',
    x0: -1,
    L0: 1.3,
    dMax: 1.6,
  },
  relu: {
    label: 'ReLU',
    f: (x) => Math.max(0, x),
    df: (x) => (x > 0 ? 1 : 0),
    dom: [-6, 6],
    view: { x: [-6, 6], y: [-1.5, 5] },
    lip: 1,
    lipTex: '1',
    x0: -1,
    L0: 1.3,
    dMax: 1.6,
  },
  gelu: {
    label: 'GELU',
    f: gelu,
    df: dgelu,
    dom: [-6, 6],
    view: { x: [-6, 6], y: [-1.5, 5] },
    lip: 1.1289,
    lipTex: '\\approx 1.129',
    x0: 0.5,
    L0: 1.3,
    dMax: 1.6,
  },
  sqrt: {
    label: '√x en [0, 4]',
    f: (x) => Math.sqrt(Math.max(0, x)),
    df: (x) => (x <= 0 ? Infinity : 0.5 / Math.sqrt(x)),
    dom: [0, 4],
    view: { x: [-0.6, 4.4], y: [-0.9, 2.6] },
    lip: Infinity,
    lipTex: '\\infty',
    x0: 1.5,
    L0: 1,
    dMax: 3,
  },
};

const GRID = 900;

/** L mínimo con el vértice en x0: sup |f(x) − f(x0)|/|x − x0| (malla fina más la derivada en x0). */
function localLip(S: LSpec, x0: number): number {
  // √x con el vértice en 0: el cociente 1/√x no está acotado (la malla solo vería un número grande)
  if (!Number.isFinite(S.lip) && x0 <= S.dom[0]) return Infinity;
  const f0 = S.f(x0);
  let best = 0;
  const [a, b] = S.dom;
  for (let i = 0; i <= GRID; i++) {
    const x = a + ((b - a) * i) / GRID;
    if (Math.abs(x - x0) < 1e-9) continue;
    best = Math.max(best, Math.abs(S.f(x) - f0) / Math.abs(x - x0));
  }
  // cerca del vértice el cociente tiende a |f'(x0)| (o a ∞ en el borde de √x)
  for (const hh of [1e-3, -1e-3, 1e-5, -1e-5]) {
    const x = x0 + hh;
    if (x < a || x > b) continue;
    best = Math.max(best, Math.abs(S.f(x) - f0) / Math.abs(hh));
  }
  return best;
}

export default function LipschitzCone({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [key, setKey] = useState<Key>('sigmoid');
  const S = SPECS[key];
  const [x0, setX0] = useState(S.x0);
  const [L, setL] = useState(S.L0);
  // el récord empieza con el vértice inicial, para que nunca muestre un L menor que el que ya se ve
  const [record, setRecord] = useState(() => localLip(SPECS.sigmoid, SPECS.sigmoid.x0));
  const [sweeping, setSweeping] = useState(false);
  const dir = useRef(1);

  const y0 = S.f(x0);
  const lip0 = useMemo(() => localLip(S, x0), [S, x0]);

  const moveVertex = (x: number) => {
    const c = Math.min(S.dom[1], Math.max(S.dom[0], x));
    setX0(c);
    const l = localLip(S, c);
    setRecord((r) => Math.max(r, l));
  };

  useAnimationFrame(
    (_t, dt) => {
      const span = S.dom[1] - S.dom[0];
      let nx = x0 + dir.current * Math.min(dt, 0.05) * span * 0.22;
      if (nx >= S.dom[1]) {
        nx = S.dom[1];
        setSweeping(false);
      }
      moveVertex(nx);
    },
    sweeping,
  );

  const reset = (k: Key = key) => {
    setX0(SPECS[k].x0);
    setL(SPECS[k].L0);
    setRecord(localLip(SPECS[k], SPECS[k].x0));
    setSweeping(false);
  };

  // tramos de la gráfica dentro del cono prohibido
  const bad = useMemo(() => {
    const segs: Vec2[][] = [];
    let cur: Vec2[] = [];
    const [a, b] = S.dom;
    const n = 700;
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n;
      const y = S.f(x);
      const inside = Math.abs(y - y0) > L * Math.abs(x - x0) + 1e-9;
      if (inside) cur.push([x, y]);
      else if (cur.length) {
        segs.push(cur);
        cur = [];
      }
    }
    if (cur.length) segs.push(cur);
    return segs;
  }, [S, x0, y0, L]);
  // la malla puede no ver violaciones muy pegadas al vértice: usa también el L mínimo local
  const violates = bad.length > 0 || lip0 > L * (1 + 1e-6);

  const D = 60;
  const upper: Vec2[] = [
    [x0, y0],
    [x0 + D, y0 + L * D],
    [x0 + D, y0 + 1e4],
    [x0 - D, y0 + 1e4],
    [x0 - D, y0 + L * D],
  ];
  const lower: Vec2[] = upper.map(([x, y]) => [x, 2 * y0 - y]);

  const status = (() => {
    if (!Number.isFinite(S.lip) && x0 < 0.02)
      return { tone: 'warn' as const, text: en ? 'With vertex at 0, $|\\sqrt{x} - 0|/|x - 0| = 1/\\sqrt{x} \\to \\infty$: the graph enters the cone for **any** $L$. $\\sqrt{x}$ is not Lipschitz on $[0, 4]$.' : 'Con el vértice en 0, $|\\sqrt{x} - 0|/|x - 0| = 1/\\sqrt{x} \\to \\infty$: la gráfica entra en el cono para **cualquier** $L$. $\\sqrt{x}$ no es Lipschitz en $[0, 4]$.' };
    if (violates) return { tone: 'warn' as const, text: en ? `The graph enters the cone: this vertex requires $L \\ge ${num(lip0, 3)}$.` : `La gráfica entra en el cono: con este vértice hace falta $L \\ge ${num(lip0, 3)}$.` };
    if (L >= S.lip) return { tone: 'good' as const, text: en ? `$L \\ge \\sup|f'| = ${S.lipTex}$: no vertex can fail. This is a Lipschitz constant.` : `$L \\ge \\sup|f'| = ${S.lipTex}$: ningún vértice puede fallar. Es una constante de Lipschitz.` };
    return { tone: 'info' as const, text: en ? 'This vertex works, but $L < \\sup|f\'|$: find a failing vertex (see where $|f\'|$ exceeds $L$ below) or press “Sweep vertex”.' : 'Este vértice no falla, pero $L < \\sup|f\'|$: busca el vértice que falla (mira dónde $|f\'|$ supera a $L$ abajo) o pulsa «Barrer el vértice».' };
  })();

  const dCap = (x: number) => Math.min(S.dMax * 1.2, Math.abs(S.df(x)));

  return (
    <Widget
      locale={locale}
      onReset={() => reset()}
      hint={en ? 'Drag the vertex along the graph and lower $L$ to the critical value. The graph must never enter the red region, wherever the vertex is.' : 'Arrastra el vértice por la gráfica y baja $L$ hasta el valor crítico. La gráfica no debe entrar nunca en la zona roja, con el vértice donde sea.'}
      controls={
        <>
          <Select
            label={en ? 'Function' : 'Función'}
            value={key}
            options={(Object.keys(SPECS) as Key[]).map((k) => ({ value: k, label: en ? SPECS[k].label.replace('Sigmoide', 'Sigmoid').replace(' en ', ' on ') : SPECS[k].label }))}
            onChange={(k) => {
              setKey(k);
              reset(k);
            }}
          />
          <Slider label={en ? 'Cone slope $L$' : 'Pendiente del cono $L$'} value={L} min={0} max={key === 'sqrt' ? 4 : 2} step={0.005} onChange={setL} format={(v) => num(v, 3)} color={ROLE.v} />
          <Slider label={en ? 'Vertex $x_0$' : 'Vértice $x_0$'} value={x0} min={S.dom[0]} max={S.dom[1]} step={0.01} onChange={moveVertex} color={ROLE.u} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              disabled={sweeping}
              onClick={() => {
                if (prefersReducedMotion()) {
                  let r = 0;
                  for (let i = 0; i <= 240; i++) r = Math.max(r, localLip(S, S.dom[0] + ((S.dom[1] - S.dom[0]) * i) / 240));
                  setRecord((p) => Math.max(p, r));
                  return;
                }
                dir.current = 1;
                setX0(S.dom[0]);
                setSweeping(true);
              }}
            >
              {en ? 'Sweep vertex' : 'Barrer el vértice'}
            </Button>
            <Button onClick={() => setRecord(lip0)}>{en ? 'Clear record' : 'Borrar récord'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Minimum $L$ for this vertex' : '$L$ mínimo con este vértice'} value={Number.isFinite(lip0) && lip0 < 1e3 ? num(lip0, 3) : '∞'} emphasis={violates} />
          <Readout label={en ? 'Record while moving the vertex' : 'Récord al mover el vértice'} value={record > 1e3 ? '∞' : num(record, 3)} />
          <Readout label={en ? '$\\sup |f\'|$ (theory)' : '$\\sup |f\'|$ (teoría)'} value={Number.isFinite(S.lip) ? num(S.lip, 3) : '∞'} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <Plot x={S.view.x} y={S.view.y} equal={!narrow} height={narrow ? 230 : 330} grid ariaLabel={en ? 'Graph of f with forbidden double cone of slope L' : 'Gráfica de f con el doble cono prohibido de pendiente L'}>
        <Polygon points={upper} fill={ROLE.v} fillOpacity={0.1} stroke="none" width={0} />
        <Polygon points={lower} fill={ROLE.v} fillOpacity={0.1} stroke="none" width={0} />
        <Segment from={[x0 - D, y0 - L * D]} to={[x0 + D, y0 + L * D]} color={ROLE.v} width={1.25} dashed opacity={0.85} />
        <Segment from={[x0 - D, y0 + L * D]} to={[x0 + D, y0 - L * D]} color={ROLE.v} width={1.25} dashed opacity={0.85} />
        <FunctionGraph f={S.f} domain={S.dom} color={ROLE.u} width={2.5} samples={500} />
        {bad.map((seg, i) => (
          <Curve key={i} points={seg.length > 1 ? seg : [seg[0], [seg[0][0] + 1e-3, seg[0][1]]]} color={ROLE.v} width={4.5} />
        ))}
        <Draggable value={[x0, y0]} onChange={(p) => { setSweeping(false); moveVertex(p[0]); }} constrain={(p) => [p[0], S.f(Math.min(S.dom[1], Math.max(S.dom[0], p[0])))]} color={ROLE.u} r={7} name={en ? 'cone vertex' : 'vértice del cono'} />
      </Plot>
      <div style={{ marginTop: '0.45rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
          <RichText text={en ? '$|f\'(x)|$ and level $L$: red shows where $|f\'| > L$' : '$|f\'(x)|$ y el nivel $L$: en rojo, donde $|f\'| > L$'} />
        </div>
        <Plot x={S.view.x} y={[-0.06 * S.dMax, S.dMax]} equal={false} height={narrow ? 110 : 130} grid={false} axes={false} ticks={false} margin={{ left: 8, right: 8, top: 6, bottom: 6 }} ariaLabel={en ? 'Absolute derivative versus level L' : 'Valor absoluto de la derivada frente al nivel L'}>
          <Segment from={[S.view.x[0], 0]} to={[S.view.x[1], 0]} color="var(--viz-axis)" width={1.25} />
          <Region f={(x) => Math.max(L, dCap(x))} g={() => L} a={S.dom[0]} b={S.dom[1]} color={ROLE.v} opacity={0.35} samples={400} />
          <FunctionGraph f={dCap} domain={[S.dom[0] + (key === 'sqrt' ? 1e-4 : 0), S.dom[1]]} color={ROLE.w} width={2.25} samples={600} />
          <Segment from={[S.view.x[0], L]} to={[S.view.x[1], L]} color={ROLE.v} width={1.5} dashed />
          <Segment from={[x0, 0]} to={[x0, S.dMax]} color={ROLE.u} width={1.25} opacity={0.7} />
          <PointMark at={[x0, Math.min(S.dMax, dCap(x0))]} color={ROLE.u} r={4} />
          <PlotText at={[S.view.x[1], Math.min(L, S.dMax * 0.9)]} anchor="end" offset={[-4, -10]} style={{ fill: ROLE.v, fontSize: 11.5 }}>
            {`L = ${num(L, 3)}`}
          </PlotText>
        </Plot>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: '$f$', color: ROLE.u, kind: 'line' },
            { label: en ? 'forbidden cone $|y - f(x_0)| > L|x - x_0|$' : 'cono prohibido $|y - f(x_0)| > L|x - x_0|$', color: ROLE.v, kind: 'area' },
            { label: "$|f'|$", color: ROLE.w, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
