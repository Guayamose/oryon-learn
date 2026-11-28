import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, fitScales, SvgText, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL } from './lib';
import { euclid, linkage, primMST, components, cutHeight } from './core';
import { twoCloudsBridge } from './data';

/*
  Interactivo 4 de m12-l03: enlace simple y árbol de expansión mínimo.
  Pregunta: ¿por qué basta el árbol de expansión mínimo (MST) para obtener todos los cortes del enlace simple?
  Modelo explícito: los 44 puntos de «dos nubes y un puente» (data.ts) con distancia euclídea. Para cada umbral t se calculan tres
  particiones por caminos independientes: (1) componentes conexas del grafo G_t con una arista por cada par a distancia <= t;
  (2) componentes del MST (Prim, core.ts) tras quitar las aristas de peso > t; (3) corte del dendrograma de enlace simple a altura t
  (aglomerativo con Lance-Williams, core.ts). El panel indica si las tres coinciden; el teorema de la lección dice que siempre.
*/

const DATA = twoCloudsBridge();
const N = DATA.pts.length;
const D = euclid(DATA.pts);
const MST = primMST(D, N);
const SINGLE = linkage(D, N, 'single');
const WMAX = MST[MST.length - 1].w;
const ASPECT = (() => {
  const xs = DATA.pts.map((p) => p[0]);
  const ys = DATA.pts.map((p) => p[1]);
  return (Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs));
})();
const PAIRS: { u: number; v: number; d: number }[] = [];
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) PAIRS.push({ u: i, v: j, d: D[i * N + j] });

function samePartition(a: number[], b: number[]): boolean {
  const ab = new Map<number, number>();
  const ba = new Map<number, number>();
  for (let i = 0; i < a.length; i++) {
    if ((ab.get(a[i]) ?? b[i]) !== b[i] || (ba.get(b[i]) ?? a[i]) !== a[i]) return false;
    ab.set(a[i], b[i]);
    ba.set(b[i], a[i]);
  }
  return true;
}

export default function MstThreshold({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(620, 260);
  const [t, setT] = useState(0.55);

  const r = useMemo(() => {
    const edgesG = PAIRS.filter((p) => p.d <= t);
    const g = components(N, edgesG.map((p) => [p.u, p.v] as [number, number]));
    const kept = MST.filter((e) => e.w <= t);
    const m = components(N, kept.map((e) => [e.u, e.v] as [number, number]));
    const s = cutHeight(SINGLE, N, t);
    return { nG: edgesG.length, g, kept: kept.length, m, s, same: samePartition(g.labels, m.labels) && samePartition(g.labels, s.labels) };
  }, [t]);
  const next = MST.find((e) => e.w > t);

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 3) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(150, Math.max(240, w) - gap - Wp);
  const Hs = narrow ? 230 : 280;
  // en móvil, el grafo toma la altura que pide la forma de los datos (misma escala en x e y): están casi en una franja horizontal
  const Hg = narrow ? Math.round(Math.min(Hs, Math.max(130, ASPECT * (Wp - 28) + 28))) : Hs;
  const { sx, sy } = useMemo(() => fitScales(DATA.pts, Wp, Hg, 14), [Wp, Hg]);

  const cnt = new Map<number, number>();
  r.g.labels.forEach((l) => cnt.set(l, (cnt.get(l) ?? 0) + 1));
  const order = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const col = new Map<number, string>();
  order.slice(0, CLUSTER_COLORS.length).forEach(([l], i) => col.set(l, CLUSTER_COLORS[i]));
  const colOf = (i: number) => (cnt.get(r.g.labels[i])! >= 2 ? (col.get(r.g.labels[i]) ?? NEUTRAL) : NEUTRAL);

  // pesos ordenados del MST
  const mg = { l: 34, r: 8, t: 12, b: 26 };
  const bx = scaleOf(0, MST.length, mg.l, Wq - mg.r);
  const by = scaleOf(0, WMAX * 1.08, Hs - mg.b, mg.t);
  const yTicks = linearTicks(0, WMAX * 1.08, 4);
  const hMatch = Math.max(...SINGLE.map((m, i) => Math.abs(m.h - MST[i].w)));

  const reset = () => setT(0.55);
  const msg =
    r.g.count === 1
      ? (en ? "At this threshold $G_t$ is connected, giving one component and one cluster." : 'Con este umbral el grafo $G_t$ ya es conexo: una sola componente y un solo cluster.')
      : (en ? `The graph $G_t$ has ${r.nG} edges and ${r.g.count} components. The thresholded MST uses only ${r.kept} edges and leaves the same ${r.m.count} components. ${next ? `The next merge occurs at $t = ${num(next.w, 3)}$.` : ""}` : `El grafo $G_t$ tiene ${r.nG} aristas y ${r.g.count} componentes; el MST recortado usa solo ${r.kept} aristas y deja las mismas ${r.m.count} componentes. ${next ? `La siguiente fusión ocurre a $t = ${num(next.w, 3)}$.` : ''}`);

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={en ? "Increase $t$ slowly. Two clusters merge each time you cross the weight of a tree edge. The other graph edges leave the partition unchanged." : "Sube $t$ despacio: cada vez que cruzas el peso de una arista del árbol, dos clusters se fusionan. Las demás aristas del grafo no cambian la partición."}
      controls={<Slider label={en ? "Threshold $t$" : "Umbral $t$"} value={t} min={0} max={WMAX * 1.05} step={0.01} onChange={setT} format={(v) => num(v, 2)} color="var(--viz-5)" />}
      readouts={
        <>
          <Readout label={en ? "Edges in graph $G_t$ ($d \\le t$)" : "Aristas del grafo $G_t$ ($d \\le t$)"} value={String(r.nG)} />
          <Readout label={en ? "MST edges with weight $\\le t$" : "Aristas del MST con peso $\\le t$"} value={(en ? `${r.kept} of ${N - 1}` : `${r.kept} de ${N - 1}`)} color="var(--viz-1)" />
          <Readout label={en ? "Clusters (components)" : "Clusters (componentes)"} value={String(r.g.count)} emphasis />
          <Readout label={en ? "All three partitions agree" : "Las tres particiones coinciden"} value={r.same ? (en ? "yes" : 'sí') : (en ? "NO" : 'NO')} color={r.same ? 'var(--viz-3)' : 'var(--viz-8)'} />
          <Readout label={en ? "Largest difference between single-linkage heights and MST edge weights" : "Mayor diferencia entre alturas del simple y pesos del MST"} value={hMatch < 1e-9 ? (en ? "0 (equal)" : '0 (iguales)') : num(hMatch, 6)} />
          <Callout tone={r.same ? 'info' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, 3fr) minmax(0, 2fr)`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Graph $G_t$ (gray), minimum spanning tree (thick edges) and components" : "Grafo $G_t$ (gris), árbol de expansión mínimo (trazo grueso) y componentes"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hg}`} width={Wp} height={Hg} role="img" aria-label={en ? "Threshold graph, minimum spanning tree and components" : "Grafo de umbral, árbol de expansión mínimo y componentes"} style={{ display: 'block', maxWidth: '100%' }}>
            {PAIRS.filter((p) => p.d <= t).map((p, i) => (
              <line key={i} x1={sx(DATA.pts[p.u][0])} y1={sy(DATA.pts[p.u][1])} x2={sx(DATA.pts[p.v][0])} y2={sy(DATA.pts[p.v][1])} stroke="var(--ink-3)" strokeWidth={1} opacity={0.35} />
            ))}
            {MST.map((e, i) => {
              const on = e.w <= t;
              return (
                <line
                  key={i}
                  x1={sx(DATA.pts[e.u][0])}
                  y1={sy(DATA.pts[e.u][1])}
                  x2={sx(DATA.pts[e.v][0])}
                  y2={sy(DATA.pts[e.v][1])}
                  stroke={on ? colOf(e.u) : 'var(--viz-8)'}
                  strokeWidth={on ? 2.8 : 1.6}
                  strokeDasharray={on ? undefined : '3 4'}
                  opacity={on ? 1 : 0.7}
                  strokeLinecap="round"
                />
              );
            })}
            {DATA.pts.map((p, i) => (
              <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3.9} fill={colOf(i)} stroke="var(--viz-surface)" strokeWidth={1} />
            ))}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Sorted weights of the $n - 1$ tree edges, corresponding to single-linkage heights" : "Pesos de las $n - 1$ aristas del árbol, ordenados: son las alturas del enlace simple"} />
          </div>
          <svg viewBox={`0 0 ${Wq} ${Hs}`} width={Wq} height={Hs} role="img" aria-label={en ? "Sorted minimum spanning tree edge weights" : "Pesos ordenados de las aristas del árbol de expansión mínimo"} style={{ display: 'block', maxWidth: '100%' }}>
            <g aria-hidden="true">
              {yTicks.map((tk, i) => (
                <g key={i}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={by(tk.v)} y2={by(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={by(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
              <line x1={mg.l} x2={Wq - mg.r} y1={Hs - mg.b} y2={Hs - mg.b} stroke="var(--viz-axis)" strokeWidth={1.25} />
              <text x={(mg.l + Wq - mg.r) / 2} y={Hs - 6} textAnchor="middle" style={{ ...TXT, fontSize: 11.5, fill: 'var(--ink-2)' }}>
                {en ? 'edge (increasing weight)' : 'arista (de menor a mayor peso)'}
              </text>
            </g>
            {MST.map((e, i) => {
              const x0 = bx(i) + 0.5;
              const wBar = Math.max(1.5, bx(i + 1) - bx(i) - 1.5);
              return <rect key={i} x={x0} y={by(e.w)} width={wBar} height={Math.max(0, Hs - mg.b - by(e.w))} fill={e.w <= t ? 'var(--viz-1)' : 'var(--viz-8)'} opacity={e.w <= t ? 0.9 : 0.55} />;
            })}
            <line x1={mg.l} x2={Wq - mg.r} y1={by(t)} y2={by(t)} stroke="var(--viz-5)" strokeWidth={2.2} />
            <SvgText x={mg.l + 6} y={by(t) - 5} color="var(--viz-5)">
              {`t = ${num(t, 2)}`}
            </SvgText>
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: (en ? "MST edge with weight $\\le t$ (color shows component)" : 'arista del MST con peso $\\le t$ (color = componente)'), color: 'var(--viz-1)', kind: 'line' },
          { label: (en ? "MST edge with weight $> t$ (removed)" : 'arista del MST con peso $> t$ (eliminada)'), color: 'var(--viz-8)', kind: 'dash' },
          { label: (en ? "other edges in $G_t$" : 'otras aristas de $G_t$'), color: 'var(--ink-3)', kind: 'line' },
        ]}
      />
    </Widget>
  );
}
