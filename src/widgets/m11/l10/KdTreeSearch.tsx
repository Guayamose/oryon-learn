import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Polygon, Segment, usePlot, Player, useStepper, Segmented, Slider, Readout, Callout, RichText, Legend, type Vec2 } from '@/widgets/kit';
import { useNarrow, useWidth, makeRng, num, pct, Frame, SvgText, scaleOf, linearTicks, panelTitle, r2 } from './lib';

/*
  Interactivo 5 de m11-l10: búsqueda del vecino más próximo en un árbol KD.
  Pregunta: ¿cuántas distancias se ahorra el árbol y por qué deja de ahorrar en alta dimensión?
  Panel principal (2D, 40 puntos uniformes con semilla fija): árbol de Bentley con un punto por nodo, cortes alternos
  x, y por la mediana de la celda. En «Construir» se añaden los cortes en orden de anchura; en «Buscar», la búsqueda
  del vecino más próximo de la consulta (arrastrable): baja por el lado de la consulta, actualiza el mejor y, al volver,
  poda el otro lado si |q_j − s| ≥ distancia del mejor (región gris) o lo explora si no.
  Panel inferior: el mismo algoritmo con n = 4000 puntos uniformes en [0, 1]^d y 40 consultas uniformes, d = 1..20:
  fracción media de puntos cuya distancia se calcula. Todo se calcula en el navegador.
*/

interface Node {
  p: number; // índice del punto
  dim: number;
  left: number; // índice de nodo o −1
  right: number;
  box: [number, number, number, number]; // xlo, xhi, ylo, yhi (solo 2D)
  size: number;
}

function buildTree(X: Float64Array, n: number, d: number, withBox: boolean): { nodes: Node[]; root: number } {
  const nodes: Node[] = [];
  const rec = (idx: number[], depth: number, box: [number, number, number, number]): number => {
    if (idx.length === 0) return -1;
    const dim = depth % d;
    idx.sort((a, b) => X[a * d + dim] - X[b * d + dim] || a - b);
    const m = idx.length >> 1;
    const id = nodes.length;
    nodes.push({ p: idx[m], dim, left: -1, right: -1, box, size: idx.length });
    const s = X[idx[m] * d + dim];
    const lb: [number, number, number, number] = withBox ? (dim === 0 ? [box[0], s, box[2], box[3]] : [box[0], box[1], box[2], s]) : box;
    const rb: [number, number, number, number] = withBox ? (dim === 0 ? [s, box[1], box[2], box[3]] : [box[0], box[1], s, box[3]]) : box;
    nodes[id].left = rec(idx.slice(0, m), depth + 1, lb);
    nodes[id].right = rec(idx.slice(m + 1), depth + 1, rb);
    return id;
  };
  const root = rec(Array.from({ length: n }, (_, i) => i), 0, [0, 1, 0, 1]);
  return { nodes, root };
}

/** Búsqueda 1-NN; devuelve el número de distancias calculadas. */
function countSearch(X: Float64Array, d: number, nodes: Node[], root: number, q: Float64Array): number {
  let best = Infinity;
  let count = 0;
  const rec = (id: number) => {
    if (id < 0) return;
    const nd = nodes[id];
    let s2 = 0;
    for (let j = 0; j < d; j++) {
      const t = X[nd.p * d + j] - q[j];
      s2 += t * t;
    }
    count++;
    if (s2 < best) best = s2;
    const diff = q[nd.dim] - X[nd.p * d + nd.dim];
    const near = diff < 0 ? nd.left : nd.right;
    const far = diff < 0 ? nd.right : nd.left;
    rec(near);
    if (diff * diff < best) rec(far);
  };
  rec(root);
  return count;
}

const N2 = 40;
const PTS2 = (() => {
  const g = makeRng(31);
  const a = new Float64Array(N2 * 2);
  for (let i = 0; i < a.length; i++) a[i] = 0.03 + 0.94 * g.uniform();
  return a;
})();
const TREE2 = buildTree(PTS2, N2, 2, true);
const BFS = (() => {
  const out: number[] = [];
  const queue = [TREE2.root];
  while (queue.length) {
    const id = queue.shift()!;
    if (id < 0) continue;
    out.push(id);
    queue.push(TREE2.nodes[id].left, TREE2.nodes[id].right);
  }
  return out;
})();
const DEPTH_OF = (() => {
  const dep = new Array(TREE2.nodes.length).fill(0);
  const rec = (id: number, dd: number) => {
    if (id < 0) return;
    dep[id] = dd;
    rec(TREE2.nodes[id].left, dd + 1);
    rec(TREE2.nodes[id].right, dd + 1);
  };
  rec(TREE2.root, 0);
  return dep;
})();

interface Ev {
  node: number;
  kind: 'visit' | 'prune' | 'cross';
  count: number;
  best: number;
  bestIdx: number;
  visited: number[];
  pruned: number[];
  gap: number;
  improved: boolean;
}

function searchEvents(q: Vec2): Ev[] {
  const ev: Ev[] = [];
  let best = Infinity;
  let bestIdx = -1;
  let count = 0;
  const visited: number[] = [];
  const pruned: number[] = [];
  const P = (i: number): Vec2 => [PTS2[2 * i], PTS2[2 * i + 1]];
  const rec = (id: number) => {
    if (id < 0) return;
    const nd = TREE2.nodes[id];
    const p = P(nd.p);
    const dd = Math.hypot(p[0] - q[0], p[1] - q[1]);
    count++;
    visited.push(nd.p);
    const improved = dd < best;
    if (improved) {
      best = dd;
      bestIdx = nd.p;
    }
    ev.push({ node: id, kind: 'visit', count, best, bestIdx, visited: [...visited], pruned: [...pruned], gap: 0, improved });
    const diff = q[nd.dim] - p[nd.dim];
    const near = diff < 0 ? nd.left : nd.right;
    const far = diff < 0 ? nd.right : nd.left;
    rec(near);
    if (far < 0) return;
    if (Math.abs(diff) < best) {
      ev.push({ node: far, kind: 'cross', count, best, bestIdx, visited: [...visited], pruned: [...pruned], gap: Math.abs(diff), improved: false });
      rec(far);
    } else {
      pruned.push(far);
      ev.push({ node: far, kind: 'prune', count, best, bestIdx, visited: [...visited], pruned: [...pruned], gap: Math.abs(diff), improved: false });
    }
  };
  rec(TREE2.root);
  return ev;
}

// panel de dimensión: n = 4000, d = 1..20, 40 consultas
const NBIG = 4000;
const DIMS = Array.from({ length: 20 }, (_, i) => i + 1);
function dimensionCurve(): number[] {
  const out: number[] = [];
  for (const d of DIMS) {
    const g = makeRng(1000 + d);
    const X = new Float64Array(NBIG * d);
    for (let i = 0; i < X.length; i++) X[i] = g.uniform();
    const { nodes, root } = buildTree(X, NBIG, d, false);
    let tot = 0;
    const Q = 40;
    const q = new Float64Array(d);
    for (let t = 0; t < Q; t++) {
      for (let j = 0; j < d; j++) q[j] = g.uniform();
      tot += countSearch(X, d, nodes, root, q);
    }
    out.push(tot / Q / NBIG);
  }
  return out;
}

type Phase = 'build' | 'search';

function Scene({ phase, step, events, q }: { phase: Phase; step: number; events: Ev[]; q: Vec2 }) {
  const { sx, sy } = usePlot();
  const shownSplits = phase === 'build' ? BFS.slice(0, step + 1) : BFS;
  const ev = phase === 'search' ? events[Math.min(step, events.length - 1)] : null;
  const visited = new Set(ev ? ev.visited : []);
  const P = (i: number): Vec2 => [PTS2[2 * i], PTS2[2 * i + 1]];
  const cur = phase === 'build' ? BFS[step] : ev?.node ?? -1;
  return (
    <g>
      {ev &&
        ev.pruned.map((id) => {
          const b = TREE2.nodes[id].box;
          return <Polygon key={`pr${id}`} points={[[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]]} fill="var(--ink-3)" fillOpacity={0.22} />;
        })}
      {ev && ev.kind !== 'visit' && (() => {
        const b = TREE2.nodes[ev.node].box;
        return <Polygon points={[[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]]} fill={ev.kind === 'prune' ? 'var(--ink-3)' : 'var(--viz-3)'} fillOpacity={ev.kind === 'prune' ? 0.3 : 0.16} stroke={ev.kind === 'prune' ? 'var(--ink-2)' : 'var(--viz-3)'} width={2} />;
      })()}
      {phase === 'build' && cur >= 0 && (() => {
        const b = TREE2.nodes[cur].box;
        return <Polygon points={[[b[0], b[2]], [b[1], b[2]], [b[1], b[3]], [b[0], b[3]]]} fill="var(--viz-4)" fillOpacity={0.14} stroke="var(--viz-4)" width={1.5} />;
      })()}
      {shownSplits.map((id) => {
        const nd = TREE2.nodes[id];
        const p = P(nd.p);
        const b = nd.box;
        const from: Vec2 = nd.dim === 0 ? [p[0], b[2]] : [b[0], p[1]];
        const to: Vec2 = nd.dim === 0 ? [p[0], b[3]] : [b[1], p[1]];
        const w = Math.max(1, 2.6 - 0.45 * DEPTH_OF[id]);
        return <Segment key={`s${id}`} from={from} to={to} color={nd.dim === 0 ? 'var(--viz-2)' : 'var(--viz-3)'} width={w} opacity={id === cur && phase === 'build' ? 1 : 0.75} />;
      })}
      {ev && ev.best < Infinity && (
        <circle cx={sx(q[0])} cy={sy(q[1])} r={r2(Math.abs(sx(q[0] + ev.best) - sx(q[0])))} fill="var(--viz-5)" fillOpacity={0.08} stroke="var(--viz-5)" strokeWidth={1.6} strokeDasharray="5 3" />
      )}
      {ev && ev.bestIdx >= 0 && <line x1={sx(q[0])} y1={sy(q[1])} x2={sx(P(ev.bestIdx)[0])} y2={sy(P(ev.bestIdx)[1])} stroke="var(--viz-5)" strokeWidth={2} />}
      {Array.from({ length: N2 }, (_, i) => {
        const p = P(i);
        const isVis = visited.has(i);
        const isBest = ev && ev.bestIdx === i;
        const isCur = ev && ev.kind === 'visit' && TREE2.nodes[ev.node].p === i;
        return (
          <g key={i}>
            {isCur && <circle cx={sx(p[0])} cy={sy(p[1])} r={10} fill="none" stroke="var(--ink)" strokeWidth={1.8} />}
            <circle cx={sx(p[0])} cy={sy(p[1])} r={isBest ? 6 : 4.3} fill={isBest ? 'var(--viz-5)' : isVis ? 'var(--viz-1)' : 'var(--viz-surface)'} stroke={isVis || isBest ? 'var(--viz-surface)' : 'var(--ink-2)'} strokeWidth={1.5} />
          </g>
        );
      })}
    </g>
  );
}

export default function KdTreeSearch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(600, 260);
  const [phase, setPhase] = useState<Phase>('search');
  const [q, setQ] = useState<Vec2>([0.62, 0.41]);
  const [dSel, setDSel] = useState(2);
  const events = useMemo(() => searchEvents(q), [q]);
  const total = phase === 'build' ? BFS.length : events.length;
  const stepper = useStepper(total, { interval: 900, startAtEnd: true });
  const step = Math.min(stepper.step, total - 1);
  const curve = useMemo(() => dimensionCurve(), []);

  const ev = phase === 'search' ? events[step] : null;
  const last = events[events.length - 1];

  const message = (() => {
    if (phase === 'build') {
      const nd = TREE2.nodes[BFS[step]];
      return (en ? `Cell with ${nd.size} point${nd.size === 1 ? "" : "s"}: split on $${nd.dim === 0 ? "x" : "y"}$ at the median. Depth ${DEPTH_OF[BFS[step]]}.` : `Celda con ${nd.size} punto${nd.size === 1 ? '' : 's'}: corte por $${nd.dim === 0 ? 'x' : 'y'}$ en la mediana. Profundidad ${DEPTH_OF[BFS[step]]}.`);
    }
    if (!ev) return '';
    if (ev.kind === 'visit') return (en ? `Distance ${ev.count}: ${num(Math.hypot(PTS2[2 * TREE2.nodes[ev.node].p] - q[0], PTS2[2 * TREE2.nodes[ev.node].p + 1] - q[1]), 3)}${ev.improved ? ", new best" : ", no improvement"}.` : `Distancia nº ${ev.count}: ${num(Math.hypot(PTS2[2 * TREE2.nodes[ev.node].p] - q[0], PTS2[2 * TREE2.nodes[ev.node].p + 1] - q[1]), 3)}${ev.improved ? ', nuevo mejor' : ', no mejora'}.`);
    if (ev.kind === 'prune') return (en ? `On backtracking: the split is ${num(ev.gap, 3)} ≥ ${num(ev.best, 3)} away (current best). Prune the cell with ${TREE2.nodes[ev.node].size} points without checking them.` : `Al volver: la franja del corte está a ${num(ev.gap, 3)} ≥ ${num(ev.best, 3)} (mejor actual). Se poda la celda con ${TREE2.nodes[ev.node].size} puntos sin mirarlos.`);
    return (en ? `On backtracking: the split is ${num(ev.gap, 3)} < ${num(ev.best, 3)} away: the current best ball crosses the split, so explore the other side.` : `Al volver: el corte está a ${num(ev.gap, 3)} < ${num(ev.best, 3)}: la bola del mejor cruza al otro lado y hay que explorarlo.`);
  })();

  const W = Math.max(240, w);
  const H2 = narrow ? 180 : 200;
  const mg = { l: 40, r: 12, t: 14, b: 32 };
  const sx = scaleOf(1, 20, mg.l, W - mg.r);
  const sy = scaleOf(0, 1, H2 - mg.b, mg.t);
  const path = curve.map((v, i) => `${i ? 'L' : 'M'}${sx(i + 1)},${sy(v)}`).join('');
  const fracSel = curve[dSel - 1];

  const reset = () => {
    setPhase('search');
    setQ([0.62, 0.41]);
    setDSel(2);
    stepper.setPlaying(false);
    stepper.setStep(searchEvents([0.62, 0.41]).length - 1);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Drag the query and play the search step by step. Then change the dimension in the lower panel." : "Arrastra la consulta y reproduce la búsqueda paso a paso. Después mueve la dimensión del panel inferior."}
      controls={
        <>
          <Segmented
            label={en ? "Phase" : "Fase"}
            value={phase}
            onChange={(p) => {
              setPhase(p);
              stepper.setPlaying(false);
              stepper.setStep(0);
            }}
            options={[
              { value: 'build', label: en ? "Build" : "Construir" },
              { value: 'search', label: en ? "Search" : "Buscar" },
            ]}
          />
          <Slider label={en ? "Dimension $d$ (lower panel)" : "Dimensión $d$ (panel inferior)"} value={dSel} min={1} max={20} step={1} onChange={setDSel} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          {phase === 'search' && ev && (
            <>
              <Readout label={en ? "Distances computed" : "Distancias calculadas"} value={`${ev.count} ${en ? 'of' : 'de'} ${N2}`} emphasis color="var(--viz-1)" />
              <Readout label={en ? "Best distance so far" : "Mejor distancia hasta ahora"} value={num(ev.best, 3)} color="var(--viz-5)" />
              <Readout label={en ? "Final total" : "Total al terminar"} value={`${last.count} ${en ? 'of' : 'de'} ${N2} (${pct(last.count / N2, 0)})`} />
            </>
          )}
          {phase === 'build' && <Readout label={en ? "Nodes built" : "Nodos construidos"} value={`${step + 1} ${en ? 'of' : 'de'} ${BFS.length}`} />}
          <Readout label={en ? `With $d = ${dSel}$ and $n = 4000$: distances per query` : `Con $d = ${dSel}$ y $n = 4000$: distancias por consulta`} value={`${num(fracSel * NBIG, 0)} (${pct(fracSel, 1)})`} emphasis color="var(--viz-2)" />
          <Readout label={en ? "Splits per coordinate on a root-to-leaf path, $\\log_2 n / d$" : "Cortes por coordenada en un camino raíz-hoja, $\\log_2 n / d$"} value={num(Math.log2(NBIG) / dSel, 2)} />
          <Callout tone={phase === 'search' && ev?.kind === 'prune' ? 'good' : 'info'}>
            <RichText text={message} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={phase === 'build' ? (en ? 'Building: $x$ splits (orange) and $y$ splits (teal) at each cell median' : 'Construcción: cortes por $x$ (naranja) y por $y$ (aguamarina) en la mediana de cada celda') : (en ? 'Nearest-neighbor search: current best ball (magenta), calculated distances (blue) and pruned cells (gray)' : 'Búsqueda del vecino más próximo: bola del mejor actual (magenta), puntos con distancia calculada (azul) y celdas podadas (gris)')} />
      </div>
      <Plot x={[0, 1]} y={[0, 1]} height={narrow ? 320 : 380} grid={false} axes={false} ticks={false} ariaLabel={en ? "KD tree over 40 points and nearest-neighbor search" : "Árbol KD sobre 40 puntos y búsqueda del vecino más próximo"}>
        <Polygon points={[[0, 0], [1, 0], [1, 1], [0, 1]]} fill="none" stroke="var(--viz-axis)" width={1.2} />
        <Scene phase={phase} step={step} events={events} q={q} />
        {phase === 'search' && (
          <Draggable
            value={q}
            onChange={(p) => {
              const nq: Vec2 = [Math.min(0.99, Math.max(0.01, p[0])), Math.min(0.99, Math.max(0.01, p[1]))];
              setQ(nq);
              stepper.setPlaying(false);
              stepper.setStep(searchEvents(nq).length - 1);
            }}
            color="var(--ink)"
            r={7}
            name={en ? "query point" : "punto de consulta"}
          />
        )}
      </Plot>
      <Player stepper={{ ...stepper, step, total }} label={(s) => `${en ? 'step' : 'paso'} ${s + 1} ${en ? 'of' : 'de'} ${total}`} />
      <Legend
        items={[
          { label: en ? "$x$ split" : "corte por $x$", color: 'var(--viz-2)', kind: 'line' },
          { label: en ? "$y$ split" : "corte por $y$", color: 'var(--viz-3)', kind: 'line' },
          { label: en ? "distance computed" : "distancia calculada", color: 'var(--viz-1)', kind: 'dot' },
          ...(phase === 'search' ? [{ label: en ? "not computed (hollow)" : "sin calcular (hueco)", color: 'var(--ink-2)', kind: 'dot' as const }] : []),
          { label: en ? "best neighbor and its ball" : "mejor vecino y su bola", color: 'var(--viz-5)', kind: 'dash' },
          { label: en ? "pruned cell" : "celda podada", color: 'var(--ink-3)', kind: 'area' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "The same algorithm with $n = 4000$ uniform points in $[0, 1]^d$: mean fraction of points whose distance is calculated (40 queries)" : "El mismo algoritmo con $n = 4000$ puntos uniformes en $[0, 1]^d$: fracción media de puntos cuya distancia se calcula (40 consultas)"} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={W} height={H2} m={mg} sx={sx} sy={sy} xTicks={[1, 4, 8, 12, 16, 20].map((v) => ({ v, label: String(v) }))} yTicks={linearTicks(0, 1, 4).map((t) => ({ v: t.v, label: `${Math.round(t.v * 100)} %` }))} xLabel={en ? "dimension d" : "dimensión d"} ariaLabel={en ? "Fraction of distances computed versus dimension" : "Fracción de distancias calculadas frente a la dimensión"}>
          <line x1={sx(Math.log2(NBIG))} x2={sx(Math.log2(NBIG))} y1={mg.t} y2={H2 - mg.b} stroke="var(--ink-3)" strokeDasharray="4 3" strokeWidth={1.2} />
          <SvgText x={sx(Math.log2(NBIG)) - 4} y={mg.t + 10} anchor="end" size={10.5}>
            d = log₂ n
          </SvgText>
          <path d={path} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} />
          {curve.map((v, i) => (
            <circle key={i} cx={sx(i + 1)} cy={sy(v)} r={i + 1 === dSel ? 6 : 2.6} fill={i + 1 === dSel ? 'var(--viz-5)' : 'var(--viz-2)'} stroke="var(--viz-surface)" strokeWidth={i + 1 === dSel ? 2 : 0} />
          ))}
        </Frame>
      </div>
    </Widget>
  );
}
