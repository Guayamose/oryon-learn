import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Slider, Segmented, ControlGroup, Readout, Callout, RichText } from '@/widgets/kit';
import { enumerateTrees, npEinsumPath, pathToTree, prod, r2, fmtBig, fmtInt, useElementWidth, type Dims, type TreeNode } from './lib';

/*
  Interactivo 2 de m00-l07: el orden de contracción.
  Para una cadena de cuatro matrices o para Q Kᵀ V (sin softmax) enumera todos los órdenes de contracción por parejas,
  dibuja el árbol del seleccionado con el coste de cada nodo y compara con lo que elegiría np.einsum_path
  (traducción literal de NumPy, con su límite de memoria por defecto: el mayor operando o la salida).
*/

const mono = 'var(--font-mono)';
const OPT = 'var(--viz-6)';
const SEL = 'var(--viz-1)';
const GREEDY = 'var(--viz-2)';

type Mode = 'chain' | 'qkv';

// sin el tamaño 1: con ejes de tamaño 1, la cuenta de FLOP de NumPy (doble para las contracciones con suma, simple
// para los productos exteriores) puede preferir un producto exterior y deja de coincidir con la de multiplicaciones
const CHAIN_VALUES = [2, 5, 10, 20, 50, 100, 200, 500, 1000];
const T_VALUES = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192];
const D_VALUES = [8, 16, 32, 64, 128, 256];

const DEFAULT_CHAIN = [0, 2, 5, 8, 8]; // índices en CHAIN_VALUES: (2, 10, 100, 1000, 1000)
const DEFAULT_QKV = { t: 8, d: 3, e: 3 }; // T = 4096, d = e = 64

const QKV_LABEL: Record<string, string> = { '(QK)V': '(QKᵀ)V', 'Q(KV)': 'Q(KᵀV)', '(QV)K': '(Q⊗V)·K' };

function TreeDiagram({ root, W, dims, limit, locale }: { root: TreeNode; W: number; dims: Dims; limit: number; locale: Locale }) {
  const nLeaves = root.leaves.length;
  const height = (n: TreeNode): number => (n.children ? 1 + Math.max(height(n.children[0]), height(n.children[1])) : 0);
  const H = height(root);
  const dy = 58;
  const top = 22;
  const svgH = top + H * dy + 24;
  const slot = W / nLeaves;
  const small = W < 430;
  const fs = small ? 10.5 : 12;
  const charW = fs * 0.62;
  const shapeOf = (n: TreeNode) => (n.idx.length ? n.idx.split('').map((c) => dims[c]).join('×') : 'escalar');
  type P = { n: TreeNode; x: number; y: number };
  const placed: P[] = [];
  const edges: [P, P][] = [];
  const place = (n: TreeNode): P => {
    if (!n.children) {
      const p = { n, x: r2(slot * (n.leaves[0] + 0.5)), y: r2(top + H * dy) };
      placed.push(p);
      return p;
    }
    const a = place(n.children[0]);
    const b = place(n.children[1]);
    const p = { n, x: r2((a.x + b.x) / 2), y: r2(top + (H - height(n)) * dy) };
    edges.push([p, a], [p, b]);
    placed.push(p);
    return p;
  };
  place(root);
  return (
    <svg width={W} height={r2(svgH)} role="img" aria-label={locale === 'en' ? 'Contraction tree' : 'Árbol de contracción'} style={{ display: 'block', overflow: 'visible' }}>
      {edges.map(([a, b], k) => (
        <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--line-strong)" strokeWidth={1.4} />
      ))}
      {placed.map((p, k) => {
        const leaf = !p.n.children;
        const isRoot = p.n === root;
        const over = !leaf && !isRoot && p.n.size > limit;
        const twoLineLeaf = leaf && small;
        const l1 = leaf ? (small ? p.n.label : `${p.n.label} ${shapeOf(p.n)}`) : isRoot ? `R ${shapeOf(p.n)}` : shapeOf(p.n);
        const l2 = leaf ? (small ? shapeOf(p.n) : '') : `${fmtBig(p.n.mults)} mult.${p.n.summed ? ` Σ${p.n.summed}` : ''}`;
        const w = r2(Math.min(leaf ? slot - 6 : slot * 2 - 8, Math.max(l1.length, l2.length * 0.86) * charW + 14));
        const h = leaf && !twoLineLeaf ? 24 : 38;
        const stroke = over ? 'var(--viz-8)' : leaf ? 'var(--line-strong)' : isRoot ? 'var(--viz-5)' : SEL;
        const fill = leaf ? 'var(--surface-2)' : `color-mix(in srgb, ${over ? 'var(--viz-8)' : isRoot ? 'var(--viz-5)' : SEL} 14%, var(--viz-surface))`;
        return (
          <g key={k}>
            <rect x={r2(p.x - w / 2)} y={r2(p.y - h / 2)} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={over ? 1.8 : 1.2} />
            <text x={p.x} y={r2(p.y + (leaf && !twoLineLeaf ? fs * 0.36 : -3))} textAnchor="middle" fontSize={fs} fontFamily={mono} fontWeight={650} fill="var(--ink)">
              {l1}
            </text>
            {l2 && (
              <text x={p.x} y={r2(p.y + 12)} textAnchor="middle" fontSize={fs - 1.5} fontFamily={mono} fill={over ? 'var(--danger-ink)' : 'var(--ink-2)'}>
                {l2}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export default function ContractionOrder({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [mode, setMode] = useState<Mode>('chain');
  const [chain, setChain] = useState<number[]>(DEFAULT_CHAIN);
  const [qkv, setQkv] = useState(DEFAULT_QKV);
  const [sel, setSel] = useState<string | null>(null);
  const [ref, W] = useElementWidth<HTMLDivElement>(640);

  const problem = useMemo(() => {
    if (mode === 'chain') {
      const v = chain.map((i) => CHAIN_VALUES[i]);
      const dims: Dims = { i: v[0], j: v[1], k: v[2], l: v[3], m: v[4] };
      return { terms: ['ij', 'jk', 'kl', 'lm'], out: 'im', dims, labels: ['A', 'B', 'C', 'D'], call: "np.einsum('ij,jk,kl,lm->im', A, B, C, D)" };
    }
    const T = T_VALUES[qkv.t];
    const dims: Dims = { t: T, s: T, d: D_VALUES[qkv.d], e: D_VALUES[qkv.e] };
    return { terms: ['td', 'sd', 'se'], out: 'te', dims, labels: ['Q', 'K', 'V'], call: "np.einsum('td,sd,se->te', Q, K, V)" };
  }, [mode, chain, qkv]);

  const { terms, out, dims, labels } = problem;
  const all = useMemo(() => enumerateTrees(terms, out, dims, labels), [terms, out, dims, labels]);
  const trees = useMemo(() => (mode === 'chain' ? all.filter((t) => !t.outer) : all).slice().sort((a, b) => a.mults - b.mults), [all, mode]);
  const greedy = useMemo(() => npEinsumPath(terms, out, dims, 'greedy'), [terms, out, dims]);
  const optimal = useMemo(() => npEinsumPath(terms, out, dims, 'optimal'), [terms, out, dims]);
  const gKey = pathToTree(greedy.path, labels);
  const oKey = pathToTree(optimal.path, labels);
  const limit = greedy.memoryLimit;
  const best = trees[0];
  const selected = trees.find((t) => t.key === sel) ?? trees.find((t) => t.key === gKey) ?? best;
  const naive = prod(Object.values(dims)) * (terms.length - 1);
  const labelOf = (k: string) => (mode === 'qkv' ? QKV_LABEL[k] ?? k : k);
  const gTree = all.find((t) => t.key === gKey);
  // con empates de coste, el camino de NumPy puede ser otro árbol igual de barato: solo se avisa si es más caro
  const greedyWorse = !gTree || gTree.mults > best.mults;
  const oTree = all.find((t) => t.key === oKey);
  const optimalWorse = (!oTree || oTree.mults > best.mults) && best.maxInter > limit;

  /* barras en escala logarítmica */
  const lo = Math.log10(best.mults) - 0.25;
  const hi = Math.log10(Math.max(naive, ...trees.map((t) => t.mults))) + 0.05;
  const small = W < 430;
  const labelW = small ? 78 : 112;
  const valueW = small ? 58 : 70;
  const barMax = Math.max(40, W - labelW - valueW - 12);
  const barW = (c: number) => r2(Math.max(3, ((Math.log10(c) - lo) / (hi - lo)) * barMax));

  const rows: { key: string; label: string; cost: number; tree?: (typeof trees)[number] }[] = [...trees.map((t) => ({ key: t.key, label: labelOf(t.key), cost: t.mults, tree: t })), { key: 'naive', label: tr("bucle único"), cost: naive }];

  const rowH = 30;
  const barsSvgH = rows.length * rowH + 4;

  const setChainAt = (k: number, v: number) => {
    const next = chain.slice();
    next[k] = v;
    setChain(next);
    setSel(null);
  };

  const ratio = (a: number, b: number) => {
    const r = a / b;
    return r < 1.005 ? '1×' : r < 10 ? `${r.toFixed(2)}×` : r < 1000 ? `${r.toFixed(0)}×` : `${fmtBig(r)}×`;
  };

  const shapeLegend: ReactNode =
    mode === 'chain' ? (
      <>
        A: {dims.i}×{dims.j} · B: {dims.j}×{dims.k} · C: {dims.k}×{dims.l} · D: {dims.l}×{dims.m}
      </>
    ) : (
      <>
        Q: {dims.t}×{dims.d} · K: {dims.s}×{dims.d} · V: {dims.s}×{dims.e}
      </>
    );

  return (
    <Widget locale={locale}
      layout="bottom"
      hint={tr("Mueve las dimensiones y pulsa una barra para ver su árbol. Busca dimensiones en las que el greedy de `einsum_path` no coincida con el óptimo.")}
      onReset={() => {
        setChain(DEFAULT_CHAIN);
        setQkv(DEFAULT_QKV);
        setSel(null);
      }}
      controls={
        <>
          <ControlGroup title={tr("Red de tensores")}>
            <Segmented
              value={mode}
              onChange={(m) => {
                setMode(m);
                setSel(null);
              }}
              options={[
                { value: 'chain', label: tr("Cadena ABCD") },
                { value: 'qkv', label: '$QK^{\\mathsf T}V$' },
              ]}
            />
          </ControlGroup>
          {mode === 'chain' ? (
            <ControlGroup title={tr("Dimensiones")}>
              {['i', 'j', 'k', 'l', 'm'].map((c, k) => (
                <Slider key={c} label={`$d_${k}$ (${en ? "index" : "índice"} ${c})`} value={chain[k]} min={0} max={CHAIN_VALUES.length - 1} step={1} onChange={(v) => setChainAt(k, v)} format={(v) => String(CHAIN_VALUES[v])} />
              ))}
            </ControlGroup>
          ) : (
            <ControlGroup title={tr("Dimensiones")}>
              <Slider label={tr("$T = S$ (longitud)")} value={qkv.t} min={0} max={T_VALUES.length - 1} step={1} onChange={(v) => (setQkv({ ...qkv, t: v }), setSel(null))} format={(v) => String(T_VALUES[v])} />
              <Slider label={tr("$d_k$ (índice d)")} value={qkv.d} min={0} max={D_VALUES.length - 1} step={1} onChange={(v) => (setQkv({ ...qkv, d: v }), setSel(null))} format={(v) => String(D_VALUES[v])} />
              <Slider label={tr("$d_v$ (índice e)")} value={qkv.e} min={0} max={D_VALUES.length - 1} step={1} onChange={(v) => (setQkv({ ...qkv, e: v }), setSel(null))} format={(v) => String(D_VALUES[v])} />
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? "Order" : "Orden"} ${labelOf(selected.key)}`} value={`${fmtBig(selected.mults)} mult.`} color={SEL} emphasis />
          <Readout label={tr("Frente al óptimo")} value={ratio(selected.mults, best.mults)} />
          <Readout label={tr("Mayor intermedio")} value={`${fmtBig(selected.maxInter)} elem.`} />
          <Readout label={tr("Límite de einsum_path")} value={`${fmtBig(limit)} elem.`} />
          <Readout label="einsum_path greedy" value={gTree ? `${labelOf(gKey)}, ${ratio(gTree.mults, best.mults)}` : labelOf(gKey)} color={GREEDY} />
          <Readout label="einsum_path optimal" value={oTree ? `${labelOf(oKey)}, ${ratio(oTree.mults, best.mults)}` : labelOf(oKey)} color={OPT} />
          {greedyWorse && (
            <Callout tone="warn">
              <RichText text={`${en ? 'Greedy (used by `optimize=True`) chooses' : 'El greedy (lo que hace `optimize=True`) elige'} ${labelOf(gKey)}: ${gTree ? ratio(gTree.mults, best.mults) : ''} ${en ? 'more costly than' : 'más caro que'} ${labelOf(best.key)}. ${en ? 'At each step it chooses the pair that removes the most elements, without looking ahead.' : 'Busca en cada paso la pareja que más elementos elimina, sin mirar el futuro.'}`} />
            </Callout>
          )}
          {optimalWorse && (
            <Callout tone="warn">
              <RichText text={en ? `\`optimize='optimal'\` also misses ${labelOf(best.key)}: its intermediate exceeds the default memory limit (the largest operand or output). With \`optimize=('optimal', 10**9)\` it would find it.` : `\`optimize='optimal'\` tampoco llega a ${labelOf(best.key)}: su intermedio supera el límite de memoria por defecto (el mayor operando o la salida). Con \`optimize=('optimal', 10**9)\` sí lo encontraría.`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ fontFamily: mono, fontSize: small ? '0.72rem' : '0.82rem', textAlign: 'center', overflowX: 'auto', whiteSpace: 'nowrap', paddingBottom: 2 }}>{problem.call}</div>
        <div style={{ fontFamily: mono, fontSize: small ? '0.68rem' : '0.75rem', textAlign: 'center', color: 'var(--ink-3)', marginBottom: '0.4rem' }}>{shapeLegend}</div>

        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.2rem 0 0' }}>
          {""}{tr("Árbol de")}{" "}{labelOf(selected.key)}
          {selected.key === best.key && <span style={{ color: 'var(--ink)' }}> {""}{tr("· óptimo")}{""}</span>}
        </div>
        <TreeDiagram locale={locale} root={selected.root} W={W} dims={dims} limit={limit} />

        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.3rem 0 0.2rem' }}>{""}{tr("Multiplicaciones de cada orden (escala logarítmica)")}{""}</div>
        <svg width={W} height={barsSvgH} role="img" aria-label={tr("Coste de cada orden de contracción")} style={{ display: 'block', overflow: 'visible' }}>
          {rows.map((r, k) => {
            const y = k * rowH + 2;
            const isSel = r.key === selected.key;
            const isBest = r.key === best.key;
            const tags: string[] = [];
            if (r.key === gKey) tags.push('greedy');
            if (r.key === oKey) tags.push('optimal');
            const over = r.tree && r.tree.maxInter > limit;
            const color = r.key === 'naive' ? 'var(--ink-3)' : isBest ? OPT : isSel ? SEL : 'color-mix(in srgb, var(--ink-3) 55%, transparent)';
            return (
              <g key={r.key} onClick={() => r.tree && setSel(r.key)} style={{ cursor: r.tree ? 'pointer' : 'default' }}>
                <rect x={0} y={y} width={W} height={rowH - 3} rx={5} fill={isSel ? `color-mix(in srgb, ${SEL} 9%, transparent)` : 'transparent'} />
                <text x={6} y={r2(y + rowH / 2 + 2)} fontSize={small ? 10.5 : 12} fontFamily={mono} fill="var(--ink)" fontWeight={isSel ? 700 : 450}>
                  {r.label}
                </text>
                <rect x={labelW} y={r2(y + 6)} width={barW(r.cost)} height={rowH - 15} rx={3} fill={color} opacity={r.key === 'naive' ? 0.45 : 1} />
                {over && (
                  <text x={r2(labelW + barW(r.cost) - 4)} y={r2(y + rowH / 2 + 1)} textAnchor="end" fontSize={9.5} fontWeight={700} fill="var(--viz-surface)">
                    {small ? tr(">lím.") : tr("excede el límite")}
                  </text>
                )}
                <text x={r2(W - 4)} y={r2(y + rowH / 2 + 2)} textAnchor="end" fontSize={small ? 10 : 11} fontFamily={mono} fill="var(--ink-2)">
                  {fmtBig(r.cost)}
                </text>
                {tags.length > 0 && (
                  <text x={r2(Math.min(labelW + barW(r.cost) + 6, W - valueW - 8))} y={r2(y + rowH / 2 + 1)} fontSize={9.5} fontWeight={700} fill="var(--ink-2)" textAnchor={labelW + barW(r.cost) + 6 > W - valueW - 8 ? 'end' : 'start'}>
                    {tags.join(' · ')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div style={{ fontSize: '0.7rem', color: 'var(--ink-3)', textAlign: 'center', marginTop: '0.3rem' }}>
          {mode === 'chain'
            ? tr("No se muestran los otros 10 de los 15 órdenes posibles: todos incluyen algún producto exterior, como contraer A con C.")
            : en ? `Without softmax. “Single loop” is optimize=False: ${fmtInt(terms.length - 1)} products in each of ${fmtBig(prod(Object.values(dims)))} iterations.` : `Sin softmax. «Bucle único» es optimize=False: ${fmtInt(terms.length - 1)} productos en cada una de las ${fmtBig(prod(Object.values(dims)))} iteraciones.`}
        </div>
      </div>
    </Widget>
  );
}
