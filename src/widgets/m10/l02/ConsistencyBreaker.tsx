import { useMemo, useState } from 'react';
import { Widget, Select, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { smallAstar, hStar, violations, martelliFamily, type SmallGraph } from './lib';

/*
  Interactivo 2 de m10-l02: rompe la consistencia.
  Pregunta: ¿por qué la admisibilidad no basta en búsqueda en grafo?
  El lector asigna h a cada nodo. Las aristas que violan h(n) ≤ c(n, n') + h(n') se marcan en rojo y los nodos con
  h > h* se señalan como inadmisibles. A* en grafo (test de meta al extraer, desempate por mayor g) se reproduce
  paso a paso: sin reapertura, la heurística admisible pero inconsistente inicial cierra C con un g malo y devuelve
  coste 6 en vez de 5; con reapertura recupera el óptimo. La familia exponencial (idea de Martelli) muestra el
  precio: 2^(k−1) expansiones para k nodos.
*/

const SMALL: SmallGraph = {
  names: ['S', 'A', 'B', 'C', 'G'],
  pos: [
    [0.07, 0.5],
    [0.36, 0.14],
    [0.42, 0.86],
    [0.64, 0.36],
    [0.93, 0.5],
  ],
  edges: [
    { u: 0, v: 1, c: 1 },
    { u: 0, v: 3, c: 3 },
    { u: 1, v: 3, c: 1 },
    { u: 3, v: 4, c: 3 },
    { u: 0, v: 2, c: 2 },
    { u: 2, v: 4, c: 5 },
  ],
  directed: false,
  start: 0,
  goal: 4,
};
const SMALL_H = [3, 4, 3, 0, 0];

type PresetKey = 'small' | 'm4' | 'm5';
const PRESETS: { value: PresetKey; label: string }[] = [
  { value: 'small', label: 'Grafo pequeño' },
  { value: 'm4', label: 'Familia exponencial, k = 4' },
  { value: 'm5', label: 'Familia exponencial, k = 5' },
];

function load(k: PresetKey): { G: SmallGraph; h: number[] } {
  if (k === 'small') return { G: SMALL, h: [...SMALL_H] };
  return martelliFamily(k === 'm4' ? 4 : 5);
}

const COL = {
  closed: `color-mix(in srgb, ${VIZ(1)} 38%, var(--viz-surface))`,
  open: VIZ(3),
  bad: VIZ(8),
  path: VIZ(5),
  edge: 'var(--viz-axis)',
};

export default function ConsistencyBreaker({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<PresetKey>('small');
  const [{ G, h }, setModel] = useState(() => load('small'));
  const [sel, setSel] = useState(1);
  const [reopen, setReopen] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();

  const hs = useMemo(() => hStar(G), [G]);
  const viol = useMemo(() => violations(G, h), [G, h]);
  const inadm = h.map((v, i) => v > hs[i]).map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
  const tr = useMemo(() => smallAstar(G, h, reopen), [G, h, reopen]);
  const stepper = useStepper(tr.steps.length, { interval: 900, startAtEnd: true });
  const st = tr.steps[Math.min(stepper.step, tr.steps.length - 1)];
  const atEnd = stepper.step >= tr.steps.length - 1;
  const Cstar = hs[G.start];

  const martelli = preset !== 'small';
  const Wd = width;
  const Hd = martelli ? (narrow ? 230 : 260) : narrow ? 250 : 290;
  const mx = narrow ? 30 : 44;
  const my = martelli ? 70 : 34;
  const P = (i: number): [number, number] => [r2(mx + G.pos[i][0] * (Wd - 2 * mx)), r2(martelli ? Hd - 52 : my + G.pos[i][1] * (Hd - 2 * my))];
  const R = narrow ? 17 : 21;

  const choose = (k: PresetKey) => {
    setPreset(k);
    const m = load(k);
    setModel(m);
    setSel(k === 'small' ? 1 : m.G.names.length - 2);
    stepper.setPlaying(false);
    stepper.setStep(10000);
  };
  const setH = (v: number) => {
    const nh = [...h];
    nh[sel] = v;
    setModel({ G, h: nh });
    stepper.setStep(10000);
  };

  const violEdge = new Set(viol.map((v) => v.edge));
  const pathEdges = new Set<string>();
  if (atEnd) for (let i = 1; i < tr.path.length; i++) pathEdges.add(`${tr.path[i - 1]}-${tr.path[i]}`);
  const onPath = (u: number, v: number) => pathEdges.has(`${u}-${v}`) || (!G.directed && pathEdges.has(`${v}-${u}`));

  const hMax = Math.max(8, Math.ceil(Math.max(hs[sel] === Infinity ? 0 : hs[sel], h[sel]) * 1.6));

  const fmt = (x: number) => (x === Infinity ? '∞' : String(x));
  const describe = (() => {
    if (en) {
      if (st.popped < 0) return `Initial state: the frontier contains ${G.names[G.start]} with $f = h(${G.names[G.start]}) = ${h[G.start]}$.`;
      const n = G.names[st.popped];
      if (st.goal) return `Pop goal ${n} with $g = ${st.g[st.popped]}$: finished. ${tr.cost === Cstar ? 'This is optimal.' : `The optimum was ${Cstar}: suboptimal solution.`}`;
      const parts = [`Expand ${n} with $g = ${st.g[st.popped]}$, $f = ${st.f[st.popped]}$.`];
      if (st.improved.length) parts.push(`Improve ${st.improved.map((i) => `${G.names[i]} ($g = ${st.g[i]}$)`).join(', ')}.`);
      if (st.reopened.length) parts.push(`Reopen ${st.reopened.map((i) => G.names[i]).join(', ')}, which was already closed.`);
      if (st.ignored.length) parts.push(`Find a better path to ${st.ignored.map((i) => G.names[i]).join(', ')}, but it is already closed and is ignored without reopening.`);
      return parts.join(' ');
    }
    if (st.popped < 0) return `Estado inicial: la frontera contiene ${G.names[G.start]} con $f = h(${G.names[G.start]}) = ${h[G.start]}$.`;
    const n = G.names[st.popped];
    if (st.goal) return `Se extrae la meta ${n} con $g = ${st.g[st.popped]}$: fin. ${tr.cost === Cstar ? 'Es el coste óptimo.' : `El óptimo era ${Cstar}: solución subóptima.`}`;
    const parts = [`Se expande ${n} con $g = ${st.g[st.popped]}$, $f = ${st.f[st.popped]}$.`];
    if (st.improved.length) parts.push(`Mejora ${st.improved.map((i) => `${G.names[i]} ($g = ${st.g[i]}$)`).join(', ')}.`);
    if (st.reopened.length) parts.push(`Reabre ${st.reopened.map((i) => G.names[i]).join(', ')}, que ya estaba cerrado.`);
    if (st.ignored.length) parts.push(`Encuentra un camino mejor a ${st.ignored.map((i) => G.names[i]).join(', ')}, pero ya está cerrado y sin reapertura se ignora.`);
    return parts.join(' ');
  })();

  const distinct = new Set(tr.steps.filter((s) => s.popped >= 0 && !s.goal).map((s) => s.popped)).size;
  const status = (() => {
    if (!atEnd) return null;
    if (en) {
      if (inadm.length) return { tone: 'warn' as const, text: `$h$ overestimates at ${inadm.map((i) => G.names[i]).join(', ')} ($h > h^*$): without admissibility, even reopening cannot guarantee optimality. Returned cost: ${fmt(tr.cost)}, optimum: ${Cstar}.` };
      if (tr.cost > Cstar) return { tone: 'warn' as const, text: `Admissible but inconsistent, without reopening: A* returns cost ${tr.cost} and the optimum is ${Cstar}. Enable reopening.` };
      if (viol.length && tr.reopenings) return { tone: 'good' as const, text: `With reopening, the cost is optimal (${tr.cost}), at the expense of ${tr.reopenings} reopenings: ${tr.expansions} expansions for ${distinct} distinct nodes.` };
      if (!viol.length) return { tone: 'good' as const, text: `Consistent: no node closes with a bad $g$, and A* returns the optimum (${tr.cost}) in ${tr.expansions} expansions without reopening.` };
      return { tone: 'info' as const, text: `Returned cost ${tr.cost}, optimum ${Cstar}. There are ${viol.length} inconsistent edges, but here expansion order never closes a node with a bad $g$.` };
    }
    if (inadm.length) return { tone: 'warn' as const, text: `$h$ sobreestima en ${inadm.map((i) => G.names[i]).join(', ')} ($h > h^*$): sin admisibilidad, ni siquiera la reapertura garantiza el óptimo. Coste devuelto: ${fmt(tr.cost)}, óptimo: ${Cstar}.` };
    if (tr.cost > Cstar) return { tone: 'warn' as const, text: `Admisible pero inconsistente, y sin reapertura: A* devuelve coste ${tr.cost} y el óptimo es ${Cstar}. Activa la reapertura.` };
    if (viol.length && tr.reopenings) return { tone: 'good' as const, text: `Con reapertura el coste es óptimo (${tr.cost}), a cambio de ${tr.reopenings} reapertura${tr.reopenings > 1 ? 's' : ''}: ${tr.expansions} expansiones para ${distinct} nodos distintos.` };
    if (!viol.length) return { tone: 'good' as const, text: `Consistente: ningún nodo se cierra con un $g$ malo y A* devuelve el óptimo (${tr.cost}) con ${tr.expansions} expansiones, sin reabrir nada.` };
    return { tone: 'info' as const, text: `Coste devuelto ${tr.cost}, óptimo ${Cstar}. Hay ${viol.length} arista${viol.length > 1 ? 's' : ''} inconsistente${viol.length > 1 ? 's' : ''}, pero en este caso el orden de expansión no llega a cerrar ningún nodo con un $g$ malo.` };
  })();

  // aristas: rectas en el grafo pequeño; arcos sobre la recta en la familia
  const edgeGeom = (u: number, v: number) => {
    const [x1, y1] = P(u);
    const [x2, y2] = P(v);
    if (!martelli || Math.abs(u - v) === 1) return { d: `M${x1},${y1} L${x2},${y2}`, lx: r2((x1 + x2) / 2), ly: r2((y1 + y2) / 2 - (martelli ? 9 : 0)) };
    const span = Math.abs(u - v);
    const hgt = r2(Math.min(Hd - 70, 30 + span * (narrow ? 26 : 34)));
    const mxp = r2((x1 + x2) / 2);
    return { d: `M${x1},${y1} Q${mxp},${r2(y1 - 2 * hgt)} ${x2},${y2}`, lx: mxp, ly: r2(y1 - hgt - 4) };
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        choose('small');
        setReopen(false);
      }}
      hint={en ? 'Choose a node and change its $h$. Play the search step by step and toggle reopening.' : 'Elige un nodo y cambia su $h$. Reproduce la búsqueda paso a paso y activa o desactiva la reapertura.'}
      controls={
        <>
          <Select label={en ? 'Graph' : 'Grafo'} value={preset} options={en ? PRESETS.map((p) => ({ ...p, label: p.value === 'small' ? 'Small graph' : `Exponential family, k = ${p.value === 'm4' ? 4 : 5}` })) : PRESETS} onChange={choose} />
          <Segmented label={en ? 'Node to edit' : 'Nodo a editar'} value={String(sel)} onChange={(v) => setSel(Number(v))} options={G.names.map((nm, i) => ({ value: String(i), label: nm }))} />
          <Slider label={`$h(${G.names[sel]})$ (${en ? 'exact' : 'exacta'}: $h^* = ${fmt(hs[sel])}$)`} value={h[sel]} min={0} max={hMax} step={1} onChange={setH} color={inadm.includes(sel) ? COL.bad : undefined} />
          <Toggle label={en ? 'Reopen closed nodes' : 'Reabrir nodos cerrados'} checked={reopen} onChange={(v) => { setReopen(v); stepper.setStep(10000); }} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Admissible ($h \le h^*$)` : String.raw`Admisible ($h \le h^*$)`} value={inadm.length ? `no (${inadm.map((i) => G.names[i]).join(', ')})` : (en ? 'yes' : 'sí')} />
          <Readout label={en ? 'Consistent' : 'Consistente'} value={viol.length ? `no (${viol.length} ${en ? `edge${viol.length > 1 ? 's' : ''}` : `arista${viol.length > 1 ? 's' : ''}`})` : (en ? 'yes' : 'sí')} />
          <Readout label={en ? 'Returned / optimal cost' : 'Coste devuelto / óptimo'} value={`${fmt(tr.cost)} / ${Cstar}`} emphasis={tr.cost !== Cstar} />
          <Readout label={en ? 'Expansions (distinct nodes)' : 'Expansiones (nodos distintos)'} value={`${tr.expansions} (${distinct})`} />
          <Readout label={en ? 'Reopenings' : 'Reaperturas'} value={String(tr.reopenings)} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${Wd} ${Hd}`} style={{ display: 'block', overflow: 'visible' }} role="img" aria-label={en ? 'Graph with each node heuristic and A* state' : 'Grafo con la heurística de cada nodo y el estado de A*'}>
          <defs>
            <marker id="cb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--viz-axis)" />
            </marker>
            <marker id="cb-arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={COL.bad} />
            </marker>
          </defs>
          {G.edges.map((e, k) => {
            const bad = violEdge.has(k);
            const pathE = onPath(e.u, e.v);
            const { d, lx, ly } = edgeGeom(e.u, e.v);
            return (
              <g key={k}>
                <path d={d} fill="none" stroke={pathE ? COL.path : bad ? COL.bad : COL.edge} strokeWidth={pathE ? 4 : bad ? 2.4 : 1.4} strokeDasharray={bad && !pathE ? '6 4' : undefined} opacity={pathE || bad ? 1 : 0.8} />
                <text x={lx} y={ly + 4} textAnchor="middle" style={{ font: `600 ${narrow ? 10 : 11.5}px var(--font-sans)`, fill: bad ? COL.bad : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4 }}>
                  {e.c}
                </text>
              </g>
            );
          })}
          {G.names.map((nm, i) => {
            const [x, y] = P(i);
            const isOpen = st.open[i];
            const isClosed = st.closed[i];
            const popped = st.popped === i;
            const fillC = isClosed ? COL.closed : 'var(--viz-surface)';
            const stroke = popped ? 'var(--accent)' : inadm.includes(i) ? COL.bad : isOpen ? COL.open : 'var(--ink-3)';
            const gTxt = st.g[i] === Infinity ? '' : `g=${st.g[i]} f=${st.f[i]}`;
            return (
              <g key={nm} style={{ cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${en ? 'Select node' : 'Seleccionar nodo'} ${nm}`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(i); } }} onClick={() => setSel(i)}>
                {i === sel && <circle cx={x} cy={y} r={R + 6} fill="none" stroke="var(--ink-3)" strokeDasharray="3 3" />}
                <circle cx={x} cy={y} r={R} fill={fillC} stroke={stroke} strokeWidth={popped ? 3.5 : isOpen || inadm.includes(i) ? 2.6 : 1.4} />
                <text x={x} y={y - 2} textAnchor="middle" style={{ font: `700 ${narrow ? 11 : 13}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {nm}
                </text>
                <text x={x} y={y + (narrow ? 10 : 12)} textAnchor="middle" style={{ font: `500 ${narrow ? 9 : 10.5}px var(--font-sans)`, fill: inadm.includes(i) ? COL.bad : 'var(--ink-2)' }}>
                  {`h=${h[i]}`}
                </text>
                {gTxt && (
                  <text x={x} y={martelli ? y + R + 15 : y < Hd / 2 ? y - R - 7 : y + R + 15} textAnchor="middle" style={{ font: `500 ${narrow ? 9 : 10.5}px var(--font-sans)`, fill: 'var(--ink-2)' }}>
                    {gTxt}
                  </text>
                )}
              </g>
            );
          })}
          {martelli && (
            <text x={P(G.start)[0]} y={Hd - 6} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {en ? 'start' : 'inicio'}
            </text>
          )}
          {martelli && (
            <text x={P(G.goal)[0]} y={Hd - 6} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
              {en ? 'goal' : 'meta'}
            </text>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem', minHeight: '3.2em', font: '400 0.84rem var(--font-sans)', color: 'var(--ink-2)' }}>
        <RichText text={describe} />
      </div>
      <Player locale={locale} stepper={stepper} label={(s) => (s === 0 ? (en ? 'start' : 'inicio') : `${en ? 'step' : 'paso'} ${s} ${en ? 'of' : 'de'} ${tr.steps.length - 1}`)} />
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'closed (expanded)' : 'cerrado (expandido)', color: COL.closed, kind: 'dot' },
            { label: en ? 'on frontier' : 'en la frontera', color: COL.open, kind: 'line' },
            { label: en ? 'edge violating $h(n) \\le c(n,n\') + h(n\')$' : 'arista que viola $h(n) \\le c(n,n\') + h(n\')$', color: COL.bad, kind: 'dash' },
            { label: en ? 'returned path' : 'camino devuelto', color: COL.path, kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
