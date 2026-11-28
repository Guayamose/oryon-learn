import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, ControlGroup, Readout, Callout, RichText, Player, useStepper, useWidth, rng } from '@/widgets/kit';
import { px, fromParents, rootAt, layoutTree, misSteps, reroot, bruteDistSums } from './lib';

/*
  Interactivo 2 de m08-l16: «Valores que suben y bajan por un árbol».
  Pregunta: ¿qué información tiene que subir de cada hijo para decidir en el padre, y cómo se obtiene la respuesta
  para todas las raíces a la vez sin repetir n veces el cálculo?
  Modo «Conjunto independiente»: el postorden sube el par (con v, sin v) y al final se reconstruye el conjunto.
  Modo «Rerooting»: la primera pasada sube (peso del subárbol, suma dentro del subárbol); la segunda baja la respuesta
  completa de padre a hijo con una fórmula de O(1) por arista. Las barras muestran la respuesta para cada raíz.
*/

const C_IN = 'var(--viz-1)';
const C_OUT = 'var(--viz-7)';
const C_UP = 'var(--viz-2)';
const C_DOWN = 'var(--viz-3)';
const C_CUR = 'var(--viz-5)';
const C_BEST = 'var(--viz-6)';

type Mode = 'mis' | 'reroot';

const PAR0 = [-1, 0, 0, 0, 1, 1, 2, 3, 3, 6, 6];
const W0 = [3, 4, 2, 5, 6, 1, 5, 2, 4, 3, 3];
const MAXN = 15;

const txt = { fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' as const };

export default function TreeDpFlow({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [par, setPar] = useState<number[]>(PAR0);
  const [w, setW] = useState<number[]>(W0);
  const [mode, setMode] = useState<Mode>('mis');
  const [root, setRoot] = useState(0);
  const [pick, setPick] = useState(0);
  const [seed, setSeed] = useState(3);
  const [wrapRef, Wd] = useWidth<HTMLDivElement>(600, 300);

  const n = w.length;
  const tree = useMemo(() => fromParents(par, w), [par, w]);
  const R = useMemo(() => rootAt(tree, root), [tree, root]);
  const lay = useMemo(() => layoutTree(R), [R]);
  const mis = useMemo(() => misSteps(tree, R), [tree, R]);
  const rr = useMemo(() => reroot(tree, R), [tree, R]);
  const brute = useMemo(() => bruteDistSums(tree), [tree]);

  const total = mode === 'mis' ? n + 1 : 2 * n + 1;
  const stepper = useStepper(total, { interval: 700, startAtEnd: true });
  const step = Math.min(stepper.step, total - 1);
  const done = step >= total - 1;

  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(10 * MAXN);
  };

  // ---------- estado de la animación ----------
  let cur = -1;
  let phase: 'up' | 'down' | 'end' = 'end';
  if (mode === 'mis') {
    if (step < n) {
      cur = R.post[step];
      phase = 'up';
    }
  } else if (step < n) {
    cur = R.post[step];
    phase = 'up';
  } else if (step < 2 * n) {
    cur = R.pre[step - n];
    phase = 'down';
  }
  const upKnown = new Set<number>(mode === 'mis' ? R.post.slice(0, Math.min(step + 1, n)) : R.post.slice(0, Math.min(step + 1, n)));
  const downKnown = new Set<number>(mode === 'reroot' && step >= n ? R.pre.slice(0, Math.min(step - n + 1, n)) : []);

  const misVal = Math.max(mis.inc[R.root], mis.exc[R.root]);
  const totalW = w.reduce((s, v) => s + v, 0);
  const minAns = Math.min(...rr.ans);
  const bestRoots = rr.ans.map((v, i) => (v === minAns ? i : -1)).filter((i) => i >= 0);
  const agree = rr.ans.every((v, i) => v === brute[i]);

  // ---------- edición ----------
  const resetAnim = () => toEnd();
  const addChild = () => {
    if (n >= MAXN) return;
    setPar([...par, pick]);
    setW([...w, 1 + ((n * 5) % 9)]);
    resetAnim();
  };
  const removeSubtree = () => {
    if (pick === 0) return;
    // nodos del subárbol de pick en el árbol estructural (raíz 0)
    const kill = new Set<number>([pick]);
    let changed = true;
    while (changed) {
      changed = false;
      par.forEach((p, v) => {
        if (p >= 0 && kill.has(p) && !kill.has(v)) {
          kill.add(v);
          changed = true;
        }
      });
    }
    const keep = par.map((_, v) => v).filter((v) => !kill.has(v));
    const idx = new Map(keep.map((v, i) => [v, i]));
    setPar(keep.map((v) => (par[v] < 0 ? -1 : (idx.get(par[v]) as number))));
    setW(keep.map((v) => w[v]));
    setPick(idx.get(par[pick]) ?? 0);
    if (kill.has(root)) setRoot(0);
    else setRoot(idx.get(root) ?? 0);
    resetAnim();
  };
  const randomTree = () => {
    const r = rng(seed * 104729 + 7);
    const nn = r.int(9, 13);
    const pp = [-1];
    for (let v = 1; v < nn; v++) pp.push(r.int(Math.max(0, v - 5), v - 1));
    setPar(pp);
    setW(Array.from({ length: nn }, () => r.int(1, 9)));
    setSeed(seed + 1);
    setRoot(0);
    setPick(0);
    resetAnim();
  };

  // ---------- geometría ----------
  const W = Wd;
  const mX = 10;
  const topY = 46;
  const slotW = (W - 2 * mX) / lay.slots;
  const r = Math.max(9, Math.min(15, slotW * 0.3));
  const rowH = Math.max(58, r * 2 + 34);
  const treeH = topY + lay.maxDepth * rowH + r + 30;
  const barsTop = treeH + 18;
  const barsH = mode === 'reroot' ? 92 : 0;
  const H = barsTop + barsH + (mode === 'reroot' ? 8 : -10);
  const pos = (v: number) => ({ x: px(mX + (lay.x[v] + 0.5) * slotW), y: px(topY + R.depth[v] * rowH) });

  // fórmula del paso actual
  const formula = (() => {
    if (en) {
      if (cur < 0) {
        if (mode === 'mis') return `Root ${R.root}: $\\max(\\text{in}, \\text{out}) = \\max(${mis.inc[R.root]}, ${mis.exc[R.root]}) = ${misVal}$. Reconstruct top-down: if the parent is in the set, the child is out; otherwise the child takes the maximizing option.`;
        return `Best root: ${bestRoots.join(' and ')}, with $S = ${minAns}$. Each node is calculated from its parent using one subtraction and one addition: $2(n-1)$ edge visits versus $n(n-1)$ for a traversal from each node.`;
      }
      const ch = R.children[cur];
      if (mode === 'mis') {
        if (ch.length === 0) return `Leaf ${cur}: $\\text{in}(${cur}) = w_{${cur}} = ${w[cur]}$, $\\text{out}(${cur}) = 0$.`;
        const a = ch.map((c) => mis.exc[c]).join(' + ');
        const b = ch.map((c) => `\\max(${mis.inc[c]}, ${mis.exc[c]})`).join(' + ');
        return `Node ${cur}: $\\text{in} = ${w[cur]} + ${a} = ${mis.inc[cur]}$ (its children out); $\\text{out} = ${b} = ${mis.exc[cur]}$.`;
      }
      if (phase === 'up') {
        if (ch.length === 0) return `Upward, leaf ${cur}: $W = ${w[cur]}$, $D = 0$.`;
        const dsum = ch.map((c) => `(${rr.down[c]} + ${rr.W[c]})`).join(' + ');
        return `Upward, node ${cur}: $W = ${rr.W[cur]}$, $D = ${dsum} = ${rr.down[cur]}$: each node in a child's subtree is one edge farther away.`;
      }
      if (cur === R.root) return `Downward, root ${cur}: its answer is its $D$, because its subtree is the whole tree: $S(${cur}) = ${rr.ans[cur]}$.`;
      const p = R.parent[cur];
      return `Downward, node ${cur}: $S(${cur}) = S(${p}) - W_{${cur}} + (W - W_{${cur}}) = ${rr.ans[p]} - ${rr.W[cur]} + ${totalW - rr.W[cur]} = ${rr.ans[cur]}$.`;
    }
    if (cur < 0) {
      if (mode === 'mis')
        return `Raíz ${R.root}: $\\max(\\text{con}, \\text{sin}) = \\max(${mis.inc[R.root]}, ${mis.exc[R.root]}) = ${misVal}$. Reconstrucción de arriba abajo: si el padre está en el conjunto, el hijo no; si no, el hijo toma la opción que dio el máximo.`;
      return `Mejor raíz: ${bestRoots.join(' y ')}, con $S = ${minAns}$. Cada nodo se ha calculado con una resta y una suma a partir de su padre: $2(n-1)$ visitas de arista en total, frente a $n(n-1)$ de lanzar un recorrido desde cada nodo.`;
    }
    const ch = R.children[cur];
    if (mode === 'mis') {
      if (ch.length === 0) return `Hoja ${cur}: $\\text{con}(${cur}) = w_{${cur}} = ${w[cur]}$, $\\text{sin}(${cur}) = 0$.`;
      const a = ch.map((c) => mis.exc[c]).join(' + ');
      const b = ch.map((c) => `\\max(${mis.inc[c]}, ${mis.exc[c]})`).join(' + ');
      return `Nodo ${cur}: $\\text{con} = ${w[cur]} + ${a} = ${mis.inc[cur]}$ (sus hijos fuera); $\\text{sin} = ${b} = ${mis.exc[cur]}$.`;
    }
    if (phase === 'up') {
      if (ch.length === 0) return `Subida, hoja ${cur}: $W = ${w[cur]}$, $D = 0$.`;
      const dsum = ch.map((c) => `(${rr.down[c]} + ${rr.W[c]})`).join(' + ');
      return `Subida, nodo ${cur}: $W = ${rr.W[cur]}$, $D = ${dsum} = ${rr.down[cur]}$: cada nodo del subárbol de un hijo queda a una arista más.`;
    }
    if (cur === R.root) return `Bajada, raíz ${cur}: su respuesta es su $D$, porque su subárbol es todo el árbol: $S(${cur}) = ${rr.ans[cur]}$.`;
    const p = R.parent[cur];
    return `Bajada, nodo ${cur}: $S(${cur}) = S(${p}) - W_{${cur}} + (W - W_{${cur}}) = ${rr.ans[p]} - ${rr.W[cur]} + ${totalW - rr.W[cur]} = ${rr.ans[cur]}$.`;
  })();

  const label = (v: number) => {
    if (mode === 'mis') {
      if (!upKnown.has(v)) return null;
      return { a: String(mis.inc[v]), b: String(mis.exc[v]), ca: C_IN, cb: C_OUT };
    }
    if (downKnown.has(v)) return { a: `S ${rr.ans[v]}`, b: null, ca: C_DOWN, cb: C_DOWN };
    if (!upKnown.has(v)) return null;
    return { a: `W ${rr.W[v]}`, b: `D ${rr.down[v]}`, ca: C_UP, cb: C_UP };
  };

  const chosen = mode === 'mis' && done ? mis.chosen : null;
  const maxAns = Math.max(1, ...rr.ans);

  return (
    <Widget
      hint={en ? 'Click a node to select and edit it. Play the animation to see values rise in postorder and, in rerooting mode, the answer descend afterward.' : 'Pulsa un nodo para seleccionarlo y editarlo. Reproduce la animación para ver cómo suben los valores en postorden y, en el modo rerooting, cómo baja después la respuesta.'}
      onReset={() => {
        setPar(PAR0);
        setW(W0);
        setMode('mis');
        setRoot(0);
        setPick(0);
        setSeed(3);
        toEnd();
      }}
      controls={
        <>
          <Segmented<Mode>
            label={en ? 'Dynamic programming' : 'Programación dinámica'}
            value={mode}
            options={[
              { value: 'mis', label: en ? 'Independent set' : 'Conjunto independiente' },
              { value: 'reroot', label: 'Rerooting' },
            ]}
            onChange={(m) => {
              setMode(m);
              toEnd();
            }}
          />
          <ControlGroup title={`${en ? 'Selected node' : 'Nodo seleccionado'}: ${pick}`}>
            <Slider
              label={en ? 'Node weight' : 'Peso del nodo'}
              value={w[pick] ?? 1}
              min={1}
              max={9}
              step={1}
              onChange={(v) => {
                const q = w.slice();
                q[pick] = Math.round(v);
                setW(q);
                toEnd();
              }}
              format={(v) => String(Math.round(v))}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              <Button onClick={addChild} disabled={n >= MAXN}>
                {en ? 'Add child' : 'Añadir hijo'}
              </Button>
              <Button onClick={removeSubtree} disabled={pick === 0}>
                {en ? 'Remove subtree' : 'Quitar subárbol'}
              </Button>
              <Button
                onClick={() => {
                  setRoot(pick);
                  toEnd();
                }}
                disabled={pick === root}
              >
                {en ? 'Root here' : 'Colgar de aquí'}
              </Button>
            </div>
          </ControlGroup>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={randomTree}>{en ? 'Random tree' : 'Árbol aleatorio'}</Button>
            <Button
              onClick={() => {
                setW(w.map(() => 1));
                toEnd();
              }}
            >
              {en ? 'Set all weights to 1' : 'Todos los pesos a 1'}
            </Button>
          </div>
        </>
      }
      readouts={
        mode === 'mis' ? (
          <>
            <Readout label={en ? 'Maximum independent set weight' : 'Peso del conjunto independiente máximo'} value={done ? String(misVal) : '…'} emphasis color={C_IN} />
            <Readout label={en ? 'Minimum vertex cover' : 'Recubrimiento por vértices mínimo'} value={done ? String(totalW - misVal) : '…'} />
            <Readout label={en ? 'Total weight' : 'Peso total'} value={String(totalW)} />
            <Readout label={en ? 'Subsets examined by brute force' : 'Subconjuntos que miraría la fuerza bruta'} value={String(2 ** n)} />
            {done && (
              <Callout tone="info">
                <RichText text={en ? `Set: $\\{${mis.chosen.map((c, i) => (c ? i : -1)).filter((i) => i >= 0).join(', ')}\\}$. Its complement is a minimum-weight vertex cover.` : `Conjunto: $\\{${mis.chosen.map((c, i) => (c ? i : -1)).filter((i) => i >= 0).join(', ')}\\}$. Su complemento es un recubrimiento por vértices de peso mínimo.`} />
              </Callout>
            )}
          </>
        ) : (
          <>
            <Readout label={en ? 'Best root (weighted median)' : 'Mejor raíz (mediana ponderada)'} value={done ? bestRoots.join(', ') : '…'} emphasis color={C_BEST} />
            <Readout label={en ? 'Its weighted sum of distances' : 'Su suma ponderada de distancias'} value={done ? String(minAns) : '…'} />
            <Readout label={en ? 'Edge visits: rerooting' : 'Visitas de arista: rerooting'} value={String(2 * (n - 1))} />
            <Readout label={en ? 'Edge visits: n traversals' : 'Visitas de arista: n recorridos'} value={String(n * (n - 1))} />
            <Readout label={en ? 'Matches the n traversals' : 'Coincide con los n recorridos'} value={agree ? (en ? 'yes' : 'sí') : 'no'} />
          </>
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? 'Tree with dynamic programming values at each node' : 'Árbol con los valores de la programación dinámica en cada nodo'} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={mX} y={13} style={{ ...txt, fontWeight: 600, fontSize: 10.5 }}>
            {en ? (mode === 'mis' ? (W < 470 ? 'Below each node: in | out' : 'Below each node, best subtree weight: in (blue) | out (violet)') : (W < 470 ? 'Up: W and D. Down: S' : 'Up: W (subtree weight) and D (internal sum). Down: S (sum to whole tree)')) : mode === 'mis'
              ? W < 470
                ? 'Bajo cada nodo: con él | sin él'
                : 'Bajo cada nodo, el mejor peso de su subárbol: con él (azul) | sin él (violeta)'
              : W < 470
                ? 'Subida: W y D. Bajada: S'
                : 'Subida: W (peso del subárbol) y D (suma dentro). Bajada: S (suma a todo el árbol)'}
          </text>
          {/* aristas */}
          {R.parent.map((p, v) => {
            if (p < 0) return null;
            const a = pos(p);
            const b = pos(v);
            const flowUp = phase === 'up' && R.parent[v] === cur;
            const flowDown = phase === 'down' && v === cur;
            const hot = flowUp || flowDown;
            // la arista sale de debajo de la etiqueta del padre (si la tiene) y llega a lo alto del hijo
            const pa = { x: a.x, y: a.y + (label(p) ? r + 20 : r + 2) };
            const ch = { x: b.x, y: b.y - r - 2 };
            const len = Math.hypot(pa.x - ch.x, pa.y - ch.y) || 1;
            // la flecha va del hijo al padre al subir y del padre al hijo al bajar
            const [s, t] = flowDown ? [pa, ch] : [ch, pa];
            const sx = s.x;
            const sy = s.y;
            const tx = t.x;
            const ty = t.y;
            const both = chosen && (chosen[p] || chosen[v]);
            return (
              <g key={`e${v}`}>
                <line x1={px(sx)} y1={px(sy)} x2={px(tx)} y2={px(ty)} stroke={hot ? (flowUp ? C_UP : C_DOWN) : 'var(--line-strong)'} strokeWidth={hot ? 3 : both ? 1.6 : 1.4} />
                {hot && (
                  <polygon
                    points={(() => {
                      const ux = (t.x - s.x) / len;
                      const uy = (t.y - s.y) / len;
                      const L = 8;
                      const Wd2 = 4.5;
                      return `${px(tx)},${px(ty)} ${px(tx - ux * L - uy * Wd2)},${px(ty - uy * L + ux * Wd2)} ${px(tx - ux * L + uy * Wd2)},${px(ty - uy * L - ux * Wd2)}`;
                    })()}
                    fill={flowUp ? C_UP : C_DOWN}
                  />
                )}
              </g>
            );
          })}
          {/* nodos */}
          {R.parent.map((_, v) => {
            const { x, y } = pos(v);
            const lb = label(v);
            const isCur = v === cur;
            const isPick = v === pick;
            const inSet = chosen ? chosen[v] : false;
            const isBest = mode === 'reroot' && done && bestRoots.includes(v);
            const pillW = Math.min(slotW - 4, mode === 'mis' ? 44 : 50);
            return (
              <g
                key={`n${v}`}
                role="button"
                tabIndex={0}
                aria-label={en ? `Node ${v}, weight ${w[v]}` : `Nodo ${v}, peso ${w[v]}`}
                onClick={() => setPick(v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setPick(v);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                {isPick && <circle cx={x} cy={y} r={px(r + 5)} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="3 2" />}
                <circle
                  cx={x}
                  cy={y}
                  r={px(r)}
                  fill={inSet ? 'color-mix(in srgb, var(--viz-1) 38%, var(--viz-surface))' : isBest ? 'color-mix(in srgb, var(--viz-6) 30%, var(--viz-surface))' : 'var(--viz-surface)'}
                  stroke={isCur ? C_CUR : inSet ? C_IN : isBest ? C_BEST : v === R.root ? 'var(--ink-2)' : 'var(--ink-3)'}
                  strokeWidth={isCur ? 3 : inSet || isBest ? 2.4 : v === R.root ? 2 : 1.3}
                />
                <text x={x} y={px(y + 4)} textAnchor="middle" style={{ ...txt, fontSize: r < 12 ? 10 : 12, fontWeight: 700, fill: 'var(--ink)' }}>
                  {w[v]}
                </text>
                <text x={px(x + r * 0.78)} y={px(y - r * 0.78)} style={{ ...txt, fontSize: 8.5, fill: 'var(--ink-3)' }}>
                  {v}
                </text>
                {lb && (
                  <g>
                    <rect x={px(x - pillW / 2)} y={px(y + r + 4)} width={px(pillW)} height={14} rx={3} fill="var(--surface-2)" stroke="var(--line)" strokeWidth={0.8} />
                    {lb.b !== null ? (
                      <>
                        <text x={px(x - pillW / 4)} y={px(y + r + 14.5)} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: lb.ca }}>
                          {lb.a}
                        </text>
                        <line x1={x} x2={x} y1={px(y + r + 6)} y2={px(y + r + 16)} stroke="var(--line-strong)" strokeWidth={0.8} />
                        <text x={px(x + pillW / 4)} y={px(y + r + 14.5)} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: lb.cb }}>
                          {lb.b}
                        </text>
                      </>
                    ) : (
                      <text x={x} y={px(y + r + 14.5)} textAnchor="middle" style={{ ...txt, fontSize: 9.5, fontWeight: 700, fill: lb.ca }}>
                        {lb.a}
                      </text>
                    )}
                  </g>
                )}
              </g>
            );
          })}
          {/* barras: respuesta para cada raíz */}
          {mode === 'reroot' && (
            <g>
              <text x={mX} y={px(barsTop - 4)} style={{ ...txt, fontWeight: 600, fontSize: 10.5 }}>
                {en ? (W < 470 ? 'S(v) for each root v' : 'S(v) = Σᵤ wᵤ · d(u, v), the answer if the tree is rooted at v') : (W < 470 ? 'S(v) para cada raíz v' : 'S(v) = Σᵤ wᵤ · d(u, v), la respuesta si el árbol se cuelga de v')}
              </text>
              {R.parent.map((_, v) => {
                const bw = (W - 2 * mX) / n;
                const known = downKnown.has(v);
                const hh = known ? (rr.ans[v] / maxAns) * (barsH - 30) : 0;
                const x0 = mX + v * bw;
                const base = barsTop + barsH - 16;
                const isBest = done && bestRoots.includes(v);
                return (
                  <g key={`b${v}`}>
                    <rect x={px(x0 + bw * 0.15)} y={px(base - (barsH - 30))} width={px(bw * 0.7)} height={px(barsH - 30)} fill="var(--surface-2)" rx={2} />
                    {known && <rect x={px(x0 + bw * 0.15)} y={px(base - hh)} width={px(bw * 0.7)} height={px(hh)} fill={isBest ? C_BEST : v === cur ? C_CUR : C_DOWN} opacity={isBest || v === cur ? 0.95 : 0.6} rx={2} />}
                    {known && bw > 22 && (
                      <text x={px(x0 + bw / 2)} y={px(base - hh - 3)} textAnchor="middle" style={{ ...txt, fontSize: 8.5 }}>
                        {rr.ans[v]}
                      </text>
                    )}
                    <text x={px(x0 + bw / 2)} y={px(base + 11)} textAnchor="middle" style={{ ...txt, fontSize: 9, fill: v === pick ? 'var(--ink)' : 'var(--ink-3)', fontWeight: v === pick ? 700 : 500 }}>
                      {v}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
        <div style={{ marginTop: '0.3rem' }}>
          <Player
            stepper={stepper}
            label={(s) => {
              if (mode === 'mis') return s < n ? `${en ? 'postorder' : 'postorden'} ${s + 1}/${n}` : (en ? 'reconstruction' : 'reconstrucción');
              if (s < n) return `${en ? 'upward' : 'subida'} ${s + 1}/${n}`;
              if (s < 2 * n) return `${en ? 'downward' : 'bajada'} ${s - n + 1}/${n}`;
              return en ? 'result' : 'resultado';
            }}
          />
        </div>
        <div style={{ marginTop: '0.45rem', fontSize: 'var(--text-sm)', color: 'var(--ink-2)', minHeight: '2.6em' }}>
          <RichText text={formula} />
        </div>
      </div>
    </Widget>
  );
}
