import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Segmented, Select, Slider, Button, Readout, Legend, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { ROD_PRICES, buildTree, dagCounts, fmtInt, makeSpec, prng, px, type DagSpec, type ProblemKind } from './lib';

/*
  Interactivo 1 de m08-l15: el DAG detrás de la recursión.
  Para Fibonacci, el corte de varillas y la subsecuencia creciente más larga se compara el árbol de recursión (que explota),
  el árbol con memoización (que solo calcula cada subproblema la primera vez) y el DAG de subproblemas (un nodo por
  subproblema distinto). Los tamaños se calculan de forma exacta con la recurrencia, sin construir el árbol.
*/

type View = 'tree' | 'memo' | 'dag';
type Pattern = 'up' | 'random';

const RANGE: Record<ProblemKind, { min: number; max: number; start: number }> = {
  fib: { min: 2, max: 40, start: 6 },
  rod: { min: 1, max: 14, start: 4 },
  lis: { min: 2, max: 16, start: 6 },
};

const PROBLEM_LABEL: Record<ProblemKind, string> = {
  fib: 'Fibonacci',
  rod: 'Corte de varillas',
  lis: 'Subsecuencia creciente',
};

function seqFor(pattern: Pattern, n: number, seed: number): number[] {
  if (pattern === 'up') return Array.from({ length: n }, (_, i) => i + 1);
  const r = prng(seed * 7919 + 13);
  const out = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Valor del subproblema k (el que muestra el DAG debajo de cada nodo). */
function nodeValues(kind: ProblemKind, spec: DagSpec): number[] {
  const v = new Array<number>(spec.root + 1).fill(0);
  for (let k = 0; k <= spec.root; k++) {
    if (kind === 'fib') v[k] = k < 2 ? k : v[k - 1] + v[k - 2];
    else if (kind === 'rod') v[k] = k === 0 ? 0 : Math.max(...spec.children(k).map((c) => ROD_PRICES[k - c] + v[c]));
    else v[k] = k === 0 ? 0 : 1 + Math.max(...spec.children(k).map((c) => v[c]));
  }
  return v;
}

export default function SubproblemDagView() {
  const [kind, setKind] = useState<ProblemKind>('fib');
  const [n, setN] = useState(RANGE.fib.start);
  const [view, setView] = useState<View>('tree');
  const [pattern, setPattern] = useState<Pattern>('random');
  const [seed, setSeed] = useState(4);
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, w] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const seq = useMemo(() => (kind === 'lis' ? seqFor(pattern, RANGE.lis.max, seed).slice(0, n) : []), [kind, pattern, seed, n]);
  const spec = useMemo(() => makeSpec(kind, n, seq), [kind, n, seq]);
  const counts = useMemo(() => dagCounts(spec), [spec]);
  const values = useMemo(() => nodeValues(kind, spec), [kind, spec]);
  const budget = Math.max(31, Math.min(110, Math.floor(w / 9)));
  const tree = useMemo(() => (view === 'dag' ? null : buildTree(spec, view === 'memo' ? 'memo' : 'full', budget)), [spec, view, budget]);

  // curvas de crecimiento (sobre el prefijo de la misma secuencia)
  const growth = useMemo(() => {
    const full = kind === 'lis' ? seqFor(pattern, RANGE.lis.max, seed) : [];
    const pts: { n: number; tree: number; dagWork: number }[] = [];
    for (let m = RANGE[kind].min; m <= RANGE[kind].max; m++) {
      const c = dagCounts(makeSpec(kind, m, full.slice(0, m)));
      pts.push({ n: m, tree: c.treeNodes, dagWork: c.dagNodes + c.dagEdges });
    }
    return pts;
  }, [kind, pattern, seed]);

  const changeKind = (k: ProblemKind) => {
    setKind(k);
    setN(RANGE[k].start);
    setHover(null);
  };
  const reset = () => {
    setKind('fib');
    setN(RANGE.fib.start);
    setView('tree');
    setPattern('random');
    setSeed(4);
    setHover(null);
  };

  const answer = kind === 'lis' ? values[spec.root] - 1 : values[spec.root];
  const answerLabel = kind === 'fib' ? `F(${n})` : kind === 'rod' ? `r(${n})` : 'LIS';
  const ratio = counts.treeNodes / counts.dagNodes;
  const ratioText = ratio >= 100 ? fmtInt(ratio) : ratio.toFixed(1);

  // ---------- geometría del escenario ----------
  const H = narrow ? 250 : 292;
  const padX = 18;
  const padTop = 20;
  const keyLabel = (k: number) => (kind === 'lis' ? (k === 0 ? '−∞' : k === spec.root ? '+∞' : String(k)) : String(k));

  let stage: ReactNode;
  if (view === 'dag') {
    const nodes = spec.root + 1;
    const sp = (w - 2 * padX) / Math.max(1, nodes - 1);
    const r = Math.max(3, Math.min(12, sp * 0.36));
    const lisRow = kind === 'lis' && sp >= 26;
    const baseY = H - (lisRow ? 78 : sp > 22 ? 62 : 46);
    const X = (k: number) => px(padX + k * sp);
    const stride = Math.max(1, Math.ceil(26 / sp));
    const arcs: { a: number; b: number }[] = [];
    for (let k = 0; k <= spec.root; k++) for (const c of spec.children(k)) arcs.push({ a: k, b: c });
    const maxSpan = Math.max(1, ...arcs.map((e) => e.a - e.b));
    const arcH = (span: number) => Math.min(baseY - padTop - 6, 14 + (span / maxSpan) * (baseY - padTop - 26));
    stage = (
      <svg width={w} height={H} role="img" aria-label="Grafo acíclico de subproblemas: un nodo por subproblema distinto y una arista por dependencia" style={{ display: 'block', maxWidth: '100%' }}>
        {arcs.map((e, t) => {
          const x1 = X(e.a);
          const x2 = X(e.b);
          const h = arcH(e.a - e.b);
          const on = hover !== null && (e.a === hover || e.b === hover);
          const dim = hover !== null && !on;
          return (
            <path
              key={t}
              d={`M ${x1} ${baseY - r} Q ${px((x1 + x2) / 2)} ${px(baseY - r - 2 * h)} ${x2} ${baseY - r}`}
              fill="none"
              stroke={on ? VIZ(2) : 'var(--ink-3)'}
              strokeWidth={on ? 2 : 1.1}
              opacity={dim ? 0.12 : on ? 1 : sp < 14 ? 0.5 : 0.62}
            />
          );
        })}
        {Array.from({ length: nodes }, (_, k) => (
          <g key={k} style={{ cursor: 'pointer' }} onPointerEnter={() => setHover(k)} onPointerLeave={() => setHover(null)} onClick={() => setHover(hover === k ? null : k)}>
            <circle cx={X(k)} cy={baseY} r={r} fill={k === spec.root ? `color-mix(in srgb, ${VIZ(1)} 55%, var(--viz-surface))` : `color-mix(in srgb, ${VIZ(1)} 22%, var(--viz-surface))`} stroke={hover === k ? VIZ(2) : VIZ(1)} strokeWidth={k === spec.root || hover === k ? 2.4 : 1.4} />
            {sp >= 20 && (
              <text x={X(k)} y={baseY} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${Math.min(11, r * 1.05)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                {keyLabel(k)}
              </text>
            )}
            {(k % stride === 0 || k === spec.root) && (
              <>
                {sp < 20 && (
                  <text x={X(k)} y={baseY + r + 13} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {keyLabel(k)}
                  </text>
                )}
                {lisRow && k > 0 && k < spec.root && (
                  <text x={X(k)} y={baseY + r + 15} textAnchor="middle" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                    {`a=${seq[k - 1]}`}
                  </text>
                )}
                <text x={X(k)} y={baseY + r + (lisRow ? 30 : sp < 20 ? 28 : 15)} textAnchor="middle" style={{ font: '600 10.5px var(--font-sans)', fill: hover === k ? VIZ(2) : 'var(--ink-2)' }}>
                  {kind === 'lis' && (k === 0 || k === spec.root) ? '' : fmtInt(values[k])}
                </text>
              </>
            )}
          </g>
        ))}
        <text x={padX} y={14} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
          {kind === 'lis' ? 'Un nodo por posición (con los centinelas −∞ y +∞) y una arista por par j < i con a_j < a_i' : kind === 'rod' ? 'Un nodo por longitud de varilla; la arista k → c corta un trozo de longitud k − c' : 'Un nodo por índice; cada F(k) depende de F(k−1) y F(k−2)'}
        </text>
        <text x={padX} y={H - 6} style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
          {kind === 'lis' ? 'Bajo cada nodo, su valor a (si cabe) y la longitud L del mejor camino hasta él' : kind === 'rod' ? 'Bajo cada nodo, el mejor ingreso r(k)' : 'Bajo cada nodo, su valor'}
        </text>
      </svg>
    );
  } else if (tree) {
    const L = Math.max(1, tree.leaves);
    const sp = (w - 2 * padX) / L;
    const r = Math.max(3, Math.min(11, sp * 0.4));
    const gap = Math.min(52, (H - padTop - 34) / Math.max(1, tree.depth));
    const X = (x: number) => px(padX + (x + 0.5) * sp);
    const Y = (y: number) => px(padTop + 8 + y * gap);
    stage = (
      <svg width={w} height={H} role="img" aria-label="Árbol de llamadas recursivas con los subproblemas repetidos en rojo" style={{ display: 'block', maxWidth: '100%' }}>
        {tree.nodes.map((nd) =>
          nd.parent >= 0 ? (
            <line
              key={`e${nd.id}`}
              x1={X(tree.nodes[nd.parent].x)}
              y1={Y(tree.nodes[nd.parent].y)}
              x2={X(nd.x)}
              y2={Y(nd.y)}
              stroke="var(--ink-3)"
              strokeWidth={1}
              strokeDasharray={nd.repeated && view === 'memo' ? '3 3' : undefined}
              opacity={hover !== null && tree.nodes[nd.id].key !== hover ? 0.25 : 0.7}
            />
          ) : null,
        )}
        {tree.nodes.map((nd) => {
          const rep = nd.repeated;
          const col = rep ? VIZ(8) : VIZ(1);
          const dim = hover !== null && nd.key !== hover;
          const hit = hover !== null && nd.key === hover;
          return (
            <g key={nd.id} opacity={dim ? 0.35 : 1} style={{ cursor: 'pointer' }} onPointerEnter={() => setHover(nd.key)} onPointerLeave={() => setHover(null)} onClick={() => setHover(hover === nd.key ? null : nd.key)}>
              <circle cx={X(nd.x)} cy={Y(nd.y)} r={r} fill={rep && view === 'memo' ? 'var(--viz-surface)' : `color-mix(in srgb, ${col} ${rep ? 38 : 28}%, var(--viz-surface))`} stroke={hit ? 'var(--ink)' : col} strokeWidth={hit || nd.id === 0 ? 2.6 : 1.4} />
              {r >= 7 && (
                <text x={X(nd.x)} y={Y(nd.y)} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${Math.min(11, r * 1.15)}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {keyLabel(nd.key)}
                </text>
              )}
              {nd.truncated && (
                <text x={X(nd.x)} y={Y(nd.y) + r + 11} textAnchor="middle" style={{ font: '700 11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  ⋯
                </text>
              )}
            </g>
          );
        })}
        <text x={padX} y={13} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
          {view === 'memo' ? 'Recursión con memoización: un subproblema repetido se resuelve consultando la tabla' : 'Árbol de recursión: una llamada por nodo'}
        </text>
        {!tree.complete && (
          <text x={w - padX} y={H - 6} textAnchor="end" style={{ font: '500 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {`Solo se dibujan los primeros ${tree.depth + 1} niveles; el resto sigue con ⋯`}
          </text>
        )}
      </svg>
    );
  }

  // ---------- gráfica de crecimiento (escala logarítmica) ----------
  const GH = 118;
  const gx0 = 40;
  const gw = w - gx0 - 14;
  const maxLog = Math.max(1, Math.ceil(Math.log10(Math.max(...growth.map((p) => p.tree)))));
  const gX = (m: number) => px(gx0 + ((m - RANGE[kind].min) / (RANGE[kind].max - RANGE[kind].min)) * gw);
  const gY = (v: number) => px(10 + (1 - Math.log10(Math.max(1, v)) / maxLog) * (GH - 32));
  const line = (key: 'tree' | 'dagWork') => growth.map((p) => `${gX(p.n)},${gY(p[key])}`).join(' ');
  const decades = Array.from({ length: maxLog + 1 }, (_, d) => d).filter((d) => maxLog <= 6 || d % 2 === 0);

  const nDistinct = counts.dagNodes;
  const explain =
    view === 'tree'
      ? `El árbol de recursión de ${answerLabel === 'LIS' ? 'la LIS' : answerLabel} tiene **${fmtInt(counts.treeNodes)}** llamadas, pero solo hay **${nDistinct}** subproblemas distintos: el resto son repeticiones (en rojo). Pasa el cursor por un nodo para ver dónde más aparece.`
      : view === 'memo'
        ? `Con memoización cada subproblema se calcula una vez; cada arista del DAG produce una consulta a la tabla. Total: **${fmtInt(counts.memoNodes)}** llamadas (aristas + 1) en lugar de ${fmtInt(counts.treeNodes)}.`
        : `El DAG tiene **${nDistinct}** nodos y **${fmtInt(counts.dagEdges)}** aristas. El tiempo de la programación dinámica es el trabajo por nodo sumado: aquí, proporcional a las aristas. Pasa el cursor por un nodo para resaltar sus dependencias.`;

  return (
    <Widget
      onReset={reset}
      hint="Cambia de problema y sube n: el árbol explota y el DAG apenas crece. Alterna entre las tres vistas y pasa el cursor por un subproblema para ver todas sus apariciones."
      controls={
        <>
          <Select<ProblemKind>
            label="Problema"
            value={kind}
            onChange={changeKind}
            options={(Object.keys(PROBLEM_LABEL) as ProblemKind[]).map((k) => ({ value: k, label: PROBLEM_LABEL[k] }))}
          />
          <Slider label={kind === 'lis' ? 'Longitud $n$ de la secuencia' : 'Tamaño $n$'} value={n} min={RANGE[kind].min} max={RANGE[kind].max} step={1} onChange={(v) => { setN(v); setHover(null); }} format={(v) => String(v)} />
          <Segmented<View>
            label="Vista"
            value={view}
            onChange={(v) => { setView(v); setHover(null); }}
            options={[
              { value: 'tree', label: 'Árbol' },
              { value: 'memo', label: 'Con memo' },
              { value: 'dag', label: 'DAG' },
            ]}
          />
          {kind === 'lis' && (
            <>
              <Segmented<Pattern>
                label="Secuencia"
                value={pattern}
                onChange={setPattern}
                options={[
                  { value: 'up', label: 'Creciente' },
                  { value: 'random', label: 'Aleatoria' },
                ]}
              />
              <Button onClick={() => { setPattern('random'); setSeed((s) => s + 1); }}>Otra secuencia</Button>
            </>
          )}
        </>
      }
      readouts={
        <>
          <Readout label="Nodos del árbol de recursión" value={fmtInt(counts.treeNodes)} color={VIZ(8)} emphasis />
          <Readout label="Llamadas con memoización" value={fmtInt(counts.memoNodes)} color={VIZ(2)} />
          <Readout label="Nodos del DAG" value={fmtInt(counts.dagNodes)} color={VIZ(1)} />
          <Readout label="Aristas del DAG" value={fmtInt(counts.dagEdges)} color={VIZ(1)} />
          <Readout label="Árbol / DAG (nodos)" value={`×${ratioText}`} />
          <Readout label={answerLabel === 'LIS' ? 'Longitud de la LIS' : `Respuesta ${answerLabel}`} value={fmtInt(answer)} color={VIZ(3)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        {kind === 'lis' && (
          <div style={{ font: '0.84rem/1.4 var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
            <RichText text={`$a = (${seq.join(', ')})$`} />
          </div>
        )}
        {stage}
        <Legend
          items={
            view === 'dag'
              ? [
                  { label: 'subproblema (nodo)', color: VIZ(1), kind: 'dot' },
                  { label: 'dependencia (arista)', color: 'var(--ink-3)', kind: 'line' },
                  { label: 'dependencias del nodo señalado', color: VIZ(2), kind: 'line' },
                ]
              : [
                  { label: 'primera vez que se resuelve', color: VIZ(1), kind: 'dot' },
                  { label: view === 'memo' ? 'consulta a la tabla (ya estaba)' : 'repetición de un subproblema', color: VIZ(8), kind: 'dot' },
                ]
          }
        />
        <div style={{ marginTop: '0.4rem', minHeight: '3.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
        <svg width={w} height={GH} role="img" aria-label="Crecimiento del árbol de recursión y del trabajo del DAG con n, en escala logarítmica" style={{ display: 'block', maxWidth: '100%', marginTop: '0.2rem' }}>
          <text x={gx0} y={9} style={{ font: '600 0.74rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            Crecimiento con n (escala logarítmica)
          </text>
          {decades.map((d) => (
            <g key={d}>
              <line x1={gx0} x2={gx0 + gw} y1={gY(10 ** d)} y2={gY(10 ** d)} stroke="var(--viz-grid)" />
              <text x={gx0 - 6} y={gY(10 ** d)} textAnchor="end" dominantBaseline="central" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {d === 0 ? '1' : `10^${d}`}
              </text>
            </g>
          ))}
          <polyline points={line('tree')} fill="none" stroke={VIZ(8)} strokeWidth={2} strokeLinejoin="round" />
          <polyline points={line('dagWork')} fill="none" stroke={VIZ(1)} strokeWidth={2} strokeLinejoin="round" />
          <line x1={gX(n)} x2={gX(n)} y1={12} y2={GH - 22} stroke="var(--ink-3)" strokeDasharray="3 3" />
          <circle cx={gX(n)} cy={gY(counts.treeNodes)} r={4.5} fill={VIZ(8)} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <circle cx={gX(n)} cy={gY(counts.dagNodes + counts.dagEdges)} r={4.5} fill={VIZ(1)} stroke="var(--viz-surface)" strokeWidth={1.5} />
          <text x={gx0} y={GH - 6} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {RANGE[kind].min}
          </text>
          <text x={gx0 + gw} y={GH - 6} textAnchor="end" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {`n = ${RANGE[kind].max}`}
          </text>
          <text x={gX(n)} y={GH - 6} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {n}
          </text>
          <text x={gx0 + gw} y={9} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: VIZ(8) }}>
            árbol
          </text>
          <text x={gx0 + gw} y={gY(growth[growth.length - 1].dagWork) + 15} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: VIZ(1) }}>
            DAG (nodos + aristas)
          </text>
        </svg>
      </div>
    </Widget>
  );
}
