import { useMemo, useState } from 'react';
import { Widget, Select, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { px, type P2 } from './lib';

/*
  Interactivo 3 de m08-l30: «La red de reducciones de grano fino».
  Pregunta: si mañana alguien encontrara un algoritmo sustancialmente más rápido para uno de estos problemas
  polinómicos, ¿qué otros caerían con él y qué conjetura quedaría refutada?
  Once problemas en tres familias (SETH, 3SUM y APSP) unidos por reducciones finas. Una flecha A → B significa que
  un algoritmo rápido para B da uno rápido para A (B hereda la dificultad de A). Al pulsar un problema se iluminan
  todos los que caerían con él; al pulsar una flecha se explica la idea de la reducción y la conjetura que la sostiene.
*/

type Fam = 'seth' | 'sum' | 'apsp' | 'both';
interface PNode {
  id: string;
  label: string;
  fam: Fam;
  wide: P2;
  narrow: P2;
  upper: string;
  lower: string;
  about: string;
}
interface PEdge {
  from: string;
  to: string;
  equiv?: boolean;
  title: string;
  idea: string;
}

const FAM_COLOR: Record<Fam, string> = { seth: 'var(--viz-2)', sum: 'var(--viz-3)', apsp: 'var(--viz-7)', both: 'var(--viz-5)' };
const ROOTS: Record<string, string> = { sat: 'SETH', tsum: "the 3SUM conjecture", apsp: "the APSP conjecture" };

const NODES: PNode[] = [
  {
    id: 'sat',
    label: 'CNF-SAT',
    fam: 'seth',
    wide: [95, 62],
    narrow: [0.5, 0.075],
    upper: "$2^{(1 - \\Theta(1/k))n}$ for $k$-SAT",
    lower: "SETH: no $\\bigO(2^{(1-\\eps)n})$ algorithm works for all $k$",
    about: "Satisfiability with $n$ variables and $m$ clauses. The best algorithms for $k$-SAT (PPZ, PPSZ) save a fraction of the exponent that vanishes as $k$ grows. This is the family’s root: SETH asserts that this vanishing improvement is inevitable.",
  },
  {
    id: 'ov',
    label: "Orthogonal vectors",
    fam: 'seth',
    wide: [95, 142],
    narrow: [0.5, 0.19],
    upper: "$n^{2 - 1/\\bigO(\\log c)}$ with $d = c\\log n$",
    lower: '$n^{2-o(1)}$ under SETH',
    about: "Given $n$ vectors of $\\{0,1\\}^d$, is there a pair with a zero dot product? Testing all pairs costs $\\bigO(n^2 d)$; the best known algorithm (Abboud, Williams and Yu, 2015) achieves an exponent that approaches 2 as $c$ grows. It is the bottleneck through which almost the entire SETH family passes.",
  },
  {
    id: 'edit',
    label: "Edit distance",
    fam: 'seth',
    wide: [48, 252],
    narrow: [0.17, 0.33],
    upper: "$\\bigO(n^2)$ except for logarithmic factors",
    lower: '$n^{2-o(1)}$ under SETH',
    about: "Edit distance between two strings of length $n$: the Wagner-Fischer dynamic program is quadratic and since Masek and Paterson (1980) only logarithmic factors have been gained. Backurs and Indyk (2015) explained why.",
  },
  {
    id: 'lcs',
    label: 'LCS',
    fam: 'seth',
    wide: [118, 322],
    narrow: [0.5, 0.385],
    upper: "$\\bigO(n^2)$ except for logarithmic factors",
    lower: "$n^{2-o(1)}$ under SETH, even over a binary alphabet",
    about: "Longest common subsequence of two strings. The same story as edit distance: quadratic dynamic programming, logarithmic improvements and a conditional lower bound by Abboud, Backurs and Vassilevska Williams (2015) and by Bringmann and Künnemann (2015).",
  },
  {
    id: 'diam',
    label: "Diameter",
    fam: 'seth',
    wide: [178, 232],
    narrow: [0.83, 0.33],
    upper: "$\\bigO(nm)$: one BFS per vertex",
    lower: "distinguishing 2 from 3 costs $m^{2-o(1)}$ under SETH",
    about: "Diameter of an unweighted sparse graph with $m$ edges. Roditty and Vassilevska Williams (2013): even a better than $3/2$ approximation in time $\\bigO(m^{2-\\eps})$ would refute SETH.",
  },
  {
    id: 'tsum',
    label: '3SUM',
    fam: 'sum',
    wide: [300, 62],
    narrow: [0.27, 0.53],
    upper: '$n^2 (\\log\\log n)^{\\bigO(1)}/\\log^2 n$ (Chan, 2018)',
    lower: "3SUM conjecture: no $\\bigO(n^{2-\\eps})$ algorithm",
    about: "Given $n$ integers, do three of them sum to zero? Sorting and scanning with two pointers gives $\\bigO(n^2)$; the best algorithms improve it only by polylogarithmic factors. Root of the geometric family.",
  },
  {
    id: 'col',
    label: "Collinear points",
    fam: 'sum',
    wide: [262, 192],
    narrow: [0.27, 0.665],
    upper: "$\\bigO(n^2)$ using the dual arrangement",
    lower: "$n^{2-o(1)}$ under the 3SUM conjecture",
    about: "Are any three of $n$ points in the plane collinear? Gajentaan and Overmars (1995) defined the class of 3SUM-hard problems using this and many other computational-geometry problems.",
  },
  {
    id: 'zt',
    label: "Zero-weight triangle",
    fam: 'both',
    wide: [400, 318],
    narrow: [0.42, 0.9],
    upper: '$\\bigO(n^3)$',
    lower: "$n^{3-o(1)}$ under 3SUM and also under APSP",
    about: "In a weighted graph with integer weights, is there a triangle with total weight exactly 0? This is where two families meet: an algorithm $\\bigO(n^{3-\\eps})$ would simultaneously refute the 3SUM conjecture and the APSP conjecture.",
  },
  {
    id: 'apsp',
    label: 'APSP',
    fam: 'apsp',
    wide: [500, 150],
    narrow: [0.73, 0.64],
    upper: '$n^3/2^{\\Omega(\\sqrt{\\log n})}$ (Williams, 2014)',
    lower: "APSP conjecture: no $\\bigO(n^{3-\\eps})$ algorithm",
    about: "All-pairs shortest paths with polynomially bounded integer weights. Floyd-Warshall is cubic and the best known algorithm saves a subpolynomial factor, greater than any power of $\\log n$ but less than any $n^{\\eps}$.",
  },
  {
    id: 'mp',
    label: "Product (min, +)",
    fam: 'apsp',
    wide: [508, 62],
    narrow: [0.73, 0.53],
    upper: "$\\bigO(n^3)$ up to the same factor",
    lower: 'equivalent to APSP',
    about: "Matrix multiplication in the tropical semiring, $C_{ij} = \\min_k (A_{ik} + B_{kj})$. Squaring the distance matrix $\\lceil \\log_2 n\\rceil$ times gives APSP, and a tripartite graph converts a product into an APSP.",
  },
  {
    id: 'neg',
    label: "Negative triangle",
    fam: 'apsp',
    wide: [478, 240],
    narrow: [0.73, 0.75],
    upper: '$\\bigO(n^3)$',
    lower: "subcubically equivalent to APSP",
    about: "Does the graph contain a triangle with negative total weight? It seems much easier than computing all distances, but Vassilevska Williams and Williams (2010) showed their equivalence: an algorithm $\\bigO(n^{3-\\eps})$ for either yields a truly subcubic algorithm for the other.",
  },
];

const EDGES: PEdge[] = [
  {
    from: 'sat',
    to: 'ov',
    title: 'CNF-SAT → orthogonal vectors (Williams, 2005)',
    idea: "Split the $n$ variables into two halves and enumerate the $2^{n/2}$ assignments of each. Each partial assignment is a vector with one coordinate per clause: 0 if it satisfies the clause, 1 otherwise. An orthogonal pair is a pair of partial assignments that jointly satisfy all clauses. With $N = 2^{n/2}$ and $d = m$, an algorithm $\\bigO(N^{2-\\eps}\\operatorname{poly}(d))$ for OV would solve CNF-SAT in $2^{(1-\\eps/2)n}\\operatorname{poly}(m)$ and refute SETH. It is meet-in-the-middle.",
  },
  {
    from: 'ov',
    to: 'edit',
    title: "OV → edit distance (Backurs and Indyk, 2015)",
    idea: "Each vector is translated into a string made of blocks, one per coordinate, designed so that aligning the blocks of two vectors costs a little less exactly when the vectors are orthogonal. All vector strings are concatenated with padding that forces aligning vectors against vectors. The total distance stays below a calculable threshold if and only if there is a pair that is orthogonal, and the strings have length $n\\operatorname{poly}(d)$. A $\\bigO(n^{2-\\eps})$ algorithm for edit distance would give one for OV.",
  },
  {
    from: 'ov',
    to: 'lcs',
    title: "OV → LCS (Abboud, Backurs, Vassilevska Williams; Bringmann and Künnemann, 2015)",
    idea: "The same block architecture as for edit distance: coordinate gadgets, vector gadgets, and padding that forces vector-to-vector alignments. Bringmann and Künnemann achieve this over a binary alphabet.",
  },
  {
    from: 'ov',
    to: 'diam',
    title: "OV → diameter (Roditty and Vassilevska Williams, 2013)",
    idea: "Two copies $A$ and $B$ of the vectors, one vertex per coordinate and two auxiliary vertices $x$ (connected to every vertex in $A$ and to all coordinates) and $y$ (connected to every vertex in $B$ and to all coordinates), with $x$ connected to $y$. A vector is connected to the coordinates where it has a 1. Every pair is at distance 2, except $a \\in A$ and $b \\in B$ without a common coordinate, which are at distance 3. Diameter 3 if and only if there is an orthogonal pair, with $m = \\bigO(nd)$ edges.",
  },
  {
    from: 'tsum',
    to: 'col',
    title: '3SUM → collinear points (Gajentaan and Overmars, 1995)',
    idea: "A classical reduction: each number $a$ is converted into the point $(a, a^3)$ on the cubic curve. For $a, b, c$ distinct, the three points are collinear if and only if $a + b + c = 0$, because the equality of slopes factors as $(b - c)(a + b + c) = 0$.",
  },
  {
    from: 'tsum',
    to: 'zt',
    title: "3SUM → zero-weight triangle (Pătrașcu, 2010; Vassilevska Williams and Williams, 2013)",
    idea: "With hashing, the 3SUM instance is distributed into many small subproblems of a structured variant (the 'convolution' version), and each one is encoded as the search for a triangle of exactly zero weight in a tripartite graph.",
  },
  {
    from: 'neg',
    to: 'zt',
    title: "Negative triangle → zero-weight triangle (Vassilevska Williams and Williams, 2013)",
    idea: "A negative-weight triangle is located by determining the weight bits from most to least significant with an exact weight triangle detector, at the cost of a polylogarithmic factor. That's why the zero-weight triangle inherits the difficulty of APSP as well as that of 3SUM.",
  },
  {
    from: 'apsp',
    to: 'mp',
    equiv: true,
    title: 'APSP ⇄ (min, +) product',
    idea: "In one direction, $D^{(2^j)} = D^{(2^{j-1})} \\star D^{(2^{j-1})}$ using the (min, +) product, and $\\lceil\\log_2 n\\rceil$ products give all the distances. In the other direction, the entries of $A \\star B$ are distances of a tripartite graph $I \\to K \\to J$ with weights $A$ and $B$. So they have the same exponent.",
  },
  {
    from: 'apsp',
    to: 'neg',
    equiv: true,
    title: "APSP ⇄ negative triangle (Vassilevska Williams and Williams, 2010)",
    idea: "It is immediate that an efficient APSP algorithm finds a negative triangle. The converse is surprising: with a negative triangle detector, the (min, +) product is computed entry by entry via simultaneous binary searches, and with a detector $\\bigO(n^{3-\\eps})$ the complete product can be computed in $\\bigO(n^{3-\\eps/3})$.",
  },
];

const byId = new Map(NODES.map((n) => [n.id, n]));

/** problemas que caerían si `id` tuviera un algoritmo sustancialmente mejor: los que se reducen a él */
function fallsWith(id: string) {
  const out = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of EDGES) {
      if (out.has(e.to) && !out.has(e.from)) {
        out.add(e.from);
        changed = true;
      }
      if (e.equiv && out.has(e.from) && !out.has(e.to)) {
        out.add(e.to);
        changed = true;
      }
    }
  }
  return out;
}

const charW = 6.5;
const pillW = (s: string, narrow: boolean) => Math.round(s.length * (narrow ? 6.1 : charW) + (narrow ? 16 : 22));

/** punto del borde de una caja centrada en c (semiejes hw, hh) en la dirección de d */
function boxEdge(c: P2, hw: number, hh: number, d: P2): P2 {
  const tx = Math.abs(d[0]) > 1e-9 ? hw / Math.abs(d[0]) : Infinity;
  const ty = Math.abs(d[1]) > 1e-9 ? hh / Math.abs(d[1]) : Infinity;
  const t = Math.min(tx, ty);
  return [c[0] + d[0] * t, c[1] + d[1] * t];
}

function head(at: P2, dir: P2, size: number) {
  const bx = at[0] - dir[0] * size;
  const by = at[1] - dir[1] * size;
  const w = size * 0.55;
  return `${px(at[0])},${px(at[1])} ${px(bx - dir[1] * w)},${px(by + dir[0] * w)} ${px(bx + dir[1] * w)},${px(by - dir[0] * w)}`;
}

export default function FineGrainedWeb() {
  const [sel, setSel] = useState<{ kind: 'node' | 'edge'; id: string }>({ kind: 'node', id: 'edit' });
  const [wrapRef, W] = useWidth<HTMLDivElement>(600, 280);
  const narrow = W < 470;
  const H = narrow ? 560 : 360;
  const pos = (n: PNode): P2 => (narrow ? [px(n.narrow[0] * W), px(n.narrow[1] * H)] : [px((n.wide[0] / 600) * W), n.wide[1]]);
  const ph = narrow ? 26 : 30;

  const selNode = sel.kind === 'node' ? byId.get(sel.id)! : null;
  const selEdge = sel.kind === 'edge' ? EDGES[Number(sel.id)] : null;
  const falls = useMemo(() => (selNode ? fallsWith(selNode.id) : new Set<string>()), [selNode]);
  const broken = [...falls].filter((x) => ROOTS[x]).map((x) => ROOTS[x]);

  const famBands = narrow
    ? [
        { fam: 'seth' as Fam, x: 4, y: 2, w: W - 8, h: H * 0.44, title: "SETH family" },
        { fam: 'sum' as Fam, x: 4, y: H * 0.46, w: W * 0.47, h: H * 0.38, title: "3SUM family" },
        { fam: 'apsp' as Fam, x: W * 0.51, y: H * 0.46, w: W * 0.49 - 4, h: H * 0.38, title: "APSP family" },
      ]
    : [
        { fam: 'seth' as Fam, x: 4, y: 2, w: W * 0.36, h: H - 4, title: "SETH family" },
        { fam: 'sum' as Fam, x: W * 0.38, y: 2, w: W * 0.24, h: H * 0.72, title: "3SUM family" },
        { fam: 'apsp' as Fam, x: W * 0.64, y: 2, w: W * 0.36 - 4, h: H * 0.8, title: "APSP family" },
      ];

  const edgeGeom = (e: PEdge) => {
    const a = byId.get(e.from)!;
    const b = byId.get(e.to)!;
    const pa = pos(a);
    const pb = pos(b);
    const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1;
    const d: P2 = [(pb[0] - pa[0]) / L, (pb[1] - pa[1]) / L];
    const s = boxEdge(pa, pillW(a.label, narrow) / 2 + 3, ph / 2 + 3, d);
    const t = boxEdge(pb, pillW(b.label, narrow) / 2 + 3, ph / 2 + 3, [-d[0], -d[1]]);
    return { s, t, d };
  };

  const card = (() => {
    if (selEdge) return { title: selEdge.title, body: selEdge.idea };
    if (selNode) return { title: selNode.label === 'Edit distance' ? "Edit distance" : selNode.label, body: selNode.about };
    return null;
  })();

  return (
    <Widget locale="en"
      onReset={() => setSel({ kind: 'node', id: 'edit' })}
      hint="Click a problem to see which other problems would become faster too; click an arrow to see the idea of the reduction."
      controls={
        <>
          <Select
            label="Problem"
            value={selNode ? selNode.id : 'edge'}
            options={[...NODES.map((n) => ({ value: n.id, label: n.id === 'edit' ? "Edit distance" : n.label })), ...(selEdge ? [{ value: 'edge', label: "a reduction" }] : [])]}
            onChange={(v) => v !== 'edge' && setSel({ kind: 'node', id: v })}
          />
          <Select
            label="Reduction"
            value={selEdge ? sel.id : 'none'}
            options={[{ value: 'none', label: "None (choose an arrow)" }, ...EDGES.map((e, i) => ({ value: String(i), label: `${byId.get(e.from)!.label} ${e.equiv ? '⇄' : '→'} ${byId.get(e.to)!.label}` }))]}
            onChange={(v) => v !== 'none' && setSel({ kind: 'edge', id: v })}
          />
        </>
      }
      readouts={
        selNode ? (
          <>
            <Readout label="Best known algorithm" value="" />
            <div style={{ font: '500 0.82rem var(--font-sans)', color: 'var(--ink)', margin: '-0.35rem 0 0.2rem 0' }}>
              <RichText text={selNode.upper} />
            </div>
            <Readout label="Conditional lower bound" value="" />
            <div style={{ font: '500 0.82rem var(--font-sans)', color: 'var(--ink)', margin: '-0.35rem 0 0.2rem 0' }}>
              <RichText text={selNode.lower} />
            </div>
            <Readout label="Other problems made faster" value={String(Math.max(0, falls.size - 1))} emphasis />
            <Callout tone={broken.length ? 'warn' : 'info'}>
              <RichText
                text={
                  broken.length
                    ? `A substantially faster algorithm for this problem would refute ${broken.join(' and ')}.`
                    : "A fast algorithm for this problem would not refute any of the three conjectures: it inherits the difficulty from 3SUM (the arrow goes from 3SUM to it), but no reverse reduction is known."
                }
              />
            </Callout>
          </>
        ) : selEdge ? (
          <>
            <Readout label="Direction" value="" />
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{selEdge.equiv ? 'equivalence' : "fine-grained reduction"}</div>
            <Callout tone="info">
              <RichText text={selEdge.equiv ? "The reduction works in both directions: the two problems have the same exponent." : `A fast algorithm for '${byId.get(selEdge.to)!.label}' would give one for '${byId.get(selEdge.from)!.label}'. Hardness transfers in the direction of the arrow.`} />
            </Callout>
          </>
        ) : null
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Fine-grained reduction network between polynomial-time problems" style={{ display: 'block' }}>
          {famBands.map((b) => (
            <g key={b.fam}>
              <rect x={px(b.x)} y={px(b.y)} width={px(b.w)} height={px(b.h)} rx={10} fill={FAM_COLOR[b.fam]} opacity={0.06} />
              <text x={px(b.x + 10)} y={px(b.y + 16)} style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fontWeight: 650, fill: FAM_COLOR[b.fam], letterSpacing: '0.02em' }}>
                {b.title}
              </text>
            </g>
          ))}
          {EDGES.map((e, i) => {
            const { s, t, d } = edgeGeom(e);
            const active = selEdge === e;
            const inFall = selNode && falls.has(e.from) && falls.has(e.to);
            const color = active ? 'var(--accent)' : inFall ? 'var(--ink)' : 'var(--ink-3)';
            const wdt = active ? 3 : inFall ? 2.2 : 1.4;
            const hs = 7 + wdt;
            const tEnd: P2 = [t[0] - d[0] * hs * 0.7, t[1] - d[1] * hs * 0.7];
            const sStart: P2 = e.equiv ? [s[0] + d[0] * hs * 0.7, s[1] + d[1] * hs * 0.7] : s;
            return (
              <g
                key={i}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`reduction ${e.title}`}
                onClick={() => setSel({ kind: 'edge', id: String(i) })}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setSel({ kind: 'edge', id: String(i) });
                  }
                }}
              >
                <line x1={px(s[0])} y1={px(s[1])} x2={px(t[0])} y2={px(t[1])} stroke="transparent" strokeWidth={16} />
                {active && <line x1={px(s[0])} y1={px(s[1])} x2={px(t[0])} y2={px(t[1])} stroke="var(--accent)" strokeWidth={10} opacity={0.18} strokeLinecap="round" />}
                <line x1={px(sStart[0])} y1={px(sStart[1])} x2={px(tEnd[0])} y2={px(tEnd[1])} stroke={color} strokeWidth={wdt} strokeLinecap="round" />
                <polygon points={head(t, d, hs)} fill={color} />
                {e.equiv && <polygon points={head(s, [-d[0], -d[1]], hs)} fill={color} />}
              </g>
            );
          })}
          {NODES.map((n) => {
            const c = pos(n);
            const w = pillW(n.label, narrow);
            const isSel = selNode?.id === n.id;
            const inFall = falls.has(n.id);
            const col = FAM_COLOR[n.fam];
            return (
              <g
                key={n.id}
                style={{ cursor: 'pointer' }}
                role="button"
                tabIndex={0}
                aria-label={`problem ${n.label}`}
                onClick={() => setSel({ kind: 'node', id: n.id })}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setSel({ kind: 'node', id: n.id });
                  }
                }}
              >
                {isSel && <rect x={px(c[0] - w / 2 - 4)} y={px(c[1] - ph / 2 - 4)} width={w + 8} height={ph + 8} rx={(ph + 8) / 2} fill="none" stroke="var(--accent)" strokeWidth={2} />}
                <rect
                  x={px(c[0] - w / 2)}
                  y={px(c[1] - ph / 2)}
                  width={w}
                  height={ph}
                  rx={ph / 2}
                  fill={isSel ? col : inFall ? `color-mix(in srgb, ${col} 28%, var(--viz-surface))` : 'var(--viz-surface)'}
                  stroke={col}
                  strokeWidth={inFall ? 2.2 : 1.5}
                />
                <text
                  x={c[0]}
                  y={px(c[1] + 4)}
                  textAnchor="middle"
                  style={{ fontFamily: 'var(--font-sans)', fontSize: narrow ? 11 : 12, fontWeight: 650, fill: isSel ? 'var(--ink-inverse)' : 'var(--ink)', pointerEvents: 'none' }}
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: "A → B: a fast algorithm for B gives one for A", color: 'var(--ink-3)', kind: 'arrow' },
              { label: "made faster by the selected problem", color: 'var(--ink)', kind: 'line' },
            ]}
          />
        </div>
        {card && (
          <div
            style={{
              marginTop: '0.5rem',
              padding: '0.6rem 0.75rem',
              borderRadius: 8,
              border: '1px solid var(--line)',
              background: 'var(--surface-2)',
              font: '400 0.86rem/1.5 var(--font-sans)',
              color: 'var(--ink)',
              minHeight: narrow ? 150 : 110,
            }}
          >
            <div style={{ fontWeight: 650, marginBottom: '0.25rem' }}>
              <RichText text={card.title} />
            </div>
            <RichText text={card.body} />
          </div>
        )}
      </div>
    </Widget>
  );
}
