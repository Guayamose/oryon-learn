import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useThemeTokens } from '@/widgets/kit';
import { makeKnapsack, branchAndBound, knapsackDP, decisionsOf, fracFill, px, thousands, type BoundKind, type OrderKind, type StratKind, type BBEvent } from './lib';

/*
  Interactivo 1 de m08-l30: «Árbol de ramificación y poda».
  Pregunta: ¿cuánto del árbol de 2^(n+1) − 1 nodos hay que visitar para demostrar el óptimo de una mochila 0/1, y de
  qué depende?
  Arriba, el mapa del espacio de búsqueda: el nivel d es la decisión sobre el d-ésimo objeto (tomar a la izquierda,
  dejar a la derecha) y cada nodo visitado se pinta en su intervalo. Un nodo podado proyecta una sombra: el subárbol
  entero que no se visita. La animación recorre los nodos en el orden de la búsqueda; pulsar el mapa salta a un nodo.
  Debajo, la mochila del nodo actual: lo ya tomado y el relleno fraccionario voraz que da la cota por relajación lineal.
  Al pie, el número de nodos de las seis combinaciones de cota y orden en esta misma instancia, en escala logarítmica.
*/

const C_EXP = 'var(--viz-1)';
const C_PRUNE = 'var(--viz-8)';
const C_INF = 'var(--viz-2)';
const C_LEAF = 'var(--viz-3)';
const C_BEST = 'var(--viz-5)';

const BOUND_LABEL: Record<BoundKind, string> = { none: "None", triv: "Trivial", frac: "Fractional" };
const ORDER_LABEL: Record<OrderKind, string> = { orig: 'input order', dens: 'density' };
const MAX_FRAMES = 320;

const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' as const };

export default function BranchBoundTree() {
  const [bound, setBound] = useState<BoundKind>('frac');
  const [order, setOrder] = useState<OrderKind>('dens');
  const [strat, setStrat] = useState<StratKind>('dfs');
  const [n, setN] = useState(12);
  const [seed, setSeed] = useState(1);
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const tokens = useThemeTokens();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const inst = useMemo(() => makeKnapsack(seed, n), [seed, n]);
  const opt = useMemo(() => knapsackDP(inst), [inst]);
  const run = useMemo(() => branchAndBound(inst, bound, order, strat), [inst, bound, order, strat]);
  const { events, perm } = run;
  const total = events.length;
  const chunk = Math.max(1, Math.ceil(total / MAX_FRAMES));
  const frames = Math.ceil(total / chunk);
  const stepper = useStepper(frames, { interval: 140, startAtEnd: true });
  const cut = Math.min(total, (stepper.step + 1) * chunk);
  const cur: BBEvent = events[cut - 1];

  // al cambiar la configuración, se muestra el resultado final
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(frames - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  const comparison = useMemo(() => {
    const rows: { b: BoundKind; o: OrderKind; count: number }[] = [];
    for (const b of ['none', 'triv', 'frac'] as BoundKind[]) for (const o of ['orig', 'dens'] as OrderKind[]) rows.push({ b, o, count: branchAndBound(inst, b, o, strat).events.length });
    return rows;
  }, [inst, strat]);

  const counts = useMemo(() => {
    let prune = 0;
    let inf = 0;
    let leaves = 0;
    for (let i = 0; i < cut; i++) {
      const k = events[i].kind;
      if (k === 'prune') prune++;
      else if (k === 'infeasible') inf++;
      else if (k === 'leaf' || k === 'improve') leaves++;
    }
    return { prune, inf, leaves };
  }, [events, cut]);

  // camino de la mejor solución hallada hasta ahora
  const bestPath = useMemo(() => {
    let last = -1;
    for (let i = 0; i < cut; i++) if (events[i].kind === 'improve') last = i;
    const ids = new Set<number>();
    let e = last >= 0 ? events[last] : undefined;
    while (e) {
      ids.add(e.id);
      e = e.parent >= 0 ? events[e.parent] : undefined;
    }
    return ids;
  }, [events, cut]);

  const fullTree = 2 ** (n + 1) - 1;
  const narrow = W < 470;
  const rowH = narrow ? 15 : 19;
  const mapH = rowH * (n + 1);

  // ---------- dibujo del mapa en canvas ----------
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(mapH * dpr);
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, mapH);
    const [blue, orange, aqua, , magenta, , , red] = tokens.viz;
    // fondo: niveles
    for (let d = 0; d <= n; d++) {
      ctx.fillStyle = tokens.grid;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, d * rowH, W, rowH - 1);
    }
    ctx.globalAlpha = 1;
    // sombras de los subárboles podados
    for (let i = 0; i < cut; i++) {
      const e = events[i];
      if (e.kind !== 'prune' && e.kind !== 'infeasible') continue;
      if (e.depth >= n) continue;
      const cw = W / 2 ** e.depth;
      ctx.fillStyle = e.kind === 'prune' ? red : orange;
      ctx.globalAlpha = 0.13;
      ctx.fillRect(e.slot * cw, (e.depth + 1) * rowH, Math.max(cw, 0.6), (n - e.depth) * rowH - 1);
    }
    // nodos visitados
    for (let i = 0; i < cut; i++) {
      const e = events[i];
      const cw = W / 2 ** e.depth;
      const gap = cw > 3 ? 1 : 0;
      ctx.globalAlpha = e.kind === 'expand' ? 0.85 : 1;
      ctx.fillStyle = e.kind === 'expand' ? blue : e.kind === 'prune' ? red : e.kind === 'infeasible' ? orange : e.kind === 'improve' ? magenta : aqua;
      ctx.fillRect(e.slot * cw + gap / 2, e.depth * rowH, Math.max(cw - gap, 0.7), rowH - 1);
    }
    ctx.globalAlpha = 1;
    // camino de la mejor solución
    if (bestPath.size) {
      ctx.strokeStyle = tokens.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      let first = true;
      for (let i = 0; i < cut; i++) {
        const e = events[i];
        if (!bestPath.has(e.id)) continue;
        const cw = W / 2 ** e.depth;
        const x = e.slot * cw + cw / 2;
        const y = e.depth * rowH + rowH / 2;
        if (first) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        first = false;
      }
      ctx.stroke();
    }
    // nodo actual
    if (cur) {
      const cw = W / 2 ** cur.depth;
      const x0 = cur.slot * cw;
      ctx.strokeStyle = tokens.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.max(1, x0 - 1), cur.depth * rowH - 0.5, Math.max(cw + 2, 4), rowH);
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x0 + cw / 2, 0);
      ctx.lineTo(x0 + cw / 2, cur.depth * rowH);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }, [W, mapH, rowH, n, events, cut, cur, bestPath, tokens]);

  const onMapClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W;
    const y = ((ev.clientY - r.top) / r.height) * mapH;
    const d = Math.min(n, Math.max(0, Math.floor(y / rowH)));
    const slot = Math.floor(x / (W / 2 ** d));
    const idx = events.findIndex((e) => e.depth === d && e.slot === slot);
    if (idx < 0) return;
    stepper.setPlaying(false);
    stepper.setStep(Math.floor(idx / chunk));
  };

  // ---------- mochila del nodo actual ----------
  const dec = useMemo(() => (cur ? decisionsOf(events, cur.id, perm) : new Map<number, number>()), [events, cur, perm]);
  const free = inst.w.map((_, i) => !dec.has(i));
  const fill = cur && cur.W <= inst.C ? fracFill(inst, free, inst.C - cur.W) : { parts: [], gain: 0 };
  const trivBound = cur ? cur.V + inst.v.reduce((a, v, i) => a + (free[i] ? v : 0), 0) : 0;
  const fracBound = cur ? cur.V + fill.gain : 0;
  const nextItem = cur && cur.depth < n && cur.kind === 'expand' ? perm[cur.depth] : -1;

  const barPad = 8;
  const barW = W - 2 * barPad;
  const sc = barW / inst.C;
  const takenOrder = perm.filter((i) => dec.get(i) === 1);

  const status = (() => {
    if (!cur) return null;
    const atEnd = cut === total;
    if (atEnd)
      return {
        tone: 'good' as const,
        text: `Done: the optimum is ${run.best} (dynamic programming gives ${opt}), proved after visiting ${thousands(total)} of the complete tree’s ${thousands(fullTree)} nodes.`,
      };
    if (cur.kind === 'prune')
      return { tone: 'warn' as const, text: `Pruning: the bound of this node is ${num1(cur.bound)} and its integer part does not exceed the best known value, ${cur.best}. Nothing in its subtree can improve it.` };
    if (cur.kind === 'infeasible') return { tone: 'warn' as const, text: `Infeasible: the weight ${cur.W} exceeds the capacity ${inst.C}. The entire subtree is discarded.` };
    if (cur.kind === 'improve') return { tone: 'good' as const, text: `New incumbent: value ${cur.V}. Subsequent pruning uses this value.` };
    if (cur.kind === 'leaf') return { tone: 'info' as const, text: `Leaf with value ${cur.V}, which does not improve the best known (${cur.best}).` };
    if (bound === 'none') return { tone: 'info' as const, text: "Without a bound, only infeasible nodes are discarded: it is pure backtracking." };
    return { tone: 'info' as const, text: `Branch: the bound ${num1(cur.bound)} exceeds the best known value, ${cur.best}.` };
  })();

  const maxCount = Math.max(...comparison.map((c) => c.count), fullTree);
  const lmax = Math.ceil(Math.log10(maxCount) + 0.05);
  const labW = narrow ? 112 : 150;
  const chartW = W - labW - 44;
  const xs = (c: number) => labW + (Math.log10(Math.max(1, c)) / lmax) * chartW;
  const rowCH = 19;
  const chartH = comparison.length * rowCH + 30;

  const reset = () => {
    setBound('frac');
    setOrder('dens');
    setStrat('dfs');
    setN(12);
    setSeed(1);
  };

  return (
    <Widget locale="en"
      onReset={reset}
      hint="Change the bound and order and see how the map shrinks. Click ▶ to see the node-by-node search, or click the map to jump to a node."
      controls={
        <>
          <Segmented<BoundKind>
            label="Bound"
            value={bound}
            options={[
              { value: 'none', label: "None" },
              { value: 'triv', label: "Trivial" },
              { value: 'frac', label: "Fractional" },
            ]}
            onChange={setBound}
          />
          <Segmented<OrderKind>
            label="Item order"
            value={order}
            options={[
              { value: 'orig', label: "Input" },
              { value: 'dens', label: "Density v/w" },
            ]}
            onChange={setOrder}
          />
          <Segmented<StratKind>
            label="Traversal"
            value={strat}
            options={[
              { value: 'dfs', label: "Depth-first" },
              { value: 'best', label: "Best-first" },
            ]}
            onChange={setStrat}
          />
          <Slider label="Items n" value={n} min={8} max={14} step={1} onChange={(x) => setN(Math.round(x))} format={(x) => String(Math.round(x))} />
          <Button onClick={() => setSeed(seed + 1)}>Another instance</Button>
        </>
      }
      readouts={
        <>
          <Readout label="Visited nodes" value={`${thousands(cut)} of ${thousands(fullTree)}`} emphasis />
          <Readout label="Pruned by bound" value={thousands(counts.prune)} color={C_PRUNE} />
          <Readout label="Infeasible (weight > C)" value={thousands(counts.inf)} color={C_INF} />
          <Readout label="Leaves reached" value={thousands(counts.leaves)} color={C_LEAF} />
          <Readout label="Incumbent" value={cur ? String(cur.best) : '·'} color={C_BEST} />
          <Readout label="Optimal (DP)" value={String(opt)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.1rem' }}>
          Search space: level d decides item d (take to the left, leave to the right)
        </div>
        <canvas
          ref={canvasRef}
          onClick={onMapClick}
          style={{ width: W, height: mapH, display: 'block', cursor: 'pointer', borderRadius: 4 }}
          role="img"
          aria-label={`Search tree map: ${cut} visited nodes of ${fullTree}`}
        />
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'branched', color: C_EXP, kind: 'area' },
              { label: "pruned by bound (with its shadow)", color: C_PRUNE, kind: 'area' },
              { label: 'infeasible', color: C_INF, kind: 'area' },
              { label: 'leaf', color: C_LEAF, kind: 'area' },
              { label: 'improvement', color: C_BEST, kind: 'area' },
              { label: "path to the best solution", color: 'var(--ink)', kind: 'line' },
            ]}
          />
        </div>
        <Player stepper={stepper} label={() => `node ${thousands(cut)} / ${thousands(total)}`} />

        {/* mochila del nodo actual */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.7rem 0 0.15rem 0.1rem' }}>
          {cur ? `Current node (level ${cur.depth}): knapsack and fractional fill` : ''}
        </div>
        <svg width={W} height={62} role="img" aria-label="Current node’s knapsack with fractional fill" style={{ display: 'block' }}>
          <rect x={barPad} y={14} width={px(barW)} height={24} rx={3} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} />
          {(() => {
            let x = barPad;
            const out = [];
            for (const i of takenOrder) {
              const w = inst.w[i] * sc;
              const over = x + w > barPad + barW + 0.01;
              out.push(
                <g key={`t${i}`}>
                  <rect x={px(x)} y={14} width={px(Math.max(0, Math.min(w, barPad + barW + 30 - x)))} height={24} fill={over ? C_INF : C_EXP} opacity={0.85} stroke="var(--viz-surface)" strokeWidth={1} />
                  {w > 20 && (
                    <text x={px(x + w / 2)} y={30} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink-inverse)', fontWeight: 600 }}>
                      {inst.v[i]}
                    </text>
                  )}
                </g>,
              );
              x += w;
            }
            for (const p of fill.parts) {
              const w = inst.w[p.i] * p.frac * sc;
              out.push(
                <g key={`f${p.i}`}>
                  <rect x={px(x)} y={14} width={px(w)} height={24} fill={C_LEAF} opacity={p.frac < 1 ? 0.3 : 0.55} stroke="var(--viz-surface)" strokeWidth={1} strokeDasharray={p.frac < 1 ? '3 2' : undefined} />
                  {w > 20 && (
                    <text x={px(x + w / 2)} y={30} textAnchor="middle" style={{ ...txt, fontSize: 10, fill: 'var(--ink)' }}>
                      {p.frac < 1 ? `${Math.round(p.frac * 100)}%` : inst.v[p.i]}
                    </text>
                  )}
                </g>,
              );
              x += w;
            }
            return out;
          })()}
          <text x={barPad} y={10} style={{ ...txt, fontSize: 10.5 }}>
            {cur ? `selected: value ${cur.V}, weight ${cur.W}` : ''}
          </text>
          <text x={W - barPad} y={10} textAnchor="end" style={{ ...txt, fontSize: 10.5 }}>
            {`capacity C = ${inst.C}`}
          </text>
          <text x={barPad} y={54} style={{ ...txt, fontSize: 10.5 }}>
            {cur && cur.W <= inst.C ? `fractional bound ${num1(fracBound)}   ·   trivial bound ${trivBound}` : cur ? "exceeds the capacity" : ''}
          </text>
        </svg>

        {/* objetos en el orden de ramificación */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', margin: '0.2rem 0 0.2rem 0' }}>
          {perm.map((i, p) => {
            const d = dec.get(i);
            const isNext = i === nextItem;
            return (
              <div
                key={i}
                title={`item ${i + 1}: weight ${inst.w[i]}, value ${inst.v[i]}, density ${(inst.v[i] / inst.w[i]).toFixed(2)}`}
                style={{
                  minWidth: 38,
                  padding: '0.12rem 0.2rem',
                  borderRadius: 4,
                  border: `1.5px ${d === undefined ? 'dashed' : 'solid'} ${isNext ? 'var(--accent)' : d === 1 ? C_EXP : 'var(--line-strong)'}`,
                  background: d === 1 ? 'color-mix(in srgb, var(--viz-1) 18%, transparent)' : 'transparent',
                  opacity: d === 0 ? 0.5 : 1,
                  font: '500 0.68rem var(--font-sans)',
                  color: 'var(--ink-2)',
                  textAlign: 'center',
                  fontVariantNumeric: 'tabular-nums',
                  textDecoration: d === 0 ? 'line-through' : undefined,
                  lineHeight: 1.25,
                }}
              >
                <div style={{ fontWeight: 650, color: 'var(--ink)' }}>{`d${p}`}</div>
                <div>{`v ${inst.v[i]}`}</div>
                <div>{`w ${inst.w[i]}`}</div>
              </div>
            );
          })}
        </div>

        {/* comparación de las seis combinaciones */}
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.7rem 0 0.1rem 0.1rem' }}>
          Nodes visited in this instance (log scale)
        </div>
        <svg width={W} height={chartH} role="img" aria-label="Number of nodes visited by each combination of bound and order" style={{ display: 'block' }}>
          {Array.from({ length: lmax + 1 }, (_, e) => (
            <g key={e}>
              <line x1={px(xs(10 ** e))} x2={px(xs(10 ** e))} y1={4} y2={chartH - 18} stroke="var(--viz-grid)" />
              <text x={px(xs(10 ** e))} y={chartH - 5} textAnchor="middle" style={{ ...txt, fontSize: 10 }}>
                {e === 0 ? '1' : `10${'⁰¹²³⁴⁵⁶'[e]}`}
              </text>
            </g>
          ))}
          <line x1={px(xs(fullTree))} x2={px(xs(fullTree))} y1={2} y2={chartH - 18} stroke="var(--ink-2)" strokeDasharray="4 3" />
          <text x={px(xs(fullTree) - 3)} y={chartH - 21} textAnchor="end" style={{ ...txt, fontSize: 9.5 }}>
            complete tree
          </text>
          {comparison.map((c, r) => {
            const active = c.b === bound && c.o === order;
            const y = 6 + r * rowCH;
            return (
              <g
                key={`${c.b}${c.o}`}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setBound(c.b);
                  setOrder(c.o);
                }}
              >
                <text x={labW - 6} y={y + 10} textAnchor="end" style={{ ...txt, fontSize: 10.5, fontWeight: active ? 700 : 400, fill: active ? 'var(--ink)' : 'var(--ink-2)' }}>
                  {narrow ? `${c.b === 'frac' ? "Frac." : BOUND_LABEL[c.b]} · ${ORDER_LABEL[c.o]}` : `${BOUND_LABEL[c.b]} · ${ORDER_LABEL[c.o]}`}
                </text>
                <rect x={labW} y={y} width={px(Math.max(2, xs(c.count) - labW))} height={rowCH - 6} rx={2} fill={c.b === 'none' ? 'var(--ink-3)' : c.b === 'triv' ? C_INF : C_EXP} opacity={active ? 1 : 0.45} />
                {(() => {
                  // cerca de la línea del árbol completo, la cifra va dentro de la barra para no pisarla
                  const inside = xs(c.count) > xs(fullTree) - 44 && xs(c.count) - labW > 48;
                  return (
                    <text
                      x={px(inside ? xs(c.count) - 4 : xs(c.count) + 4)}
                      y={y + 10}
                      textAnchor={inside ? 'end' : 'start'}
                      style={{ ...txt, fontSize: 10.5, fontWeight: active ? 700 : 400, fill: inside && active ? 'var(--bg)' : 'var(--ink)' }}
                    >
                      {thousands(c.count)}
                    </text>
                  );
                })()}
              </g>
            );
          })}
        </svg>
      </div>
    </Widget>
  );
}

function num1(x: number) {
  if (!Number.isFinite(x)) return '∞';
  return (Math.round(x * 10) / 10).toFixed(1);
}
