import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, useWidth } from '@/widgets/kit';
import { adjacency, buildCsr, dedupe, px, type Edge } from './lib';

/*
  Interactivo 1 de m08-l18: «Un grafo, tres representaciones».
  Pregunta: ¿qué lee cada representación (matriz, listas, CSR) para responder «vecinos de u» o «¿existe u→v?», y cuánto?
  El usuario edita el grafo pulsando celdas de la matriz y elige la operación. La figura resalta lo que se lee en cada
  estructura y cuenta las lecturas de memoria.
*/

const N = 7;
const C_ROW = 'var(--viz-2)';
const C_HIT = 'var(--viz-3)';
const C_MISS = 'var(--viz-8)';
const C_PROBE = 'var(--viz-5)';

const SPARSE: Edge[] = [[0, 1], [0, 4], [1, 2], [2, 5], [3, 0], [4, 3], [5, 6], [6, 2]];
const MEDIUM: Edge[] = [...SPARSE, [1, 4], [2, 0], [3, 6], [4, 6], [5, 1], [6, 0], [2, 3], [5, 3]];
const DENSE: Edge[] = (() => {
  const out: Edge[] = [];
  for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) if (u !== v && (u + v) % 3 !== 0) out.push([u, v]);
  return out;
})();
const PRESETS: { id: string; label: string; edges: Edge[] }[] = [
  { id: 'disperso', label: 'Disperso', edges: SPARSE },
  { id: 'medio', label: 'Medio', edges: MEDIUM },
  { id: 'denso', label: 'Denso', edges: DENSE },
];

type Op = 'vecinos' | 'arista';

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };

/** Búsqueda binaria en una fila ordenada: posiciones sondeadas y si se encontró. */
function probes(indices: number[], lo: number, hi: number, target: number) {
  const seq: number[] = [];
  let a = lo;
  let b = hi - 1;
  let found = -1;
  while (a <= b) {
    const mid = (a + b) >> 1;
    seq.push(mid);
    if (indices[mid] === target) {
      found = mid;
      break;
    }
    if (indices[mid] < target) a = mid + 1;
    else b = mid - 1;
  }
  return { seq, found };
}

export default function CsrView({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [preset, setPreset] = useState('disperso');
  const [edges, setEdges] = useState<Edge[]>(SPARSE);
  const [op, setOp] = useState<Op>('vecinos');
  const [u, setU] = useState(0);
  const [v, setV] = useState(4);
  const [wrapRef, W] = useWidth<HTMLDivElement>(560, 280);

  const es = useMemo(() => dedupe(edges), [edges]);
  const adj = useMemo(() => adjacency(N, es), [es]);
  const csr = useMemo(() => buildCsr(N, es), [es]);
  const m = es.length;
  const has = (a: number, b: number) => adj[a].includes(b);

  const lo = csr.indptr[u];
  const hi = csr.indptr[u + 1];
  const deg = hi - lo;
  const pr = op === 'arista' ? probes(csr.indices, lo, hi, v) : { seq: [] as number[], found: -1 };
  const listPos = adj[u].indexOf(v);
  const listReads = op === 'vecinos' ? deg : listPos >= 0 ? listPos + 1 : deg;
  const csrReads = op === 'vecinos' ? 2 + deg : 2 + pr.seq.length;
  const matReads = op === 'vecinos' ? N : 1;
  const exists = has(u, v);

  const toggleCell = (a: number, b: number) => {
    if (a === b) return;
    setEdges(has(a, b) ? es.filter(([x, y]) => !(x === a && y === b)) : [...es, [a, b]]);
    setPreset('libre');
  };

  // geometría
  const cell = Math.max(18, Math.min(26, (W * 0.34) / N));
  const x0 = 24;
  const y0 = 34;
  const mx = (c: number) => px(x0 + c * cell);
  const my = (r: number) => px(y0 + r * cell);
  const listX = px(x0 + N * cell + 24);
  const chip = 19;
  const bw = 21;
  const perRow = Math.max(8, Math.floor((W - 64) / bw));
  const ps = Math.min(bw * 1.6, (W - 64) / (N + 1));
  const yPtr = y0 + N * cell + 40;
  const yIdx = yPtr + 58;
  const idxRows = Math.max(1, Math.ceil(m / perRow));
  const H = yIdx + idxRows * 42 + 12;

  const posXY = (p: number) => ({ x: 56 + (p % perRow) * bw, y: yIdx + Math.floor(p / perRow) * 42 });

  const callout = (() => {
    if (en) {
      if (op === 'vecinos') return {tone:'info' as const, text:`Neighbors of ${u}: ${deg ? adj[u].join(', ') : 'none'}. The matrix scans its whole row (${N} cells) even with few neighbors; lists and CSR read only ${deg}. CSR stores them contiguously, between indptr[${u}] = ${lo} and indptr[${u + 1}] = ${hi}.`};
      return {tone:(exists ? 'good' : 'warn') as 'good' | 'warn',text:`Does ${u}→${v} exist? ${exists ? 'Yes' : 'No'}. The matrix reads one cell. The list of ${u} is scanned ${exists ? `up to position ${listPos + 1}` : `in full (${deg} items)`}. Because the CSR row is sorted, binary search examines ${deg} items with ${pr.seq.length} probe(s).`};
    }
    if (op === 'vecinos')
      return {
        tone: 'info' as const,
        text: `Vecinos de ${u}: ${deg ? adj[u].join(', ') : 'ninguno'}. La matriz recorre su fila entera (${N} celdas) aunque haya pocos vecinos; las listas y el CSR leen solo ${deg}. El CSR los tiene contiguos, entre indptr[${u}] = ${lo} e indptr[${u + 1}] = ${hi}.`,
      };
    return {
      tone: (exists ? 'good' : 'warn') as 'good' | 'warn',
      text: `¿Existe ${u}→${v}? ${exists ? 'Sí' : 'No'}. La matriz mira una celda. La lista de ${u} se recorre ${exists ? `hasta la posición ${listPos + 1}` : `entera (${deg} elementos)`}. El CSR, como la fila está ordenada, hace búsqueda binaria en ${deg} elementos: ${pr.seq.length} sondeo(s).`,
    };
  })();

  return (
    <Widget
      onReset={() => {
        setPreset('disperso');
        setEdges(SPARSE);
        setOp('vecinos');
        setU(0);
        setV(4);
      }}
      hint={en?"Click a matrix cell to add or remove an edge (vertical axis is the source). Change operation and vertices to see what each structure reads. In the dense graph, the list advantage nearly disappears.":"Pulsa una celda de la matriz para añadir o quitar una arista (el eje vertical es el origen). Cambia de operación y de vértices para ver qué lee cada estructura. En el grafo denso, la ventaja de la lista casi desaparece."}
      controls={
        <>
          <Segmented<string>
            label={en?"Graph":"Grafo"}
            value={preset}
            options={[...PRESETS.map((p) => ({ value: p.id, label: en ? ({disperso:"Sparse",medio:"Medium",denso:"Dense"} as Record<string,string>)[p.id] : p.label })), ...(preset === 'libre' ? [{ value: 'libre', label: (en?"Edited":"Editado") }] : [])]}
            onChange={(id) => {
              const p = PRESETS.find((q) => q.id === id);
              if (p) {
                setPreset(id);
                setEdges(p.edges);
              }
            }}
          />
          <Segmented<Op>
            label={en?"Operation":"Operación"}
            value={op}
            options={[
              { value: 'vecinos', label: (en?"Neighbors of u":"Vecinos de u") },
              { value: 'arista', label: (en?"Does u→v exist?":"¿Existe u→v?") },
            ]}
            onChange={setOp}
          />
          <Slider label={en?"Source u":"Origen u"} value={u} min={0} max={N - 1} step={1} onChange={(x) => setU(Math.round(x))} format={(x) => String(Math.round(x))} />
          {op === 'arista' && <Slider label={en?"Destination v":"Destino v"} value={v} min={0} max={N - 1} step={1} onChange={(x) => setV(Math.round(x))} format={(x) => String(Math.round(x))} />}
          <Button
            onClick={() => {
              setEdges([]);
              setPreset('libre');
            }}
            title={en?"Remove all edges":"Quita todas las aristas"}
          >
            {en ? "Clear" : "Vaciar"}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?"Vertices, edges":"Vértices, aristas"} value={`${N}, ${m}`} />
          <Readout label={en?"Matrix reads":"Lecturas en la matriz"} value={String(matReads)} emphasis={matReads <= Math.min(listReads, csrReads)} color={C_ROW} />
          <Readout label={en?"List reads":"Lecturas en las listas"} value={String(listReads)} emphasis={listReads < Math.min(matReads, csrReads)} color={C_ROW} />
          <Readout label={en?"CSR reads":"Lecturas en el CSR"} value={en ? `${csrReads} (2 from indptr${op === 'vecinos' ? '' : ' and binary search'})` : `${csrReads} (2 de indptr${op === 'vecinos' ? '' : ' y búsqueda binaria'})`} emphasis={csrReads < Math.min(matReads, listReads)} color={C_ROW} />
          <Callout tone={callout.tone}>
            <RichText text={callout.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en?"Adjacency matrix, adjacency lists and CSR of the same graph":"Matriz de adyacencia, listas de adyacencia y CSR del mismo grafo"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* matriz */}
          <text x={4} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? "Matrix (n² cells)" : "Matriz (n² celdas)"}
          </text>
          <text x={listX} y={12} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? "Adjacency lists" : "Listas de adyacencia"}
          </text>
          {Array.from({ length: N }, (_, c) => (
            <text key={`c${c}`} x={px(mx(c) + cell / 2)} y={y0 - 6} textAnchor="middle" style={{ ...txt, fill: op === 'arista' && c === v ? C_PROBE : 'var(--ink-3)', fontWeight: op === 'arista' && c === v ? 800 : 500 }}>
              {c}
            </text>
          ))}
          {Array.from({ length: N }, (_, r) => (
            <g key={`r${r}`}>
              <text x={x0 - 8} y={px(my(r) + cell / 2 + 3.5)} textAnchor="end" style={{ ...txt, fill: r === u ? C_ROW : 'var(--ink-3)', fontWeight: r === u ? 800 : 500, fontSize: 10.5 }}>
                {r}
              </text>
              {Array.from({ length: N }, (_, c) => {
                const on = has(r, c);
                const target = op === 'arista' && r === u && c === v;
                return (
                  <g key={`m${r}-${c}`} onClick={() => toggleCell(r, c)} style={{ cursor: r === c ? 'default' : 'pointer' }}>
                    <rect
                      x={mx(c) + 1}
                      y={my(r) + 1}
                      width={cell - 2}
                      height={cell - 2}
                      rx={3}
                      fill={on ? 'color-mix(in srgb, var(--viz-1) 62%, var(--viz-surface))' : r === c ? 'var(--surface-3)' : 'var(--surface-2)'}
                      stroke={target ? (exists ? C_HIT : C_MISS) : r === u && op === 'vecinos' ? C_ROW : 'var(--line)'}
                      strokeWidth={target ? 3 : r === u && op === 'vecinos' ? 1.8 : 1}
                    />
                    {on && (
                      <text x={px(mx(c) + cell / 2)} y={px(my(r) + cell / 2 + 3.4)} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: 'var(--viz-surface)', pointerEvents: 'none' }}>
                        1
                      </text>
                    )}
                  </g>
                );
              })}
              {/* lista de la fila r */}
              <text x={listX} y={px(my(r) + cell / 2 + 3.5)} style={{ ...txt, fill: r === u ? C_ROW : 'var(--ink-3)', fontWeight: r === u ? 800 : 500, fontSize: 10.5 }}>
                {r}:
              </text>
              {adj[r].map((w, i) => {
                const visited = op === 'arista' && r === u && listPos >= 0 && i <= listPos;
                const scanned = op === 'arista' && r === u && listPos < 0;
                const hit = op === 'arista' && r === u && i === listPos;
                const rowHot = op === 'vecinos' && r === u;
                const fill = hit ? C_HIT : visited || scanned || rowHot ? C_ROW : 'var(--ink-3)';
                return (
                  <g key={`l${r}-${i}`}>
                    <rect x={px(listX + 20 + i * (chip + 3))} y={my(r) + 2} width={chip} height={cell - 4} rx={4} fill={`color-mix(in srgb, ${fill} ${hit || visited || scanned || rowHot ? 38 : 14}%, var(--viz-surface))`} stroke={fill} strokeWidth={hit || visited || scanned || rowHot ? 1.6 : 1} />
                    <text x={px(listX + 20 + i * (chip + 3) + chip / 2)} y={px(my(r) + cell / 2 + 3.4)} textAnchor="middle" style={{ ...txt, fontSize: 10, fontWeight: 700, fill: 'var(--ink)' }}>
                      {w}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          {/* CSR */}
          <text x={4} y={yPtr - 22} style={{ ...txt, fontWeight: 600, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            {en ? "CSR: two contiguous arrays" : "CSR: dos arrays contiguos"}
          </text>
          <text x={4} y={yPtr + 15} style={{ ...txt, fontWeight: 700, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            indptr
          </text>
          {csr.indptr.map((p, i) => {
            const hot = i === u || i === u + 1;
            return (
              <g key={`p${i}`}>
                <rect x={px(56 + i * ps)} y={yPtr} width={(ps - 4)} height={22} rx={3} fill={hot ? `color-mix(in srgb, ${C_ROW} 34%, var(--viz-surface))` : 'var(--surface-2)'} stroke={hot ? C_ROW : 'var(--line-strong)'} strokeWidth={hot ? 2 : 1} />
                <text x={px(56 + i * ps + ((ps - 4)) / 2)} y={yPtr + 15} textAnchor="middle" style={{ ...txt, fontSize: 11, fontWeight: 700, fill: 'var(--ink)' }}>
                  {p}
                </text>
                <text x={px(56 + i * ps + ((ps - 4)) / 2)} y={yPtr + 35} textAnchor="middle" style={{ ...txt, fontSize: 9, fill: hot ? C_ROW : 'var(--ink-3)', fontWeight: hot ? 800 : 500 }}>
                  {i}
                </text>
              </g>
            );
          })}
          <text x={4} y={yIdx + 15} style={{ ...txt, fontWeight: 700, fill: 'var(--ink-2)', fontSize: 10.5 }}>
            indices
          </text>
          {csr.indices.map((w, p) => {
            const { x, y } = posXY(p);
            const inRow = p >= lo && p < hi;
            const probed = op === 'arista' ? pr.seq.indexOf(p) : -1;
            const hit = op === 'arista' && p === pr.found;
            const col = hit ? C_HIT : probed >= 0 ? C_PROBE : C_ROW;
            const hot = (op === 'vecinos' && inRow) || probed >= 0;
            return (
              <g key={`i${p}`}>
                <rect x={x} y={y} width={bw - 2} height={22} rx={3} fill={hot ? `color-mix(in srgb, ${col} 34%, var(--viz-surface))` : inRow ? `color-mix(in srgb, ${C_ROW} 12%, var(--viz-surface))` : 'var(--surface-2)'} stroke={hot ? col : inRow ? C_ROW : 'var(--line-strong)'} strokeWidth={hot ? 2 : 1} />
                <text x={px(x + (bw - 2) / 2)} y={y + 15} textAnchor="middle" style={{ ...txt, fontSize: 11, fontWeight: 700, fill: 'var(--ink)' }}>
                  {w}
                </text>
                <text x={px(x + (bw - 2) / 2)} y={y + 35} textAnchor="middle" style={{ ...txt, fontSize: 9, fill: inRow ? C_ROW : 'var(--ink-3)', fontWeight: inRow ? 800 : 500 }}>
                  {p}
                </text>
                {probed >= 0 && (
                  <text x={px(x + (bw - 2) / 2)} y={y - 3} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 800, fill: C_PROBE }}>
                    {probed + 1}
                  </text>
                )}
              </g>
            );
          })}
          {m === 0 && (
            <text x={56} y={yIdx + 15} style={txt}>
              {en ? "(empty)" : "(vacío)"}
            </text>
          )}
        </svg>
      </div>
    </Widget>
  );
}
