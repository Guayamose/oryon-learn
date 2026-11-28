import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Button, Readout, Segmented, Select, Player, useStepper, RichText, useWidth, useNarrow, rng, r2 } from '@/widgets/kit';
import {
  MATH_FONT,
  T,
  preorder,
  inorder,
  postorder,
  btSize,
  btHeight,
  oneChild,
  btSame,
  layoutBT,
  eulerTour,
  rebuildCalls,
  allFromPrePost,
  type BT,
  type TourKind,
} from './lib';

/*
  Interactivo 3 de m01-l15: recorridos y reconstrucción de un árbol binario.
  Pregunta: ¿qué pares de recorridos determinan el árbol?
  «Recorrer» anima el paseo por el contorno del árbol: cada nodo se toca tres veces (por la izquierda, por debajo y por
  la derecha) y cada contacto escribe la clave en el preorden, el inorden o el postorden. «Preorden + inorden» y
  «postorden + inorden» reconstruyen el árbol paso a paso: la raíz sale del primer (o último) elemento y su posición en
  el inorden parte el resto en subárbol izquierdo y derecho. Las columnas del dibujo son las posiciones del inorden, así
  que la partición se ve como una franja vertical. «Preorden + postorden» enseña todos los árboles con los mismos dos
  recorridos: 2^k, con k el número de nodos con un único hijo.
*/

type Mode = 'tour' | 'prein' | 'postin' | 'prepost';
type PresetKey = 'unico' | 'lleno' | 'zigzag' | 'random';

const PRESETS: Record<Exclude<PresetKey, 'random'>, { label: string; t: BT }> = {
  unico: { label: 'Con hijos únicos', t: T('E', T('B', T('H'), T('A', T('F'))), T('C', null, T('G', T('D')))) },
  lleno: { label: 'Lleno (0 o 2 hijos)', t: T('C', T('A', T('E'), T('G')), T('F', T('B', T('H'), T('I')), T('D'))) },
  zigzag: { label: 'Zigzag', t: T('A', T('B', null, T('C', T('D', null, T('E'))))) },
};

const LETTERS = 'ABCDEFGHI';

function randomBT(seed: number): BT {
  const r = rng(seed).uniform;
  const n = 6 + Math.floor(r() * 4);
  // forma: árbol binario de búsqueda de una permutación aleatoria; claves: letras barajadas
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  type N = { v: number; l: N | null; r: N | null };
  let root: N | null = null;
  const ins = (t: N | null, v: number): N => (!t ? { v, l: null, r: null } : v < t.v ? { ...t, l: ins(t.l, v) } : { ...t, r: ins(t.r, v) });
  for (const v of perm) root = ins(root, v);
  const lab = LETTERS.slice(0, n).split('');
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [lab[i], lab[j]] = [lab[j], lab[i]];
  }
  const conv = (t: N | null): BT | null => (t ? T(lab[t.v], conv(t.l), conv(t.r)) : null);
  return conv(root)!;
}

const C_PRE = 'var(--viz-1)';
const C_IN = 'var(--viz-3)';
const C_POST = 'var(--viz-2)';
const KIND_COLOR: Record<TourKind, string> = { pre: C_PRE, in: C_IN, post: C_POST };
const KIND_NAME: Record<TourKind, string> = { pre: 'preorden', in: 'inorden', post: 'postorden' };
// los subárboles usan colores distintos de los de los tres recorridos (azul, aguamarina, naranja)
const C_LEFT = 'var(--viz-4)';
const C_RIGHT = 'var(--viz-7)';

export default function TraversalReconstruction({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('unico');
  const [tree, setTree] = useState<BT>(PRESETS.unico.t);
  const [mode, setMode] = useState<Mode>('prein');
  const [seed, setSeed] = useState(5);
  const [hover, setHover] = useState<number | null>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>(560);
  const narrow = useNarrow();

  const n = btSize(tree);
  const pre = useMemo(() => preorder(tree), [tree]);
  const ino = useMemo(() => inorder(tree), [tree]);
  const post = useMemo(() => postorder(tree), [tree]);
  const lay = useMemo(() => layoutBT(tree), [tree]);
  const h = btHeight(tree);
  const tour = useMemo(() => eulerTour(tree), [tree]);
  const calls = useMemo(() => (mode === 'postin' ? rebuildCalls('post', post, ino) : rebuildCalls('pre', pre, ino)), [mode, pre, post, ino]);
  const family = useMemo(() => (mode === 'prepost' ? allFromPrePost(pre, post) : []), [mode, pre, post]);
  const single = useMemo(() => oneChild(tree), [tree]);

  const total = mode === 'tour' ? tour.length + 1 : mode === 'prepost' ? 1 : n + 1;
  const stepper = useStepper(total, { interval: mode === 'tour' ? 450 : 1300 });
  const s = Math.min(stepper.step, total - 1);
  // estado inicial instructivo: la primera llamada ya parte el inorden en los dos subárboles
  useEffect(() => {
    stepper.setStep(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = (t: BT, p: PresetKey) => {
    setTree(t);
    setPreset(p);
    setHover(null);
    stepper.reset();
  };
  const reset = () => {
    load(PRESETS.unico.t, 'unico');
    setMode('prein');
    setSeed(5);
    stepper.setStep(1);
  };

  // geometría: columnas = posición en el inorden
  const labelW = narrow ? 40 : 52;
  const colW = Math.min(54, (W - labelW - 12) / n);
  const X = (col: number) => r2(labelW + colW * (col + 0.5));
  const gap = narrow ? 50 : 56;
  const R = Math.min(15, colW * 0.36);
  const top = 26;
  const treeBottom = top + h * gap + R + 16;
  const rowH = Math.min(30, colW * 0.9);
  const rows: { key: string; label: string; color: string }[] =
    mode === 'tour'
      ? [
          { key: 'pre', label: 'pre', color: C_PRE },
          { key: 'in', label: 'in', color: C_IN },
          { key: 'post', label: 'post', color: C_POST },
        ]
      : mode === 'prein'
        ? [
            { key: 'pre', label: 'pre', color: C_PRE },
            { key: 'in', label: 'in', color: C_IN },
          ]
        : mode === 'postin'
          ? [
              { key: 'post', label: 'post', color: C_POST },
              { key: 'in', label: 'in', color: C_IN },
            ]
          : [
              { key: 'pre', label: 'pre', color: C_PRE },
              { key: 'post', label: 'post', color: C_POST },
            ];
  const rowY = (i: number) => r2(treeBottom + 8 + i * (rowH + 8));
  const H = rowY(rows.length) + 4;
  const P = (k: string): [number, number] => {
    const p = lay.get(k)!;
    return [X(p.col), r2(top + p.depth * gap)];
  };

  // estado del recorrido de Euler
  const tourDone = mode === 'tour' ? tour.slice(0, s) : [];
  const tourCur = mode === 'tour' && s > 0 ? tour[s - 1] : null;
  const flagPos = (k: string, kind: TourKind): [number, number] => {
    const [x, y] = P(k);
    const d = R + 7;
    return kind === 'pre' ? [r2(x - d * 0.86), r2(y - d * 0.5)] : kind === 'in' ? [x, r2(y + d)] : [r2(x + d * 0.86), r2(y - d * 0.5)];
  };
  const contour = tour.map((e) => flagPos(e.k, e.kind));

  // estado de la reconstrucción
  const isRebuild = mode === 'prein' || mode === 'postin';
  const built = isRebuild ? new Set(calls.slice(0, s).map((c) => c.root)) : new Set(pre);
  const cur = isRebuild && s > 0 ? calls[s - 1] : null;

  const seqRow = mode === 'postin' ? post : pre;
  const cellState = (row: string, i: number): { fill: string; text: string; show: boolean; ring?: string } => {
    const base = { fill: 'var(--surface)', text: 'var(--ink)', show: true };
    if (mode === 'tour') {
      const list = tourDone.filter((e) => e.kind === row);
      const show = i < list.length;
      const isNew = tourCur && tourCur.kind === row && i === list.length - 1;
      return { fill: isNew ? `color-mix(in srgb, ${KIND_COLOR[row as TourKind]} 26%, var(--surface))` : 'var(--surface)', text: 'var(--ink)', show, ring: isNew ? KIND_COLOR[row as TourKind] : undefined };
    }
    if (!cur) return base;
    if (row === 'in') {
      const [a, b] = cur.ino;
      const r = a + cur.nl;
      if (i < a || i >= b) return { ...base, text: 'var(--ink-3)' };
      if (i === r) return { fill: 'color-mix(in srgb, var(--accent) 30%, var(--surface))', text: 'var(--ink)', show: true, ring: 'var(--accent)' };
      return { fill: `color-mix(in srgb, ${i < r ? C_LEFT : C_RIGHT} 20%, var(--surface))`, text: 'var(--ink)', show: true };
    }
    const [a, b] = cur.seq;
    if (i < a || i >= b) return { ...base, text: 'var(--ink-3)' };
    const rootIdx = mode === 'prein' ? a : b - 1;
    if (i === rootIdx) return { fill: 'color-mix(in srgb, var(--accent) 30%, var(--surface))', text: 'var(--ink)', show: true, ring: 'var(--accent)' };
    const leftStart = mode === 'prein' ? a + 1 : a;
    const inLeft = i >= leftStart && i < leftStart + cur.nl;
    return { fill: `color-mix(in srgb, ${inLeft ? C_LEFT : C_RIGHT} 20%, var(--surface))`, text: 'var(--ink)', show: true };
  };
  const rowData = (key: string) => (key === 'pre' ? pre : key === 'in' ? ino : post);

  const narrative = (() => {
    if (en) {
      if (mode === 'tour') {
        if (!tourCur) return 'A counterclockwise walk around the tree from its root touches every node three times: from the left, below, and from the right.';
        return `Contact **${tourCur.kind === 'pre' ? 'from the left' : tourCur.kind === 'in' ? 'from below' : 'from the right'}** with ${tourCur.k}: write it in ${tourCur.kind === 'pre' ? 'preorder' : tourCur.kind === 'in' ? 'inorder' : 'postorder'}.`;
      }
      if (mode === 'prepost') {
        if (family.length === 1) return 'Every node has 0 or 2 children: preorder and postorder suffice, and only one tree is possible.';
        return `Nodes with a single child: ${single.join(', ')}. In preorder the child follows its parent; in postorder it precedes it. Nothing says whether the child is left or right: ${single.length === 1 ? '2 trees' : `$2^{${single.length}} = ${family.length}$ trees`} share both traversals.`;
      }
      if (!cur) return `Step 0: no nodes built. The root is the ${mode === 'prein' ? 'first preorder element' : 'last postorder element'}.`;
      const [a, b] = cur.ino, r = a + cur.nl, left = ino.slice(a, r).join(' '), right = ino.slice(r + 1, b).join(' ');
      const where = mode === 'prein' ? 'first in its preorder segment' : 'last in its postorder segment';
      if (b - a === 1) return `Root **${cur.root}** (${where}). Its inorder segment contains only itself: it is a leaf.`;
      return `Root **${cur.root}** (${where}). In inorder it leaves ${cur.nl ? `${left} on its left` : 'an empty left side'} and ${b - r - 1 ? `${right} on its right` : 'an empty right side'}: these sizes also split the ${mode === 'prein' ? 'preorder' : 'postorder'} segment.`;
    }
    if (mode === 'tour') {
      if (!tourCur) return 'Un paseo por el contorno del árbol, en sentido antihorario desde la raíz, toca cada nodo tres veces: por la izquierda, por debajo y por la derecha.';
      return `Contacto **${tourCur.kind === 'pre' ? 'por la izquierda' : tourCur.kind === 'in' ? 'por debajo' : 'por la derecha'}** con ${tourCur.k}: se escribe en el ${KIND_NAME[tourCur.kind]}.`;
    }
    if (mode === 'prepost') {
      if (family.length === 1) return 'Todos los nodos tienen 0 o 2 hijos: el preorden y el postorden bastan y solo hay un árbol posible.';
      return `Nodos con un único hijo: ${single.join(', ')}. En el preorden, el hijo va justo detrás del padre; en el postorden, justo delante. Nada dice si es hijo izquierdo o derecho: ${single.length === 1 ? '2 árboles' : `$2^{${single.length}} = ${family.length}$ árboles`} tienen los mismos dos recorridos.`;
    }
    if (!cur) return `Paso 0: ningún nodo construido. La raíz es el ${mode === 'prein' ? 'primer elemento del preorden' : 'último elemento del postorden'}.`;
    const [a, b] = cur.ino;
    const r = a + cur.nl;
    const left = ino.slice(a, r).join(' ');
    const right = ino.slice(r + 1, b).join(' ');
    const where = mode === 'prein' ? 'primera de su tramo del preorden' : 'última de su tramo del postorden';
    if (b - a === 1) return `Raíz **${cur.root}** (${where}). Su tramo del inorden solo la contiene a ella: es una hoja.`;
    return `Raíz **${cur.root}** (${where}). En el inorden deja ${cur.nl ? `a su izquierda ${left}` : 'la izquierda vacía'} y ${b - r - 1 ? `a su derecha ${right}` : 'la derecha vacía'}: esos tamaños parten también el tramo del ${mode === 'prein' ? 'preorden' : 'postorden'}.`;
  })();

  const finished = isRebuild && s === n;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Choose a mode and play. In “Preorder + postorder”, compare the trees in the gallery: how do they differ?' : 'Elige un modo y reproduce. En «Preorden + postorden», compara los árboles de la galería: ¿en qué se diferencian?'}
      controls={
        <>
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => {
              setMode(m);
              stepper.reset();
            }}
            options={[
              { value: 'tour', label: en ? 'Traverse' : 'Recorrer' },
              { value: 'prein', label: 'Pre + in' },
              { value: 'postin', label: 'Post + in' },
              { value: 'prepost', label: 'Pre + post' },
            ]}
          />
          <Select
            label={en ? 'Tree' : 'Árbol'}
            value={preset}
            onChange={(p) => {
              if (p === 'random') return;
              load(PRESETS[p].t, p);
            }}
            options={[
              ...(Object.keys(PRESETS) as Exclude<PresetKey, 'random'>[]).map((k) => ({ value: k as PresetKey, label: en ? ({ unico: 'With single children', lleno: 'Full (0 or 2 children)', zigzag: 'Zigzag' } as const)[k] : PRESETS[k].label })),
              ...(preset === 'random' ? [{ value: 'random' as PresetKey, label: en ? 'Random' : 'Aleatorio' }] : []),
            ]}
          />
          <Button
            onClick={() => {
              const sd = seed + 1;
              setSeed(sd);
              load(randomBT(sd), 'random');
            }}
          >
            {en ? 'Random tree' : 'Árbol aleatorio'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'preorder' : 'preorden'} value={pre.join(' ')} color={C_PRE} />
          <Readout label={en ? 'inorder' : 'inorden'} value={ino.join(' ')} color={C_IN} />
          <Readout label={en ? 'postorder' : 'postorden'} value={post.join(' ')} color={C_POST} />
          <Readout label={en ? 'nodes with one child' : 'nodos con un solo hijo'} value={single.length ? `${single.length} (${single.join(', ')})` : '0'} />
          {mode === 'prepost' && <Readout label={en ? 'trees with these pre and post orders' : 'árboles con ese pre y post'} value={String(family.length)} emphasis />}
        </>
      }
    >
      {mode !== 'prepost' && <Player locale={locale} stepper={stepper} label={(k) => (mode === 'tour' ? `${k} / ${tour.length}` : k === 0 ? (en ? 'start' : 'inicio') : `${k} ${en ? 'of' : 'de'} ${n} ${en ? 'nodes' : 'nodos'}`)} />}
      <div ref={boxRef} style={{ width: '100%', marginTop: '0.3rem' }}>
        <svg width={W} height={H} role="img" aria-label={en ? `Binary tree with preorder ${pre.join(' ')}, inorder ${ino.join(' ')} and postorder ${post.join(' ')}` : `Árbol binario con preorden ${pre.join(' ')}, inorden ${ino.join(' ')} y postorden ${post.join(' ')}`} style={{ display: 'block' }}>
          {/* franja del subárbol en curso */}
          {cur &&
            (() => {
              const [a, b] = cur.ino;
              const r = a + cur.nl;
              const y0 = r2(top + cur.depth * gap - R - 6);
              const y1 = r2(treeBottom - 4);
              const x = (c: number) => r2(labelW + colW * c);
              return (
                <g>
                  {cur.nl > 0 && <rect x={x(a)} y={y0} width={r2(colW * cur.nl)} height={r2(y1 - y0)} fill={C_LEFT} opacity={0.1} rx={6} />}
                  {b - r - 1 > 0 && <rect x={x(r + 1)} y={y0} width={r2(colW * (b - r - 1))} height={r2(y1 - y0)} fill={C_RIGHT} opacity={0.12} rx={6} />}
                  <rect x={x(a)} y={y0} width={r2(colW * (b - a))} height={r2(y1 - y0)} fill="none" stroke="var(--ink-3)" strokeDasharray="4 3" rx={6} />
                  <line x1={X(r)} y1={y0} x2={X(r)} y2={r2(H - 2)} stroke="var(--accent)" strokeWidth={1.25} strokeDasharray="2 3" opacity={0.7} />
                </g>
              );
            })()}
          {/* contorno del recorrido de Euler */}
          {mode === 'tour' && (
            <>
              <polyline points={contour.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" opacity={0.6} />
              {s > 0 && <polyline points={contour.slice(0, s).map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeLinejoin="round" />}
            </>
          )}
          {/* aristas */}
          {[...lay.entries()].map(([k, p]) => {
            if (!p.parent) return null;
            const show = built.has(k) && built.has(p.parent);
            const [x1, y1] = P(p.parent);
            const [x2, y2] = P(k);
            // lo que aún no se ha reconstruido se insinúa en gris discontinuo
            return <line key={`e${k}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={show ? 'var(--ink-2)' : 'var(--ink-3)'} strokeWidth={show ? 1.75 : 1} strokeDasharray={show ? undefined : '3 4'} opacity={show ? 1 : 0.45} />;
          })}
          {/* nodos */}
          {[...lay.keys()].map((k) => {
            if (!built.has(k)) {
              const [gx, gy] = P(k);
              return <circle key={`g${k}`} cx={gx} cy={gy} r={R} fill="none" stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" opacity={0.55} />;
            }
            const [x, y] = P(k);
            const isCur = cur?.root === k || tourCur?.k === k;
            const amb = mode === 'prepost' && single.includes(k);
            return (
              <g key={`n${k}`}>
                {amb && <circle cx={x} cy={y} r={R + 5} fill="none" stroke="var(--viz-8)" strokeWidth={1.75} strokeDasharray="3 3" />}
                {isCur && <circle cx={x} cy={y} r={R + 5} fill="none" stroke={tourCur ? KIND_COLOR[tourCur.kind] : 'var(--accent)'} strokeWidth={2.5} />}
                <circle cx={x} cy={y} r={R} fill={isCur ? 'color-mix(in srgb, var(--accent) 22%, var(--surface))' : 'var(--surface)'} stroke="var(--ink-2)" strokeWidth={1.75} />
                <text x={x} y={r2(y + R * 0.36)} textAnchor="middle" style={{ font: `${Math.round(R * 1.05)}px ${MATH_FONT}`, fill: 'var(--ink)' }}>
                  {k}
                </text>
              </g>
            );
          })}
          {/* banderas del recorrido */}
          {mode === 'tour' &&
            tour.map((e, i) => {
              const [fx, fy] = flagPos(e.k, e.kind);
              const done = i < s;
              const now = i === s - 1;
              return <circle key={`f${i}`} cx={fx} cy={fy} r={now ? 5.5 : 3.5} fill={done ? KIND_COLOR[e.kind] : 'var(--surface)'} stroke={KIND_COLOR[e.kind]} strokeWidth={1.5} />;
            })}
          {/* filas de recorridos */}
          {rows.map((row, ri) => {
            const data = rowData(row.key);
            const y = rowY(ri);
            return (
              <g key={row.key}>
                <text x={labelW - 8} y={r2(y + rowH * 0.66)} textAnchor="end" style={{ font: '650 12px var(--font-sans)', fill: row.color }}>
                  {row.label}
                </text>
                {data.map((k, i) => {
                  const st = cellState(row.key, i);
                  const x = r2(labelW + colW * i + 2);
                  return (
                    <g key={`${row.key}${i}`}>
                      <rect x={x} y={y} width={r2(colW - 4)} height={rowH} rx={5} fill={st.fill} stroke={st.ring ?? 'var(--line-strong)'} strokeWidth={st.ring ? 2 : 1} />
                      {st.show && (
                        <text x={r2(x + (colW - 4) / 2)} y={r2(y + rowH * 0.68)} textAnchor="middle" style={{ font: `${Math.round(Math.min(17, rowH * 0.6))}px ${MATH_FONT}`, fill: st.text }}>
                          {k}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ minHeight: '2.8rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0.15rem 0.25rem' }}>
        <RichText text={narrative} />
        {finished && (
          <div style={{ color: 'var(--success-ink)', fontWeight: 650, marginTop: '0.2rem' }}>{en ? '✓ Reconstructed: it matches the original tree, and there was no choice.' : '✓ Reconstruido: coincide con el árbol original, y no había ninguna elección posible.'}</div>
        )}
      </div>
      {mode === 'prepost' && (
        <div style={{ marginTop: '0.4rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${narrow ? 92 : 112}px, 1fr))`, gap: '0.4rem' }}>
            {family.slice(0, 16).map((t, i) => (
              <Thumb key={i} t={t} original={btSame(t, tree)} active={hover === i} onHover={(v) => setHover(v ? i : null)} amb={single} locale={locale} />
            ))}
          </div>
          {family.length > 16 && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginTop: '0.3rem' }}>{en ? `and ${family.length - 16} more` : `y ${family.length - 16} más`}</div>}
        </div>
      )}
    </Widget>
  );
}

function Thumb({ t, original, active, onHover, amb, locale }: { t: BT; original: boolean; active: boolean; onHover: (v: boolean) => void; amb: string[]; locale: Locale }) {
  const lay = layoutBT(t);
  const n = lay.size;
  const h = btHeight(t);
  const w = 104;
  const cw = (w - 8) / n;
  const gap = Math.min(18, 70 / Math.max(1, h));
  const H = 16 + h * gap + 12;
  const P = (k: string): [number, number] => {
    const p = lay.get(k)!;
    return [r2(4 + cw * (p.col + 0.5)), r2(10 + p.depth * gap)];
  };
  return (
    <div
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      style={{
        border: `${original ? 2 : 1}px solid ${original ? 'var(--accent)' : active ? 'var(--ink-3)' : 'var(--line)'}`,
        borderRadius: 8,
        background: 'var(--surface)',
        padding: '0.2rem',
        minWidth: 0,
      }}
    >
      <svg viewBox={`0 0 ${w} ${r2(H)}`} width="100%" role="img" aria-label={`${locale === 'en' ? 'Tree with inorder' : 'Árbol con inorden'} ${inorder(t).join(' ')}`} style={{ display: 'block' }}>
        {[...lay.entries()].map(([k, p]) => {
          if (!p.parent) return null;
          const [x1, y1] = P(p.parent);
          const [x2, y2] = P(k);
          return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink-2)" strokeWidth={1.2} />;
        })}
        {[...lay.keys()].map((k) => {
          const [x, y] = P(k);
          return (
            <g key={`n${k}`}>
              <circle cx={x} cy={y} r={6.5} fill="var(--surface)" stroke={amb.includes(k) ? 'var(--viz-8)' : 'var(--ink-2)'} strokeWidth={1.2} />
              <text x={x} y={r2(y + 3)} textAnchor="middle" style={{ font: `8.5px ${MATH_FONT}`, fill: 'var(--ink)' }}>
                {k}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ fontSize: '0.68rem', color: original ? 'var(--accent)' : 'var(--ink-3)', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>{original ? 'original' : `in: ${inorder(t).join('')}`}</div>
    </div>
  );
}
