import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, fitScales, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL, p2 } from './lib';
import { SvgText } from './parts';
import { distMatrix, sortRows, coreDist, mreach, primMST, singleLinkage, mergeHeightBetween, type Edge } from './core';
import { bridgeData } from './data';

/*
  Interactivo 5 de m12-l05: la alcanzabilidad mutua frena el encadenamiento.
  Pregunta: ¿qué hace la distancia de alcanzabilidad mutua d_k(a, b) = max{c_k(a), c_k(b), d(a, b)} con un puente de puntos entre dos nubes?
  Modelo explícito: dos nubes gaussianas de 18 puntos (sigma 0.42) a distancia 6.6 entre centros, unidas por 8 puntos casi alineados
  y separados unas 0.66 unidades (data.ts, el mismo modelo que el puente de la lección de clustering jerárquico). Para cada k se
  calculan las distancias núcleo c_k (core.ts), la matriz de alcanzabilidad mutua, su árbol de expansión mínimo y la jerarquía de enlace
  simple; la altura de fusión de las dos nubes es la distancia cofenética entre los puntos más cercanos a sus centroides. Con k = 1,
  c_1 = 0 y d_1 = d: es el enlace simple de siempre.
*/

const DS = bridgeData();
const N = DS.pts.length;
const D = distMatrix(DS.pts);
const S = sortRows(D, N);
const KMAX = 12;
const BRIDGE = DS.group.map((g, i) => (g === 2 ? i : -1)).filter((i) => i >= 0);

const nearestToCentroid = (g: number) => {
  const idx = DS.group.map((x, i) => (x === g ? i : -1)).filter((i) => i >= 0);
  const cx = idx.reduce((s, i) => s + DS.pts[i][0], 0) / idx.length;
  const cy = idx.reduce((s, i) => s + DS.pts[i][1], 0) / idx.length;
  return idx.sort((a, b) => Math.hypot(DS.pts[a][0] - cx, DS.pts[a][1] - cy) - Math.hypot(DS.pts[b][0] - cx, DS.pts[b][1] - cy))[0];
};
const A = nearestToCentroid(0);
const B = nearestToCentroid(1);
let GAP = Infinity;
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (DS.group[i] === 0 && DS.group[j] === 1) GAP = Math.min(GAP, D[i * N + j]);

function solve(k: number) {
  const core = coreDist(S, N, k);
  const edges = primMST(mreach(D, N, core), N);
  const merges = singleLinkage(edges, N);
  const hab = mergeHeightBetween(merges, N, A, B);
  let whole = 0;
  for (const g of [0, 1]) {
    const idx = DS.group.map((x, i) => (x === g ? i : -1)).filter((i) => i >= 0);
    for (const i of idx) for (const j of idx) if (i < j) whole = Math.max(whole, mergeHeightBetween(merges, N, i, j));
  }
  return { core, edges, hab, whole };
}
const CURVE = Array.from({ length: KMAX }, (_, i) => {
  const s = solve(i + 1);
  return { k: i + 1, hab: s.hab, whole: s.whole };
});

/** Aristas del único camino entre a y b en el árbol. */
function pathEdges(edges: Edge[], a: number, b: number): Set<number> {
  const adj: { to: number; e: number }[][] = Array.from({ length: N }, () => []);
  edges.forEach((e, i) => {
    adj[e.u].push({ to: e.v, e: i });
    adj[e.v].push({ to: e.u, e: i });
  });
  const prev = new Array<{ p: number; e: number } | null>(N).fill(null);
  const seen = new Array<boolean>(N).fill(false);
  const stack = [a];
  seen[a] = true;
  while (stack.length) {
    const x = stack.pop()!;
    for (const { to, e } of adj[x]) if (!seen[to]) {
      seen[to] = true;
      prev[to] = { p: x, e };
      stack.push(to);
    }
  }
  const out = new Set<number>();
  for (let x = b; x !== a && prev[x]; x = prev[x]!.p) out.add(prev[x]!.e);
  return out;
}

export default function MutualReachability({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [k, setK] = useState(1);
  const [circles, setCircles] = useState(true);
  const s = useMemo(() => solve(k), [k]);
  const onPath = useMemo(() => pathEdges(s.edges, A, B), [s]);
  const bridgeEdge = [...onPath].reduce((best, i) => (s.edges[i].w > s.edges[best].w ? i : best), [...onPath][0]);

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 3) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(170, Math.max(240, w) - gap - Wp);
  const Hp = narrow ? 190 : 230;
  const { sx, sy, k: pxPer } = useMemo(() => fitScales(DS.pts, Wp, Hp, 16), [Wp, Hp]);

  const Hq = narrow ? 230 : 250;
  const mg = { l: 34, r: 10, t: 14, b: 30 };
  const ymax = GAP * 1.08;
  const bx = scaleOf(1, KMAX, mg.l, Wq - mg.r);
  const by = scaleOf(0, ymax, Hq - mg.b, mg.t);
  const line = (f: (c: (typeof CURVE)[number]) => number) => CURVE.map((c, i) => `${i ? 'L' : 'M'}${bx(c.k)},${by(f(c))}`).join('');
  const maxW = Math.max(...s.edges.map((e) => e.w));

  return (
    <Widget
      onReset={() => {
        setK(1);
        setCircles(true);
      }}
      hint={en ? "Increase k from 1 (ordinary single linkage) and watch the circles of radius c_k (how far each point must reach to find k neighbors) and the height at which the bridge joins the clouds." : "Sube k desde 1 (enlace simple de siempre) y mira dos cosas: los círculos de radio c_k (cuánto hay que salir de cada punto para encontrar k vecinos) y la altura a la que el puente une las dos nubes."}
      controls={
        <>
          <Slider label={en ? "$k$ (neighbor defining $c_k$)" : "$k$ (vecino que define $c_k$)"} value={k} min={1} max={KMAX} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Toggle label={en ? "Draw circles of radius $c_k$" : "Dibujar los círculos de radio $c_k$"} checked={circles} onChange={setCircles} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Height at which the two clouds join" : "Altura a la que se unen las dos nubes"} value={num(s.hab, 3)} color="var(--viz-8)" emphasis />
          <Readout label={en ? "Height at which the larger cloud is complete" : "Altura a la que la mayor nube queda completa"} value={num(s.whole, 3)} color="var(--viz-1)" />
          <Readout label={en ? "Ratio (clouds join) / (cloud complete)" : "Cociente (unión de las nubes) / (nube completa)"} value={num(s.hab / s.whole, 2)} />
          <Readout label={en ? "Minimum distance between clouds, without bridge" : "Menor distancia entre las nubes, sin puente"} value={num(GAP, 3)} color="var(--ink-3)" />
          <Callout tone="info">
            <RichText text={k === 1 ? (en ? "With $k = 1$, $c_1 = 0$ and mutual reachability is ordinary distance: the eight-point bridge joins the clouds at a height far below their actual separation." : 'Con $k = 1$, $c_1 = 0$ y la alcanzabilidad mutua es la distancia de siempre: el puente de ocho puntos une las nubes a una altura mucho menor que la separación real.') : (en ? `With $k = ${k}$ each bridge point must reach ${num(Math.min(...BRIDGE.map((i) => s.core[i])), 2)} or more to find ${k} neighbors, and the edge joining the clouds weighs ${num(s.edges[bridgeEdge].w, 2)}.` : `Con $k = ${k}$ cada punto del puente necesita salir a ${num(Math.min(...BRIDGE.map((i) => s.core[i])), 2)} o más para encontrar ${k} vecinos, y la arista que une las nubes pesa ${num(s.edges[bridgeEdge].w, 2)}.`)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 3fr) minmax(0, 2fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Minimum spanning tree of mutual reachability (red: path between the clouds)" : "Árbol de expansión mínimo de la alcanzabilidad mutua (rojo: el camino entre las nubes)"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Points, core-distance circles and minimum spanning tree" : "Puntos, círculos de distancia núcleo y árbol de expansión mínimo"} style={{ display: 'block', maxWidth: '100%' }}>
            {circles &&
              DS.pts.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={p2(s.core[i] * pxPer)} fill={DS.group[i] === 2 ? 'var(--viz-5)' : CLUSTER_COLORS[DS.group[i]]} opacity={0.08} stroke={DS.group[i] === 2 ? 'var(--viz-5)' : CLUSTER_COLORS[DS.group[i]]} strokeOpacity={0.35} strokeWidth={0.8} />)}
            {s.edges.map((e, i) => (
              <line key={i} x1={sx(DS.pts[e.u][0])} y1={sy(DS.pts[e.u][1])} x2={sx(DS.pts[e.v][0])} y2={sy(DS.pts[e.v][1])} stroke={onPath.has(i) ? 'var(--viz-8)' : 'var(--ink-3)'} strokeWidth={onPath.has(i) ? 2.6 : 1 + 1.6 * (e.w / maxW)} opacity={onPath.has(i) ? 1 : 0.6} strokeLinecap="round" />
            ))}
            {DS.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3.6} fill={DS.group[i] === 2 ? 'var(--viz-5)' : CLUSTER_COLORS[DS.group[i]]} stroke="var(--viz-surface)" strokeWidth={0.9} />
            ))}
            {[A, B].map((i) => (
              <circle key={i} cx={sx(DS.pts[i][0])} cy={sy(DS.pts[i][1])} r={7} fill="none" stroke="var(--ink)" strokeWidth={1.6} />
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Merge heights versus $k$" : "Alturas de fusión en función de $k$"} />
          </div>
          <svg viewBox={`0 0 ${Wq} ${Hq}`} width={Wq} height={Hq} role="img" aria-label={en ? "Cloud merge height versus k" : "Altura de fusión de las nubes en función de k"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {linearTicks(0, ymax, 5).map((tk) => (
                <g key={tk.v}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={by(tk.v)} y2={by(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={by(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              {[1, 4, 8, 12].map((v) => (
                <text key={v} x={bx(v)} y={Hq - mg.b + 14} textAnchor="middle" style={TXT}>
                  {v}
                </text>
              ))}
              <line x1={mg.l} x2={Wq - mg.r} y1={Hq - mg.b} y2={Hq - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + Wq - mg.r) / 2} y={Hq - 5} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
                k
              </text>
            </g>
            <line x1={mg.l} x2={Wq - mg.r} y1={by(GAP)} y2={by(GAP)} stroke="var(--ink-3)" strokeWidth={1.6} strokeDasharray="5 4" />
            <SvgText x={Wq - mg.r - 2} y={by(GAP) + 14} anchor="end" color="var(--ink-2)">
              {en ? "actual separation" : "separación real"}
            </SvgText>
            <path d={line((c) => c.whole)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
            <path d={line((c) => c.hab)} fill="none" stroke="var(--viz-8)" strokeWidth={2} />
            <line x1={bx(k)} x2={bx(k)} y1={mg.t} y2={Hq - mg.b} stroke="var(--viz-5)" strokeWidth={1.6} />
            <circle cx={bx(k)} cy={by(CURVE[k - 1].hab)} r={4.5} fill="var(--viz-8)" stroke="var(--viz-surface)" strokeWidth={1.4} />
            <circle cx={bx(k)} cy={by(CURVE[k - 1].whole)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.4} />
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "joining the two clouds (via the bridge)" : 'unión de las dos nubes (por el puente)'), color: 'var(--viz-8)', kind: 'line' },
          { label: (en ? "larger cloud becomes complete" : 'la mayor nube queda completa'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "minimum distance between clouds without bridge" : 'menor distancia entre nubes sin puente'), color: 'var(--ink-3)', kind: 'dash' },
          { label: (en ? "bridge points" : 'puntos del puente'), color: 'var(--viz-5)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
