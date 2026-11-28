import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, rng, VIZ } from '@/widgets/kit';
import { traceAlphaBeta, reorderPerm, kmLeaves, isMax, INF, type ABEvent, type UTree } from './lib';

/*
  Interactivo 1 de m10-l05: alfa-beta paso a paso.
  Pregunta: ¿qué ramas puede ignorar alfa-beta y por qué?
  Árbol binario de profundidad 4 (raíz MAX) con hojas editables. Cada paso muestra la ventana [α, β] del nodo activo,
  los valores devueltos (con ≤ o ≥ cuando son cotas) y las ramas podadas, tachadas, con la razón del corte (incluidos
  los cortes profundos, cuya cota viene de un antepasado lejano). Los botones de orden reordenan los hijos de cada
  nodo: el número de hojas evaluadas pasa de 16 al mínimo de Knuth y Moore (7) sin que cambie el valor de la raíz.
  Datos: el algoritmo se ejecuta en vivo sobre las hojas que ves (lib.ts, traceAlphaBeta).
*/

const B = 2;
const D = 4;
const DEFAULT = [19, 12, 8, 11, 14, 20, 18, 1, 16, 13, 16, 3, 5, 18, 7, 4];
type Order = 'original' | 'best' | 'worst' | 'shuffle';

const fmtV = (x: number) => (x === INF ? '+∞' : x === -INF ? '−∞' : String(x));
const COL = { max: VIZ(1), min: VIZ(8), leaf: VIZ(3), cut: VIZ(8) };

/** nombre de un nodo por su camino de hijos (1-based) en el árbol mostrado */
function nodeName(k: number, i: number): string {
  if (k === 0) return 'la raíz';
  const path: number[] = [];
  let x = i;
  for (let q = k; q > 0; q--) {
    path.unshift((x % B) + 1);
    x = Math.floor(x / B);
  }
  if (k === D) return `la hoja ${i + 1}`;
  return `${isMax(k) ? 'MAX' : 'MIN'} ${path.join('.')}`;
}

function describe(e: ABEvent): string {
  const who = nodeName(e.k, e.i);
  if (e.kind === 'enter') return `Entra en ${who} con ventana $[\\alpha, \\beta] = [${fmtV(e.alpha)}, ${fmtV(e.beta)}]$.`;
  if (e.kind === 'leaf') return `Evalúa ${who}: vale ${e.v}.`;
  if (e.kind === 'cut') {
    const n = B - (e.child ?? B);
    const deep = e.fromK !== undefined && e.fromK >= 0 && e.k - e.fromK > 1;
    const origin = e.fromK === undefined || e.fromK < 0 ? 'la ventana inicial' : e.fromK === 0 ? 'la raíz' : `su antepasado de profundidad ${e.fromK}`;
    const tail = deep ? ` La cota la fijó ${origin}, ${e.k - e.fromK!} niveles más arriba: es un **corte profundo**.` : '';
    const pr = `Se poda${n > 1 ? 'n' : ''} ${n} hijo${n > 1 ? 's' : ''}.`;
    if (isMax(e.k))
      return `**Corte β** en ${who}: MAX ya tiene ${e.best} $\\ge \\beta = ${fmtV(e.beta)}$. MIN, más arriba, tiene asegurado ${fmtV(e.beta)} por otra rama y nunca dejará que la partida llegue aquí. ${pr}${tail}`;
    return `**Corte α** en ${who}: MIN ya tiene ${e.best} $\\le \\alpha = ${fmtV(e.alpha)}$. MAX, más arriba, tiene asegurado ${fmtV(e.alpha)} por otra rama y nunca elegirá este nodo. ${pr}${tail}`;
  }
  const b = e.bound === 'exact' ? 'valor exacto' : e.bound === 'upper' ? `cota superior: el valor real es $\\le ${e.v}$` : `cota inferior: el valor real es $\\ge ${e.v}$`;
  return `${who.charAt(0).toUpperCase() + who.slice(1)} devuelve ${e.v} (${b}).`;
}

function describeEn(e: ABEvent): string {
  const raw = nodeName(e.k, e.i);
  const who = e.k === 0 ? 'the root' : e.k === D ? `leaf ${e.i + 1}` : raw;
  if (e.kind === 'enter') return `Enter ${who} with window $[\\alpha, \\beta] = [${fmtV(e.alpha)}, ${fmtV(e.beta)}]$.`;
  if (e.kind === 'leaf') return `Evaluate ${who}: its value is ${e.v}.`;
  if (e.kind === 'cut') {
    const n = B - (e.child ?? B);
    const deep = e.fromK !== undefined && e.fromK >= 0 && e.k - e.fromK > 1;
    const origin = e.fromK === undefined || e.fromK < 0 ? 'the initial window' : e.fromK === 0 ? 'the root' : `its ancestor at depth ${e.fromK}`;
    const tail = deep ? ` The bound was set by ${origin}, ${e.k - e.fromK!} levels above: this is a **deep cutoff**.` : '';
    const pr = `Prune ${n} child${n === 1 ? '' : 'ren'}.`;
    if (isMax(e.k)) return `**β cutoff** at ${who}: MAX already has ${e.best} $\\ge \\beta = ${fmtV(e.beta)}$. MIN above already guarantees ${fmtV(e.beta)} through another branch and will never allow play here. ${pr}${tail}`;
    return `**α cutoff** at ${who}: MIN already has ${e.best} $\\le \\alpha = ${fmtV(e.alpha)}$. MAX above already guarantees ${fmtV(e.alpha)} through another branch and will never choose this node. ${pr}${tail}`;
  }
  const b = e.bound === 'exact' ? 'exact value' : e.bound === 'upper' ? `upper bound: true value is $\\le ${e.v}$` : `lower bound: true value is $\\ge ${e.v}$`;
  return `${who.charAt(0).toUpperCase() + who.slice(1)} returns ${e.v} (${b}).`;
}

interface NodeState {
  status: 'stack' | 'done';
  v?: number;
  bound?: 'exact' | 'upper' | 'lower';
}

export default function AlphaBetaStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [leaves, setLeaves] = useState<number[]>(DEFAULT);
  const [order, setOrder] = useState<Order>('original');
  const [seed, setSeed] = useState(1);
  const [soft, setSoft] = useState(true);
  const [sel, setSel] = useState<number | null>(null); // índice ORIGINAL de la hoja seleccionada
  const [leafSeed, setLeafSeed] = useState(7);
  const [ref, width] = useWidth<HTMLDivElement>(680, 280);
  const narrow = useNarrow();

  const tree: UTree = useMemo(() => ({ b: B, d: D, leaves }), [leaves]);
  const perm = useMemo(() => reorderPerm(tree, order, seed), [tree, order, seed]);
  const shown: UTree = useMemo(() => ({ b: B, d: D, leaves: perm.map((q) => leaves[q]) }), [perm, leaves]);
  const trace = useMemo(() => traceAlphaBeta(shown, soft), [shown, soft]);
  const events = useMemo(() => trace.events.filter((e) => !(e.kind === 'enter' && e.k === D)), [trace]);
  const counts = useMemo(() => {
    const c = (o: Order) => traceAlphaBeta({ b: B, d: D, leaves: reorderPerm(tree, o).map((q) => leaves[q]) }, true).leaves;
    return { original: c('original'), best: c('best'), worst: c('worst') };
  }, [tree, leaves]);

  const st = useStepper(events.length, { interval: 750, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(events.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);
  const step = Math.min(st.step, events.length - 1);

  // estado de cada nodo tras los eventos 0..step
  const view = useMemo(() => {
    const ns = new Map<string, NodeState>();
    const pruned = new Set<string>();
    const cutMarks: { k: number; i: number; j: number }[] = [];
    let evaluated = 0;
    const stack: { k: number; i: number; alpha: number; beta: number }[] = [];
    const markPruned = (k: number, i: number) => {
      pruned.add(`${k}:${i}`);
      if (k < D) for (let j = 0; j < B; j++) markPruned(k + 1, i * B + j);
    };
    for (let s = 0; s <= step; s++) {
      const e = events[s];
      const key = `${e.k}:${e.i}`;
      if (e.kind === 'enter') {
        ns.set(key, { status: 'stack' });
        stack.push({ k: e.k, i: e.i, alpha: e.alpha, beta: e.beta });
      } else if (e.kind === 'leaf') {
        evaluated++;
        ns.set(key, { status: 'done', v: e.v, bound: 'exact' });
      } else if (e.kind === 'cut') {
        for (let j = e.child!; j < B; j++) {
          markPruned(e.k + 1, e.i * B + j);
          cutMarks.push({ k: e.k, i: e.i, j });
        }
        const top = stack[stack.length - 1];
        if (top) {
          top.alpha = e.alpha;
          top.beta = e.beta;
        }
      } else {
        ns.set(key, { status: 'done', v: e.v, bound: e.bound });
        stack.pop();
      }
    }
    return { ns, pruned, cutMarks, evaluated, stack };
  }, [events, step]);

  const cur = events[step];
  const activeKey = cur ? `${cur.k}:${cur.i}` : '';

  // geometría
  const W = Math.max(280, width);
  const s = narrow ? 10 : 12;
  const top = 26;
  const gap = narrow ? 56 : 64;
  const H = top + D * gap + 26;
  const X = (k: number, i: number) => r2(((i + 0.5) * W) / Math.pow(B, k));
  const Y = (k: number) => r2(top + k * gap);
  const leafW = Math.min(26, W / Math.pow(B, D) - 4);
  const leafH = 20;

  const tri = (k: number, i: number) => {
    const x = X(k, i);
    const y = Y(k);
    const w = s * 1.2;
    return isMax(k)
      ? `${x},${r2(y - s)} ${r2(x - w)},${r2(y + s * 0.8)} ${r2(x + w)},${r2(y + s * 0.8)}`
      : `${x},${r2(y + s)} ${r2(x - w)},${r2(y - s * 0.8)} ${r2(x + w)},${r2(y - s * 0.8)}`;
  };

  const edges: ReactElement[] = [];
  const nodes: ReactElement[] = [];
  for (let k = 0; k <= D; k++) {
    const n = Math.pow(B, k);
    for (let i = 0; i < n; i++) {
      const key = `${k}:${i}`;
      const pr = view.pruned.has(key);
      const state = view.ns.get(key);
      const active = key === activeKey;
      if (k > 0) {
        const pk = k - 1;
        const pi = Math.floor(i / B);
        const y1 = Y(pk) + (isMax(pk) ? s * 0.8 : s);
        const y2 = k === D ? Y(k) - leafH / 2 : Y(k) - (isMax(k) ? s : s * 0.8);
        edges.push(
          <line key={`e${key}`} x1={X(pk, pi)} y1={r2(y1)} x2={X(k, i)} y2={r2(y2)} stroke={pr ? 'var(--ink-3)' : 'var(--ink-2)'} strokeWidth={pr ? 1 : 1.4} strokeDasharray={pr ? '3 3' : undefined} opacity={pr ? 0.45 : 0.8} />,
        );
      }
      const op = pr ? 0.28 : 1;
      if (k === D) {
        const pos = i;
        const q = perm[pos];
        const isSel = sel === q;
        const evald = state?.status === 'done';
        nodes.push(
          <g key={`n${key}`} opacity={op} style={{ cursor: 'pointer' }} onClick={() => setSel(q)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(q); } }} aria-label={`${en ? 'leaf' : 'hoja'} ${pos + 1}, ${en ? 'value' : 'valor'} ${shown.leaves[pos]}`}>
            <rect
              x={r2(X(k, i) - leafW / 2)}
              y={r2(Y(k) - leafH / 2)}
              width={r2(leafW)}
              height={leafH}
              rx={4}
              fill={evald ? `color-mix(in srgb, ${COL.leaf} 38%, var(--viz-surface))` : 'var(--viz-surface)'}
              stroke={isSel ? 'var(--accent)' : active ? 'var(--accent)' : 'var(--ink-3)'}
              strokeWidth={isSel || active ? 2.4 : 1}
            />
            <text x={X(k, i)} y={r2(Y(k) + 4)} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
              {shown.leaves[pos]}
            </text>
            {pr && <line x1={r2(X(k, i) - leafW / 2 + 2)} x2={r2(X(k, i) + leafW / 2 - 2)} y1={r2(Y(k) + 7)} y2={r2(Y(k) - 7)} stroke="var(--ink-2)" strokeWidth={1.2} />}
          </g>,
        );
      } else {
        const color = isMax(k) ? COL.max : COL.min;
        const fill = state?.status === 'done' ? `color-mix(in srgb, ${color} 45%, var(--viz-surface))` : state?.status === 'stack' ? `color-mix(in srgb, ${color} 18%, var(--viz-surface))` : 'var(--viz-surface)';
        const label = state?.status === 'done' ? `${state.bound === 'upper' ? '≤' : state.bound === 'lower' ? '≥' : ''}${state.v}` : '';
        nodes.push(
          <g key={`n${key}`} opacity={op}>
            <polygon points={tri(k, i)} fill={fill} stroke={active ? 'var(--accent)' : color} strokeWidth={active ? 2.6 : 1.4} strokeLinejoin="round" />
            {label && (
              <text x={X(k, i)} y={r2(Y(k) + (isMax(k) ? 5 : 1))} textAnchor="middle" style={{ font: `650 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--ink)' }}>
                {label}
              </text>
            )}
          </g>,
        );
      }
    }
  }
  // marcas de poda: una cruz sobre cada arista podada
  const marks = view.cutMarks.map(({ k, i, j }) => {
    const ci = i * B + j;
    const x1 = X(k, i);
    const y1 = Y(k) + (isMax(k) ? s * 0.8 : s);
    const x2 = X(k + 1, ci);
    const y2 = k + 1 === D ? Y(k + 1) - leafH / 2 : Y(k + 1) - s;
    const mx = r2(x1 + (x2 - x1) * 0.5);
    const my = r2(y1 + (y2 - y1) * 0.5);
    const c = 5;
    return (
      <g key={`c${k}:${i}:${j}`} stroke={COL.cut} strokeWidth={2.2} strokeLinecap="round">
        <line x1={r2(mx - c)} y1={r2(my - c)} x2={r2(mx + c)} y2={r2(my + c)} />
        <line x1={r2(mx - c)} y1={r2(my + c)} x2={r2(mx + c)} y2={r2(my - c)} />
      </g>
    );
  });

  // ventana del nodo activo (o del tope de la pila)
  const win = (() => {
    if (!cur) return null;
    if (cur.kind === 'leaf') return null;
    const k = cur.k;
    const i = cur.i;
    const t = view.stack[view.stack.length - 1];
    const a = cur.kind === 'enter' && t ? t.alpha : cur.alpha;
    const b = cur.kind === 'enter' && t ? t.beta : cur.beta;
    const above = isMax(k);
    const y = above ? Y(k) - s - 7 : Y(k) - s - 4;
    return (
      <text x={X(k, i)} y={r2(y)} textAnchor="middle" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: 'var(--accent)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
        {`[${fmtV(a)}, ${fmtV(b)}]`}
      </text>
    );
  })();

  const randomLeaves = () => {
    const R = rng(leafSeed);
    setLeaves(Array.from({ length: 16 }, () => R.int(0, 20)));
    setLeafSeed(leafSeed + 1);
  };

  const reset = () => {
    setLeaves(DEFAULT);
    setOrder('original');
    setSoft(true);
    setSel(null);
    setSeed(1);
  };

  const selValue = sel !== null ? leaves[sel] : null;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Step forward or backward; select a leaf to change its value and try all four child orderings.' : 'Avanza o retrocede paso a paso; pulsa una hoja para cambiar su valor y prueba los cuatro órdenes de los hijos.'}
      controls={
        <>
          <Segmented<Order>
            label={en ? 'Child order' : 'Orden de los hijos'}
            value={order}
            onChange={(o) => {
              setOrder(o);
              if (o === 'shuffle') setSeed(seed + 1);
            }}
            options={[
              { value: 'original', label: 'Original' },
              { value: 'best', label: en ? 'Best first' : 'Mejor primero' },
              { value: 'worst', label: en ? 'Worst first' : 'Peor primero' },
              { value: 'shuffle', label: en ? 'Shuffle' : 'Barajar' },
            ]}
          />
          <Segmented<'soft' | 'hard'>
            label={en ? 'Returned value' : 'Valor devuelto'}
            value={soft ? 'soft' : 'hard'}
            onChange={(v) => setSoft(v === 'soft')}
            options={[
              { value: 'soft', label: 'fail-soft' },
              { value: 'hard', label: 'fail-hard' },
            ]}
          />
          <Slider
            label={en ? (sel === null ? 'Leaf value (select a leaf)' : 'Selected leaf value') : (sel === null ? 'Valor de la hoja (pulsa una hoja)' : 'Valor de la hoja seleccionada')}
            value={selValue ?? 0}
            min={0}
            max={20}
            step={1}
            disabled={sel === null}
            onChange={(v) => {
              if (sel === null) return;
              const next = leaves.slice();
              next[sel] = Math.round(v);
              setLeaves(next);
            }}
            format={(v) => String(Math.round(v))}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={randomLeaves}>{en ? 'Random leaves' : 'Hojas al azar'}</Button>
            {order === 'shuffle' && <Button onClick={() => setSeed(seed + 1)}>{en ? 'Shuffle again' : 'Barajar otra vez'}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Leaves evaluated so far' : 'Hojas evaluadas hasta este paso'} value={`${view.evaluated} ${en ? 'of' : 'de'} ${trace.leaves} (${en ? 'of' : 'de'} 16)`} emphasis />
          <Readout label={en ? 'Root value' : 'Valor de la raíz'} value={String(trace.value)} />
          <Readout label={en ? 'Leaves: original · best · worst' : 'Hojas: original · mejor · peor'} value={`${counts.original} · ${counts.best} · ${counts.worst}`} />
          <Readout label={en ? 'Knuth and Moore minimum, $2^2 + 2^2 - 1$' : 'Mínimo de Knuth y Moore, $2^2 + 2^2 - 1$'} value={String(kmLeaves(B, D))} />
          {cur && (
            <Callout tone={cur.kind === 'cut' ? 'warn' : 'info'}>
              <RichText text={en ? describeEn(cur) : describe(cur)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Depth-4 binary game tree traversed by alpha-beta' : 'Árbol de juego binario de profundidad 4 recorrido por alfa-beta'}>
          {edges}
          {marks}
          {nodes}
          {win}
        </svg>
        <Player locale={locale} stepper={st} label={(k) => `${en ? 'step' : 'paso'} ${k + 1} / ${events.length}`} />
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: 'MAX (▲)', color: COL.max, kind: 'area' },
              { label: 'MIN (▼)', color: COL.min, kind: 'area' },
              { label: en ? 'evaluated leaf' : 'hoja evaluada', color: `color-mix(in srgb, ${COL.leaf} 38%, var(--viz-surface))`, kind: 'area' },
              { label: en ? 'cutoff: crossed branch (×) and descendants are not evaluated' : 'corte: la rama tachada (×) y todo lo que cuelga de ella no se evalúan', color: COL.cut, kind: 'dash' },
              { label: en ? 'active node window [α, β]' : 'ventana [α, β] del nodo activo', color: 'var(--accent)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
