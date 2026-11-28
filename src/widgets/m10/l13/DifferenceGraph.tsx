import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Callout, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { bellmanFordVirtual, minus, type DEdge } from './lib';

/*
  Interactivo 3 de m10-l13: restricciones de diferencia como grafo.
  Pregunta: ¿cuándo es satisfacible un conjunto de restricciones x − y ≤ c y de dónde sale un modelo?
  Cada restricción es una arista y → x de peso c. El lector elige una arista y mueve su peso. Si algún ciclo pesa
  menos que cero, Bellman-Ford lo encuentra y sus aristas forman la explicación (y la cláusula de conflicto); si no,
  las distancias desde una fuente virtual unida a todos los nodos con peso 0 son un modelo, que se comprueba
  restricción a restricción. Las lecturas listan el peso de cada ciclo simple: al mover un peso cambian los ciclos que
  lo contienen. Datos: bellmanFordVirtual (lib.ts) y una enumeración de ciclos simples, en vivo.
*/

const NODES = ['x₁', 'x₂', 'x₃', 'x₄'];
const POS: Record<string, [number, number]> = { 'x₁': [0.1, 0.5], 'x₂': [0.5, 0.1], 'x₃': [0.9, 0.5], 'x₄': [0.5, 0.9] };
const INIT: DEdge[] = [
  { x: 'x₂', y: 'x₁', c: 3 },
  { x: 'x₃', y: 'x₂', c: -2 },
  { x: 'x₁', y: 'x₃', c: 0 },
  { x: 'x₄', y: 'x₃', c: 4 },
  { x: 'x₂', y: 'x₄', c: -1 },
  { x: 'x₄', y: 'x₁', c: 4 },
  { x: 'x₁', y: 'x₄', c: 1 },
];
const consText = (e: DEdge) => `${e.x} − ${e.y} ≤ ${minus(e.c)}`;

/** Ciclos simples del grafo (cada uno una vez, empezando por su nodo de menor índice). */
function simpleCycles(edges: DEdge[]): number[][] {
  const out: number[][] = [];
  const idx = (v: string) => NODES.indexOf(v);
  const dfs = (start: string, cur: string, path: number[], seen: Set<string>) => {
    edges.forEach((e, k) => {
      if (e.y !== cur) return;
      if (e.x === start) out.push([...path, k]);
      else if (!seen.has(e.x) && idx(e.x) > idx(start)) {
        seen.add(e.x);
        dfs(start, e.x, [...path, k], seen);
        seen.delete(e.x);
      }
    });
  };
  for (const s of NODES) dfs(s, s, [], new Set([s]));
  return out;
}

export default function DifferenceGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [edges, setEdges] = useState<DEdge[]>(INIT);
  const [sel, setSel] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(520, 280);
  const narrow = useNarrow();

  const res = useMemo(() => bellmanFordVirtual(NODES, edges), [edges]);
  const cycles = useMemo(() => simpleCycles(edges).map((c) => ({ c, w: c.reduce((a, k) => a + edges[k].c, 0) })), [edges]);
  const inCycle = new Set(res.ok ? [] : res.cycle);
  const shift = res.ok ? res.dist['x₁'] : 0;

  const W = width;
  const H = Math.min(330, Math.max(250, W * 0.62));
  const R = narrow ? 17 : 20;
  const P = (v: string): [number, number] => [r2(30 + POS[v][0] * (W - 60)), r2(26 + POS[v][1] * (H - 52))];
  const hasReverse = (e: DEdge) => edges.some((f) => f.x === e.y && f.y === e.x);

  const geom = (e: DEdge) => {
    const [x1, y1] = P(e.y);
    const [x2, y2] = P(e.x);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy);
    const nx = -dy / L;
    const ny = dx / L;
    const bend = hasReverse(e) ? 26 : 0;
    const cx = (x1 + x2) / 2 + nx * bend;
    const cy = (y1 + y2) / 2 + ny * bend;
    // recorta en el borde de los círculos
    const s = (ax: number, ay: number, bx: number, by: number, d: number): [number, number] => {
      const l = Math.hypot(bx - ax, by - ay);
      return [ax + ((bx - ax) * d) / l, ay + ((by - ay) * d) / l];
    };
    const [sx, sy] = s(x1, y1, cx, cy, R + 2);
    const [ex, ey] = s(x2, y2, cx, cy, R + 7);
    // etiqueta al 40 % del recorrido desde el origen (así no se tapan las de dos aristas que se cruzan en el centro)
    const mx = 0.36 * sx + 0.48 * cx + 0.16 * ex;
    const my = 0.36 * sy + 0.48 * cy + 0.16 * ey;
    return { d: `M${r2(sx)},${r2(sy)} Q${r2(cx)},${r2(cy)} ${r2(ex)},${r2(ey)}`, mx: r2(mx), my: r2(my) };
  };

  const setWeight = (c: number) => setEdges((es) => es.map((e, k) => (k === sel ? { ...e, c } : e)));
  const cycleText = (c: number[]) => {
    const vs = c.map((k) => edges[k].y);
    return [...vs, vs[0]].join('→');
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setEdges(INIT);
        setSel(1);
      }}
      hint={en ? 'Choose a constraint (or click its graph weight) and change its constant c. Find the exact value at which conflict appears.' : 'Elige una restricción (o pulsa su peso en el grafo) y mueve su constante c. Busca el valor exacto en el que aparece el conflicto.'}
      controls={
        <>
          <Select label={en ? 'Constraint' : 'Restricción'} value={String(sel)} options={edges.map((e, k) => ({ value: String(k), label: `r${k + 1}: ${consText(e)}` }))} onChange={(v) => setSel(Number(v))} />
          <Slider label={`${en ? 'Constant' : 'Constante'} c ${en ? 'of' : 'de'} r${sel + 1}`} value={edges[sel].c} min={-6} max={6} step={1} onChange={(v) => setWeight(Math.round(v))} format={(v) => minus(Math.round(v))} color={VIZ(1)} />
          <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? `${consText(edges[sel])} is edge ${edges[sel].y} → ${edges[sel].x} with weight ${minus(edges[sel].c)}: “${edges[sel].x} does not exceed ${edges[sel].y} by more than ${minus(edges[sel].c)}”.` : `${consText(edges[sel])} es la arista ${edges[sel].y} → ${edges[sel].x} de peso ${minus(edges[sel].c)}: «${edges[sel].x} no supera a ${edges[sel].y} en más de ${minus(edges[sel].c)}».`}
          </div>
        </>
      }
      readouts={
        <>
          <div style={{ font: '13px var(--font-sans)', color: 'var(--ink-2)', display: 'grid', gap: 4, minWidth: 0, flex: '1 1 100%', width: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
            {res.ok ? (
              <>
                <div>
                  <b style={{ color: VIZ(3) }}>{en ? 'Model' : 'Modelo'}</b> ({en ? 'distances from the virtual source' : 'distancias desde la fuente virtual'}): {NODES.map((v) => `${v} = ${minus(res.dist[v])}`).join(', ')}
                </div>
                <div>
                  <b>{en ? 'The same shifted model' : 'El mismo modelo trasladado'}</b> (x₁ = 0): {NODES.map((v) => `${v} = ${minus(res.dist[v] - shift)}`).join(', ')}
                </div>
              </>
            ) : (
              <div>
                <b style={{ color: VIZ(8) }}>{en ? 'Negative cycle found:' : 'Ciclo negativo encontrado:'}</b> {cycleText(res.cycle)}, {en ? 'weight' : 'peso'} {minus(res.cycle.reduce((a, k) => a + edges[k].c, 0))}
              </div>
            )}
            <div>
              <b>{en ? 'Simple-cycle weights:' : 'Pesos de los ciclos simples:'}</b>{' '}
              {cycles.map((c, i) => (
                <span key={i}>
                  <span style={{ whiteSpace: 'nowrap', color: c.w < 0 ? VIZ(8) : undefined, fontWeight: c.w < 0 ? 700 : undefined }}>
                    {cycleText(c.c)}: {minus(c.w)}
                    {i < cycles.length - 1 ? ';' : ''}
                  </span>{' '}
                </span>
              ))}
            </div>
          </div>
          <div style={{ flex: '1 1 100%', minWidth: 0 }}>
          <Callout tone={res.ok ? 'good' : 'warn'}>
            {res.ok
              ? (en ? `Satisfiable: no cycle weighs less than 0, and x = d(x) satisfies all ${edges.length} constraints because d(x) ≤ d(y) + c on every edge.` : `Satisfacible: ningún ciclo pesa menos que 0, y con x = d(x) se cumplen las ${edges.length} restricciones, porque d(x) ≤ d(y) + c en cada arista.`)
              : (en ? `Unsatisfiable. Adding the cycle constraints cancels variables, leaving 0 ≤ ${minus(res.cycle.reduce((a, k) => a + edges[k].c, 0))}. Conflict clause: ${res.cycle.map((k) => `¬(${consText(edges[k])})`).join(' ∨ ')}.` : `Insatisfacible. Sumando las restricciones del ciclo, las variables se cancelan y queda 0 ≤ ${minus(res.cycle.reduce((a, k) => a + edges[k].c, 0))}. Cláusula de conflicto: ${res.cycle.map((k) => `¬(${consText(edges[k])})`).join(' ∨ ')}.`)}
          </Callout>
          </div>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Difference-constraint graph' : 'Grafo de restricciones de diferencia'} style={{ display: 'block' }}>
          <defs>
            {[
              ['dg-a', 'var(--ink-3)'],
              ['dg-r', VIZ(8)],
              ['dg-s', VIZ(1)],
            ].map(([id, c]) => (
              <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
          </defs>
          {edges.map((e, k) => {
            const g = geom(e);
            const red = inCycle.has(k);
            const isSel = k === sel;
            const col = red ? VIZ(8) : isSel ? VIZ(1) : 'var(--ink-3)';
            return (
              <g key={k} role="button" tabIndex={0} aria-label={`${en ? 'Select constraint' : 'Seleccionar restricción'} r${k + 1}: ${consText(e)}`} aria-pressed={isSel} style={{ cursor: 'pointer' }} onClick={() => setSel(k)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSel(k); } }}>
                <path d={g.d} fill="none" stroke={col} strokeWidth={red || isSel ? 2.6 : 1.5} markerEnd={`url(#${red ? 'dg-r' : isSel ? 'dg-s' : 'dg-a'})`} />
                <rect x={r2(g.mx - 15)} y={r2(g.my - 10)} width={30} height={20} rx={5} fill="var(--viz-surface)" stroke={col} strokeWidth={isSel ? 2 : 1} />
                <text x={g.mx} y={r2(g.my + 4.5)} textAnchor="middle" style={{ font: `700 ${narrow ? 12 : 13}px var(--font-sans)`, fill: red ? VIZ(8) : 'var(--ink)' }}>
                  {minus(e.c)}
                </text>
              </g>
            );
          })}
          {NODES.map((v) => {
            const [x, y] = P(v);
            return (
              <g key={v}>
                <circle cx={x} cy={y} r={R} fill={`color-mix(in srgb, ${res.ok ? VIZ(3) : 'var(--ink-3)'} 18%, var(--viz-surface))`} stroke={res.ok ? VIZ(3) : 'var(--ink-2)'} strokeWidth={1.6} />
                <text x={x} y={r2(y + 5)} textAnchor="middle" style={{ font: `600 ${narrow ? 13 : 15}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {v}
                </text>
                {res.ok && (
                  <text x={POS[v][0] === 0.5 ? r2(x + R + 6) : x} y={POS[v][0] === 0.5 ? r2(POS[v][1] < 0.5 ? y - 8 : y + 18) : r2(y + R + 15)} textAnchor={POS[v][0] === 0.5 ? 'start' : 'middle'} style={{ font: `600 12px var(--font-sans)`, fill: VIZ(3) }}>
                    {`d = ${minus(res.dist[v])}`}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'selected constraint' : 'restricción seleccionada', color: VIZ(1), kind: 'arrow' },
            { label: en ? 'negative cycle (explanation)' : 'ciclo negativo (explicación)', color: VIZ(8), kind: 'arrow' },
            { label: en ? 'd(x): distance from virtual source' : 'd(x): distancia desde la fuente virtual', color: VIZ(3), kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
