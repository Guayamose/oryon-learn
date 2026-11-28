import { useMemo, useRef, useState } from 'react';
import { Widget, Segmented, Button, Readout, Legend, useWidth, VIZ } from '@/widgets/kit';
import { geoGraph, mstEdges, crossingEdges, constrainedTree, forestPath, treeWeight, px, num, type Graph } from './lib';

/*
  Interactivo 2 de m08-l20: la propiedad del corte con el ratón.
  El corte es una recta que se arrastra por los extremos (o un conjunto de vértices que se marcan con clic). Las aristas que
  lo cruzan se resaltan y la más ligera está siempre en el árbol mínimo. En la vista «Intercambio» se prohíbe esa arista:
  el mejor árbol que la evita pesa más, y el paso de intercambio de la demostración se ve como un ciclo y una arista que sale.
*/

type Mode = 'line' | 'set';
type View = 'cut' | 'swap';
type P = { x: number; y: number };

const N0 = 12;
const SEED0 = 7;
const P1_0: P = { x: 0.52, y: 0.03 };
const P2_0: P = { x: 0.45, y: 0.97 };

const side = (a: P, b: P, p: P) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Semiplano {side >= 0} recortado contra el cuadrado unidad (Sutherland-Hodgman con una sola arista). */
function halfPlane(a: P, b: P): P[] {
  const sq: P[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const out: P[] = [];
  for (let i = 0; i < 4; i++) {
    const c = sq[i];
    const d = sq[(i + 1) % 4];
    const sc = side(a, b, c);
    const sd = side(a, b, d);
    if (sc >= 0) out.push(c);
    if (sc * sd < 0) {
      const t = sc / (sc - sd);
      out.push({ x: c.x + t * (d.x - c.x), y: c.y + t * (d.y - c.y) });
    }
  }
  return out;
}

/** Extremos de la recta ab recortada contra el cuadrado unidad (Liang-Barsky). */
function lineEnds(a: P, b: P): [P, P] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = -1e6;
  let t1 = 1e6;
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return;
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
  };
  clip(-dx, a.x);
  clip(dx, 1 - a.x);
  clip(-dy, a.y);
  clip(dy, 1 - a.y);
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ];
}

export default function CutProperty({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [n, setN] = useState(N0);
  const [seed, setSeed] = useState(SEED0);
  const [mode, setMode] = useState<Mode>('line');
  const [view, setView] = useState<View>('cut');
  const [p1, setP1] = useState<P>(P1_0);
  const [p2, setP2] = useState<P>(P2_0);
  const [manual, setManual] = useState<boolean[]>([]);
  const [rival, setRival] = useState<number | null>(null);
  const [drag, setDrag] = useState<0 | 1 | null>(null);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const g: Graph = useMemo(() => geoGraph(n, seed), [n, seed]);
  const mst = useMemo(() => mstEdges(g), [g]);
  const Wstar = treeWeight(g, mst);

  const inS: boolean[] = useMemo(
    () => (mode === 'line' || manual.length !== g.n ? g.pts.map((p) => side(p1, p2, p) > 0) : manual),
    [mode, manual, g, p1, p2],
  );
  const sizeS = inS.filter(Boolean).length;
  const valid = sizeS > 0 && sizeS < g.n;
  const cross = useMemo(() => (valid ? crossingEdges(g, inS) : []), [g, inS, valid]);
  const light = cross.length ? cross[0] : -1; // las aristas están ordenadas por peso
  const lightInTree = light >= 0 && mst.includes(light);

  const rivalId = rival !== null && cross.includes(rival) && rival !== light ? rival : (cross[1] ?? null);
  const forced = useMemo(() => (light >= 0 && rivalId !== null ? constrainedTree(g, [rivalId], [light]) : null), [g, light, rivalId]);
  const Wf = forced ? treeWeight(g, forced) : NaN;
  let cycle: number[] = [];
  let leaving = -1;
  if (forced && light >= 0) {
    const e = g.edges[light];
    cycle = forestPath(g, forced, e.u, e.v) ?? [];
    const crossSet = new Set(cross);
    for (const id of cycle) if (crossSet.has(id) && (leaving < 0 || g.edges[id].w > g.edges[leaving].w)) leaving = id;
  }
  const Wswap = forced && leaving >= 0 ? Math.round((Wf - g.edges[leaving].w + g.edges[light].w) * 10) / 10 : NaN;

  const reset = () => {
    setN(N0);
    setSeed(SEED0);
    setMode('line');
    setView('cut');
    setP1(P1_0);
    setP2(P2_0);
    setRival(null);
    setManual([]);
  };
  const changeMode = (m: Mode) => {
    if (m === 'set') setManual(inS.slice());
    setMode(m);
    setRival(null);
  };
  const newGraph = () => {
    setSeed((s) => s + 1);
    setRival(null);
    setManual([]);
    setMode('line');
  };

  // ---------- geometría ----------
  // en móvil, más alto: con la proporción de escritorio las etiquetas de peso tapan las aristas cortas
  const H = Math.round(Math.min(W < 520 ? W * 1.05 : W * 0.78, 430));
  const pad = 16;
  const X = (x: number) => px(pad + x * (W - 2 * pad));
  const Y = (y: number) => px(pad + y * (H - 2 * pad));
  const toUnit = (e: { clientX: number; clientY: number }): P => {
    const r = svgRef.current!.getBoundingClientRect();
    const sx = (e.clientX - r.left) * (W / r.width);
    const sy = (e.clientY - r.top) * (H / r.height);
    return { x: Math.min(0.99, Math.max(0.01, (sx - pad) / (W - 2 * pad))), y: Math.min(0.99, Math.max(0.01, (sy - pad) / (H - 2 * pad))) };
  };
  const hp = halfPlane(p1, p2);
  const hq = halfPlane(p2, p1);
  const poly = (pts: P[]) => pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ');
  const [le0, le1] = lineEnds(p1, p2);
  const mid = (id: number): P => ({ x: (g.pts[g.edges[id].u].x + g.pts[g.edges[id].v].x) / 2, y: (g.pts[g.edges[id].u].y + g.pts[g.edges[id].v].y) / 2 });

  const crossSet = new Set(cross);
  const mstSet = new Set(mst);
  const forcedSet = new Set(forced ?? []);
  const cycleSet = new Set(cycle);

  interface Spec {
    id: number;
    color: string;
    width: number;
    dash?: string;
    opacity?: number;
    z: number;
  }
  const specs: Spec[] = g.edges.map((e) => {
    if (view === 'cut') {
      if (e.id === light) return { id: e.id, color: VIZ(6), width: 6, z: 6 };
      if (crossSet.has(e.id)) return { id: e.id, color: VIZ(4), width: e.id === rivalId ? 4.6 : 3.2, z: 5 };
      if (mstSet.has(e.id)) return { id: e.id, color: 'var(--ink-3)', width: 3, opacity: 0.7, z: 3 };
      return { id: e.id, color: 'var(--viz-axis)', width: 1.3, z: 1 };
    }
    // vista de intercambio
    if (e.id === light) return { id: e.id, color: VIZ(6), width: 5.5, dash: '7 5', z: 7 };
    if (e.id === leaving) return { id: e.id, color: VIZ(8), width: 5.5, z: 6 };
    if (cycleSet.has(e.id)) return { id: e.id, color: VIZ(8), width: 3.6, z: 5 };
    if (forcedSet.has(e.id)) return { id: e.id, color: e.id === rivalId ? VIZ(4) : 'var(--ink-2)', width: e.id === rivalId ? 4.6 : 3, z: 4 };
    if (crossSet.has(e.id)) return { id: e.id, color: VIZ(4), width: 1.6, dash: '3 3', opacity: 0.8, z: 2 };
    return { id: e.id, color: 'var(--viz-axis)', width: 1.3, z: 1 };
  });

  const labelIds = view === 'cut' ? cross : [light, leaving, rivalId ?? -1].filter((x, i, a) => x >= 0 && a.indexOf(x) === i);

  // ---------- texto ----------
  let explain: string;
  if (en) {
    if (!valid) explain = 'The cut must leave at least one vertex on each side. Move the line or mark vertices of both colors.';
    else if (view === 'cut') { explain = `The cut leaves ${sizeS} vertices on one side and ${g.n - sizeS} on the other. It is crossed by ${cross.length} edges (amber); the lightest, weight ${num(g.edges[light].w)} (green), belongs to the minimum tree.`; explain += cross.length === 1 ? ' It is the only crossing edge and is required to connect both sides in any tree.' : ' Click another amber edge to see the cost of using it instead of the green one.'; }
    else if (cross.length === 1) explain = 'Only one edge crosses the cut, so there is no replacement: every spanning tree must use it.';
    else if (!forced) explain = 'The green edge is a graph bridge: without it there is no spanning tree, so it cannot be forbidden.';
    else { const forcedTxt = leaving === rivalId ? 'the thick red edge (the one selected from the cut)' : 'the thick amber edge'; const leavingTxt = leaving === rivalId ? 'that same edge' : `the thick red edge (${num(g.edges[leaving].w)})`; explain = `Without the green edge (dashed) and requiring ${forcedTxt}, the best tree weighs ${num(Wf)}: ${num(Wf - Wstar)} more than the minimum tree (${num(Wstar)}). Adding the green edge closes the red cycle, which crosses the cut at ${leavingTxt}. Replacing that edge with green yields ${num(Wswap)}, less than ${num(Wf)}: the tree without green cannot be best.`; }
  } else {

  if (!valid) explain = 'El corte debe dejar al menos un vértice a cada lado. Mueve la recta o marca vértices de los dos colores.';
  else if (view === 'cut') {
    explain = `El corte deja ${sizeS} vértices a un lado y ${g.n - sizeS} al otro. Lo cruzan ${cross.length} aristas (ámbar) y la más ligera, de peso ${num(g.edges[light].w)} (verde), está en el árbol mínimo.`;
    explain += cross.length === 1 ? ' Es la única que cruza: haría falta para conectar los dos lados con cualquier árbol.' : ' Haz clic en otra arista ámbar para ver qué cuesta usarla en lugar de la verde.';
  } else if (cross.length === 1) explain = 'Solo cruza una arista del corte, así que no hay con qué sustituirla: cualquier árbol generador tiene que usarla.';
  else if (!forced) explain = 'La arista verde es un puente del grafo: sin ella no hay ningún árbol generador, así que no se puede prohibir.';
  else {
    const forcedTxt = leaving === rivalId ? 'la arista roja gruesa (la que has elegido del corte)' : 'la ámbar gruesa';
    const leavingTxt = leaving === rivalId ? 'esa misma' : `la roja gruesa (${num(g.edges[leaving].w)})`;
    explain = `Sin la verde (discontinua) y obligando a usar ${forcedTxt}, el mejor árbol pesa ${num(Wf)}: ${num(Wf - Wstar)} más que el árbol mínimo (${num(Wstar)}). Si le devuelves la verde se cierra el ciclo rojo, que cruza el corte por ${leavingTxt}. Cambiar esa por la verde deja ${num(Wswap)}, menos que ${num(Wf)}: el árbol sin la verde nunca es el mejor.`;
  }


  }

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en?"Drag both line endpoints to move the cut, or switch to “Vertices” and click points. Switch to “Exchange” to see why the green edge cannot be replaced.":"Arrastra los dos extremos de la recta para mover el corte, o pasa a «Vértices» y haz clic en los puntos. Cambia a «Intercambio» para ver por qué la arista verde no se puede sustituir."}
      controls={
        <>
          <Segmented<Mode>
            label={en?"Draw the cut":"Dibujar el corte"}
            value={mode}
            onChange={changeMode}
            options={[
              { value: 'line', label: (en?"Line":"Recta") },
              { value: 'set', label: (en?"Vertices":"Vértices") },
            ]}
          />
          <Segmented<View>
            label={en?"What to show":"Qué mostrar"}
            value={view}
            onChange={setView}
            options={[
              { value: 'cut', label: (en?"Cut":"Corte") },
              { value: 'swap', label: (en?"Exchange":"Intercambio") },
            ]}
          />
          <Button onClick={newGraph}>{en?"Another graph":"Otro grafo"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?"Vertices on each side":"Vértices a cada lado"} value={`${sizeS} ${en ? "and" : "y"} ${g.n - sizeS}`} />
          <Readout label={en?"Crossing edges":"Aristas que cruzan"} value={String(cross.length)} color={VIZ(4)} />
          <Readout label={en?"Lightest edge":"Arista ligera"} value={light >= 0 ? num(g.edges[light].w) : (en?"n/a":"n/d")} color={VIZ(6)} emphasis />
          <Readout label={en?"In the minimum tree?":"¿En el árbol mínimo?"} value={light >= 0 ? (lightInTree ? (en?"yes":"sí") : 'no') : (en?"n/a":"n/d")} />
          <Readout label={en?"Minimum tree":"Árbol mínimo"} value={num(Wstar)} />
          <Readout label={en?"Best tree with chosen edge and without lightest":"Mejor árbol con la elegida y sin la ligera"} value={view === 'swap' && forced ? num(Wf) : forced ? `${num(Wf)} (+${num(Wf - Wstar)})` : (en?"n/a":"n/d")} color={VIZ(8)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={W}
          height={H}
          role="img"
          aria-label={en?"Graph with a cut and its crossing edges":"Grafo con un corte y las aristas que lo cruzan"}
          style={{ display: 'block', maxWidth: '100%', background: 'var(--viz-surface)', borderRadius: 8, border: '1px solid var(--viz-grid)', touchAction: drag !== null ? 'none' : 'auto' }}
          onPointerMove={(e) => {
            if (drag === null) return;
            const q = toUnit(e);
            if (drag === 0) setP1(q);
            else setP2(q);
            setRival(null);
          }}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          {mode === 'line' && (
            <>
              <polygon points={poly(hp)} fill={VIZ(1)} opacity={0.08} />
              <polygon points={poly(hq)} fill={VIZ(7)} opacity={0.08} />
              <line x1={X(le0.x)} y1={Y(le0.y)} x2={X(le1.x)} y2={Y(le1.y)} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 5" />
            </>
          )}
          {[...specs]
            .sort((a, b) => a.z - b.z)
            .map((s) => {
              const e = g.edges[s.id];
              return (
                <line key={s.id} x1={X(g.pts[e.u].x)} y1={Y(g.pts[e.u].y)} x2={X(g.pts[e.v].x)} y2={Y(g.pts[e.v].y)} stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" opacity={s.opacity ?? 1} />
              );
            })}
          {/* zonas de clic de las aristas del corte */}
          {cross.map((id) => {
            const e = g.edges[id];
            return (
              <line
                key={`hit${id}`}
                x1={X(g.pts[e.u].x)}
                y1={Y(g.pts[e.u].y)}
                x2={X(g.pts[e.v].x)}
                y2={Y(g.pts[e.v].y)}
                stroke="transparent"
                strokeWidth={16}
                style={{ cursor: id === light ? 'default' : 'pointer' }}
                onClick={() => {
                  if (id !== light) setRival(id);
                }}
              />
            );
          })}
          {/* marcas del intercambio: aspa sobre la arista que sale */}
          {view === 'swap' && leaving >= 0 && (
            <g stroke={VIZ(8)} strokeWidth={3} strokeLinecap="round">
              <line x1={X(mid(leaving).x) - 6} y1={Y(mid(leaving).y) - 6} x2={X(mid(leaving).x) + 6} y2={Y(mid(leaving).y) + 6} />
              <line x1={X(mid(leaving).x) - 6} y1={Y(mid(leaving).y) + 6} x2={X(mid(leaving).x) + 6} y2={Y(mid(leaving).y) - 6} />
            </g>
          )}
          {labelIds.map((id) => {
            const m = mid(id);
            const txt = num(g.edges[id].w);
            const wlab = txt.length * 6.4 + 8;
            return (
              <g key={`lab${id}`} style={{ pointerEvents: 'none' }}>
                <rect x={X(m.x) - wlab / 2} y={Y(m.y) - 8.5} width={px(wlab)} height={17} rx={5} fill="var(--viz-surface)" stroke={id === light ? VIZ(6) : view === 'swap' && id === leaving ? VIZ(8) : VIZ(4)} strokeWidth={1.2} opacity={0.96} />
                <text x={X(m.x)} y={Y(m.y)} textAnchor="middle" dominantBaseline="central" style={{ font: `${id === light ? 700 : 600} 10.5px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {txt}
                </text>
              </g>
            );
          })}
          {g.pts.map((p, v) => (
            <g
              key={v}
              onClick={mode === 'set' ? () => {
                const next = (manual.length === g.n ? manual : inS).slice();
                next[v] = !next[v];
                setManual(next);
                setRival(null);
              } : undefined}
              style={{ cursor: mode === 'set' ? 'pointer' : 'default' }}
            >
              <circle cx={X(p.x)} cy={Y(p.y)} r={mode === 'set' ? 7.5 : 6.2} fill={inS[v] ? VIZ(1) : VIZ(7)} stroke="var(--viz-surface)" strokeWidth={1.8} />
              {mode === 'set' && <circle cx={X(p.x)} cy={Y(p.y)} r={13} fill="transparent" />}
            </g>
          ))}
          {mode === 'line' &&
            ([p1, p2] as P[]).map((p, i) => (
              <g key={`h${i}`} role="slider" aria-label={en ? `Line endpoint ${i + 1}` : `Extremo ${i + 1} de la recta`} tabIndex={0} style={{ cursor: 'grab', outline: 'none' }}
                onPointerDown={(e) => {
                  svgRef.current?.setPointerCapture(e.pointerId);
                  setDrag(i as 0 | 1);
                }}
                onKeyDown={(e) => {
                  const d = 0.03;
                  const mv = e.key === 'ArrowLeft' ? [-d, 0] : e.key === 'ArrowRight' ? [d, 0] : e.key === 'ArrowUp' ? [0, -d] : e.key === 'ArrowDown' ? [0, d] : null;
                  if (!mv) return;
                  e.preventDefault();
                  const q = { x: Math.min(0.99, Math.max(0.01, p.x + mv[0])), y: Math.min(0.99, Math.max(0.01, p.y + mv[1])) };
                  if (i === 0) setP1(q);
                  else setP2(q);
                  setRival(null);
                }}
              >
                <circle cx={X(p.x)} cy={Y(p.y)} r={17} fill="transparent" />
                <circle cx={X(p.x)} cy={Y(p.y)} r={9} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={2.4} />
                <circle cx={X(p.x)} cy={Y(p.y)} r={3} fill="var(--ink-2)" />
              </g>
            ))}
        </svg>
        <Legend
          items={
            view === 'cut'
              ? [
                  { label: (en?"side $S$":"lado $S$"), color: VIZ(1), kind: 'dot' },
                  { label: (en?"side $V \\setminus S$":"lado $V \\setminus S$"), color: VIZ(7), kind: 'dot' },
                  { label: (en?"edge crossing the cut":"arista que cruza el corte"), color: VIZ(4), kind: 'line' },
                  { label: (en?"lightest crossing edge":"la más ligera del corte"), color: VIZ(6), kind: 'line' },
                  { label: (en?"rest of minimum tree":"resto del árbol mínimo"), color: 'var(--ink-3)', kind: 'line' },
                ]
              : [
                  { label: (en?"best tree with chosen edge and without lightest":"mejor árbol con la elegida y sin la ligera"), color: 'var(--ink-2)', kind: 'line' },
                  { label: (en?"chosen crossing edge":"arista elegida del corte"), color: VIZ(4), kind: 'line' },
                  { label: (en?"cycle after restoring lightest":"ciclo al devolver la ligera"), color: VIZ(8), kind: 'line' },
                  { label: (en?"lightest, forbidden then restored":"la ligera, prohibida y luego devuelta"), color: VIZ(6), kind: 'dash' },
                ]
          }
        />
        <div style={{ marginTop: '0.45rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          {explain}
        </div>
      </div>
    </Widget>
  );
}
