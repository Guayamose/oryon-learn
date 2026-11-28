import { useMemo, useState } from 'react';
import {
  Widget,
  Select,
  Slider,
  Toggle,
  Readout,
  LiveTex,
  Callout,
  RichText,
  ControlGroup,
  Legend,
  Player,
  useStepper,
  useWidth,
  useNarrow,
} from '@/widgets/kit';
import { DAG_EDGES, DAG_NODES, SEMIRINGS, SR_ORDER, runDag, px, type SrKey } from './lib';

/*
  Interactivo 1 de m08-l17: cambia el semianillo.
  Pregunta: ¿qué calcula exactamente «el mismo bucle» de programación dinámica sobre un DAG?
  El lector elige el semianillo (min-plus, max-plus, conteo, probabilidad, Viterbi, log-sum-exp con temperatura,
  cuello de botella, booleano) y ve cómo los mismos ⊕ y ⊗, en el mismo orden topológico, dan el camino mínimo,
  el máximo, el número de caminos, la probabilidad de paso, el camino más probable, un máximo suave o la
  alcanzabilidad. En los semianillos selectivos se ilumina el camino ganador; en los de suma, el grosor de cada
  arista es la fracción de la masa de caminos que la usa (forward-backward). Las aristas se editan pulsándolas.
*/

const N = DAG_NODES.length;
const FLOW = 'var(--viz-1)';
const STEP = 'var(--viz-2)';

export default function SemiringSwitch({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<SrKey, string> = { bool: 'Boolean (∨, ∧)', minplus: 'Tropical (min, +)', maxplus: 'Arctic (max, +)', count: 'Counting (+, ×)', prob: 'Probability (+, ×)', viterbi: 'Viterbi (max, ×)', widest: 'Bottleneck (max, min)', logsum: 'Logarithmic (log-sum-exp, +)' };
  const meanings: Record<SrKey, string> = { bool: 'is there a path?', minplus: 'shortest path length', maxplus: 'longest path length (critical path)', count: 'number of distinct paths', prob: 'probability that the random walk visits the node', viterbi: 'probability of the most likely path', widest: 'capacity of the widest path', logsum: 'soft maximum $T \\log \\sum e^{\\text{length}/T}$ of paths' };
  const edges: Record<SrKey, string> = { bool: 'each active edge is true', minplus: 'each edge is its length $w$', maxplus: 'each edge is its duration $w$', count: 'each edge is 1', prob: 'each edge is $p = w / \\sum w_{\\text{outgoing}}$', viterbi: 'each edge is $p = w / \\sum w_{\\text{outgoing}}$', widest: 'each edge is its capacity $w$', logsum: 'each edge is its score $w$' };
  const [srKey, setSrKey] = useState<SrKey>('minplus');
  const [T, setT] = useState(1);
  const [weights, setWeights] = useState<number[]>(() => DAG_EDGES.map((e) => e.w));
  const [active, setActive] = useState<boolean[]>(() => DAG_EDGES.map(() => true));
  const [target, setTarget] = useState(N - 1);
  const [selEdge, setSelEdge] = useState<number | null>(null);
  const stepper = useStepper(N, { interval: 1000, startAtEnd: true });
  const [ref, W] = useWidth<HTMLDivElement>(640);
  const narrow = useNarrow();

  const sr = SEMIRINGS[srKey];
  const fmt = (v: number) => en && srKey === 'bool' ? (v ? 'T' : 'F') : sr.fmt(v);
  const res = useMemo(() => runDag(sr, weights, active, target, T), [sr, weights, active, target, T]);
  const all = useMemo(() => SR_ORDER.map((k) => ({ k, r: runDag(SEMIRINGS[k], weights, active, target, T) })), [weights, active, target, T]);

  const step = stepper.step;
  const animating = step < N - 1;
  const focus = animating ? step : target;

  // geometría
  const H = narrow ? 320 : 340;
  const R = narrow ? 17 : 20;
  const mx = narrow ? 34 : 46;
  const my = R + 20;
  const X = (c: number) => px(mx + (c * (W - 2 * mx)) / 4);
  const Y = (y: number) => px(H / 2 - (y * (H / 2 - my)) / 1.55);
  const P = DAG_NODES.map((nd) => [X(nd.x), Y(nd.y)] as [number, number]);

  const edgeGeom = DAG_EDGES.map((e) => {
    const [x0, y0] = P[e.u];
    const [x2, y2] = P[e.v];
    const dx = x2 - x0;
    const dy = y2 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len;
    const ny = -dx / len;
    const b = e.bend ?? 0;
    const mxp = (x0 + x2) / 2;
    const myp = (y0 + y2) / 2;
    const cx = mxp + 2 * nx * b;
    const cy = myp + 2 * ny * b;
    const u0 = [cx - x0, cy - y0];
    const l0 = Math.hypot(u0[0], u0[1]) || 1;
    const u2 = [x2 - cx, y2 - cy];
    const l2 = Math.hypot(u2[0], u2[1]) || 1;
    const sx = x0 + (R * u0[0]) / l0;
    const sy = y0 + (R * u0[1]) / l0;
    const tipx = x2 - ((R + 1) * u2[0]) / l2;
    const tipy = y2 - ((R + 1) * u2[1]) / l2;
    const dxn = u2[0] / l2;
    const dyn = u2[1] / l2;
    const ex = tipx - 7 * dxn;
    const ey = tipy - 7 * dyn;
    const head = `${px(tipx)},${px(tipy)} ${px(ex - 4.5 * dyn)},${px(ey + 4.5 * dxn)} ${px(ex + 4.5 * dyn)},${px(ey - 4.5 * dxn)}`;
    return {
      d: `M ${px(sx)} ${px(sy)} Q ${px(cx)} ${px(cy)} ${px(ex)} ${px(ey)}`,
      head,
      lx: px(mxp + nx * b),
      ly: px(myp + ny * b),
    };
  });

  const edgeLabel = (k: number) => {
    if (!active[k]) return '×';
    const v = res.lifted[k];
    if (srKey === 'bool') return en ? 'T' : 'V';
    if (srKey === 'prob' || srKey === 'viterbi') return v.toFixed(2);
    return String(Math.round(v));
  };

  // fórmula de la recurrencia en el nodo enfocado
  const incoming = DAG_EDGES.map((e, k) => ({ e, k })).filter(({ e, k }) => e.v === focus && active[k]);
  const name = (i: number) => DAG_NODES[i].id;
  let formula: string;
  if (focus === 0) {
    formula = `V(s) = \\bar{1} = ${fmt(sr.one).replace('∞', '\\infty')}`;
  } else if (incoming.length === 0) {
    formula = `V(${name(focus)}) = \\bar{0} = ${fmt(sr.zero).replace('−∞', '-\\infty').replace('∞', '\\infty')}`;
  } else {
    const sym = incoming.map(({ e }) => `V(${name(e.u)}) \\otimes w_{${name(e.u)}${name(e.v)}}`).join(' \\oplus ');
    const terms = incoming.map(({ e, k }) => [res.val[e.u], res.lifted[k]] as [number, number]);
    const value = fmt(res.val[focus]).replace('−∞', '-\\infty').replace('∞', '\\infty');
    const numbers = sr.numTex(terms, T).replace(/Infinity/g, '\\infty');
    const numeric = `${en && srKey === 'bool' ? numbers.replace(/\bV\b/g, 'T') : numbers} = ${value}`;
    // en pantallas estrechas solo cabe la línea numérica
    formula = narrow ? `V(${name(focus)}) = ${numeric}` : `\\begin{aligned} V(${name(focus)}) &= ${sym} \\\\ &= ${numeric} \\end{aligned}`;
  }

  const onPickSr = (k: SrKey) => {
    setSrKey(k);
  };

  const reset = () => {
    setSrKey('minplus');
    setT(1);
    setWeights(DAG_EDGES.map((e) => e.w));
    setActive(DAG_EDGES.map(() => true));
    setTarget(N - 1);
    setSelEdge(null);
    stepper.setPlaying(false);
    stepper.setStep(N - 1);
  };

  const pickNode = (i: number) => {
    stepper.setPlaying(false);
    stepper.setStep(N - 1);
    setTarget(i);
  };

  const status = sr.selective
    ? en ? `$\\oplus$ is selective: one edge wins at each node, and a single path gives the result, highlighted from $s$ to $${name(target)}$.` : `$\\oplus$ es selectivo: en cada nodo gana una arista y el resultado lo da un único camino, resaltado desde $s$ hasta $${name(target)}$.`
    : en ? `$\\oplus$ accumulates: all paths count. Edge thickness is the fraction of path mass from $s$ to $${name(target)}$ passing through it (forward-backward).` : `$\\oplus$ acumula: todos los caminos cuentan. El grosor de cada arista es la fracción de la masa de caminos de $s$ a $${name(target)}$ que pasa por ella (forward-backward).`;

  const maxplusVal = all.find((a) => a.k === 'maxplus')!.r.val[target];

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Change the semiring and observe that traversal is identical. Click a node for its recurrence; click an edge to edit its weight or remove it.' : 'Cambia el semianillo y observa que el recorrido es idéntico. Pulsa un nodo para ver su recurrencia; pulsa una arista para editar su peso o quitarla.'}
      controls={
        <>
          <Select label={en ? 'Semiring' : 'Semianillo'} value={srKey} options={SR_ORDER.map((k) => ({ value: k, label: en ? labels[k] : SEMIRINGS[k].label }))} onChange={onPickSr} />
          {srKey === 'logsum' && <Slider label={en ? 'Temperature $T$' : 'Temperatura $T$'} value={T} min={0.05} max={3} step={0.05} onChange={setT} format={(v) => v.toFixed(2)} />}
          <ControlGroup title={en ? 'Topological order' : 'Orden topológico'}>
            <Player stepper={stepper} label={(s) => (s < N - 1 ? `${en ? 'node' : 'nodo'} ${name(s)}` : en ? 'complete' : 'completo')} />
          </ControlGroup>
          <ControlGroup title={en ? 'Selected edge' : 'Arista seleccionada'}>
            {selEdge === null ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)' }}>{en ? 'None: click an edge in the graph.' : 'Ninguna: pulsa una arista del grafo.'}</div>
            ) : (
              <>
                <div style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>
                  <RichText text={en ? `From $${name(DAG_EDGES[selEdge].u)}$ to $${name(DAG_EDGES[selEdge].v)}$` : `De $${name(DAG_EDGES[selEdge].u)}$ a $${name(DAG_EDGES[selEdge].v)}$`} />
                </div>
                <Slider
                  label={en ? 'Weight $w$' : 'Peso $w$'}
                  value={weights[selEdge]}
                  min={1}
                  max={9}
                  step={1}
                  onChange={(v) => setWeights((ws) => ws.map((x, k) => (k === selEdge ? v : x)))}
                  format={(v) => String(v)}
                />
                <Toggle label={en ? 'Active edge' : 'Arista activa'} checked={active[selEdge]} onChange={(v) => setActive((as) => as.map((x, k) => (k === selEdge ? v : x)))} />
              </>
            )}
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={`${en ? 'Value at' : 'Valor en'} $${name(target)}$`} value={fmt(res.val[target])} emphasis />
          <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)', lineHeight: 1.4 }}>
            <RichText text={en ? `Meaning: ${meanings[srKey]}. Edges: ${edges[srKey]}.` : `Significa: ${sr.meaning}. Aristas: ${sr.edgeMeaning}.`} />
          </div>
          <Readout label={en ? String.raw`Operations $\otimes$ / $\oplus$` : String.raw`Operaciones $\otimes$ / $\oplus$`} value={`${res.timesOps} / ${res.plusOps}`} />
          {srKey === 'logsum' && <Readout label={en ? 'Excess over maximum (max, +)' : 'Exceso sobre el máximo (max, +)'} value={(res.val[target] - maxplusVal).toFixed(2)} />}
          <Callout tone="info">
            <RichText text={status} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Acyclic graph with dynamic programming values at each node' : 'Grafo acíclico con los valores de la programación dinámica en cada nodo'} style={{ display: 'block', touchAction: 'manipulation' }}>
          {/* aristas */}
          {DAG_EDGES.map((e, k) => {
            const g = edgeGeom[k];
            const on = active[k];
            const s = on && !animating ? res.share[k] : 0;
            const isStep = animating && e.v === step && on;
            const color = isStep ? STEP : s > 0.001 ? FLOW : 'var(--ink-3)';
            const width = isStep ? 3 : s > 0.001 ? px(1.6 + 6 * s) : 1.4;
            const op = !on ? 0.3 : isStep ? 1 : s > 0.001 ? px(0.45 + 0.55 * s) : 0.55;
            return (
              <g key={k} style={{ cursor: 'pointer' }} onClick={() => setSelEdge(k)}>
                <path d={g.d} fill="none" stroke="transparent" strokeWidth={16} />
                {selEdge === k && <path d={g.d} fill="none" stroke="var(--accent)" strokeWidth={width + 7} opacity={0.22} strokeLinecap="round" />}
                <path d={g.d} fill="none" stroke={color} strokeWidth={width} opacity={op} strokeDasharray={on ? undefined : '4 4'} strokeLinecap="round" />
                <polygon points={g.head} fill={color} opacity={on ? Math.min(1, op + 0.2) : 0.3} />
              </g>
            );
          })}
          {/* etiquetas de las aristas */}
          {DAG_EDGES.map((e, k) => {
            const g = edgeGeom[k];
            const t = edgeLabel(k);
            const w = 7 * t.length + 8;
            return (
              <g key={`l${k}`} style={{ cursor: 'pointer' }} onClick={() => setSelEdge(k)}>
                <rect x={px(g.lx - w / 2)} y={px(g.ly - 8.5)} width={w} height={17} rx={8.5} fill="var(--viz-surface)" stroke={selEdge === k ? 'var(--accent)' : 'var(--viz-grid)'} strokeWidth={1} />
                <text x={g.lx} y={px(g.ly + 4)} textAnchor="middle" style={{ font: '600 10.5px var(--font-mono)', fill: active[k] ? 'var(--viz-text)' : 'var(--ink-3)' }}>
                  {t}
                </text>
              </g>
            );
          })}
          {/* nodos */}
          {DAG_NODES.map((nd, i) => {
            const [x, y] = P[i];
            const done = i <= step;
            const isFocus = i === focus;
            const isTarget = i === target && !animating;
            return (
              <g key={nd.id} style={{ cursor: 'pointer' }} onClick={() => pickNode(i)} role="button" aria-label={`${en ? 'node' : 'nodo'} ${nd.id}`}>
                {isTarget && <circle cx={x} cy={y} r={R + 5} fill="none" stroke={FLOW} strokeWidth={2} opacity={0.6} />}
                <circle cx={x} cy={y} r={R} fill={done ? 'var(--surface-2)' : 'var(--viz-surface)'} stroke={isFocus && animating ? STEP : 'var(--ink-2)'} strokeWidth={isFocus ? 2.5 : 1.4} />
                <text x={x} y={px(y + 4)} textAnchor="middle" style={{ font: `650 ${narrow ? 10 : 11.5}px var(--font-mono)`, fill: done ? 'var(--ink)' : 'var(--ink-3)' }}>
                  {done ? fmt(res.val[i]) : '?'}
                </text>
                <text
                  x={nd.id === 's' ? px(x - R - 5) : nd.id === 't' ? px(x + R + 5) : x}
                  y={nd.id === 's' || nd.id === 't' ? px(y + 4) : px(y - R - 5)}
                  textAnchor={nd.id === 's' ? 'end' : nd.id === 't' ? 'start' : 'middle'}
                  style={{ font: 'italic 600 13px var(--font-serif)', fill: 'var(--ink-2)' }}
                >
                  {nd.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={en ? `Recurrence at $${name(focus)}$${animating ? ' (current step)' : ''}, in semiring $${sr.pair}$:` : `Recurrencia en $${name(focus)}$${animating ? ' (paso actual)' : ''}, en el semianillo $${sr.pair}$:`} />
        </div>
        <LiveTex tex={formula} />
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.3rem 0.25rem' }}>
          <RichText text={en ? `The same traversal in all eight semirings: value at $${name(target)}$` : `El mismo recorrido en los ocho semianillos: valor en $${name(target)}$`} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '0.35rem' }}>
          {all.map(({ k, r }) => {
            const S = SEMIRINGS[k];
            const cur = k === srKey;
            return (
              <button
                key={k}
                type="button"
                onClick={() => onPickSr(k)}
                style={{
                  minWidth: 0,
                  textAlign: 'left',
                  padding: '0.3rem 0.45rem',
                  borderRadius: 8,
                  border: `1px solid ${cur ? 'var(--accent)' : 'var(--line)'}`,
                  background: cur ? 'var(--accent-softer)' : 'var(--surface)',
                  color: 'var(--ink)',
                  cursor: 'pointer',
                  font: 'inherit',
                }}
                aria-pressed={cur}
              >
                <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(en ? labels[k] : S.label).split(' (')[0]}</div>
                <div style={{ font: '650 0.95rem var(--font-mono)' }}>{en && k === 'bool' ? (r.val[target] ? 'T' : 'F') : S.fmt(r.val[target])}</div>
              </button>
            );
          })}
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? (sr.selective ? 'winning path' : 'path mass using edge (thickness)') : (sr.selective ? 'camino ganador' : 'masa de caminos que usa la arista (grosor)'), color: FLOW, kind: 'line' },
            { label: en ? 'edges entering current-step node' : 'aristas que entran en el nodo del paso actual', color: STEP, kind: 'line' },
            { label: en ? 'removed edge' : 'arista quitada', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
