import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo } from 'react';
import { Widget, Player, useStepper, Readout, Callout, RichText, useWidth, useNarrow, r2, VIZ, fmtCount } from '@/widgets/kit';
import { buildLogistic, occurrences, type ExprGraph } from './lib';
import { sup } from './LogLog';

/*
  Interactivo 2 de m09-l13: crecimiento de expresiones.
  Pregunta: ¿por qué la derivada simbólica de f(f(f(x))) explota y la diferenciación automática no?
  Se construye l_1 = x, l_{k+1} = 4 l_k (1 − l_k) y su derivada con las reglas de siempre (producto, resta, 0 y 1
  simplificados), sobre un grafo con hash-consing (lib.ts). Arriba, el árbol desplegado de l_n' como diagrama de
  témpanos: cada aparición es un rectángulo, de ancho proporcional a sus hojas y color según la iteración k en la
  que nace la subexpresión. Abajo, el mismo cálculo con las subexpresiones compartidas: un grafo que crece en una
  cantidad fija de nodos por iteración. A la derecha, los recuentos exactos hasta n = 12 en escala logarítmica.
*/

const NMAX_DRAW = 8;
const NMAX_COUNT = 12;
const START_STEP = 3;
const OPSYM: Record<string, string> = { add: '+', sub: '−', mul: '×', neg: '−', x: 'x' };
const levelColor = (k: number) => VIZ(((k - 1) % 8) + 1);

export default function ExpressionSwell({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const st = useStepper(NMAX_DRAW, { interval: 1300 });
  // estado inicial instructivo: n = 4, donde el árbol ya repite bloques y el grafo no
  const { setStep } = st;
  useEffect(() => setStep(START_STEP), [setStep]);
  const n = st.step + 1;
  const g = useMemo(() => buildLogistic(NMAX_COUNT), []);
  const counts = useMemo(
    () =>
      Array.from({ length: NMAX_COUNT }, (_, i) => ({
        n: i + 1,
        treeL: g.treeSize(g.L[i]),
        treeD: g.treeSize(g.D[i]),
        dag: g.reachable([g.L[i], g.D[i]]).length,
      })),
    [g],
  );
  const c = counts[n - 1];
  const xCopies = occurrences(g, g.D[n - 1]).get(g.L[0]) ?? 0;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        st.reset();
        st.setStep(START_STEP);
      }}
      hint={tr("Pulsa reproducir o avanza paso a paso. El color de cada trozo indica en qué iteración nace esa subexpresión: en el árbol se repite, en el grafo aparece una sola vez.", "Press play or advance step by step. The color of each piece shows when that subexpression was created: the tree repeats it, while the graph contains it once.")}
      controls={<Player stepper={st} label={(s) => `n = ${s + 1}`} />}
      readouts={
        <>
          <Readout label={tr("Iteración $n$", "Iteration $n$")} value={String(n)} />
          <Readout label={tr("Nodos del árbol de $l_n$", "Nodes in the $l_n$ tree")} value={fmtCount(c.treeL)} />
          <Readout label={tr("Nodos del árbol de $l_n'$", "Nodes in the $l_n'$ tree")} value={fmtCount(c.treeD)} emphasis />
          <Readout label={tr("Nodos distintos de $l_n$ y $l_n'$ juntos (grafo)", "Distinct nodes of $l_n$ and $l_n'$ together (graph)")} value={String(c.dag)} emphasis />
          <Readout label={tr("Apariciones de $x$ en el árbol de $l_n'$", "Occurrences of $x$ in the $l_n'$ tree")} value={fmtCount(xCopies)} />
          <Callout tone={n >= 4 ? 'warn' : 'info'}>
            <RichText
              text={
                locale === 'en' ? (n === 1 ? "$l_1 = x$ and $l_1' = 1$. Advance: each iteration uses $l_k$ twice." : `The $l_${n}'$ tree has ${fmtCount(c.treeD)} nodes; the graph has ${c.dag}. This iteration multiplied the tree by ${(c.treeD / counts[n - 2].treeD).toFixed(2)} and added ${c.dag - counts[n - 2].dag} graph nodes.`) : n === 1
                  ? '$l_1 = x$ y $l_1\' = 1$. Avanza: cada iteración usa $l_k$ dos veces.'
                  : `El árbol de $l_${n}'$ tiene ${fmtCount(c.treeD)} nodos; el grafo, ${c.dag}. Esta iteración ha multiplicado el árbol por ${(c.treeD / counts[n - 2].treeD).toFixed(2)} y ha sumado ${c.dag - counts[n - 2].dag} nodos al grafo.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: '0.75rem', minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <Caption text={`${tr('Árbol desplegado de', 'Expanded tree of')} $l_${n}'$: ${tr('cada aparición es un rectángulo', 'each occurrence is a rectangle')}`} />
          <Icicle locale={locale} g={g} root={g.D[n - 1]} height={narrow ? 150 : 180} />
          <Caption text={`${tr('Grafo con subexpresiones compartidas de', 'Graph with shared subexpressions of')} $l_${n}$ ${tr('y', 'and')} $l_${n}'$ (${tr('columnas: iteración', 'columns: iteration')} $k$)`} />
          <Dag locale={locale} g={g} n={n} height={narrow ? 180 : 200} />
        </div>
        <div style={{ minWidth: 0 }}>
          <Caption text={tr("Tamaño frente a $n$ (escala logarítmica)", "Size versus $n$ (log scale)")} />
          <CountChart locale={locale} counts={counts} n={n} height={narrow ? 200 : 380} />
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.2rem 0.7rem', font: '0.74rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>
        <span>{tr("Color de la iteración en que nace la subexpresión:", "Color of the iteration when the subexpression is created:")}</span>
        {Array.from({ length: n }, (_, i) => (
          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <span style={{ width: 10, height: 10, background: levelColor(i + 1), borderRadius: 2 }} />k = {i + 1}
          </span>
        ))}
      </div>
    </Widget>
  );
}

function Caption({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0.15rem 0.1rem' }}>
      <RichText text={text} />
    </div>
  );
}

/** diagrama de témpanos del árbol desplegado: ancho proporcional al número de hojas */
function Icicle({ g, root, height, locale }: { g: ExprGraph; root: number; height: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(520, 240);
  const rects = useMemo(() => {
    const leaves = new Map<number, number>();
    const depth = new Map<number, number>();
    const lv = (id: number): number => {
      const hit = leaves.get(id);
      if (hit !== undefined) return hit;
      const k = g.nodes[id].kids;
      const v = k.length ? k.reduce((a, c) => a + lv(c), 0) : 1;
      leaves.set(id, v);
      return v;
    };
    const dp = (id: number): number => {
      const hit = depth.get(id);
      if (hit !== undefined) return hit;
      const k = g.nodes[id].kids;
      const v = 1 + (k.length ? Math.max(...k.map(dp)) : 0);
      depth.set(id, v);
      return v;
    };
    const D = dp(root);
    const rowH = height / D;
    const out: { x: number; y: number; w: number; h: number; k: number }[] = [];
    const walk = (id: number, x0: number, x1: number, d: number) => {
      const w = x1 - x0;
      out.push({ x: x0, y: d * rowH, w, h: rowH, k: g.nodes[id].level });
      if (w < 1.2) return; // por debajo de un píxel el subárbol se ve como una columna del color de su raíz
      const kids = g.nodes[id].kids;
      const tot = lv(id);
      let a = x0;
      for (const c of kids) {
        const b = a + (w * lv(c)) / tot;
        walk(c, a, b, d + 1);
        a = b;
      }
    };
    walk(root, 0, width, 0);
    return { out, rowH };
  }, [g, root, width, height]);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} role="img" aria-label={tr("Árbol desplegado de la derivada como diagrama de témpanos", "Expanded derivative tree as an icicle diagram")} style={{ display: 'block' }}>
        {rects.out.map((r, i) => (
          <rect
            key={i}
            x={r2(r.x)}
            y={r2(r.y)}
            width={r2(Math.max(r.w, 0.5))}
            height={r2(r.h)}
            fill={levelColor(r.k)}
            fillOpacity={0.85}
            stroke={r.w > 3 && rects.rowH > 4 ? 'var(--viz-surface)' : 'none'}
            strokeWidth={0.75}
          />
        ))}
      </svg>
    </div>
  );
}

/** grafo con subexpresiones compartidas: una columna por iteración */
function Dag({ g, n, height, locale }: { g: ExprGraph; n: number; height: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(520, 240);
  const ids = g.reachable([g.L[n - 1], g.D[n - 1]]);
  const byLevel = new Map<number, number[]>();
  for (const id of ids) {
    const k = g.nodes[id].level;
    if (!byLevel.has(k)) byLevel.set(k, []);
    byLevel.get(k)!.push(id);
  }
  const maxCol = Math.max(...[...byLevel.values()].map((v) => v.length));
  const colW = width / n;
  const rowH = (height - 16) / Math.max(maxCol, 1);
  const pos = new Map<number, [number, number]>();
  for (const [k, list] of byLevel) list.forEach((id, j) => pos.set(id, [r2(colW * (k - 0.5)), r2(8 + rowH * (j + 0.5))]));
  const r = Math.max(3, Math.min(8, colW / 6, rowH / 2.4));
  const roots = new Set([...g.L.slice(0, n), ...g.D.slice(0, n)]);
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={height} role="img" aria-label={tr("Grafo de cómputo con subexpresiones compartidas", "Computation graph with shared subexpressions")} style={{ display: 'block' }}>
        {ids.flatMap((id) =>
          g.nodes[id].kids.map((c, j) => {
            const a = pos.get(id)!;
            const b = pos.get(c)!;
            return <line key={`${id}-${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink-3)" strokeWidth={0.8} strokeOpacity={0.55} />;
          }),
        )}
        {ids.map((id) => {
          const [x, y] = pos.get(id)!;
          const nd = g.nodes[id];
          const lab = nd.op === 'c' ? String(nd.val).replace('-', '−') : OPSYM[nd.op];
          return (
            <g key={id}>
              <circle cx={x} cy={y} r={r2(r)} fill={levelColor(nd.level)} stroke={roots.has(id) ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={roots.has(id) ? 1.75 : 1} />
              {r >= 6 && (
                <text x={x} y={r2(y + 3.5)} textAnchor="middle" style={{ font: '600 9px var(--font-sans)', fill: 'var(--viz-surface)' }}>
                  {lab}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CountChart({ counts, n, height, locale }: { counts: { n: number; treeL: number; treeD: number; dag: number }[]; n: number; height: number; locale: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [ref, width] = useWidth<HTMLDivElement>(320, 220);
  const m = { top: 8, right: 10, bottom: 30, left: 40 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const N = counts.length;
  const px = (v: number) => r2(m.left + ((v - 1) / (N - 1)) * iw);
  const py = (v: number) => r2(m.top + (1 - Math.log10(v) / 6) * ih);
  const series = [
    { key: 'treeD' as const, color: 'var(--viz-2)', label: tr("árbol de l′ₙ", "tree of l′ₙ") },
    { key: 'treeL' as const, color: 'var(--viz-1)', label: tr("árbol de lₙ", "tree of lₙ") },
    { key: 'dag' as const, color: 'var(--viz-3)', label: tr("grafo de lₙ y l′ₙ", "graph of lₙ and l′ₙ") },
  ];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.15rem 0.7rem', font: '0.76rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
        {series.map((s) => (
          <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ width: 14, height: 3, background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg width={width} height={height} role="img" aria-label={tr("Número de nodos frente a la iteración n", "Number of nodes versus iteration n")} style={{ display: 'block' }}>
        {[0, 1, 2, 3, 4, 5, 6].map((k) => (
          <g key={k}>
            <line x1={m.left} x2={m.left + iw} y1={py(10 ** k)} y2={py(10 ** k)} stroke="var(--viz-grid)" />
            <text x={m.left - 5} y={py(10 ** k) + 4} textAnchor="end" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {k === 0 ? '1' : `10${sup(k)}`}
            </text>
          </g>
        ))}
        {counts.filter((c) => c.n % 2 === 0 || c.n === 1).map((c) => (
          <text key={c.n} x={px(c.n)} y={m.top + ih + 14} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {c.n}
          </text>
        ))}
        <text x={m.left + iw / 2} y={height - 3} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-2)' }}>
          {tr("iteración n", "iteration n")}
        </text>
        <line x1={px(n)} x2={px(n)} y1={m.top} y2={m.top + ih} stroke="var(--ink-2)" strokeWidth={1} />
        {series.map((s) => (
          <g key={s.key}>
            <path d={counts.map((c, i) => `${i ? 'L' : 'M'}${px(c.n)},${py(c[s.key])}`).join('')} fill="none" stroke={s.color} strokeWidth={2} />
            {counts.map((c) => (
              <circle key={c.n} cx={px(c.n)} cy={py(c[s.key])} r={c.n === n ? 4.5 : 2.5} fill={s.color} stroke="var(--viz-surface)" strokeWidth={c.n === n ? 2 : 0} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
