import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, Draggable, Toggle, Segmented, Button, Readout, Callout, RichText, ControlGroup, Legend, usePlot, rng, num, type Vec2 } from '@/widgets/kit';
import { delaunay, greedyTriangulation, edgesOf, edgeKey, circumcircle, voronoiCell, emst, nearestNeighbors, hullSize, nonEmptyCircles, inTri, dist, type Tri } from './lib';

/*
  Interactivo 5 de m08-l03: Delaunay y Voronoi.
  Pregunta: ¿qué estructura geométrica contiene a la vez el vecino más próximo y el árbol generador mínimo euclídeo?
  Puntos arrastrables. Se dibuja la triangulación de Delaunay (o una triangulación voraz, para contrastar), el diagrama de
  Voronoi como dual, el círculo circunscrito del triángulo bajo el puntero (vacío en Delaunay) y los grafos del vecino
  más próximo y del MST, que están siempre dentro de Delaunay. Las lecturas cuentan triángulos, aristas y círculos no vacíos.
*/

const W = 12;
const H = 7.5;
const C_D = 'var(--viz-1)';
const C_V = 'var(--viz-2)';
const C_NN = 'var(--viz-3)';
const C_MST = 'var(--viz-5)';
const r2 = (v: number) => Math.round(v * 100) / 100;

function makePoints(seed: number, n: number): Vec2[] {
  const g = rng(seed);
  const pts: Vec2[] = [];
  let guard = 0;
  while (pts.length < n && guard++ < 5000) {
    const p: Vec2 = [Math.round((0.8 + g.uniform() * (W - 1.6)) * 20) / 20, Math.round((0.8 + g.uniform() * (H - 1.6)) * 20) / 20];
    if (pts.every((q) => dist(p, q) > 1.3)) pts.push(p);
  }
  return pts;
}

function Layer({ children }: { children: (c: ReturnType<typeof usePlot>) => ReactNode }) {
  return <>{children(usePlot())}</>;
}

const clamp = (p: Vec2): Vec2 => [Math.min(W - 0.15, Math.max(0.15, p[0])), Math.min(H - 0.15, Math.max(0.15, p[1]))];

export default function DelaunayVoronoi({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [seed, setSeed] = useState(3);
  const [pts, setPts] = useState<Vec2[]>(() => makePoints(3, 12));
  const [mode, setMode] = useState<'del' | 'greedy'>('del');
  const [voro, setVoro] = useState(true);
  const [nn, setNn] = useState(false);
  const [mst, setMst] = useState(false);
  const [probe, setProbe] = useState<Vec2>([6, 3.6]);

  const n = pts.length;
  const del = useMemo(() => delaunay(pts), [pts]);
  const gre = useMemo(() => greedyTriangulation(pts), [pts]);
  const tris: Tri[] = mode === 'del' ? del : gre.tris;
  const edges = useMemo(() => (mode === 'del' ? edgesOf(del) : gre.edges), [mode, del, gre]);
  const delEdges = useMemo(() => edgesOf(del), [del]);
  const h = useMemo(() => hullSize(pts), [pts]);
  const cells = useMemo(() => (voro ? pts.map((_, i) => voronoiCell(pts, i, [0, W, 0, H])) : []), [pts, voro]);
  const nnE = useMemo(() => nearestNeighbors(pts), [pts]);
  const mstE = useMemo(() => emst(pts), [pts]);
  const bad = useMemo(() => nonEmptyCircles(pts, tris), [pts, tris]);
  const badTris = useMemo(
    () =>
      tris.filter((t) => {
        const k = circumcircle(pts[t[0]], pts[t[1]], pts[t[2]]);
        return !!k && pts.some((q, i) => !t.includes(i) && Math.hypot(q[0] - k.c[0], q[1] - k.c[1]) < k.r * (1 - 1e-9));
      }),
    [pts, tris],
  );
  const sel = tris.find((t) => inTri(probe, pts[t[0]], pts[t[1]], pts[t[2]]));
  const cc = sel ? circumcircle(pts[sel[0]], pts[sel[1]], pts[sel[2]]) : null;
  const inside = sel && cc ? pts.filter((q, i) => !sel.includes(i) && Math.hypot(q[0] - cc.c[0], q[1] - cc.c[1]) < cc.r * (1 - 1e-9)).length : 0;
  const nnIn = nnE.filter(([a, b]) => edges.has(edgeKey(a, b))).length;
  const mstIn = mstE.edges.filter(([a, b]) => edges.has(edgeKey(a, b))).length;
  const nnInDel = nnE.filter(([a, b]) => delEdges.has(edgeKey(a, b))).length;
  const set = (i: number, p: Vec2) => setPts((q) => q.map((v, k) => (k === i ? p : v)));

  return (
    <Widget
      layout="side"
      onReset={() => {
        setSeed(3);
        setPts(makePoints(3, 12));
        setMode('del');
        setVoro(true);
        setNn(false);
        setMst(false);
        setProbe([6, 3.6]);
      }}
      hint={en ? "Drag the points and hover over a triangle to see its circumcircle. Compare Delaunay with greedy triangulation." : "Arrastra los puntos y mueve el puntero por un triángulo para ver su círculo circunscrito. Compara Delaunay con la triangulación voraz."}
      controls={
        <>
          <ControlGroup title={en ? "Triangulation" : "Triangulación"}>
            <Segmented options={[{ value: 'del', label: 'Delaunay' }, { value: 'greedy', label: en ? 'Greedy by length' : 'Voraz por longitud' }]} value={mode} onChange={setMode} />
          </ControlGroup>
          <ControlGroup title={en ? "Layers" : "Capas"}>
            <Toggle label={en ? "Voronoi diagram" : "Diagrama de Voronoi"} checked={voro} onChange={setVoro} color={C_V} />
            <Toggle label={en ? "Nearest neighbor" : "Vecino más próximo"} checked={nn} onChange={setNn} color={C_NN} />
            <Toggle label={en ? "Minimum spanning tree" : "Árbol generador mínimo"} checked={mst} onChange={setMst} color={C_MST} />
          </ControlGroup>
          <Button
            onClick={() => {
              setSeed(seed + 1);
              setPts(makePoints(seed + 1, 12));
            }}
          >
            {en ? 'Other points' : 'Otros puntos'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Points $n$ / hull $h$" : "Puntos $n$ / envolvente $h$"} value={`${n} / ${h}`} />
          <Readout label={en ? "Triangles (expected $2n - 2 - h$)" : "Triángulos (esperados $2n - 2 - h$)"} value={`${tris.length} (${2 * n - 2 - h})`} />
          <Readout label={en ? "Edges (expected $3n - 3 - h$)" : "Aristas (esperadas $3n - 3 - h$)"} value={`${edges.size} (${3 * n - 3 - h})`} />
          <Readout label={en ? "Triangles with nonempty circumcircle" : "Triángulos con círculo no vacío"} value={String(bad)} emphasis />
          <Readout label={en ? "Nearest neighbor in triangulation" : "Vecino más próximo en la triangulación"} value={`${nnIn} ${en ? 'of' : 'de'} ${n}`} color={C_NN} />
          <Readout label={en ? "MST edges in triangulation" : "Aristas del MST en la triangulación"} value={`${mstIn} ${en ? 'of' : 'de'} ${n - 1}`} color={C_MST} />
          {mode === 'greedy' && bad > 0 && (
            <Callout tone="warn">
              <RichText text={en ? "This triangulation is valid but not Delaunay: some circumcircles contain points (their triangles are red), so an edge can be flipped to improve angles." : "Esta triangulación es válida pero no es de Delaunay: hay círculos circunscritos con puntos dentro (sus triángulos, en rojo), así que alguna arista se puede «voltear» para acercarse a ángulos mejores."} />
            </Callout>
          )}
          {mode === 'greedy' && bad === 0 && (
            <Callout tone="info">
              <RichText text={en ? "For these points the greedy triangulation matches Delaunay (all circumcircles are empty). This is not always true: try other points or drag one." : "Con estos puntos la triangulación voraz coincide con la de Delaunay (todos los círculos vacíos). No siempre es así: pide otros puntos o arrastra alguno."} />
            </Callout>
          )}
          {mode === 'del' && (
            <Callout tone="good">
              <RichText text={en ? `The ${nnInDel} nearest neighbors and ${n - 1} MST edges are always in Delaunay. Circle under pointer: ${sel ? `${inside} points inside` : 'outside the hull'}.` : `Los ${nnInDel} vecinos más próximos y las ${n - 1} aristas del MST están siempre en Delaunay. Círculo bajo el puntero: ${sel ? `${inside} puntos dentro` : 'fuera de la envolvente'}.`} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, W]} y={[0, H]} grid={false} ticks={false} axes={false} onHover={(p) => p && setProbe(p)} onClick={(p) => setProbe(p)} ariaLabel={en ? "Points with their Delaunay triangulation and Voronoi diagram" : "Puntos con su triangulación de Delaunay y su diagrama de Voronoi"}>
        <Layer>
          {({ sx, sy }) => {
            const P = (p: Vec2) => `${r2(sx(p[0]))},${r2(sy(p[1]))}`;
            return (
              <g>
                {badTris.map((t, k) => (
                  <polygon key={`b${k}`} points={t.map((i) => P(pts[i])).join(' ')} fill="var(--viz-8)" fillOpacity={0.2} stroke="var(--viz-8)" strokeWidth={1.2} />
                ))}
                {sel && (
                  <polygon points={sel.map((i) => P(pts[i])).join(' ')} fill={inside === 0 ? C_D : 'var(--viz-8)'} fillOpacity={0.14} />
                )}
                {voro &&
                  cells.map((poly, i) =>
                    poly.length > 2 ? <polygon key={`c${i}`} points={poly.map(P).join(' ')} fill="none" stroke={C_V} strokeWidth={1.4} opacity={0.85} /> : null,
                  )}
                {[...edges].map((key) => {
                  const [a, b] = key.split('-').map(Number);
                  return <line key={`e${key}`} x1={r2(sx(pts[a][0]))} y1={r2(sy(pts[a][1]))} x2={r2(sx(pts[b][0]))} y2={r2(sy(pts[b][1]))} stroke={C_D} strokeWidth={1.5} />;
                })}
                {nn &&
                  nnE.map(([a, b], k) => <line key={`n${k}`} x1={r2(sx(pts[a][0]))} y1={r2(sy(pts[a][1]))} x2={r2(sx(pts[b][0]))} y2={r2(sy(pts[b][1]))} stroke={C_NN} strokeWidth={4} opacity={0.7} />)}
                {mst &&
                  mstE.edges.map(([a, b], k) => <line key={`m${k}`} x1={r2(sx(pts[a][0]))} y1={r2(sy(pts[a][1]))} x2={r2(sx(pts[b][0]))} y2={r2(sy(pts[b][1]))} stroke={C_MST} strokeWidth={3} strokeDasharray="1 0" opacity={0.85} />)}
                {cc && (
                  <g>
                    <circle cx={r2(sx(cc.c[0]))} cy={r2(sy(cc.c[1]))} r={r2(cc.r * (sx(1) - sx(0)))} fill="none" stroke={inside === 0 ? 'var(--ink-2)' : 'var(--viz-8)'} strokeWidth={1.6} strokeDasharray="6 4" />
                    <circle cx={r2(sx(cc.c[0]))} cy={r2(sy(cc.c[1]))} r={2.5} fill={C_V} />
                  </g>
                )}
              </g>
            );
          }}
        </Layer>
        {pts.map((p, i) => (
          <Draggable key={i} value={p} onChange={(v) => set(i, clamp(v))} color="var(--ink)" r={5} name={`${en ? 'point' : 'punto'} ${i + 1}`} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'triangulation edges' : 'aristas de la triangulación', color: C_D, kind: 'line' },
            { label: en ? 'Voronoi cells' : 'celdas de Voronoi', color: C_V, kind: 'line' },
            { label: en ? 'nearest neighbor' : 'vecino más próximo', color: C_NN, kind: 'line' },
            { label: en ? 'minimum spanning tree' : 'árbol generador mínimo', color: C_MST, kind: 'line' },
            ...(mode === 'greedy' ? [{ label: en ? 'triangle with nonempty circumcircle' : 'triángulo con círculo no vacío', color: 'var(--viz-8)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
