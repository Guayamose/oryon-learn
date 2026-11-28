import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, scaleOf, linearTicks, fitScales, scatterHeight, panelTitle, TXT, CLUSTER_COLORS, NEUTRAL, p2 } from './lib';
import { SvgText, PointMarks } from './parts';
import { distMatrix, sortRows, hdbscan, nodePoints, type CNode } from './core';
import { hdbData } from './data';

/*
  Interactivo 6 de m12-l05: árbol condensado y estabilidad.
  Pregunta: ¿qué clusters elige el criterio de exceso de masa (EOM) frente al de hojas, y cómo cambian con min_cluster_size y min_samples?
  Modelo explícito: 185 puntos de data.ts (un grupo denso sigma 0.22, un grupo de dos subgrupos que se tocan sigma 0.3, un grupo difuso
  sigma 0.7 y 20 puntos de ruido uniforme). HDBSCAN de core.ts paso a paso: distancias núcleo con k = min_samples, alcanzabilidad mutua,
  árbol de expansión mínimo, enlace simple, condensación con min_cluster_size y estabilidad S(C) = suma sobre los puntos de C de
  (lambda_p - lambda_nacimiento), con lambda = 1/distancia. S(C) es exactamente el área de la rama (ancho = puntos presentes en cada
  nivel lambda). La selección es la de scikit-learn: la raíz no se elige y un nodo gana si S(C) >= suma de lo mejor de sus hijos.
*/

const DS = hdbData();
const N = DS.pts.length;
const D = distMatrix(DS.pts);
const S = sortRows(D, N);

interface Geo {
  x: number[];
  order: number[];
}
function layoutTree(tree: CNode[], px: number[]): Geo {
  const x = new Array<number>(tree.length).fill(0);
  const mean = (id: number) => {
    const pts = nodePoints(tree, id);
    return pts.reduce((s, p) => s + px[p], 0) / Math.max(1, pts.length);
  };
  const leaves: number[] = [];
  const kids = tree.map((t) => [...t.children].sort((a, b) => mean(a) - mean(b)));
  const visit = (i: number) => {
    if (!kids[i].length) leaves.push(i);
    kids[i].forEach(visit);
  };
  if (tree.length) visit(0);
  leaves.forEach((l, i) => (x[l] = (i + 0.5) / leaves.length));
  const place = (i: number): number => {
    if (kids[i].length) x[i] = kids[i].map(place).reduce((s, v) => s + v, 0) / kids[i].length;
    return x[i];
  };
  if (tree.length) place(0);
  return { x, order: leaves };
}

export default function HdbscanCondensedTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [mcs, setMcs] = useState(10);
  const [ms, setMs] = useState(5);
  const [method, setMethod] = useState<'eom' | 'leaf'>('eom');
  const [pin, setPin] = useState<number | null>(null);
  const [hov, setHov] = useState<number | null>(null);

  const r = useMemo(() => hdbscan(D, N, S, ms, mcs, method), [ms, mcs, method]);
  const other = useMemo(() => hdbscan(D, N, S, ms, mcs, method === 'eom' ? 'leaf' : 'eom'), [ms, mcs, method]);
  const tree = r.tree;
  const geo = useMemo(
    () =>
      layoutTree(
        tree,
        DS.pts.map((p) => p[0]),
      ),
    [tree],
  );
  const selIds = tree.map((_, i) => i).filter((i) => r.sel.selected[i]);
  const colOf = (id: number) => {
    const rank = selIds.indexOf(id);
    return rank < 0 ? NEUTRAL : CLUSTER_COLORS[rank % CLUSTER_COLORS.length];
  };
  const labels = r.labels.map((l) => (l < 0 ? -1 : selIds.indexOf(l)));
  const nNoise = labels.filter((l) => l < 0).length;
  const nSel = selIds.length;
  const nOther = other.sel.selected.filter(Boolean).length;
  const focus = hov ?? pin;
  const focusPts = useMemo(() => (focus === null || !tree[focus] ? null : new Set(nodePoints(tree, focus))), [focus, tree]);
  const faded = focusPts ? DS.pts.map((_, i) => !focusPts.has(i)) : undefined;

  const gap = 12;
  const Wp = narrow ? Math.max(240, w) : Math.floor(((Math.max(240, w) - gap) * 2) / 5);
  const Wq = narrow ? Math.max(240, w) : Math.max(240, Math.max(240, w) - gap - Wp);
  const Hp = scatterHeight(DS.pts, Wp, 14, 200, narrow ? 260 : 320);
  const { sx, sy } = useMemo(() => fitScales(DS.pts, Wp, Hp, 14), [Wp, Hp]);
  const Hq = narrow ? 290 : Math.max(300, Hp);
  const mg = { l: 34, r: 10, t: 12, b: 14 };
  const lamMax = Math.max(1, ...tree.map((t) => t.lamEnd)) * 1.04;
  const ty = scaleOf(0, lamMax, Hq - mg.b, mg.t);
  const tx = (x: number) => p2(mg.l + 0.04 * (Wq - mg.l - mg.r) + x * 0.92 * (Wq - mg.l - mg.r));
  const sc = Math.min(75, (Wq - mg.l - mg.r) * 0.22) / N; // píxeles de semianchura por punto

  const branchPath = (nd: CNode) => {
    const cx = tx(geo.x[nd.id]);
    const falls = [...nd.falls].sort((a, b) => a.lam - b.lam);
    let wd = nd.size;
    const L: [number, number][] = [[-wd, nd.lamBirth]];
    const R: [number, number][] = [[wd, nd.lamBirth]];
    for (const f of falls) {
      L.push([-wd, f.lam]);
      R.push([wd, f.lam]);
      wd -= f.pts.length;
      L.push([-wd, f.lam]);
      R.push([wd, f.lam]);
    }
    L.push([-wd, nd.lamEnd]);
    R.push([wd, nd.lamEnd]);
    const pts = [...L, ...R.reverse()];
    return 'M' + pts.map(([a, b]) => `${p2(cx + a * sc)},${ty(b)}`).join('L') + 'Z';
  };

  // tabla de estabilidades
  const rows = tree.slice(0, 12);
  const maxS = Math.max(1e-9, ...tree.map((t) => Math.max(t.stability, r.sel.childSum[t.id])));
  const rowH = 22;
  const labW = narrow ? 100 : 118;
  const valW = narrow ? 64 : 270;
  const bw0 = Math.max(60, w - labW - valW - 10);

  const reset = () => {
    setMcs(10);
    setMs(5);
    setMethod('eom');
    setPin(null);
  };
  const fn = focus !== null ? tree[focus] : null;

  return (
    <Widget
      onReset={reset}
      hint={en ? "Change min_cluster_size and min_samples to see how the tree divides. Hover over or tap a branch to see its points and stability. Compare “excess of mass” with “leaves”." : "Cambia min_cluster_size y min_samples y mira cómo se reparte el árbol. Pasa el ratón (o toca) una rama para ver sus puntos y su estabilidad. Compara «exceso de masa» con «hojas»."}
      controls={
        <>
          <Slider label="min_cluster_size" value={mcs} min={3} max={50} step={1} onChange={setMcs} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "min_samples ($k$ of $c_k$)" : "min_samples ($k$ de $c_k$)"} value={ms} min={1} max={15} step={1} onChange={setMs} format={(v) => String(v)} color="var(--viz-5)" />
          <Segmented<'eom' | 'leaf'>
            label={en ? "Selection" : "Selección"}
            value={method}
            onChange={setMethod}
            options={[
              { value: 'eom', label: (en ? "Excess of mass" : 'Exceso de masa') },
              { value: 'leaf', label: (en ? "Leaves" : 'Hojas') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Selected clusters" : "Clusters elegidos"} value={String(nSel)} emphasis />
          <Readout label={en ? "Noise" : "Ruido"} value={`${nNoise} ${en ? "points" : "puntos"}`} />
          <Readout label={en ? "Condensed tree nodes" : "Nodos del árbol condensado"} value={String(tree.length)} />
          <Readout label={`${en ? "With" : "Con"} ${method === 'eom' ? (en ? "leaves" : 'hojas') : (en ? "excess of mass" : 'exceso de masa')}`} value={`${nOther} clusters`} color="var(--viz-8)" />
          {fn && <Readout label={`${en ? "Branch" : "Rama"} ${fn.id}: ${en ? "points" : "puntos"} · $S(C)$`} value={`${fn.size} · ${num(fn.stability, 1)}`} color={colOf(fn.id)} />}
          {fn && fn.children.length > 0 && <Readout label={en ? "Sum of best children" : "Suma de lo mejor de los hijos"} value={num(r.sel.childSum[fn.id], 1)} />}
          <Callout tone="info">
            <RichText text={en ? "Stability $S(C)$ is the branch area. A node remains with its parent only if its area exceeds that of its descendants combined." : "La estabilidad $S(C)$ es el área de la rama. Un nodo se queda con su padre solo si su área supera la que obtienen sus descendientes juntos."} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 2fr) minmax(0, 3fr)', gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Selected clusters (color), noise (cross) and highlighted branch" : "Clusters elegidos (color), ruido (aspa) y la rama señalada"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Points colored by the cluster selected by HDBSCAN" : "Puntos coloreados por el cluster que elige HDBSCAN"} style={{ display: 'block', maxWidth: '100%' }}>
            <PointMarks pts={DS.pts} sx={sx} sy={sy} labels={labels} faded={faded} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Condensed tree: height $\\lambda = 1/d$, width = points present" : "Árbol condensado: altura $\\lambda = 1/d$, ancho = puntos presentes"} />
          </div>
          <svg viewBox={`0 0 ${Wq} ${Hq}`} width={Wq} height={Hq} role="img" aria-label={en ? "HDBSCAN condensed tree" : "Árbol condensado de HDBSCAN"} style={{ display: 'block', maxWidth: '100%' }} onPointerLeave={() => setHov(null)}>
            <g aria-hidden="true">
              {linearTicks(0, lamMax, 5).map((tk) => (
                <g key={tk.v}>
                  <line x1={mg.l} x2={Wq - mg.r} y1={ty(tk.v)} y2={ty(tk.v)} stroke="var(--viz-grid)" strokeWidth={1} />
                  <text x={mg.l - 5} y={ty(tk.v) + 3.8} textAnchor="end" style={TXT}>
                    {tk.label}
                  </text>
                </g>
              ))}
            </g>
            {tree.map((nd) =>
              nd.children.length > 1 ? (
                <line key={`c${nd.id}`} x1={tx(Math.min(...nd.children.map((c) => geo.x[c])))} x2={tx(Math.max(...nd.children.map((c) => geo.x[c])))} y1={ty(nd.lamEnd)} y2={ty(nd.lamEnd)} stroke="var(--ink-3)" strokeWidth={1.4} />
              ) : null,
            )}
            {tree.map((nd) => {
              const sel = r.sel.selected[nd.id];
              const c = colOf(nd.id);
              const isF = focus === nd.id;
              return (
                <path
                  key={nd.id}
                  d={branchPath(nd)}
                  fill={sel ? c : NEUTRAL}
                  fillOpacity={sel ? 0.62 : 0.22}
                  stroke={sel ? c : 'var(--ink-3)'}
                  strokeWidth={isF ? 3 : sel ? 1.8 : 1}
                  style={{ cursor: 'pointer' }}
                  onPointerEnter={() => setHov(nd.id)}
                  onClick={() => setPin(pin === nd.id ? null : nd.id)}
                />
              );
            })}
            {tree.map((nd) => (
              <SvgText key={`t${nd.id}`} x={tx(geo.x[nd.id]) + 1} y={ty(nd.lamBirth) - 3} anchor="middle" size={10} color="var(--ink)">
                {String(nd.id)}
              </SvgText>
            ))}
          </svg>
        </div>
      </div>
      <div style={{ marginTop: 8, minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Stability $S(C)$ of each node (filled bar) versus the sum of its best children (line)" : "Estabilidad $S(C)$ de cada nodo (barra rellena) frente a la suma de lo mejor de sus hijos (trazo)"} />
        </div>
        <svg viewBox={`0 0 ${w} ${rows.length * rowH + 6}`} width={w} height={rows.length * rowH + 6} role="img" aria-label={en ? "Condensed tree node stabilities" : "Estabilidades de los nodos del árbol condensado"} style={{ display: 'block', maxWidth: '100%', overflow: 'hidden' }}>
          {rows.map((nd, i) => {
            const y = 3 + i * rowH;
            const sel = r.sel.selected[nd.id];
            const c = colOf(nd.id);
            const cs = r.sel.childSum[nd.id];
            const internal = nd.children.length > 0;
            const winner =
              nd.id === 0 ? 'la raíz no se elige' : !internal ? (method === 'leaf' ? 'hoja: se elige' : 'hoja') : method === 'leaf' ? 'interno: no se elige' : nd.stability >= cs ? 'gana el padre' : 'ganan los hijos';
            return (
              <g key={nd.id} opacity={focus === null || focus === nd.id ? 1 : 0.6} onPointerEnter={() => setHov(nd.id)} onClick={() => setPin(pin === nd.id ? null : nd.id)} style={{ cursor: 'pointer' }}>
                <text x={0} y={y + 14} style={{ ...TXT, fontWeight: 600, fill: 'var(--ink)' }}>
                  {`Rama ${nd.id} · ${nd.size} pts`}
                </text>
                <rect x={labW} y={y + 3} width={Math.max(1, (nd.stability / maxS) * bw0)} height={13} fill={sel ? c : NEUTRAL} opacity={sel ? 0.85 : 0.4} />
                {internal && <rect x={labW} y={y + 1} width={Math.max(1, (cs / maxS) * bw0)} height={17} fill="none" stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="3 2" />}
                <text x={labW + bw0 + 8} y={y + 14} style={{ ...TXT, fill: 'var(--ink-2)' }}>
                  {narrow ? num(nd.stability, 1) : `S = ${num(nd.stability, 1)}${internal ? ` · hijos ${num(cs, 1)} · ${winner}` : ` · ${winner}`}`}
                </text>
              </g>
            );
          })}
        </svg>
        {tree.length > rows.length && <div style={{ ...panelTitle, fontWeight: 400 }}>{`y ${tree.length - rows.length} ramas más pequeñas`}</div>}
      </div>
      <Legend
        items={[
          { label: (en ? "selected branch (color = cluster)" : 'rama seleccionada (color = cluster)'), color: 'var(--viz-1)', kind: 'area' },
          { label: (en ? "discarded branch" : 'rama descartada'), color: NEUTRAL, kind: 'area' },
          { label: (en ? "sum of best children" : 'suma de lo mejor de los hijos'), color: 'var(--ink)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
