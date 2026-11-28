import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Toggle, Readout, Legend, Player, useStepper, useWidth, VIZ } from '@/widgets/kit';
import { geoGraph, growTrace, treeDistances, treeWeight, px, num, type GrowRule } from './lib';

/*
  Interactivo 4 de m08-l20: Prim y Dijkstra son el mismo bucle con una sola línea distinta.
  Crecen un árbol desde una raíz eligiendo en cada paso el vértice de menor clave; en Prim la clave de un vértice es el
  peso de la arista que lo une al árbol, en Dijkstra es la distancia a la raíz más ese peso. Con las dos reglas sobre el
  mismo grafo se ve que los árboles difieren, que Prim gana en peso total y Dijkstra en distancias a la raíz.
*/

const RULE_COLOR: Record<GrowRule, string> = { prim: VIZ(1), dijkstra: VIZ(7) };
const RULE_NAME: Record<GrowRule, string> = { prim: 'Prim', dijkstra: 'Dijkstra' };

export default function PrimVsDijkstra({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [n, setN] = useState(14);
  const [seed, setSeed] = useState(3);
  const [root, setRoot] = useState(0);
  const [rule, setRule] = useState<GrowRule>('prim');
  const [ghost, setGhost] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);

  const g = useMemo(() => geoGraph(n, seed), [n, seed]);
  const r0 = Math.min(root, g.n - 1);
  const other: GrowRule = rule === 'prim' ? 'dijkstra' : 'prim';
  const trace = useMemo(() => growTrace(g, r0, rule), [g, r0, rule]);
  const finalP = useMemo(() => growTrace(g, r0, 'prim').at(-1)!.tree, [g, r0]);
  const finalD = useMemo(() => growTrace(g, r0, 'dijkstra').at(-1)!.tree, [g, r0]);
  const final: Record<GrowRule, number[]> = { prim: finalP, dijkstra: finalD };
  const stat = (rl: GrowRule) => {
    const d = treeDistances(g, final[rl], r0);
    const sum = d.reduce((a, b) => a + b, 0);
    return { w: treeWeight(g, final[rl]), mean: sum / (g.n - 1), max: Math.max(...d) };
  };
  const sp = stat('prim');
  const sd = stat('dijkstra');
  const differ = finalP.filter((id) => !finalD.includes(id)).length;

  const stepper = useStepper(trace.length, { interval: 800 });
  const s = Math.min(stepper.step, trace.length - 1);
  const cur = trace[s];
  const reset = () => {
    setN(14);
    setSeed(3);
    setRoot(0);
    setRule('prim');
    setGhost(true);
    stepper.reset();
  };

  // frontera tras el paso s: mejor arista y clave de cada vértice fuera del árbol
  const dist = treeDistances(g, cur.tree, r0);
  const frontier: { v: number; via: number; key: number }[] = [];
  for (let v = 0; v < g.n; v++) {
    if (cur.inTree[v]) continue;
    let best = -1;
    let bk = Infinity;
    for (const id of g.adj[v]) {
      const e = g.edges[id];
      const u = e.u === v ? e.v : e.u;
      if (!cur.inTree[u]) continue;
      const k = rule === 'prim' ? e.w : dist[u] + e.w;
      if (k < bk) {
        bk = k;
        best = id;
      }
    }
    if (best >= 0) frontier.push({ v, via: best, key: bk });
  }
  const next = frontier.length ? frontier.reduce((a, b) => (b.key < a.key ? b : a)) : null;

  const H = Math.round(Math.min(W < 520 ? W * 0.95 : W * 0.74, 400));
  const pad = 18;
  const X = (x: number) => px(pad + x * (W - 2 * pad));
  const Y = (y: number) => px(pad + y * (H - 2 * pad));
  const col = RULE_COLOR[rule];
  const treeSet = new Set(cur.tree);
  const ghostSet = new Set(final[other]);

  let explain: string;
  if (en) {
    if (s === 0) explain = `Start at the root. Each frontier vertex’s key is ${rule === 'prim' ? 'the weight of its edge to the tree' : 'the distance to the root through the tree plus that edge’s weight'}.`;
    else if (cur.tree.length === g.n - 1) explain = `${RULE_NAME[rule]} has finished: tree weight is ${num(treeWeight(g, cur.tree))} and mean root distance is ${num(rule === 'prim' ? sp.mean : sd.mean)}. ${differ === 0 ? 'For this graph and root both trees coincide.' : `The trees differ in ${differ} edges.`}`;
    else explain = `The vertex with the smallest key enters (${num(cur.dist === 0 ? 0 : rule === 'prim' ? g.edges[cur.via].w : cur.dist)}). ${rule === 'prim' ? 'Only the last edge’s weight counts.' : 'The entire path from the root counts.'}`;
  } else {

  if (s === 0) explain = `Empieza en la raíz. La clave de cada vértice de la frontera es ${rule === 'prim' ? 'el peso de la arista que lo une al árbol' : 'la distancia a la raíz por el árbol más el peso de esa arista'}.`;
  else if (cur.tree.length === g.n - 1)
    explain = `${RULE_NAME[rule]} ha terminado: el árbol pesa ${num(treeWeight(g, cur.tree))} y la distancia media a la raíz es ${num(rule === 'prim' ? sp.mean : sd.mean)}. ${differ === 0 ? 'En este grafo y con esta raíz los dos árboles coinciden.' : `Los dos árboles difieren en ${differ} aristas.`}`;
  else explain = `Entra el vértice de menor clave (${num(cur.dist === 0 ? 0 : rule === 'prim' ? g.edges[cur.via].w : cur.dist)}). ${rule === 'prim' ? 'Solo cuenta el peso de la última arista.' : 'Cuenta todo el camino desde la raíz.'}`;


  }

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en?"Change the rule with the selector and compare. Click a vertex to move the root. Enable overlay to see the other rule’s tree as a faint wide stroke.":"Cambia la regla con el selector y compara. Haz clic en un vértice para mover la raíz. Activa la superposición para ver en trazo ancho tenue el árbol que construiría la otra regla."}
      controls={
        <>
          <Segmented<GrowRule>
            label={en?"Vertex key":"Clave del vértice"}
            value={rule}
            onChange={(r) => {
              setRule(r);
              stepper.reset();
            }}
            options={[
              { value: 'prim', label: (en?"Prim: edge weight":"Prim: peso de la arista") },
              { value: 'dijkstra', label: (en?"Dijkstra: accumulated distance":"Dijkstra: distancia acumulada") },
            ]}
          />
          <Toggle label={en?"Overlay the other rule’s tree":"Superponer el árbol de la otra regla"} checked={ghost} onChange={setGhost} color={RULE_COLOR[other]} />
          <Slider label={en?"Vertices":"Vértices"} value={n} min={8} max={22} step={1} onChange={(v) => { setN(v); setRoot(0); stepper.reset(); }} format={(v) => String(v)} />
          <Button onClick={() => { setSeed((x) => x + 1); setRoot(0); stepper.reset(); }}>{en?"Another graph":"Otro grafo"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?"Final tree weight":"Peso del árbol final"} value={`Prim ${num(sp.w)} · Dijkstra ${num(sd.w)}`} emphasis />
          <Readout label={en?"Mean distance to root":"Distancia media a la raíz"} value={`Prim ${num(sp.mean)} · Dijkstra ${num(sd.mean)}`} />
          <Readout label={en?"Maximum distance to root":"Distancia máxima a la raíz"} value={`Prim ${num(sp.max)} · Dijkstra ${num(sd.max)}`} />
          <Readout label={en?"Edges differing between them":"Aristas distintas entre los dos"} value={String(differ)} color={VIZ(8)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? `${RULE_NAME[rule]} growing a tree from the root` : `${RULE_NAME[rule]} creciendo un árbol desde la raíz`} style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--viz-grid)' }}>
          {g.edges.map((e) => {
            const base = { x1: X(g.pts[e.u].x), y1: Y(g.pts[e.u].y), x2: X(g.pts[e.v].x), y2: Y(g.pts[e.v].y) };
            return <line key={`b${e.id}`} {...base} stroke="var(--viz-axis)" strokeWidth={1.3} />;
          })}
          {ghost &&
            g.edges
              .filter((e) => ghostSet.has(e.id))
              .map((e) => (
                <line key={`g${e.id}`} x1={X(g.pts[e.u].x)} y1={Y(g.pts[e.u].y)} x2={X(g.pts[e.v].x)} y2={Y(g.pts[e.v].y)} stroke={RULE_COLOR[other]} strokeWidth={9} opacity={0.22} strokeLinecap="round" />
              ))}
          {frontier.map((f) => {
            const e = g.edges[f.via];
            const isNext = next && f.v === next.v;
            return (
              <line key={`f${f.v}`} x1={X(g.pts[e.u].x)} y1={Y(g.pts[e.u].y)} x2={X(g.pts[e.v].x)} y2={Y(g.pts[e.v].y)} stroke={isNext ? VIZ(2) : col} strokeWidth={isNext ? 3.6 : 1.8} strokeDasharray="5 4" opacity={isNext ? 1 : 0.65} strokeLinecap="round" />
            );
          })}
          {g.edges
            .filter((e) => treeSet.has(e.id))
            .map((e) => (
              <line key={`t${e.id}`} x1={X(g.pts[e.u].x)} y1={Y(g.pts[e.u].y)} x2={X(g.pts[e.v].x)} y2={Y(g.pts[e.v].y)} stroke={col} strokeWidth={3.4} strokeLinecap="round" />
            ))}
          {g.pts.map((p, v) => (
            <g key={v} onClick={() => { setRoot(v); stepper.reset(); }} style={{ cursor: 'pointer' }}>
              {v === r0 && <circle cx={X(p.x)} cy={Y(p.y)} r={11} fill="none" stroke="var(--ink-2)" strokeWidth={2} />}
              <circle cx={X(p.x)} cy={Y(p.y)} r={6.2} fill={cur.inTree[v] ? col : 'var(--surface-3)'} stroke={cur.inTree[v] ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={1.6} />
              <circle cx={X(p.x)} cy={Y(p.y)} r={12} fill="transparent" />
            </g>
          ))}
          {frontier.map((f) => {
            const p = g.pts[f.v];
            const isNext = next && f.v === next.v;
            return (
              <text key={`k${f.v}`} x={X(p.x)} y={Y(p.y) - 11} textAnchor="middle" style={{ font: `${isNext ? 700 : 600} 11px var(--font-sans)`, fill: isNext ? VIZ(2) : 'var(--ink)', stroke: 'var(--viz-surface)', strokeWidth: 3, paintOrder: 'stroke', pointerEvents: 'none' }}>
                {num(f.key)}
              </text>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? `${RULE_NAME[rule]} tree` : `árbol de ${RULE_NAME[rule]}`, color: col, kind: 'line' },
            { label: (en?"best edge for each frontier vertex (with its key)":"mejor arista de cada vértice de la frontera (con su clave)"), color: col, kind: 'dash' },
            { label: (en?"the one entering now":"la que entra ahora"), color: VIZ(2), kind: 'dash' },
            ...(ghost ? [{ label: en ? `${RULE_NAME[other]} tree (final)` : `árbol de ${RULE_NAME[other]} (final)`, color: RULE_COLOR[other], kind: 'area' as const }] : []),
          ]}
        />
        <div style={{ marginTop: '0.5rem' }}>
          <Player stepper={stepper} label={(k) => `${en ? "vertex" : "vértice"} ${Math.min(k, trace.length - 1) + 1} / ${trace.length}`} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '3.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          {explain}
        </div>
      </div>
    </Widget>
  );
}
