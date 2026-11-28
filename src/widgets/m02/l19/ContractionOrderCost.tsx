import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Widget, Select, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { allTrees, pairCost, keptIndices, naiveCost, intFmt, compact, prod, useMounted, useElementWidth, type Network } from './lib';

/*
  El orden de contracción.
  Pregunta: si einsum calcula lo mismo en cualquier orden, ¿por qué un orden puede costar mil veces más que otro?
  Cuatro tensores forman una red: cada nodo es un tensor y cada arista un índice compartido. El lector contrae
  pares arrastrando un nodo sobre otro (o pulsando dos nodos) y ve el coste de cada paso (producto de los tamaños
  de todos los índices implicados) y el tamaño del intermedio. Las barras ordenan los quince árboles posibles por coste:
  se apagan los que dejan de ser alcanzables con las decisiones tomadas, y el óptimo coincide con el de opt_einsum.
*/

interface Preset {
  label: string;
  spec: string;
  names: string[];
  sizes: Record<string, number>;
  note: string;
}
const PRESETS: Record<string, Preset> = {
  chain: {
    label: 'Matrices por vector',
    spec: 'ij,jk,kl,l->i',
    names: ['A', 'B', 'C', 'x'],
    sizes: { i: 256, j: 256, k: 256, l: 256 },
    note: 'De derecha a izquierda solo hay productos matriz por vector ($3n^2$); empezar por $\\mat{A}\\mat{B}$ fabrica matrices enteras ($2n^3 + n^2$).',
  },
  bil: {
    label: 'Forma bilineal por lotes',
    spec: 'bi,ij,jk,bk->b',
    names: ['X', 'U', 'V', 'Y'],
    sizes: { b: 256, i: 64, j: 64, k: 64 },
    note: 'Calcula $\\vb{x}_b\\T\\mat{U}\\mat{V}\\vb{y}_b$ para cada ejemplo $b$. Contraer primero $X$ con $Y$ (que solo comparten el lote) crea un intermedio $(b, i, k)$ enorme.',
  },
  ring: {
    label: 'Anillo: traza de un producto',
    spec: 'ij,jk,kl,li->',
    names: ['A', 'B', 'C', 'D'],
    sizes: { i: 4, j: 128, k: 4, l: 128 },
    note: '$\\tr(\\mat{A}\\mat{B}\\mat{C}\\mat{D})$ con $\\mat{A}$ de $4\\times 128$. Lo barato es contraer los índices grandes primero ($j$ y $l$); contraer dos tensores sin índices comunes ($A$ con $C$) es un producto exterior.',
  },
  attn: {
    label: 'Atención lineal',
    spec: 'td,sd,se,ef->tf',
    names: ['Q', 'K', 'V', 'W'],
    sizes: { t: 1024, s: 1024, d: 64, e: 64, f: 64 },
    note: 'Sin softmax, $\\mat{Q}\\mat{K}\\T\\mat{V}\\mat{W}_O$ puede agruparse como $\\mat{Q}((\\mat{K}\\T\\mat{V})\\mat{W}_O)$: nunca aparece la matriz $T\\times T$. Con softmax, el primer paso está obligado ($\\mat{Q}\\mat{K}\\T$) y esa matriz es el cuello de botella de memoria de la atención.',
  },
};
const PRESETS_EN: Record<string, {label: string; note: string}> = {
 chain: { label: 'Matrices times vector', note: 'Right to left uses only matrix–vector products ($3n^2$); starting with $\\mat{A}\\mat{B}$ builds entire matrices ($2n^3 + n^2$).' },
 bil: { label: 'Batched bilinear form', note: 'Computes $\\vb{x}_b\\T\\mat{U}\\mat{V}\\vb{y}_b$ per example $b$. Contracting $X$ with $Y$ first (sharing only batch) creates a huge $(b, i, k)$ intermediate.' },
 ring: { label: 'Ring: trace of a product', note: '$\\tr(\\mat{A}\\mat{B}\\mat{C}\\mat{D})$ with $\\mat{A}$ of size $4\\times 128$. Contract large indices first ($j$ and $l$); contracting tensors without common indices ($A$ and $C$) is an outer product.' },
 attn: { label: 'Linear attention', note: 'Without softmax, $\\mat{Q}\\mat{K}\\T\\mat{V}\\mat{W}_O$ can group as $\\mat{Q}((\\mat{K}\\T\\mat{V})\\mat{W}_O)$: the $T\\times T$ matrix never appears. Softmax forces $\\mat{Q}\\mat{K}\\T$ first, producing attention’s memory bottleneck.' },
};
type PresetKey = keyof typeof PRESETS;

// lienzo ancho y lienzo compacto (móvil): en el compacto los nodos están más juntos para no reducir el texto
const WIDE = { W: 560, H: 270, pos: [[150, 72], [410, 72], [410, 198], [150, 198]] as [number, number][] };
const COMPACT = { W: 340, H: 262, pos: [[88, 74], [252, 74], [252, 190], [88, 190]] as [number, number][] };
const NODE = 'var(--viz-1)';
const PICK = 'var(--viz-2)';
const BEST = 'var(--viz-6)';
const mix = (c: string, p: number) => `color-mix(in oklab, ${c} ${p}%, var(--viz-surface))`;

function parseNet(spec: string, sizes: Record<string, number>): Network {
  const [lhs, out] = spec.split('->');
  return { terms: lhs.split(','), output: out, sizes };
}

export default function ContractionOrderCost({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const mounted = useMounted();
  return mounted ? <Inner locale={locale} /> : <div style={{ minHeight: 640 }} aria-busy="true" />;
}

function Inner({ locale }: { locale: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('bil');
  const [sizes, setSizes] = useState<Record<string, number>>(PRESETS.bil.sizes);
  const [merges, setMerges] = useState<[number, number][]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ mask: number; x: number; y: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>(600);
  const layout = width < 500 ? COMPACT : WIDE;
  const { W, H } = layout;
  const BASE_POS = layout.pos;
  const P0 = PRESETS[preset];
  const net = useMemo(() => parseNet(P0.spec, sizes), [preset, JSON.stringify(sizes)]);
  const trees = useMemo(() => allTrees(net), [net]);
  const best = trees[0];
  const names = P0.names;

  const groups = useMemo(() => {
    let g = [1, 2, 4, 8];
    for (const [a, b] of merges) g = [...g.filter((x) => x !== a && x !== b), a | b];
    return g;
  }, [merges]);
  const done = groups.length === 1;
  const steps = merges.map(([a, b]) => ({ a, b, ...pairCost(net, a, b) }));
  const myMults = steps.reduce((s, x) => s + x.mults, 0);
  const myPeak = steps.reduce((s, x) => Math.max(s, x.resultSize), 0);
  const myKeys = merges.map(([a, b]) => a | b);
  const consistent = (t: (typeof trees)[number]) => myKeys.every((k) => t.merges.some(([a, b]) => (a | b) === k));
  const myTree = done ? trees.find((t) => consistent(t)) : undefined;
  const reachable = trees.filter(consistent);
  const bestReach = reachable[0];

  const gName = (mask: number) => names.filter((_, k) => (mask >> k) & 1).join('');
  const pos = (mask: number): [number, number] => {
    const ks = [0, 1, 2, 3].filter((k) => (mask >> k) & 1);
    return [ks.reduce((s, k) => s + BASE_POS[k][0], 0) / ks.length, ks.reduce((s, k) => s + BASE_POS[k][1], 0) / ks.length];
  };
  const nodePos = (mask: number): [number, number] => (drag && drag.mask === mask && drag.moved ? [drag.x, drag.y] : pos(mask));
  const elems = (mask: number) => prod(keptIndices(net, mask).split('').filter(Boolean).map((c) => net.sizes[c]));
  const radius = (mask: number) => Math.min(30, 15 + 2.6 * Math.log10(Math.max(1, elems(mask))));

  const contract = (a: number, b: number) => {
    if (a === b) return;
    setMerges((m) => [...m, [a, b]]);
    setSel(null);
  };
  const tree2str = (t: (typeof trees)[number]) => {
    const label = new Map<number, string>();
    [0, 1, 2, 3].forEach((k) => label.set(1 << k, names[k]));
    let last = '';
    for (const [a, b] of t.merges) {
      // los operandos en el orden de la cadena, para que el texto sea estable
      const [x, y] = (a & -a) < (b & -b) ? [a, b] : [b, a];
      last = `(${label.get(x)}${label.get(y)})`;
      label.set(a | b, last);
    }
    return last.slice(1, -1);
  };

  const toSvg = (e: RPointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H] as [number, number];
  };
  const hitNode = (x: number, y: number, except: number) =>
    groups.find((g) => {
      if (g === except) return false;
      const [px, py] = pos(g);
      return Math.hypot(px - x, py - y) < radius(g) + 14;
    });

  const applyPreset = (k: PresetKey) => {
    setPreset(k);
    setSizes(PRESETS[k].sizes);
    setMerges([]);
    setSel(null);
  };
  const showBest = () => {
    setMerges([]);
    setSel(null);
    best.merges.forEach((m, i) => setTimeout(() => setMerges((cur) => [...cur, m]), 450 * (i + 1)));
  };

  // aristas entre grupos actuales
  const edges: { a: number; b: number; idx: string }[] = [];
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const ka = keptIndices(net, groups[i]);
      const kb = keptIndices(net, groups[j]);
      const shared = ka.split('').filter((c) => c && kb.includes(c)).join('');
      if (shared) edges.push({ a: groups[i], b: groups[j], idx: shared });
    }
  const outSet = new Set(net.output.split(''));
  // cada índice de salida se dibuja una sola vez, en el primer tensor que lo lleva
  const legDone = new Set<string>();
  const legs = groups.flatMap((g) =>
    keptIndices(net, g)
      .split('')
      .filter((c) => {
        if (!c || !outSet.has(c) || groups.length === 1 || legDone.has(c)) return false;
        legDone.add(c);
        return true;
      })
      .map((c) => ({ g, c })),
  );
  const sizeTxt = (s: string) => s.split('').map((c) => `${c}=${net.sizes[c]}`).join(', ');
  const edgeW = (s: string) => Math.round((1.4 + Math.log2(prod(s.split('').map((c) => net.sizes[c]))) / 2.6) * 100) / 100;

  // barras
  const maxLog = Math.log10(Math.max(...trees.map((t) => t.mults)));
  const minLog = Math.log10(Math.max(1, Math.min(...trees.map((t) => t.mults)))) - 0.4;
  const barW = (v: number) => Math.max(4, ((Math.log10(v) - minLog) / (maxLog - minLog)) * 100);
  const idxLetters = Array.from(new Set(net.terms.join('').split('')));

  const controls = (
    <>
      <Select label={en ? "Tensor network" : "Red de tensores"} value={preset} options={Object.entries(PRESETS).map(([value, v]) => ({ value: value as PresetKey, label: en ? PRESETS_EN[value].label : v.label }))} onChange={applyPreset} />
      {idxLetters.map((c) => (
        <Slider
          key={c}
          label={en ? `Size of $${c}$` : `Tamaño de $${c}$`}
          value={Math.log2(sizes[c])}
          min={1}
          max={12}
          step={1}
          format={(v) => intFmt(2 ** v)}
          onChange={(v) => setSizes({ ...sizes, [c]: 2 ** v })}
        />
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button onClick={() => setMerges((m) => m.slice(0, -1))} disabled={merges.length === 0}>
          {en ? 'Undo' : 'Deshacer'}
        </Button>
        <Button variant="primary" onClick={showBest}>
          {en ? 'Show optimum' : 'Mostrar el óptimo'}
        </Button>
      </div>
    </>
  );

  const readouts = (
    <>
      <Readout label={done ? (en ? 'your path: multiplications' : 'tu camino: multiplicaciones') : (en ? 'your path so far' : 'tu camino hasta ahora')} value={intFmt(myMults)} emphasis />
      <Readout label={en ? "your largest intermediate (elements)" : "tu mayor intermedio (elementos)"} value={intFmt(myPeak)} />
      <Readout label={en ? "optimum (opt_einsum, “optimal”)" : "óptimo (opt_einsum, «optimal»)"} value={intFmt(best.mults)} color={BEST} />
      <Readout label={en ? "worst possible order" : "peor orden posible"} value={intFmt(trees[trees.length - 1].mults)} />
      <Readout label={en ? "single loop (einsum without optimize)" : "un solo bucle (einsum sin optimize)"} value={intFmt(naiveCost(net))} />
      {done && <Readout label={en ? "your cost / optimum" : "tu coste / óptimo"} value={`${(myMults / best.mults).toFixed(myMults / best.mults < 10 ? 2 : 0)}×`} emphasis />}
    </>
  );

  const svgScale = Math.min(1, (width - 4) / W);
  return (
    <Widget
      locale={locale}
      controls={controls}
      readouts={readouts}
      onReset={() => applyPreset('bil')}
      hint={en ? "Drag one tensor onto another (or select them in sequence) to contract them. Three contractions complete the network." : "Arrastra un tensor sobre otro (o pulsa uno y luego otro) para contraerlos. Tres contracciones terminan la red."}
    >
      <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem', color: 'var(--ink)', textAlign: 'center', fontVariantLigatures: 'none' }}>
          einsum('{P0.spec}', {names.join(', ')})
        </div>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width={Math.round(W * svgScale)}
          height={Math.round(H * svgScale)}
          role="img"
          aria-label={en ? "Tensor network" : "Red de tensores"}
          style={{ display: 'block', margin: '0 auto', touchAction: 'none', maxWidth: '100%' }}
          onPointerMove={(e) => {
            if (!drag) return;
            const [x, y] = toSvg(e);
            const [px, py] = pos(drag.mask);
            setDrag({ ...drag, x, y, moved: drag.moved || Math.hypot(x - px, y - py) > 6 });
          }}
          onPointerUp={(e) => {
            if (!drag) return;
            const [x, y] = toSvg(e);
            if (drag.moved) {
              const target = hitNode(x, y, drag.mask);
              if (target !== undefined) contract(drag.mask, target);
            } else if (sel === null) setSel(drag.mask);
            else if (sel === drag.mask) setSel(null);
            else contract(sel, drag.mask);
            setDrag(null);
          }}
          onPointerLeave={() => setDrag(null)}
        >
          {edges.map(({ a, b, idx }) => {
            const [x1, y1] = nodePos(a);
            const [x2, y2] = nodePos(b);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            return (
              <g key={`${a}-${b}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-3)" strokeWidth={edgeW(idx)} strokeLinecap="round" opacity={0.75} />
                <rect x={mx - 4.2 * sizeTxt(idx).length - 4} y={my - 10} width={8.4 * sizeTxt(idx).length + 8} height={19} rx={5} fill="var(--viz-surface)" stroke="var(--line)" />
                <text x={mx} y={my + 4} textAnchor="middle" fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink)">
                  {sizeTxt(idx)}
                </text>
              </g>
            );
          })}
          {legs.map(({ g, c }, i) => {
            const [x, y] = nodePos(g);
            const dx = x - W / 2;
            const dy = y - H / 2;
            const n = Math.hypot(dx, dy) || 1;
            const ux = n < 5 ? 0 : dx / n;
            const uy = n < 5 ? 1 : dy / n;
            const L = radius(g) + (W < 400 ? 18 : 30);
            return (
              <g key={`leg${g}${c}${i}`}>
                <line x1={x} y1={y} x2={x + ux * L} y2={y + uy * L} stroke="var(--ink-3)" strokeWidth={edgeW(c)} strokeDasharray="4 3" />
                <text x={x + ux * (L + 5)} y={y + uy * (L + 5) + (uy > 0.5 ? 12 : uy < -0.5 ? -3 : 4)} textAnchor={ux < -0.3 ? "end" : ux > 0.3 ? "start" : "middle"} fontSize={11.5} fontFamily="var(--font-mono)" fill="var(--ink-2)">
                  {`${c}=${net.sizes[c]}`}
                </text>
              </g>
            );
          })}
          {groups.map((g) => {
            const [x, y] = nodePos(g);
            const r = radius(g);
            const isSel = sel === g;
            const isDrag = drag?.mask === g && drag.moved;
            const kept = keptIndices(net, g);
            return (
              <g
                key={g}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture?.(e.pointerId);
                  const [px, py] = toSvg(e);
                  setDrag({ mask: g, x: px, y: py, moved: false });
                }}
                tabIndex={0}
                role="button"
                aria-label={`Tensor ${gName(g)}`}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  if (sel === null) setSel(g);
                  else if (sel === g) setSel(null);
                  else contract(sel, g);
                }}
              >
                <circle cx={x} cy={y} r={r + (isSel ? 5 : 0)} fill={isSel ? mix(PICK, 22) : 'transparent'} stroke={isSel ? PICK : 'transparent'} strokeWidth={2} />
                <circle cx={x} cy={y} r={r} fill={mix(groups.length === 1 ? 'var(--viz-5)' : NODE, isDrag ? 45 : 24)} stroke={groups.length === 1 ? 'var(--viz-5)' : NODE} strokeWidth={2} />
                <text x={x} y={y + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fontFamily="var(--font-sans)" fill="var(--ink)" style={{ pointerEvents: 'none' }}>
                  {gName(g)}
                </text>
                <text x={x} y={y < H / 2 - 10 ? y - r - 8 : y + r + 15} textAnchor="middle" fontSize={11} fontFamily="var(--font-mono)" fill="var(--ink-2)" style={{ pointerEvents: 'none' }}>
                  {kept ? `(${kept.split('').join(',')})` : (en ? 'scalar' : 'escalar')}
                </text>
              </g>
            );
          })}
        </svg>

        {/* pasos */}
        <div style={{ display: 'grid', gap: 4, fontSize: '0.82rem' }}>
          {steps.length === 0 && <div style={{ color: 'var(--ink-3)', textAlign: 'center' }}>{en ? 'No contractions yet.' : 'Ninguna contracción todavía.'}</div>}
          {steps.map((s, i) => (
            <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', alignItems: 'baseline', padding: '4px 8px', borderRadius: 6, background: 'var(--surface-2)' }}>
              <span style={{ fontWeight: 700 }}>{i + 1}.</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {gName(s.a)} · {gName(s.b)} → {gName(s.a | s.b)}
                {s.result ? `(${s.result.split('').join(',')})` : ''}
              </span>
              <span style={{ color: 'var(--ink-2)' }}>
                {intFmt(s.mults)} mult. ({s.touched.split('').join('·')})
              </span>
              <span style={{ color: 'var(--ink-3)' }}>{en ? 'intermediate of' : 'intermedio de'} {intFmt(s.resultSize)}</span>
            </div>
          ))}
        </div>

        {done && myTree && (
          <Callout tone={myTree.mults === best.mults ? 'good' : 'warn'}>
            <RichText
              text={
                en ? (myTree.mults === best.mults
                  ? `**Optimal.** Your order costs ${intFmt(myMults)} multiplications, equal to the best of ${trees.length} trees.`
                  : `Your order costs ${intFmt(myMults)} multiplications: **${(myMults / best.mults).toFixed(1)} times** optimal (${intFmt(best.mults)}). Try another with “Undo”.`) : myTree.mults === best.mults
                  ? `**Óptimo.** Tu orden cuesta ${intFmt(myMults)} multiplicaciones, lo mismo que el mejor de los ${trees.length} árboles.`
                  : `Tu orden cuesta ${intFmt(myMults)} multiplicaciones: **${(myMults / best.mults).toFixed(1)} veces** el óptimo (${intFmt(best.mults)}). Prueba otro con «Deshacer».`
              }
            />
          </Callout>
        )}
        {!done && merges.length > 0 && bestReach && (
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
            {en ? 'Given your choices, the best achievable is' : 'Con lo que llevas, lo mejor que puedes conseguir es'} {intFmt(bestReach.mults)} ({(bestReach.mults / best.mults).toFixed(bestReach.mults / best.mults < 10 ? 2 : 0)} {en ? 'times optimal' : 'veces el óptimo'}).
          </div>
        )}

        {/* ranking de árboles */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-2)' }}>
              <b style={{ color: 'var(--ink)' }}>{en ? `All ${trees.length} possible orders` : `Los ${trees.length} órdenes posibles`}</b>, {en ? 'by multiplications (log scale)' : 'por multiplicaciones (escala logarítmica)'}
            </span>
            <Legend
              items={[
                { label: en ? 'reachable' : 'alcanzable', color: NODE, kind: 'area' },
                { label: en ? 'optimal' : 'óptimo', color: BEST, kind: 'area' },
              ]}
            />
          </div>
          <div style={{ display: 'grid', gap: 3 }}>
            {trees.map((t) => {
              const ok = consistent(t);
              const mine = myTree && t.key === myTree.key;
              const isBest = t.mults === best.mults;
              return (
                <div key={t.key} style={{ display: 'grid', gridTemplateColumns: `${width < 420 ? 92 : 118}px minmax(0, 1fr) ${width < 420 ? 58 : 72}px`, alignItems: 'center', gap: 8, opacity: ok ? 1 : 0.32 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: width < 420 ? '0.68rem' : '0.74rem', color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tree2str(t)}</span>
                  <div style={{ height: 12, position: 'relative' }}>
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${barW(t.mults)}%`,
                        background: isBest ? BEST : NODE,
                        opacity: isBest ? 0.9 : 0.55,
                        borderRadius: '0 4px 4px 0',
                        outline: mine ? '2px solid var(--ink)' : undefined,
                        outlineOffset: 1,
                        transition: 'width 300ms var(--ease-out)',
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--ink-2)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{compact(t.mults)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.5 }}>
          <RichText text={en ? PRESETS_EN[preset].note : P0.note} />
        </div>
      </div>
    </Widget>
  );
}
