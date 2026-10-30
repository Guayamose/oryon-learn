import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Callout, Legend, RichText, ControlGroup, useWidth, rng, r2 } from '@/widgets/kit';
import {
  buildAlgoTree,
  buildManualTree,
  autoComplete,
  layoutTree,
  treeStats,
  unknownPairs,
  known,
  LETTERS,
  orderLabel,
  factorial,
  ceilLog2,
  type AlgoName,
  type Query,
  type TNode,
  type Know,
} from './lib';

/*
  Interactivo 2 de m08-l02: el árbol de decisión de una ordenación.
  Pregunta: ¿cuántas comparaciones hacen falta, como mínimo, para ordenar n elementos?
  Para n = 3 o 4 se dibuja el árbol completo de inserción, inserción binaria, mergesort o selección (las comparaciones
  cuya respuesta ya se sabía salen en gris). Con «Mi algoritmo» el lector elige la comparación de cada nodo abierto y
  comprueba que, hagan lo que hagan, el árbol tiene n! hojas y altura al menos ⌈log₂ n!⌉.
*/

type AlgoKey = AlgoName | 'manual';
const ALGOS: { value: AlgoKey; label: string }[] = [
  { value: 'insertion', label: 'Inserción' },
  { value: 'binary', label: 'Inserción binaria' },
  { value: 'merge', label: 'Mergesort' },
  { value: 'selection', label: 'Selección' },
  { value: 'manual', label: 'Mi algoritmo' },
];

const COL_PATH = 'var(--accent)';
const COL_LEAF = 'var(--viz-3)';
const COL_WORST = 'var(--viz-8)';
const COL_BOUND = 'var(--viz-4)';
const COL_OPEN = 'var(--viz-2)';

const qLabel = (q: Query) => `${LETTERS[q[0]]}<${LETTERS[q[1]]}`;

function collect(t: TNode) {
  const leaves: TNode[] = [];
  const open: TNode[] = [];
  const walk = (x: TNode) => {
    if (x.kind === 'leaf') leaves.push(x);
    else if (x.kind === 'open') open.push(x);
    else {
      if (x.yes) walk(x.yes);
      if (x.no) walk(x.no);
    }
  };
  walk(t);
  return { leaves, open };
}

function knownText(K: Know): string {
  const parts: string[] = [];
  for (let i = 0; i < K.length; i++) for (let j = 0; j < K.length; j++) if (i !== j && known(K, i, j) === 1) parts.push(`${LETTERS[i]}<${LETTERS[j]}`);
  return parts.length ? parts.join(', ') : 'nada todavía';
}

export default function DecisionTreeSort() {
  const [n, setN] = useState<3 | 4>(4);
  const [algo, setAlgo] = useState<AlgoKey>('binary');
  const [choice, setChoice] = useState<Record<string, Query>>({});
  const [selOpen, setSelOpen] = useState<string | null>(null);
  const [selLeaf, setSelLeaf] = useState<string | null>(null);
  const [seed, setSeed] = useState(1);
  const [boxRef, w] = useWidth<HTMLDivElement>(640, 280);

  const root = useMemo(() => (algo === 'manual' ? buildManualTree(n, choice) : buildAlgoTree(n, algo)), [n, algo, choice]);
  const stats = useMemo(() => treeStats(root), [root]);
  const { leaves, open } = useMemo(() => collect(root), [root]);
  const L = factorial(n);
  const bound = ceilLog2(L);
  const avgBound = Math.log2(L);

  /* geometría fija por n, para que la escala no cambie al construir el árbol */
  const maxCols = (n * (n - 1)) / 2;
  const colW = n === 3 ? 78 : 52;
  const rowMax = n === 3 ? 38 : 20;
  const padL = 44;
  const labelW = n === 3 ? 44 : 40;
  const top = 38;
  const bottom = 26;
  const vbW = padL + maxCols * colW + labelW;
  const bodyH = L * rowMax;
  const vbH = top + bodyH + bottom;

  const lay = useMemo(() => layoutTree(root), [root]);
  const rowH = Math.min(n === 3 ? 56 : 36, bodyH / Math.max(1, lay.rows));
  const px = (col: number) => r2(padL + col * colW);
  const yOff = Math.max(0, (bodyH - lay.rows * rowH) / 2);
  const py = (row: number) => r2(top + yOff + (row + 0.5) * rowH);

  /* entrada seleccionada: por defecto, una de las hojas más profundas */
  const worst = leaves.length ? leaves.reduce((b, l) => (l.depth > b.depth ? l : b), leaves[0]) : null;
  const leaf = leaves.find((l) => l.id === selLeaf) ?? (algo === 'manual' ? null : worst);
  const pathIds = new Set<string>();
  if (leaf) for (let i = 0; i <= leaf.id.length; i++) pathIds.add(leaf.id.slice(0, i));
  const values = leaf && leaf.order ? Array.from({ length: n }, (_, i) => leaf.order!.indexOf(i) + 1) : null;

  const curOpen = open.find((o) => o.id === selOpen) ?? open[0] ?? null;
  const pairs = curOpen && curOpen.K ? unknownPairs(curOpen.K) : [];

  const scale = Math.min(n === 3 ? 1.5 : 1.15, w / vbW);
  const svgW = r2(vbW * scale);
  const svgH = r2(vbH * scale);

  const reset = () => {
    setN(4);
    setAlgo('binary');
    setChoice({});
    setSelOpen(null);
    setSelLeaf(null);
  };

  const pick = (id: string, q: Query) => {
    setChoice((c) => ({ ...c, [id]: q }));
    setSelOpen(null);
  };

  const finished = open.length === 0;
  let msg: { tone: 'info' | 'good' | 'warn'; text: string };
  if (algo === 'manual' && !finished) {
    const cap = 2 ** stats.height;
    msg = {
      tone: 'info',
      text:
        stats.height > 0
          ? `Con altura ${stats.height} caben como mucho $2^{${stats.height}} = ${cap}$ hojas, y hacen falta ${L}. ${cap < L ? 'Todavía falta altura.' : 'La altura actual no basta por sí sola: faltan decisiones.'}`
          : `Elige una comparación en el nodo abierto (círculo punteado). Hacen falta ${L} hojas, una por orden posible.`,
    };
  } else if (stats.height === bound) {
    msg = { tone: 'good', text: `Altura ${stats.height} = $\\lceil \\log_2 ${n}! \\rceil$: este árbol alcanza la cota, no se puede hacer mejor en el peor caso.` };
  } else {
    const extra = stats.height - bound;
    msg = {
      tone: 'warn',
      text: `Altura ${stats.height}: ${extra === 1 ? 'una comparación' : `${extra} comparaciones`} por encima de la cota $\\lceil \\log_2 ${n}! \\rceil = ${bound}$, porque ${algo === 'selection' ? 'hay comparaciones que repiten lo ya sabido' : 'alguna comparación no reparte las hojas a partes iguales'}. Ningún algoritmo baja de ${bound}.`,
    };
  }

  const boxX = r2(px(bound));

  return (
    <Widget
      layout="bottom"
      ariaLabel="Árbol de decisión de una ordenación"
      hint="Pulsa una hoja para ver el camino de esa entrada. Con «Mi algoritmo», pulsa un círculo punteado y elige qué comparar; intenta bajar de la cota."
      onReset={reset}
      controls={
        <>
          <Segmented
            label="Elementos"
            value={String(n)}
            onChange={(q) => {
              setN(Number(q) as 3 | 4);
              setChoice({});
              setSelOpen(null);
              setSelLeaf(null);
            }}
            options={[{ value: '3', label: '$n = 3$' }, { value: '4', label: '$n = 4$' }]}
          />
          <Select
            label="Algoritmo"
            value={algo}
            options={ALGOS}
            onChange={(q) => {
              setAlgo(q as AlgoKey);
              setSelLeaf(null);
              setSelOpen(null);
            }}
          />
          {algo === 'manual' ? (
            <ControlGroup title="Mi algoritmo">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                <Button variant="primary" onClick={() => setChoice((c) => autoComplete(n, c, 'optimal'))}>
                  Completar con la jugada óptima
                </Button>
                <Button onClick={() => setChoice((c) => autoComplete(n, c, 'first'))}>Completar sin pensar</Button>
                <Button
                  onClick={() => {
                    setChoice({});
                    setSelOpen(null);
                    setSelLeaf(null);
                  }}
                >
                  Vaciar
                </Button>
              </div>
            </ControlGroup>
          ) : (
            <ControlGroup title="Entrada">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                <Button onClick={() => setSelLeaf(null)}>Peor caso</Button>
                <Button
                  onClick={() => {
                    const r = rng(seed + 7);
                    setSeed(seed + 1);
                    setSelLeaf(leaves[Math.floor(r.uniform() * leaves.length)].id);
                  }}
                >
                  Entrada al azar
                </Button>
              </div>
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="Hojas" value={`${stats.leaves}${algo === 'manual' && stats.open ? ` (+${stats.open} abiertos)` : ''} de ${L} = ${n}!`} emphasis />
          <Readout label="Altura (peor caso)" value={String(stats.height)} color={COL_WORST} />
          <Readout label="Cota $\lceil \log_2 n! \rceil$" value={String(bound)} color={COL_BOUND} />
          {stats.leaves > 0 && finished && <Readout label="Media" value={`${stats.avg.toFixed(3)} (cota ${avgBound.toFixed(3)})`} />}
          {finished && stats.forced > 0 && <Readout label="Comparaciones repetidas" value={String(stats.forced)} />}
          {values && leaf && (
            <>
              <Readout label="Entrada marcada" value={Array.from({ length: n }, (_, i) => `${LETTERS[i]}=${values[i]}`).join(' ')} color={COL_PATH} />
              <Readout label="Sus comparaciones" value={String(leaf.depth)} />
            </>
          )}
        </>
      }
    >
      <div ref={boxRef} style={{ minWidth: 0 }}>
        <div style={{ margin: '0 auto', width: svgW, maxWidth: '100%' }}>
          <svg viewBox={`0 0 ${vbW} ${vbH}`} width={svgW} height={svgH} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={`Árbol de decisión para ordenar ${n} elementos`}>
            {/* cabecera: profundidad y capacidad */}
            <text x={2} y={12} fontSize={9} fill="var(--ink-3)" textAnchor="start">
              prof.
            </text>
            <text x={2} y={27} fontSize={9} fill="var(--ink-3)" textAnchor="start">
              hojas ≤
            </text>
            {Array.from({ length: maxCols + 1 }, (_, d) => (
              <g key={d}>
                <text x={px(d)} y={12} fontSize={9.5} textAnchor="middle" fill="var(--ink-2)" fontFamily="var(--font-mono)" fontWeight={600}>
                  {d}
                </text>
                <text x={px(d)} y={27} fontSize={9.5} textAnchor="middle" fill={2 ** d < L ? 'var(--ink-3)' : 'var(--ink-2)'} fontFamily="var(--font-mono)">
                  {2 ** d}
                </text>
                {d > 0 && <line x1={px(d)} x2={px(d)} y1={top - 6} y2={top + bodyH} stroke="var(--viz-grid)" strokeWidth={0.7} strokeDasharray="1 4" />}
              </g>
            ))}
            {/* cota */}
            <line x1={boxX} x2={boxX} y1={top - 8} y2={top + bodyH + 8} stroke={COL_BOUND} strokeWidth={1.6} strokeDasharray="5 3" />
            <text x={boxX + 4} y={top + bodyH + 20} fontSize={10} fill="var(--ink-2)" fontWeight={600}>
              cota: {bound}
            </text>

            {/* aristas */}
            {lay.nodes.map((p) => {
              if (!p.parent) return null;
              const a = p.parent;
              const x1 = px(a.col);
              const y1 = py(a.row);
              const x2 = px(p.col);
              const y2 = py(p.row);
              const mx = r2((x1 + x2) / 2);
              const onPath = pathIds.has(p.node.id) && pathIds.has(a.node.id);
              return (
                <path
                  key={`e${p.node.id}`}
                  d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`}
                  fill="none"
                  stroke={onPath ? COL_PATH : a.node.forced ? 'var(--ink-3)' : 'var(--line-strong)'}
                  strokeWidth={onPath ? 2.6 : 1.2}
                  strokeDasharray={a.node.forced ? '3 3' : undefined}
                  opacity={onPath ? 1 : 0.9}
                />
              );
            })}

            {/* nodos */}
            {lay.nodes.map((p) => {
              const nd = p.node;
              const x = px(p.col);
              const y = py(p.row);
              const onPath = pathIds.has(nd.id);
              if (nd.kind === 'cmp' && nd.q) {
                const wBox = 33;
                return (
                  <g key={nd.id || 'root'}>
                    <rect x={x - wBox / 2} y={y - 8} width={wBox} height={16} rx={5} fill={nd.forced ? 'var(--surface-3)' : 'var(--surface)'} stroke={onPath ? COL_PATH : nd.forced ? 'var(--ink-3)' : 'var(--line-strong)'} strokeWidth={onPath ? 2 : 1.2} strokeDasharray={nd.forced ? '3 2' : undefined} />
                    <text x={x} y={y + 3.6} textAnchor="middle" fontSize={10} fontFamily="var(--font-mono)" fill={nd.forced ? 'var(--ink-3)' : 'var(--ink)'} fontWeight={600}>
                      {qLabel(nd.q)}
                    </text>
                  </g>
                );
              }
              if (nd.kind === 'open') {
                const sel = curOpen?.id === nd.id;
                return (
                  <g key={nd.id || 'root'} role="button" tabIndex={0} aria-label="Nodo abierto: elegir comparación" style={{ cursor: 'pointer', outline: 'none' }} onClick={() => setSelOpen(nd.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelOpen(nd.id)}>
                    <circle cx={x} cy={y} r={11} fill={sel ? `color-mix(in srgb, ${COL_OPEN} 30%, var(--surface))` : 'var(--surface)'} stroke={sel ? COL_OPEN : 'var(--ink-3)'} strokeWidth={sel ? 2.4 : 1.4} strokeDasharray="3 2.5" />
                    <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink-2)">
                      ?
                    </text>
                  </g>
                );
              }
              const isWorst = nd.depth === stats.height;
              const lw = n === 3 ? 28 : 30;
              const tint = isWorst ? COL_WORST : COL_LEAF;
              return (
                <g key={nd.id} role="button" tabIndex={0} aria-label={`Hoja ${orderLabel(nd.order ?? [])}`} style={{ cursor: 'pointer', outline: 'none' }} onClick={() => setSelLeaf(nd.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelLeaf(nd.id)}>
                  <rect x={x + 3} y={y - 8} width={lw} height={16} rx={4} fill={`color-mix(in srgb, ${tint} ${isWorst ? 20 : 16}%, var(--surface))`} stroke={onPath ? COL_PATH : `color-mix(in srgb, ${tint} 55%, transparent)`} strokeWidth={onPath ? 2.2 : 1.1} />
                  <text x={x + 3 + lw / 2} y={y + 3.6} textAnchor="middle" fontSize={9.5} fontFamily="var(--font-mono)" fill="var(--ink)" fontWeight={onPath ? 700 : 500}>
                    {orderLabel(nd.order ?? [])}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {algo === 'manual' && curOpen && curOpen.K && (
          <div style={{ margin: '0.5rem 0', padding: '0.5rem 0.7rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--surface-2)' }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 6 }}>
              <RichText text={`Nodo abierto seleccionado. Ya sabes: ${knownText(curOpen.K)}. ¿Qué comparas?`} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {pairs.map((q) => (
                <Button key={qLabel(q)} onClick={() => pick(curOpen.id, q)}>
                  {`¿${qLabel(q)}?`}
                </Button>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: '0.4rem' }}>
          <Callout tone={msg.tone}>
            <RichText text={msg.text} />
          </Callout>
        </div>
        <Legend
          items={[
            { label: 'hoja: orden de menor a mayor', color: COL_LEAF, kind: 'dot' },
            { label: 'hojas más profundas', color: COL_WORST, kind: 'dot' },
            { label: 'cota $\\lceil \\log_2 n! \\rceil$', color: COL_BOUND, kind: 'dash' },
            { label: 'camino de la entrada', color: COL_PATH, kind: 'line' },
          ]}
        />
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: 2 }}>
          <RichText text="Cada nodo pregunta «¿x < y?»: la rama de arriba es el sí y la de abajo el no. Los nodos grises con trazo discontinuo repiten una comparación cuya respuesta ya se sabía." />
        </div>
      </div>
    </Widget>
  );
}
