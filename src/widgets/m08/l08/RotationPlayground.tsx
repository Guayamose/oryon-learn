import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Button, Segmented, Toggle, Readout, Legend, RichText, useWidth, useNarrow, rng } from '@/widgets/kit';
import {
  avlBuild,
  balanceFactors,
  chainTree,
  dswSequence,
  findNode,
  heightOf,
  inorderNodes,
  layoutInorder,
  minHeight,
  perfectTree,
  px,
  randomTree,
  rotateUp,
  rotationInfo,
  sizeOf,
  type BNode,
} from './lib';

/*
  Interactivo 1 de m08-l08: rotaciones con un dedo.
  La columna de cada nodo es su rango en el orden simétrico, así que una rotación solo puede mover nodos en vertical.
  El clic en un nodo rota su arista con el padre. «Equilibrar» ejecuta la secuencia de Day, Stout y Warren paso a paso.
*/

type Preset = 'cadena' | 'aleatorio' | 'perfecto';

const buildPreset = (preset: Preset, n: number, seed: number): BNode | null => {
  if (preset === 'cadena') return chainTree(n);
  if (preset === 'perfecto') return perfectTree(1, n);
  return randomTree(n, rng(seed).uniform);
};

interface LastRot {
  x: number;
  parent: number;
  middle: number[];
  dir: 'right' | 'left';
  mid: number | null;
}

interface State {
  tree: BNode | null;
  rots: number;
  hist: { tree: BNode | null; rots: number; last: LastRot | null }[];
  last: LastRot | null;
}

const subtreeIds = (t: BNode | null): number[] => (t ? [t.id, ...subtreeIds(t.l), ...subtreeIds(t.r)] : []);

function useDepthTween(target: Map<number, number>, dur = 420): Map<number, number> {
  const [shown, setShown] = useState<Map<number, number>>(target);
  const ref = useRef<Map<number, number>>(target);
  useEffect(() => {
    const from = ref.current;
    const start = performance.now();
    let raf = 0;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const e = ease(t);
      const m = new Map<number, number>();
      target.forEach((v, k) => {
        const a = from.get(k) ?? v;
        m.set(k, a + (v - a) * e);
      });
      ref.current = m;
      setShown(m);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return shown;
}

const INITIAL_N = 11;

export default function RotationPlayground({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('cadena');
  const [n, setN] = useState(INITIAL_N);
  const [seed, setSeed] = useState(7);
  const [st, setSt] = useState<State>(() => ({ tree: chainTree(INITIAL_N), rots: 0, hist: [], last: null }));
  const [showBf, setShowBf] = useState(false);
  const [auto, setAuto] = useState<number[]>([]);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const reload = (p: Preset, nn: number, sd: number) => {
    setAuto([]);
    setSt({ tree: buildPreset(p, nn, sd), rots: 0, hist: [], last: null });
  };

  const rotate = (id: number) => {
    setSt((s) => {
      if (!s.tree) return s;
      const info = rotationInfo(s.tree, id);
      if (!info) return s;
      const x = findNode(s.tree, id) as BNode;
      const mid = info.dir === 'right' ? x.r : x.l;
      const last: LastRot = { x: id, parent: info.parentId, middle: subtreeIds(mid), dir: info.dir, mid: info.middleId };
      return { tree: rotateUp(s.tree, id), rots: s.rots + 1, hist: [...s.hist, { tree: s.tree, rots: s.rots, last: s.last }], last };
    });
  };

  useEffect(() => {
    if (!auto.length) return;
    const t = window.setTimeout(() => {
      rotate(auto[0]);
      setAuto((q) => q.slice(1));
    }, 620);
    return () => window.clearTimeout(t);
  }, [auto]);

  const undo = () => {
    setAuto([]);
    setSt((s) => {
      if (!s.hist.length) return s;
      const h = s.hist[s.hist.length - 1];
      return { tree: h.tree, rots: h.rots, hist: s.hist.slice(0, -1), last: h.last };
    });
  };

  const tree = st.tree;
  const nn = sizeOf(tree);
  const lay = useMemo(() => layoutInorder(tree), [tree]);
  const target = useMemo(() => {
    const m = new Map<number, number>();
    lay.forEach((v, k) => m.set(k, v.depth));
    return m;
  }, [lay]);
  const depthNow = useDepthTween(target);
  const bf = useMemo(() => balanceFactors(tree), [tree]);
  const h = heightOf(tree);
  const hMin = minHeight(nn);
  const violations = useMemo(() => {
    let c = 0;
    bf.forEach((b) => {
      if (Math.abs(b) > 1) c++;
    });
    return c;
  }, [bf]);
  const dsw = useMemo(() => dswSequence(tree).length, [tree]);
  // DSW parte siempre del árbol inicial del ejercicio: es una cifra de referencia que no cambia con tus rotaciones
  const startTree = st.hist.length ? st.hist[0].tree : tree;
  const dswFromStart = useMemo(() => dswSequence(startTree).length, [startTree]);
  const avl = useMemo(() => avlBuild(Array.from({ length: nn }, (_, i) => i + 1)), [nn]);
  const order = useMemo(() => inorderNodes(tree).map((x) => x.key), [tree]);
  const orderOk = order.every((k, i) => k === i + 1) && order.length === nn;

  // ---------- geometría ----------
  const m = { l: 12, r: 12, t: 22 };
  const plotW = w - m.l - m.r;
  const R = Math.max(7, Math.min(13, (plotW / Math.max(nn, 1)) * 0.42));
  const maxLevels = Math.max(nn - 1, 3);
  const dy = Math.max(15, Math.min(40, 290 / maxLevels));
  const treeBottom = m.t + maxLevels * dy + R + 4;
  const stripTop = treeBottom + 14;
  const stripH = narrow ? 22 : 26;
  const Hsvg = stripTop + stripH + 18;
  const colX = (rank: number) => px(m.l + ((rank + 0.5) / Math.max(nn, 1)) * plotW);
  const rowY = (d: number) => px(m.t + d * dy);

  const nodes = inorderNodes(tree);
  const middleSet = new Set(st.last ? st.last.middle : []);
  const edges: { a: BNode; b: BNode }[] = [];
  nodes.forEach((x) => {
    if (x.l) edges.push({ a: x, b: x.l });
    if (x.r) edges.push({ a: x, b: x.r });
  });
  const dOf = (id: number) => depthNow.get(id) ?? target.get(id) ?? 0;

  const reached = h === hMin;
  const msg = (() => {
    if (!st.last) return en ? 'Click a node to rotate its edge with its parent: the node rises and the parent moves down to the opposite side. Notice that no node moves horizontally.' : 'Haz clic en un nodo para rotar su arista con el padre: el nodo sube y el padre baja al lado contrario. Observa que ningún nodo se mueve en horizontal.';
    const l = st.last;
    const x = findNode(tree, l.x);
    const p = findNode(tree, l.parent);
    if (!x || !p) return '';
    const mid = l.mid === null ? (en ? 'an empty subtree' : 'un subárbol vacío') : (en ? `the subtree rooted at ${l.mid}` : `el subárbol de raíz ${l.mid}`);
    return en ? `Rotation to the ${l.dir}: ${x.key} rises and ${p.key} moves down to its ${l.dir}. ${mid[0].toUpperCase()}${mid.slice(1)} (in orange) moved from ${x.key} to ${p.key}; it is the only subtree that changes parent.` : `Rotación a la ${l.dir === 'right' ? 'derecha' : 'izquierda'}: ${x.key} sube y ${p.key} baja a su ${l.dir === 'right' ? 'derecha' : 'izquierda'}. ${mid[0].toUpperCase()}${mid.slice(1)} (en naranja) ha pasado de colgar de ${x.key} a colgar de ${p.key}; es lo único que cambia de padre.`;
  })();

  const busy = auto.length > 0;
  const fontSz = narrow ? 9.5 : 11.5;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setPreset('cadena');
        setN(INITIAL_N);
        setSeed(7);
        reload('cadena', INITIAL_N, 7);
      }}
      hint={en ? "Click a node to raise it above its parent. Try to bring the chain down to minimum height with as few rotations as possible, and compare with “Balance” (Day, Stout and Warren)." : "Haz clic en un nodo para subirlo sobre su padre. Intenta bajar la altura de la cadena a la mínima con las menos rotaciones posibles, y compara con «Equilibrar» (Day, Stout y Warren)."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Starting tree" : "Árbol de partida"}
            value={preset}
            onChange={(p) => {
              setPreset(p);
              reload(p, n, seed);
            }}
            options={[
              { value: 'cadena', label: en ? 'Chain' : 'Cadena' },
              { value: 'aleatorio', label: en ? 'Random' : 'Azar' },
              { value: 'perfecto', label: en ? 'Perfect' : 'Perfecto' },
            ]}
          />
          <Slider
            label={en ? "Number of keys" : "Número de claves"}
            value={n}
            min={5}
            max={15}
            step={1}
            onChange={(v) => {
              setN(v);
              reload(preset, v, seed);
            }}
            format={(v) => String(v)}
            color="var(--viz-1)"
          />
          {preset === 'aleatorio' && (
            <Button
              onClick={() => {
                const s = seed + 1;
                setSeed(s);
                reload('aleatorio', n, s);
              }}
            >
              {en ? 'Another insertion order' : 'Otro orden de inserción'}
            </Button>
          )}
          <Toggle label={en ? "Show balance factors" : "Mostrar factores de equilibrio"} checked={showBf} onChange={setShowBf} color="var(--viz-2)" />
          <Button variant="primary" onClick={() => setAuto(dswSequence(tree))} disabled={busy || dsw === 0}>
            {en ? 'Balance (Day, Stout, Warren)' : 'Equilibrar (Day, Stout, Warren)'}
          </Button>
          <Button onClick={busy ? () => setAuto([]) : undo} disabled={!st.hist.length && !busy}>
            {busy ? (en ? 'Stop' : 'Parar') : (en ? 'Undo' : 'Deshacer')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Height $h$ (edges)" : "Altura $h$ (aristas)"} value={String(h)} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Minimum possible height" : "Altura mínima posible"} value={String(hMin)} />
          <Readout label={en ? "Rotations performed" : "Rotaciones hechas"} value={String(st.rots)} color="var(--viz-2)" />
          <Readout label={en ? "Day, Stout, Warren from the initial tree" : "Day, Stout, Warren desde el árbol inicial"} value={`${dswFromStart} ${en ? 'rotations' : 'rotaciones'}`} />
          <Readout label={en ? "AVL inserting 1..n in order" : "AVL insertando 1..n en orden"} value={`${avl.rotations} ${en ? 'rotations' : 'rotaciones'}`} />
          <Readout label={en ? "Nodes violating AVL balance" : "Nodos que violan el equilibrio AVL"} value={String(violations)} color={violations ? 'var(--viz-8)' : undefined} />
          <Readout label={en ? "In-order traversal" : "Orden simétrico"} value={orderOk ? (en ? 'intact' : 'intacto') : (en ? 'BROKEN' : 'ROTO')} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Binary search tree whose nodes move only vertically during rotations" : "Árbol binario de búsqueda cuyos nodos solo se mueven en vertical al rotar"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* guías verticales hacia el orden simétrico */}
          {nodes.map((x) => {
            const cx = colX(lay.get(x.id)?.rank ?? 0);
            return <line key={`g${x.id}`} x1={cx} x2={cx} y1={px(rowY(dOf(x.id)) + R)} y2={stripTop} stroke="var(--viz-grid)" strokeWidth={1} strokeDasharray="2 3" />;
          })}
          {/* aristas */}
          {edges.map(({ a, b }) => {
            const ax = colX(lay.get(a.id)?.rank ?? 0);
            const bx = colX(lay.get(b.id)?.rank ?? 0);
            const hot = st.last && ((a.id === st.last.x && b.id === st.last.parent) || (b.id === st.last.x && a.id === st.last.parent));
            return (
              <line
                key={`e${a.id}-${b.id}`}
                x1={ax}
                y1={rowY(dOf(a.id))}
                x2={bx}
                y2={rowY(dOf(b.id))}
                stroke={hot ? 'var(--viz-1)' : 'var(--ink-3)'}
                strokeWidth={hot ? 3 : 1.5}
                opacity={hot ? 1 : 0.75}
              />
            );
          })}
          {/* nodos */}
          {nodes.map((x) => {
            const cx = colX(lay.get(x.id)?.rank ?? 0);
            const cy = rowY(dOf(x.id));
            const isX = st.last?.x === x.id;
            const inMid = middleSet.has(x.id);
            const b = bf.get(x.id) ?? 0;
            const bad = Math.abs(b) > 1;
            const isRoot = tree?.id === x.id;
            return (
              <g
                key={`n${x.id}`}
                onClick={() => !busy && rotate(x.id)}
                style={{ cursor: isRoot || busy ? 'default' : 'pointer' }}
                role="button"
                aria-label={isRoot ? (en ? `Node ${x.key}, the root` : `Nodo ${x.key}, la raíz`) : (en ? `Rotate node ${x.key} above its parent` : `Rotar el nodo ${x.key} sobre su padre`)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={px(R)}
                  fill={inMid ? 'color-mix(in srgb, var(--viz-2) 38%, var(--viz-surface))' : 'var(--viz-surface)'}
                  stroke={isX ? 'var(--viz-1)' : bad && showBf ? 'var(--viz-8)' : 'var(--ink-3)'}
                  strokeWidth={isX ? 3 : bad && showBf ? 2.5 : 1.5}
                />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: fontSz, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>
                  {x.key}
                </text>
                {showBf && (
                  <text x={px(cx + R + 1)} y={px(cy - R + 1)} textAnchor="start" style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: narrow ? 8.5 : 9.5, fill: bad ? 'var(--viz-8)' : 'var(--ink-3)', pointerEvents: 'none' }}>
                    {b > 0 ? `+${b}` : b < 0 ? `−${-b}` : '0'}
                  </text>
                )}
              </g>
            );
          })}
          {/* orden simétrico */}
          <text x={m.l} y={px(stripTop - 4)} style={{ font: '600 0.72rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'In-order traversal (never changes)' : 'Orden simétrico (nunca cambia)'}
          </text>
          {order.map((k, i) => {
            const cw = plotW / Math.max(nn, 1);
            const cx = colX(i);
            return (
              <g key={`s${k}`}>
                <rect x={px(cx - cw / 2 + 1)} y={px(stripTop + 2)} width={px(cw - 2)} height={stripH} rx={4} fill="var(--surface-sunken)" stroke="var(--viz-grid)" />
                <text x={cx} y={px(stripTop + 2 + stripH / 2)} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: fontSz, fill: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
                  {k}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'node that just rose' : 'nodo que acaba de subir', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'subtree that changes parent' : 'subárbol que cambia de padre', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'balance factor outside $\\{-1, 0, 1\\}$' : 'factor de equilibrio fuera de $\\{-1, 0, 1\\}$', color: 'var(--viz-8)', kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem', minHeight: '3.1em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={msg} />
          {reached && nn > 2 && <span style={{ color: 'var(--ink-3)' }}>{en ? ` Minimum height reached (${hMin}) with ${st.rots} rotations.` : ` Altura mínima alcanzada (${hMin}) con ${st.rots} rotaciones.`}</span>}
        </div>
      </div>
    </Widget>
  );
}
