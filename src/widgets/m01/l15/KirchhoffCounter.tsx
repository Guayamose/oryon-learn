import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Readout, Callout, RichText, Segmented, useWidth, useNarrow, r2 } from '@/widgets/kit';
import { MATH_FONT, ek, parseKey, laplacian, detInt, minorWithout, spanningTrees, binom, minus, componentsOf, type Edge } from './lib';

/*
  Interactivo 4 de m01-l15: contar árboles generadores con un determinante.
  Pregunta: ¿por qué un determinante cuenta árboles?
  El lector edita un grafo pequeño (pulsando pares de vértices) o elige uno de los ejemplos. La galería enumera por fuerza
  bruta todos los subconjuntos de n − 1 aristas que forman árbol; al lado, el Laplaciano L = D − A con una fila y su
  columna tachadas y el determinante de lo que queda. Los dos números coinciden siempre, y el determinante no depende
  de qué vértice se tache. Al pasar por una miniatura, su árbol se resalta sobre el grafo.
*/

type Pt = [number, number];
interface Preset {
  label: string;
  pos: Pt[]; // coordenadas en [0, 1] x [0, 1]
  edges: Edge[];
}

const hexPos = (n: number): Pt[] => Array.from({ length: n }, (_, i) => [0.5 + 0.42 * Math.cos(-Math.PI / 2 + (2 * Math.PI * i) / n), 0.5 + 0.42 * Math.sin(-Math.PI / 2 + (2 * Math.PI * i) / n)] as Pt);
const complete = (n: number): Edge[] => {
  const e: Edge[] = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) e.push([a, b]);
  return e;
};

const PRESETS: Record<string, Preset> = {
  casa: {
    label: 'Casa',
    pos: [
      [0.5, 0.06],
      [0.18, 0.4],
      [0.82, 0.4],
      [0.18, 0.94],
      [0.82, 0.94],
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
  },
  ciclo: { label: 'Ciclo C₅', pos: hexPos(5), edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
  diamante: {
    label: 'Diamante (K₄ menos una arista)',
    pos: [
      [0.5, 0.06],
      [0.12, 0.5],
      [0.88, 0.5],
      [0.5, 0.94],
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 3],
    ],
  },
  k4: { label: 'Completo K₄', pos: hexPos(4), edges: complete(4) },
  k23: {
    label: 'Bipartito K₂,₃',
    pos: [
      [0.25, 0.3],
      [0.25, 0.7],
      [0.78, 0.1],
      [0.78, 0.5],
      [0.78, 0.9],
    ],
    edges: [
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
      [1, 3],
      [1, 4],
    ],
  },
  rueda: {
    label: 'Rueda W₅',
    pos: [[0.5, 0.5], ...hexPos(4).map(([x, y]) => [x, y] as Pt)],
    edges: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  cubo: {
    label: 'Cubo Q₃',
    pos: [
      [0.06, 0.06],
      [0.94, 0.06],
      [0.94, 0.94],
      [0.06, 0.94],
      [0.32, 0.32],
      [0.68, 0.32],
      [0.68, 0.68],
      [0.32, 0.68],
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
  },
  k5: { label: 'Completo K₅', pos: hexPos(5), edges: complete(5) },
  vacio: { label: 'Seis vértices, sin aristas', pos: hexPos(6), edges: [] },
};

const MAX_THUMBS = 150;

export default function KirchhoffCounter({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState('casa');
  const [edges, setEdges] = useState<Set<string>>(() => new Set(PRESETS.casa.edges.map(([a, b]) => ek(a, b))));
  const [pos, setPos] = useState<Pt[]>(PRESETS.casa.pos);
  const [sel, setSel] = useState<number | null>(null);
  const [drop, setDrop] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>(320);
  const narrow = useNarrow();

  const n = pos.length;
  const E = useMemo(() => [...edges].map(parseKey).sort((p, q) => p[0] - q[0] || p[1] - q[1]), [edges]);
  const L = useMemo(() => laplacian(n, E), [n, E]);
  const trees = useMemo(() => spanningTrees(n, E), [n, E]);
  const cof = useMemo(() => Array.from({ length: n }, (_, v) => detInt(minorWithout(L, v))), [L, n]);
  const { count: comps } = useMemo(() => componentsOf(n, E), [n, E]);
  const tau = cof[Math.min(drop, n - 1)];
  const hiTree = hover !== null && trees[hover] ? new Set(trees[hover].map((i) => ek(E[i][0], E[i][1]))) : null;

  const load = (k: string) => {
    setPreset(k);
    setEdges(new Set(PRESETS[k].edges.map(([a, b]) => ek(a, b))));
    setPos(PRESETS[k].pos);
    setSel(null);
    setHover(null);
    setDrop(0);
  };
  const toggle = (a: number, b: number) => {
    const k = ek(a, b);
    const next = new Set(edges);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setEdges(next);
    setHover(null);
    setPreset('custom');
  };
  const clickVertex = (v: number) => {
    if (sel === null) setSel(v);
    else if (sel === v) setSel(null);
    else {
      toggle(sel, v);
      setSel(null);
    }
  };

  // geometría del grafo principal
  const GH = narrow ? 230 : 250;
  const gw = Math.min(W, 340);
  const PX = (p: Pt): Pt => [r2(22 + p[0] * (gw - 44) + (W - gw) / 2), r2(20 + p[1] * (GH - 40))];

  const thumbW = narrow ? 58 : 64;
  const TP = (p: Pt): Pt => [r2(6 + p[0] * (thumbW - 12)), r2(6 + p[1] * (thumbW - 12) * 0.86)];

  const cell = narrow ? 26 : 30;

  return (
    <Widget
      locale={locale}
      onReset={() => load('casa')}
      layout="bottom"
      hint={en ? 'Select two vertices to add or remove an edge. Hover over a thumbnail to see its tree on the graph; select a Laplacian row to delete a different one.' : 'Pulsa dos vértices para poner o quitar una arista. Pasa por una miniatura para ver su árbol sobre el grafo; pulsa una fila del Laplaciano para tachar otra.'}
      controls={
        <>
          <Select
            label={en ? 'Graph' : 'Grafo'}
            value={preset}
            onChange={(k) => k !== 'custom' && load(k)}
            options={[...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Your graph' : 'Tu grafo' }] : []), ...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? p.label.replace('Casa', 'House').replace('Ciclo', 'Cycle').replace('Diamante (K₄ menos una arista)', 'Diamond (K₄ minus an edge)').replace('Completo', 'Complete').replace('Bipartito', 'Bipartite').replace('Rueda', 'Wheel').replace('Cubo', 'Cube').replace('Seis vértices, sin aristas', 'Six vertices, no edges') : p.label }))]}
          />
          <Segmented label={en ? 'Deleted row and column' : 'Fila y columna tachadas'} value={String(drop)} onChange={(v) => setDrop(Number(v))} options={Array.from({ length: n }, (_, i) => ({ value: String(i), label: String(i + 1) }))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'trees in the gallery' : 'árboles en la galería'} value={String(trees.length)} emphasis />
          <Readout label={`$\\det \\tilde{\\mat{L}}$ (${en ? 'without row and column' : 'sin la fila y la columna'} ${drop + 1})`} value={minus(tau)} emphasis />
          <Readout label={en ? 'the $n$ diagonal cofactors' : 'los $n$ cofactores diagonales'} value={cof.every((c) => c === cof[0]) ? `${en ? 'all' : 'todos'} ${minus(cof[0])}` : cof.map(minus).join(', ')} />
          <Readout label={en ? 'subsets of $n - 1$ edges tested' : 'subconjuntos de $n - 1$ aristas probados'} value={`${binom(E.length, n - 1)}`} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div ref={boxRef} style={{ minWidth: 0 }}>
          <svg width={W} height={GH} role="img" aria-label={en ? `Graph with ${n} vertices and ${E.length} edges` : `Grafo con ${n} vértices y ${E.length} aristas`} style={{ display: 'block', touchAction: 'manipulation' }}>
            {E.map(([a, b]) => {
              const k = ek(a, b);
              const inT = hiTree?.has(k);
              const [x1, y1] = PX(pos[a]);
              const [x2, y2] = PX(pos[b]);
              return (
                <g key={k} onClick={() => toggle(a, b)} style={{ cursor: 'pointer' }}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={hiTree ? (inT ? 'var(--viz-3)' : 'var(--ink-3)') : 'var(--ink-2)'}
                    strokeWidth={hiTree ? (inT ? 4 : 1.25) : 2}
                    strokeDasharray={hiTree && !inT ? '3 4' : undefined}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
            {pos.map((p, v) => {
              const [x, y] = PX(p);
              const isSel = sel === v;
              const isDrop = v === drop;
              return (
                <g
                  key={v}
                  role="button"
                  tabIndex={0}
                  aria-label={`${en ? 'vertex' : 'vértice'} ${v + 1}${isSel ? (en ? ', selected' : ', seleccionado') : ''}`}
                  onClick={() => clickVertex(v)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      clickVertex(v);
                    }
                  }}
                  style={{ cursor: 'pointer', outline: 'none' }}
                >
                  {isSel && <circle cx={x} cy={y} r={20} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
                  <circle cx={x} cy={y} r={14} fill={isDrop ? 'color-mix(in srgb, var(--viz-7) 22%, var(--surface))' : 'var(--surface)'} stroke={isDrop ? 'var(--viz-7)' : 'var(--ink-2)'} strokeWidth={2} />
                  <text x={x} y={r2(y + 5)} textAnchor="middle" style={{ font: `15px ${MATH_FONT}`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                    {v + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
            <RichText text={en ? 'Laplacian $\\mat{L} = \\mat{D} - \\mat{A}$' : 'Laplaciano $\\mat{L} = \\mat{D} - \\mat{A}$'} />
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div role="table" aria-label={en ? 'Laplacian matrix' : 'Matriz laplaciana'} style={{ display: 'grid', gridTemplateColumns: `${cell * 0.8}px repeat(${n}, ${cell}px)`, gap: 2, width: 'max-content' }}>
              <span />
              {Array.from({ length: n }, (_, j) => (
                <span key={`h${j}`} style={{ textAlign: 'center', fontSize: '0.72rem', color: j === drop ? 'var(--viz-7)' : 'var(--ink-3)', fontWeight: j === drop ? 700 : 400 }}>
                  {j + 1}
                </span>
              ))}
              {L.map((row, i) => [
                <button
                  key={`r${i}`}
                  type="button"
                  onClick={() => setDrop(i)}
                  aria-label={en ? `delete row and column ${i + 1}` : `tachar la fila y la columna ${i + 1}`}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '0.72rem', color: i === drop ? 'var(--viz-7)' : 'var(--ink-3)', fontWeight: i === drop ? 700 : 400, padding: 0 }}
                >
                  {i + 1}
                </button>,
                ...row.map((v, j) => {
                  const out = i === drop || j === drop;
                  const diag = i === j;
                  return (
                    <span
                      key={`c${i}-${j}`}
                      role="cell"
                      style={{
                        height: cell,
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: 4,
                        fontFamily: 'var(--font-mono)',
                        fontSize: narrow ? '0.74rem' : '0.8rem',
                        color: out ? 'var(--ink-3)' : v === 0 ? 'var(--ink-3)' : 'var(--ink)',
                        background: out ? 'color-mix(in srgb, var(--viz-7) 10%, var(--surface))' : diag ? 'color-mix(in srgb, var(--viz-1) 14%, var(--surface))' : 'var(--surface)',
                        border: '1px solid var(--line)',
                        textDecoration: out ? 'line-through' : 'none',
                        opacity: out ? 0.6 : 1,
                      }}
                    >
                      {minus(v)}
                    </span>
                  );
                }),
              ])}
            </div>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: '0.35rem' }}>
            <RichText text={en ? 'Diagonal: degrees. Off diagonal, $-1$ per edge. Each row sums to $0$.' : 'Diagonal: grados. Fuera de ella, $-1$ por cada arista. Cada fila suma $0$.'} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        {comps > 1 ? (
          <Callout tone="warn">
            <RichText text={en ? `The graph has ${comps} components: there is no spanning tree and the determinant is $0$.` : `El grafo tiene ${comps} componentes: no hay ningún árbol generador y el determinante es $0$.`} />
          </Callout>
        ) : (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', marginBottom: '0.35rem' }}>
            <RichText text={en ? `Gallery: **${trees.length}** spanning trees. Reduced Laplacian determinant: **${minus(tau)}**. ${trees.length === tau ? '✓ They match.' : ''}` : `Galería: **${trees.length}** árboles generadores. Determinante del Laplaciano reducido: **${minus(tau)}**. ${trees.length === tau ? '✓ Coinciden.' : ''}`} />
          </div>
        )}
        {trees.length > 0 && (
          <div style={{ maxHeight: narrow ? 220 : 250, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: '0.35rem', background: 'var(--surface-2)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${thumbW}px, 1fr))`, gap: '0.3rem' }}>
              {trees.slice(0, MAX_THUMBS).map((t, i) => {
                const set = new Set(t);
                return (
                  <div
                    key={i}
                    tabIndex={0}
                    role="img"
                    aria-label={`${en ? 'spanning tree' : 'árbol generador'} ${i + 1}: ${t.map((e) => `${E[e][0] + 1}-${E[e][1] + 1}`).join(', ')}`}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    style={{ border: `1px solid ${hover === i ? 'var(--viz-3)' : 'var(--line)'}`, borderRadius: 6, background: 'var(--surface)', minWidth: 0, outline: 'none' }}
                  >
                    <svg viewBox={`0 0 ${thumbW} ${r2(thumbW * 0.88)}`} width="100%" style={{ display: 'block' }}>
                      {E.map(([a, b], ei) => {
                        const [x1, y1] = TP(pos[a]);
                        const [x2, y2] = TP(pos[b]);
                        const on = set.has(ei);
                        return <line key={ei} x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? 'var(--viz-3)' : 'var(--line-strong)'} strokeWidth={on ? 2.2 : 0.8} opacity={on ? 1 : 0.6} strokeLinecap="round" />;
                      })}
                      {pos.map((p, v) => {
                        const [x, y] = TP(p);
                        return <circle key={v} cx={x} cy={y} r={2.6} fill="var(--ink-2)" />;
                      })}
                    </svg>
                  </div>
                );
              })}
            </div>
            {trees.length > MAX_THUMBS && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', padding: '0.3rem' }}>y {trees.length - MAX_THUMBS} más</div>}
          </div>
        )}
      </div>
    </Widget>
  );
}
