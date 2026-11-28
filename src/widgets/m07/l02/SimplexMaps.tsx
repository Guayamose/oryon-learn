import { useCallback, useId, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Draggable,
  Select,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  RichText,
  usePlot,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { H3, bary, clampSimplex, fromBary, klBits, num, px } from './lib';

/*
  Interactivo 2 de m07-l02: D(p‖q) frente a D(q‖p) en el símplex de 3 resultados.
  Pregunta: si la KL fuese una distancia, ¿tendría las mismas curvas de nivel mirada desde p que desde q?
  p (azul) y q (naranja) son puntos del triángulo de distribuciones sobre 3 resultados. A la izquierda se pinta
  q ↦ D(p‖q) y a la derecha q ↦ D(q‖p), con bandas de nivel en bits. Cerca de p las dos son la misma elipse
  (la aproximación cuadrática ½ Σ δ²/p, discontinua); lejos de p se separan. Cerca de un borde donde p tiene
  masa, D(p‖q) explota; D(q‖p) no. Con p en el borde, D(q‖p) es infinita en todo el interior.
*/

type PKey = 'interior' | 'center' | 'vertex' | 'edge';
const P_PRESETS: Record<PKey, { label: string; p: number[] }> = {
  interior: { label: 'p interior (0.5, 0.3, 0.2)', p: [0.5, 0.3, 0.2] },
  center: { label: 'p uniforme', p: [1 / 3, 1 / 3, 1 / 3] },
  vertex: { label: 'p cerca de un vértice', p: [0.86, 0.09, 0.05] },
  edge: { label: 'p sobre un borde (p₃ = 0)', p: [0.6, 0.4, 0] },
};
const Q0 = [0.15, 0.2, 0.65];

const LEVELS = [0.05, 0.15, 0.3, 0.6, 1, 1.6, 2.5];
const BIG = 40;
const LOG2E = 1 / Math.LN2;

const V1: Vec2 = [0, 0];
const V2: Vec2 = [1, 0];
const V3: Vec2 = [0.5, H3];
const TRI: Vec2[] = [V1, V2, V3];

/** Proyecta al triángulo y pega a los bordes si está a menos de 0.012. */
function constrainSimplex(pt: Vec2): Vec2 {
  const b = clampSimplex(bary(pt[0], pt[1]));
  const snapped = b.map((x) => (x < 0.012 ? 0 : x));
  const s = snapped.reduce((a, x) => a + x, 0);
  return fromBary(snapped.map((x) => x / s));
}

/** Triángulo, recorte y bandas: todo dentro de un <Plot>. */
function TriangleLayer({ f, c, quad, p, children }: { f: (x: number, y: number) => number; c: number; quad: boolean; p: number[]; children?: React.ReactNode }) {
  const { sx, sy } = usePlot();
  const uid = useId().replace(/:/g, '');
  const pts = TRI.map((v) => `${px(sx(v[0]))},${px(sy(v[1]))}`).join(' ');
  const colorFn = useCallback(() => 'var(--ink-3)', []);
  const ramp = useCallback((_l: number, i: number) => `var(--seq-${(i + 1) * 100})`, []);
  const pxy = fromBary(p);
  // elipse de la aproximación cuadrática ½ log2(e) Σ δ_i² / p_i = c, en el plano del triángulo
  const ellipse = useMemo(() => {
    if (!quad || p.some((x) => x < 0.02)) return null;
    const pts2: Vec2[] = [];
    const n = 120;
    for (let k = 0; k <= n; k++) {
      const th = (2 * Math.PI * k) / n;
      const dx = Math.cos(th);
      const dy = Math.sin(th);
      const d3 = dy / H3;
      const d2 = dx - d3 / 2;
      const d1 = -d2 - d3;
      const Q = 0.5 * LOG2E * (d1 * d1 / p[0] + d2 * d2 / p[1] + d3 * d3 / p[2]);
      const r = Math.sqrt(c / Q);
      pts2.push([pxy[0] + r * dx, pxy[1] + r * dy]);
    }
    return pts2;
  }, [quad, c, p[0], p[1], p[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  const f1 = useCallback((x: number, y: number) => f(x, y), [f]);
  const cLevels = useMemo(() => [c], [c]);
  return (
    <g>
      <defs>
        <clipPath id={`tri${uid}`}>
          <polygon points={pts} />
        </clipPath>
      </defs>
      <polygon points={pts} fill="var(--viz-surface)" />
      <g clipPath={`url(#tri${uid})`}>
        <Contours f={f1} levels={LEVELS} color={colorFn} width={0.8} resolution={130} fillRamp={ramp} />
        <Contours f={f1} levels={cLevels} color="var(--accent-strong)" width={2.6} resolution={130} />
        {ellipse && <Curve points={ellipse} color="var(--ink)" width={2} dashed />}
      </g>
      <polygon points={pts} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} strokeLinejoin="round" />
      {children}
    </g>
  );
}

export default function SimplexMaps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p, setP] = useState<number[]>(P_PRESETS.interior.p);
  const [q, setQ] = useState<number[]>(Q0);
  const [pk, setPk] = useState<PKey>('interior');
  const [c, setC] = useState(0.15);
  const [quad, setQuad] = useState(true);
  const narrow = useNarrow();

  const fpq = useCallback(
    (x: number, y: number) => Math.min(BIG, klBits(p, clampSimplex(bary(x, y)))),
    [p],
  );
  const fqp = useCallback(
    (x: number, y: number) => Math.min(BIG, klBits(clampSimplex(bary(x, y)), p)),
    [p],
  );

  const dpq = klBits(p, q);
  const dqp = klBits(q, p);
  const pXY = fromBary(p);
  const qXY = fromBary(q);
  const pEdge = p.some((x) => x === 0);

  // las coordenadas pegadas a un borde deben quedar en 0 exacto (no en 1e-17): de ello depende que la KL sea ∞
  const toDist = (pt: Vec2) => {
    const b = bary(...constrainSimplex(pt)).map((x) => (x < 1e-9 ? 0 : x));
    const s = b.reduce((a, x) => a + x, 0);
    return b.map((x) => x / s);
  };
  const onP = (pt: Vec2) => setP(toDist(pt));
  const onQ = (pt: Vec2) => setQ(toDist(pt));
  const f3 = (v: number[]) => `(${v.map((x) => num(x, 2)).join(', ')})`;

  const reset = () => {
    setP(P_PRESETS.interior.p);
    setQ(Q0);
    setPk('interior');
    setC(0.15);
    setQuad(true);
  };

  const status = (() => {
    if (pEdge && p.some((x) => x > 0) && q.some((x, i) => x > 0 && p[i] === 0))
      return { tone: 'warn' as const, text: en ? 'p is on an edge: its support excludes the third outcome, and $\\KL(q\\,\\|\\,p) = \\infty$ when $q$ assigns it mass. The entire interior at right has the highest-level color.' : 'p está en un borde: su soporte no incluye el tercer resultado, y $\\KL(q\\,\\|\\,p) = \\infty$ en cuanto $q$ da masa a ese resultado. A la derecha todo el interior tiene el color del nivel más alto.' };
    if (Number.isFinite(dpq) && !Number.isFinite(dqp)) return { tone: 'warn' as const, text: en ? '$\\KL(p\\,\\|\\,q)$ is finite but $\\KL(q\\,\\|\\,p) = \\infty$: $q$ assigns mass where $p$ does not.' : '$\\KL(p\\,\\|\\,q)$ es finita pero $\\KL(q\\,\\|\\,p) = \\infty$: $q$ da masa donde $p$ no la da.' };
    if (!Number.isFinite(dpq)) return { tone: 'warn' as const, text: en ? '$q$ is on an edge where $p$ has mass: $\\KL(p\\,\\|\\,q) = \\infty$, while $\\KL(q\\,\\|\\,p)$ remains finite.' : '$q$ está en un borde donde $p$ tiene masa: $\\KL(p\\,\\|\\,q) = \\infty$, mientras $\\KL(q\\,\\|\\,p)$ sigue siendo finita.' };
    if (Math.max(dpq, dqp) > 0 && Math.max(dpq, dqp) / Math.max(1e-9, Math.min(dpq, dqp)) > 1.5)
      return { tone: 'info' as const, text: en ? 'The two divergences now differ substantially: there is no single distance from $q$ to $p$.' : 'Las dos divergencias ya difieren de forma notable: no hay un único «cuánto dista $q$ de $p$».' };
    return { tone: 'info' as const, text: en ? 'Near $p$ the divergences almost agree (the dashed ellipse approximates them). Move away and watch them separate.' : 'Cerca de $p$ las dos divergencias casi coinciden (la elipse discontinua las aproxima). Aléjate y mira cómo se separan.' };
  })();

  const panel = (title: string, f: (x: number, y: number) => number) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem', textAlign: 'center' }}>
        <RichText text={title} />
      </div>
      <Plot x={[-0.08, 1.08]} y={[-0.08, 0.95]} grid={false} axes={false} ticks={false} ariaLabel={`${en ? 'Map of' : 'Mapa de'} ${title}`} margin={{ left: 2, right: 2, top: 2, bottom: 2 }}>
        <TriangleLayer f={f} c={c} quad={quad} p={p}>
          <Draggable value={pXY} onChange={onP} color="var(--viz-1)" r={7} label="p" labelOffset={[-14, -14]} name={en ? 'distribution p' : 'distribución p'} constrain={constrainSimplex} />
          <Draggable value={qXY} onChange={onQ} color="var(--viz-2)" r={7} label="q" labelOffset={[12, -14]} name={en ? 'distribution q' : 'distribución q'} constrain={constrainSimplex} />
        </TriangleLayer>
      </Plot>
    </div>
  );

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? 'Drag $q$ (orange) or $p$ (blue) around the triangle. Move $q$ toward an edge where $p$ has mass; then move $p$ to an edge.' : 'Arrastra $q$ (naranja) o $p$ (azul) por el triángulo. Acerca $q$ a un borde donde $p$ tiene masa; después baja $p$ a un borde.'}
      controls={
        <>
          <Select
            label={en ? 'Distribution p' : 'Distribución p'}
            value={pk}
            options={(Object.keys(P_PRESETS) as PKey[]).map((k) => ({ value: k, label: en ? ({ interior: 'Interior p (0.5, 0.3, 0.2)', center: 'Uniform p', vertex: 'p near a vertex', edge: 'p on an edge (p₃ = 0)' } as const)[k] : P_PRESETS[k].label }))}
            onChange={(k) => {
              setPk(k);
              setP(P_PRESETS[k].p);
            }}
          />
          <Slider label={en ? 'Highlighted level $c$ (bits)' : 'Nivel resaltado $c$ (bits)'} value={c} min={0.02} max={1.5} step={0.01} onChange={setC} />
          <Toggle label={en ? 'Quadratic approximation at level $c$' : 'Aproximación cuadrática de nivel $c$'} checked={quad} onChange={setQuad} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                const t = p;
                setP(q);
                setQ(t);
                setPk('interior');
              }}
            >
              {en ? 'Swap p and q' : 'Intercambiar p y q'}
            </Button>
            <Button onClick={() => setQ(p)}>{en ? 'Move q to p' : 'Llevar q a p'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="$\KL(p\,\|\,q)$" value={`${num(dpq, 3)} bits`} emphasis />
          <Readout label="$\KL(q\,\|\,p)$" value={`${num(dqp, 3)} bits`} emphasis />
          <Readout label="$p$" value={f3(p)} color="var(--viz-1)" />
          <Readout label="$q$" value={f3(q)} color="var(--viz-2)" />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: narrow ? '0.5rem' : '0.75rem' }}>
        {panel(en ? '$\\KL(p\\,\\|\\,q)$ as a function of $q$' : '$\\KL(p\\,\\|\\,q)$ según $q$', fpq)}
        {panel(en ? '$\\KL(q\\,\\|\\,p)$ as a function of $q$' : '$\\KL(q\\,\\|\\,p)$ según $q$', fqp)}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', margin: '0.5rem 0 0 0.25rem', font: '400 0.76rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span>0.05 bits</span>
          <span style={{ display: 'inline-flex' }} aria-hidden="true">
            {LEVELS.map((_, i) => (
              <span key={i} style={{ width: 22, height: 10, background: `var(--seq-${(i + 1) * 100})`, border: '1px solid var(--line)', marginRight: -1 }} />
            ))}
          </span>
          <span>{en ? '2.5 bits or more (includes ∞)' : '2.5 bits o más (incluye ∞)'}</span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 20, height: 0, borderTop: '2.6px solid var(--accent-strong)' }} aria-hidden="true" />
          <RichText text={en ? 'level $c$' : 'nivel $c$'} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 20, height: 0, borderTop: '2px dashed var(--ink)' }} aria-hidden="true" />
          {en ? 'quadratic approximation' : 'aproximación cuadrática'}
        </span>
      </div>
    </Widget>
  );
}
