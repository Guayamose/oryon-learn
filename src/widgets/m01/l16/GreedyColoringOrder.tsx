import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Player, useWidth, r2, rng } from '@/widgets/kit';
import { adjacency, greedyColoring, dsaturOrder, chromaticNumber, type Graph, type Edge } from './lib';
import { useStepperAt } from './hooks';

/*
  Interactivo 2 de m01-l16: el orden importa en la coloración voraz.
  Pregunta: ¿cuántos colores gasta la coloración voraz y de qué depende?
  En el grafo corona (K_{n,n} sin un emparejamiento perfecto), que es bipartito, el orden u₁ v₁ u₂ v₂ ... obliga a
  usar n colores y el orden «un lado y luego el otro» usa 2. El lector reordena los vértices (pulsa dos fichas para
  intercambiarlas), reproduce la coloración paso a paso viendo qué colores bloquean los vecinos ya coloreados, y la
  compara con DSatur. Petersen y Grötzsch muestran que, sin triángulos, χ puede ser 3 o 4.
*/

type Kind = 'corona' | 'petersen' | 'grotzsch';

interface Layout {
  g: Graph;
  name: (v: number) => { base: string; sub: string };
  pos: (v: number, W: number, H: number) => [number, number];
  /** dirección de la etiqueta: −1 arriba, 1 abajo, o un ángulo radial */
  labelAt: (v: number, W: number, H: number) => [number, number];
  omega: number;
  height: (W: number) => number;
}

function crown(n: number): Layout {
  const edges: Edge[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) edges.push([i, n + j]);
  const x = (i: number, W: number) => r2(W * (0.08 + (0.84 * (i + 0.5)) / n));
  return {
    g: { n: 2 * n, edges },
    name: (v) => (v < n ? { base: 'u', sub: String(v + 1) } : { base: 'v', sub: String(v - n + 1) }),
    pos: (v, W, H) => (v < n ? [x(v, W), r2(H * 0.24)] : [x(v - n, W), r2(H * 0.78)]),
    labelAt: (v, W, H) => (v < n ? [x(v, W), r2(H * 0.24 - 26)] : [x(v - n, W), r2(H * 0.78 + 36)]),
    omega: 2,
    height: (W) => Math.min(250, Math.max(190, W * 0.5)),
  };
}

const ring = (v: number, k: number, R: number, cx: number, cy: number, rot = -Math.PI / 2): [number, number] => {
  const a = rot + (2 * Math.PI * v) / k;
  return [r2(cx + R * Math.cos(a)), r2(cy + R * Math.sin(a))];
};

function petersen(): Layout {
  const edges: Edge[] = [];
  for (let i = 0; i < 5; i++) {
    edges.push([i, (i + 1) % 5], [i, i + 5], [5 + i, 5 + ((i + 2) % 5)]);
  }
  const R = (W: number, H: number) => Math.min(W, H) * 0.4;
  return {
    g: { n: 10, edges },
    name: (v) => ({ base: 'p', sub: String(v + 1) }),
    pos: (v, W, H) => (v < 5 ? ring(v, 5, R(W, H), W / 2, H / 2 + 6) : ring(v - 5, 5, R(W, H) * 0.48, W / 2, H / 2 + 6)),
    labelAt: (v, W, H) => (v < 5 ? ring(v, 5, R(W, H) + 26, W / 2, H / 2 + 10) : ring(v - 5, 5, R(W, H) * 0.48 + 24, W / 2, H / 2 + 10, -Math.PI / 2 + 0.42)),
    omega: 2,
    height: (W) => Math.min(330, Math.max(260, W * 0.62)),
  };
}

function grotzsch(): Layout {
  const edges: Edge[] = [];
  for (let i = 0; i < 5; i++) {
    edges.push([i, (i + 1) % 5], [5 + i, (i + 4) % 5], [5 + i, (i + 1) % 5], [10, 5 + i]);
  }
  const R = (W: number, H: number) => Math.min(W, H) * 0.42;
  return {
    g: { n: 11, edges },
    name: (v) => (v < 5 ? { base: 'a', sub: String(v + 1) } : v < 10 ? { base: 'b', sub: String(v - 4) } : { base: 'c', sub: '' }),
    pos: (v, W, H) => (v < 5 ? ring(v, 5, R(W, H), W / 2, H / 2 + 6) : v < 10 ? ring(v - 5, 5, R(W, H) * 0.52, W / 2, H / 2 + 6) : [r2(W / 2), r2(H / 2 + 6)]),
    labelAt: (v, W, H) =>
      v < 5 ? ring(v, 5, R(W, H) + 26, W / 2, H / 2 + 10) : v < 10 ? ring(v - 5, 5, R(W, H) * 0.52 + 22, W / 2, H / 2 + 10, -Math.PI / 2 + 0.5) : [r2(W / 2 + 22), r2(H / 2 + 26)],
    omega: 2,
    height: (W) => Math.min(330, Math.max(260, W * 0.62)),
  };
}

const COL = (c: number) => `var(--viz-${Math.min(8, Math.max(1, c))})`;

function badOrder(kind: Kind, n: number, adj: number[][]): number[] {
  if (kind === 'corona') return Array.from({ length: n }, (_, i) => [i, n + i]).flat();
  // el peor de 3000 órdenes al azar (semilla fija: siempre el mismo)
  const r = rng(2024);
  let worst: number[] = [...adj.keys()];
  let wc = 0;
  for (let t = 0; t < 3000; t++) {
    const o = [...adj.keys()];
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    const c = Math.max(...greedyColoring(adj, o));
    if (c > wc) {
      wc = c;
      worst = o;
    }
  }
  return worst;
}

function goodOrder(kind: Kind, n: number, N: number): number[] {
  if (kind === 'corona') return Array.from({ length: 2 * n }, (_, i) => i);
  return Array.from({ length: N }, (_, i) => i);
}

export default function GreedyColoringOrder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [kind, setKind] = useState<Kind>('corona');
  const [n, setN] = useState(5);
  const L = useMemo(() => (kind === 'corona' ? crown(n) : kind === 'petersen' ? petersen() : grotzsch()), [kind, n]);
  const N = L.g.n;
  const adj = useMemo(() => adjacency(L.g), [L]);
  const bad = useMemo(() => badOrder(kind, n, adj), [kind, n, adj]);
  const dsat = useMemo(() => dsaturOrder(adj), [adj]);
  const chi = useMemo(() => chromaticNumber(adj), [adj]);
  const [order, setOrder] = useState<number[]>(() => badOrder('corona', 5, adjacency(crown(5).g)));
  const [orderName, setOrderName] = useState<'malo' | 'bueno' | 'dsatur' | 'azar' | 'propio'>('malo');
  const [sel, setSel] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const stepper = useStepperAt(N + 1, N, 900);
  const [ref, width] = useWidth<HTMLDivElement>(480, 260);

  const ord = order.length === N ? order : bad;
  const finalCol = useMemo(() => greedyColoring(adj, ord), [adj, ord]);
  const used = Math.max(...finalCol);
  const dsatUsed = useMemo(() => Math.max(...greedyColoring(adj, dsat)), [adj, dsat]);
  const step = Math.min(stepper.step, N);
  const shown = new Set(ord.slice(0, step));
  const cur = step > 0 ? ord[step - 1] : -1;
  const pos = new Map(ord.map((v, i) => [v, i]));
  const backDeg = ord.map((v, i) => adj[v].filter((w) => (pos.get(w) ?? 0) < i).length);
  const orderBound = 1 + Math.max(0, ...backDeg);
  const Delta = Math.max(...adj.map((l) => l.length));

  const apply = (o: number[], name: typeof orderName) => {
    setOrder(o);
    setOrderName(name);
    setSel(null);
    stepper.setPlaying(false);
    stepper.setStep(o.length);
  };
  const changeGraph = (k: Kind, m: number) => {
    setKind(k);
    setN(m);
    const Lk = k === 'corona' ? crown(m) : k === 'petersen' ? petersen() : grotzsch();
    const a = adjacency(Lk.g);
    apply(badOrder(k, m, a), 'malo');
  };
  const pick = (v: number) => {
    if (sel === null) return setSel(v);
    if (sel === v) return setSel(null);
    const o = [...ord];
    const i = o.indexOf(sel);
    const j = o.indexOf(v);
    [o[i], o[j]] = [o[j], o[i]];
    apply(o, 'propio');
  };
  const shuffle = () => {
    const r = rng(seed * 31 + N);
    setSeed(seed + 1);
    const o = [...Array(N).keys()];
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(r.uniform() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    apply(o, 'azar');
  };

  // explicación del paso actual
  let stepText = '';
  if (step === 0) stepText = en ? 'No vertices colored. Play to color them in the order shown.' : 'Ningún vértice coloreado. Pulsa reproducir para colorear en el orden de la fila.';
  else {
    const nm = L.name(cur);
    const nbCols = [...new Set(adj[cur].filter((w) => (pos.get(w) ?? 0) < step - 1).map((w) => finalCol[w]))].sort((a, b) => a - b);
    stepText = en ? `Step ${step}: $${nm.base}${nm.sub ? `_{${nm.sub}}` : ''}$. ${nbCols.length ? `Its colored neighbors use ${nbCols.join(', ')}` : 'No neighbor is colored yet'}, so it receives ${finalCol[cur]}, the smallest available color.` : `Paso ${step}: $${nm.base}${nm.sub ? `_{${nm.sub}}` : ''}$. ${nbCols.length ? `Sus vecinos ya coloreados usan ${nbCols.join(', ')}` : 'Ningún vecino tiene color aún'}, así que recibe el ${finalCol[cur]}, el menor libre.`;
  }

  const W = Math.min(width, 520);
  const H = Math.round(L.height(W));
  const colorAt = (v: number) => (shown.has(v) ? finalCol[v] : 0);

  return (
    <Widget
      locale={locale}
      hint={en ? 'Select two vertices (in the graph or order row) to swap their positions.' : 'Pulsa dos vértices (en el grafo o en la fila del orden) para intercambiar su posición en el orden.'}
      onReset={() => changeGraph('corona', 5)}
      controls={
        <>
          <Segmented
            label={en ? 'Graph' : 'Grafo'}
            value={kind}
            onChange={(k) => changeGraph(k, n)}
            options={[
              { value: 'corona', label: en ? 'Crown' : 'Corona' },
              { value: 'petersen', label: 'Petersen' },
              { value: 'grotzsch', label: 'Grötzsch' },
            ]}
          />
          {kind === 'corona' && <Slider label={en ? 'Pairs $n$ (vertices $2n$)' : 'Pares $n$ (vértices $2n$)'} value={n} min={3} max={7} step={1} onChange={(m) => changeGraph('corona', m)} format={(m) => String(m)} />}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => apply(bad, 'malo')} variant={orderName === 'malo' ? 'primary' : 'default'}>
              {kind === 'corona' ? 'u₁ v₁ u₂ v₂ …' : en ? 'Bad order' : 'Orden malo'}
            </Button>
            <Button onClick={() => apply(goodOrder(kind, n, N), 'bueno')} variant={orderName === 'bueno' ? 'primary' : 'default'}>
              {kind === 'corona' ? (en ? 'One side, then the other' : 'Un lado, luego el otro') : en ? 'Natural order' : 'Orden natural'}
            </Button>
            <Button onClick={shuffle} variant={orderName === 'azar' ? 'primary' : 'default'}>
              {en ? 'Random' : 'Al azar'}
            </Button>
            <Button onClick={() => apply(dsat, 'dsatur')} variant={orderName === 'dsatur' ? 'primary' : 'default'}>
              {en ? 'DSatur order' : 'Orden de DSatur'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Colors with this order' : 'Colores con este orden'} value={String(used)} emphasis color={COL(used)} />
          <Readout label="DSatur" value={String(dsatUsed)} />
          <Readout label={en ? '$\\chi(G)$ (exact)' : '$\\chi(G)$ (exacto)'} value={String(chi)} />
          <Readout label={en ? '$\\omega(G)$, maximum clique' : '$\\omega(G)$, clique máximo'} value={String(L.omega)} />
          <Readout label={en ? 'Bound $1 + \\max$ previous neighbors' : 'Cota $1 + \\max$ vecinos previos'} value={String(orderBound)} />
          <Readout label={en ? 'Bound $\\Delta + 1$' : 'Cota $\\Delta + 1$'} value={String(Delta + 1)} />
          {used === chi ? (
            <Callout tone="good">
              <RichText text={en ? `This order is optimal: ${used} colors, $\\chi(G) = ${chi}$.` : `Este orden es óptimo: ${used} colores, $\\chi(G) = ${chi}$.`} />
            </Callout>
          ) : (
            <Callout tone={used - chi >= 2 ? 'warn' : 'info'}>
              <RichText text={en ? `This order uses ${used - chi} extra color${used - chi === 1 ? '' : 's'}. ${kind === 'corona' ? 'The graph is bipartite: two colors suffice.' : `${chi} suffice.`}` : `Este orden gasta ${used - chi} color${used - chi === 1 ? '' : 'es'} de más. ${kind === 'corona' ? 'El grafo es bipartito: dos colores bastan.' : `Bastan ${chi}.`}`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Greedy coloring of a graph' : 'Coloración voraz de un grafo'} style={{ display: 'block', maxWidth: '100%', touchAction: 'manipulation' }}>
          {L.g.edges.map(([a, b], e) => {
            const [x1, y1] = L.pos(a, W, H);
            const [x2, y2] = L.pos(b, W, H);
            const hot = cur >= 0 && (a === cur || b === cur) && shown.has(a) && shown.has(b);
            return <line key={e} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? 'var(--ink)' : 'var(--ink-3)'} strokeWidth={hot ? 2.2 : 1.1} strokeOpacity={hot ? 0.9 : 0.55} />;
          })}
          {Array.from({ length: N }, (_, v) => {
            const [x, y] = L.pos(v, W, H);
            const [lx, ly] = L.labelAt(v, W, H);
            const c = colorAt(v);
            const nm = L.name(v);
            const isCur = v === cur;
            return (
              <g key={v} onClick={() => pick(v)} style={{ cursor: 'pointer' }} role="button" aria-label={`${en ? 'vertex' : 'vértice'} ${nm.base}${nm.sub}${c ? `, color ${c}` : ''}`}>
                <circle cx={x} cy={y} r={19} fill="transparent" />
                {isCur && <circle cx={x} cy={y} r={19} fill="none" stroke="var(--ink)" strokeWidth={2} />}
                {sel === v && <circle cx={x} cy={y} r={19} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 3" />}
                <circle cx={x} cy={y} r={13} fill={c ? COL(c) : 'var(--viz-surface)'} stroke={c ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={c ? 2 : 1.4} />
                {c > 0 && (
                  <text x={x} y={r2(y + 4.5)} textAnchor="middle" style={{ font: '700 12.5px var(--font-sans)', fill: 'var(--viz-surface)', pointerEvents: 'none' }}>
                    {c}
                  </text>
                )}
                <text x={lx} y={ly} textAnchor="middle" style={{ font: 'italic 500 13px var(--font-serif, serif)', fill: 'var(--ink-2)', pointerEvents: 'none' }}>
                  {nm.base}
                  {nm.sub && (
                    <tspan dy={3} style={{ fontSize: 10, fontStyle: 'normal' }}>
                      {nm.sub}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </svg>
        {/* fila del orden */}
        <div style={{ width: '100%', minWidth: 0, padding: '0.2rem 0.1rem 0.3rem' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: '0.3rem' }}>{en ? 'Coloring order (left to right)' : 'Orden de coloración (de izquierda a derecha)'}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
            {ord.map((v, i) => {
              const c = i < step ? finalCol[v] : 0;
              const nm = L.name(v);
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => pick(v)}
                  aria-pressed={sel === v}
                  style={{
                    minWidth: '2.3rem',
                    padding: '0.2rem 0.35rem',
                    borderRadius: 6,
                    border: sel === v ? '2px dashed var(--accent)' : i === step - 1 ? '2px solid var(--ink)' : '1px solid var(--border, var(--ink-3))',
                    background: c ? `color-mix(in srgb, ${COL(c)} 26%, var(--surface))` : 'var(--surface)',
                    color: 'var(--ink)',
                    font: '500 0.8rem var(--font-sans)',
                    cursor: 'pointer',
                  }}
                >
                  <i>{nm.base}</i>
                  <sub>{nm.sub}</sub>
                  {c ? <span style={{ fontWeight: 700, marginLeft: 3 }}>·{c}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
        <div style={{ width: '100%', minWidth: 0, minHeight: '2.9em', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.45, padding: '0.1rem 0.15rem 0.3rem' }}>
          <RichText text={stepText} />
        </div>
        <div style={{ width: '100%', minWidth: 0 }}>
          <Player locale={locale} stepper={stepper} label={(s) => `${s} / ${N}`} />
        </div>
      </div>
    </Widget>
  );
}
