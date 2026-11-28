import { useMemo, useState } from 'react';
import { Widget, Segmented, Toggle, Slider, Readout, Callout, Legend, RichText, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { deliveryTask, stateOf, relaxedCosts, relaxedPlan, hPlus, optimalCost, rpgLayers, bellmanFordSweeps, INF } from './lib';

/*
  Interactivo 2 de m10-l20: el grafo de planificación relajado.
  Pregunta: ¿qué calculan h_max, h_add y h_FF sobre el mismo grafo, y por qué se ordenan como se ordenan?
  Problema de reparto: un camión en A, carretera A-B-C, p1 en A y p2 en B, ambos a C (opcionalmente, el camión
  vuelve a A). El grafo por capas (lib.ts, rpgLayers) coloca cada átomo y cada acción en la primera capa en que
  aparecen. Cada átomo muestra su valor h_max o h_add (lib.ts, relaxedCosts: Dijkstra generalizado; el deslizador
  muestra las barridas de Bellman-Ford hacia el mismo punto fijo). El plan relajado de FF (mejores soportes de h_add)
  va resaltado. Tocar una acción cambia su coste (1, 2, 3). Lecturas: h_max, h+, h_FF, h_add y h*, todas calculadas.
*/

const PLACES = ['A', 'B', 'C'];
const PKGS = [
  { name: 'p1', from: 'A', to: 'C' },
  { name: 'p2', from: 'B', to: 'C' },
];

const atomLabel = (a: string) => {
  const [x, y] = a.split(':');
  return x === 't' ? `t@${y}` : y === 't' ? `${x}∈t` : `${x}@${y}`;
};
const actLabel = (a: string) =>
  a
    .replace('conducir ', 'con ')
    .replace('descargar ', 'des ')
    .replace(/^cargar /, 'car ');
const fmtV = (v: number) => (v === INF ? '∞' : String(v));

export default function RelaxedPlanningGraph({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [back, setBack] = useState(false);
  const [mode, setMode] = useState<'max' | 'add'>('add');
  const [showPlan, setShowPlan] = useState(true);
  const [costs, setCosts] = useState<Record<string, number>>({});
  const [sweeps, setSweeps] = useState(6); // 6 = punto fijo
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const task = useMemo(() => deliveryTask({ places: PLACES, truckAt: 'A', packages: PKGS, truckBack: back ? 'A' : null }, costs), [back, costs]);
  const s0 = useMemo(() => stateOf(task, task.init), [task]);
  const rcMax = useMemo(() => relaxedCosts(task, s0, 'max'), [task, s0]);
  const rcAdd = useMemo(() => relaxedCosts(task, s0, 'add'), [task, s0]);
  const rp = useMemo(() => relaxedPlan(task, s0, rcAdd) ?? [], [task, s0, rcAdd]);
  const hff = rp.reduce((t, a) => t + task.actions[a].cost, 0);
  const hplus = useMemo(() => hPlus(task, s0), [task, s0]);
  const hstar = useMemo(() => optimalCost(task, s0), [task, s0]);
  const layers = useMemo(() => rpgLayers(task, s0), [task, s0]);
  const fixed = sweeps >= 6;
  const values = useMemo(() => (fixed ? (mode === 'max' ? rcMax.cost : rcAdd.cost) : bellmanFordSweeps(task, s0, mode, sweeps)), [fixed, mode, rcMax, rcAdd, task, s0, sweeps]);

  // geometría: columnas F0, A0, F1, A1, ... (en móvil, filas)
  const D = layers.depth;
  const cols: { kind: 'atom' | 'act'; ids: number[] }[] = [];
  for (let k = 0; k <= D; k++) {
    cols.push({ kind: 'atom', ids: task.atoms.map((_, i) => i).filter((i) => layers.atomLayer[i] === k) });
    if (k < D) cols.push({ kind: 'act', ids: task.actions.map((a) => a.id).filter((i) => layers.actionLayer[i] === k) });
  }
  const maxRows = Math.max(...cols.map((c) => c.ids.length));
  const vertical = narrow;
  const nodeW = vertical ? Math.min(62, (width - 8) / maxRows - 4) : Math.min(78, (width - 10) / cols.length - 10);
  const nodeH = vertical ? 30 : 32;
  const H = vertical ? cols.length * 58 + 10 : maxRows * 44 + 30;
  const pos = new Map<string, { x: number; y: number }>();
  cols.forEach((c, ci) => {
    c.ids.forEach((id, j) => {
      const along = vertical ? 22 + ci * 58 : 8 + nodeW / 2 + (ci * (width - 16 - nodeW)) / Math.max(1, cols.length - 1);
      const across = vertical ? (width / (c.ids.length + 1)) * (j + 1) : 22 + ((H - 34) / Math.max(1, c.ids.length)) * (j + 0.5);
      pos.set(`${c.kind}${id}`, vertical ? { x: across, y: along } : { x: along, y: across });
    });
  });
  const inPlan = new Set(rp);
  const planEdge = (ai: number, q: number) => showPlan && inPlan.has(ai) && rcAdd.best[q] === ai && !s0[q];

  const edges: { d: string; plan: boolean }[] = [];
  const link = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    vertical ? `M${r2(a.x)} ${r2(a.y + nodeH / 2)}L${r2(b.x)} ${r2(b.y - nodeH / 2)}` : `M${r2(a.x + nodeW / 2)} ${r2(a.y)}L${r2(b.x - nodeW / 2)} ${r2(b.y)}`;
  for (const a of task.actions) {
    const pa = pos.get(`act${a.id}`);
    if (!pa) continue;
    for (const p of a.pre) {
      const pp = pos.get(`atom${p}`);
      if (pp) edges.push({ d: link(pp, pa), plan: showPlan && inPlan.has(a.id) });
    }
    for (const q of a.add) {
      const pq = pos.get(`atom${q}`);
      if (pq && (layers.atomLayer[q] === layers.actionLayer[a.id] + 1 || planEdge(a.id, q))) edges.push({ d: link(pa, pq), plan: planEdge(a.id, q) });
    }
  }

  const goalSet = new Set(task.goal);
  const cycleCost = (name: string) => setCosts((c) => ({ ...c, [name]: ((c[name] ?? 1) % 3) + 1 }));
  const edited = Object.values(costs).some((v) => v !== 1);

  const msgs: { tone: 'warn' | 'info'; text: string }[] = [];
  if (hstar > hplus)
    msgs.push({ tone: 'warn', text: `$h^* = ${hstar} > h^+ = ${hplus}$: la relajación olvida que, al conducir, el camión deja de estar donde estaba; para ella, la meta $t@A$ sigue cierta y volver sale gratis.` });
  if (rcAdd.h > hstar)
    msgs.push({ tone: 'warn', text: `$h_{\\text{add}} = ${rcAdd.h} > h^* = ${hstar}$: al sumar las metas por separado cuenta dos veces lo que comparten (el viaje hasta C). No es admisible.` });
  else msgs.push({ tone: 'info', text: `Aquí $h_{\\text{add}} = ${rcAdd.h}$ no supera a $h^* = ${hstar}$, pero sigue sumando por separado lo que las metas comparten.` });
  if (rcMax.h < hplus) msgs.push({ tone: 'info', text: `$h_{\\max} = ${rcMax.h}$ solo mira la meta más cara: admisible, pero se queda corta.` });
  if (en) {
    msgs.length = 0;
    if (hstar > hplus) msgs.push({ tone: 'warn', text: `$h^* = ${hstar} > h^+ = ${hplus}$: the relaxation forgets that driving moves the truck away from its previous location; the goal $t@A$ remains true and returning is free.` });
    if (rcAdd.h > hstar) msgs.push({ tone: 'warn', text: `$h_{\\text{add}} = ${rcAdd.h} > h^* = ${hstar}$: summing goals separately counts shared work twice (the journey to C). It is not admissible.` });
    else msgs.push({ tone: 'info', text: `Here $h_{\\text{add}} = ${rcAdd.h}$ does not exceed $h^* = ${hstar}$, but still sums shared work separately for each goal.` });
    if (rcMax.h < hplus) msgs.push({ tone: 'info', text: `$h_{\\max} = ${rcMax.h}$ considers only the most expensive goal: admissible, but an underestimate.` });
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setBack(false);
        setMode('add');
        setShowPlan(true);
        setCosts({});
        setSweeps(6);
      }}
      hint={en ? 'Select an action to change its cost (1, 2, 3). Adjust the sweeps to see how the fixed point is reached.' : 'Toca una acción para cambiar su coste (1, 2, 3). Mueve las barridas para ver cómo se llega al punto fijo.'}
      controls={
        <>
          <Segmented label={en ? 'Value of each atom' : 'Valor de cada átomo'} value={mode} options={[{ value: 'max', label: '$h_{\\max}$' }, { value: 'add', label: '$h_{\\text{add}}$' }]} onChange={setMode} />
          <Slider label={en ? 'Bellman-Ford sweeps' : 'Barridas de Bellman-Ford'} value={sweeps} min={0} max={6} step={1} onChange={setSweeps} format={(v) => (v >= 6 ? (en ? 'fixed point' : 'punto fijo') : String(v))} />
          <Toggle label={en ? 'FF relaxed plan' : 'Plan relajado de FF'} checked={showPlan} onChange={setShowPlan} color={VIZ(2)} />
          <Toggle label={en ? 'Truck must return to A' : 'El camión debe volver a A'} checked={back} onChange={setBack} />
        </>
      }
      readouts={
        <>
          <Readout label="$h_{\max}$" value={fmtV(rcMax.h)} />
          <Readout label={en ? '$h^+$ (exact)' : '$h^+$ (exacta)'} value={fmtV(hplus)} />
          <Readout label="$h_{\text{FF}}$" value={fmtV(hff)} color={VIZ(2)} />
          <Readout label="$h_{\text{add}}$" value={fmtV(rcAdd.h)} />
          <Readout label={en ? '$h^*$ (true optimum)' : '$h^*$ (óptimo real)'} value={fmtV(hstar)} emphasis />
          {msgs.map((m, i) => (
            <Callout key={i} tone={m.tone}>
              <RichText text={m.text} />
            </Callout>
          ))}
          {edited && <Callout tone="info">{en ? 'Edited costs: values measure cost, not number of actions.' : 'Costes editados: los valores son de coste, no de número de acciones.'}</Callout>}
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} style={{ display: 'block' }} role="img" aria-label={en ? 'Relaxed planning graph for the delivery problem' : 'Grafo de planificación relajado del problema de reparto'}>
          {cols.map((c, ci) => {
            const lbl = c.kind === 'atom' ? `F${ci / 2}` : `A${(ci - 1) / 2}`;
            const first = pos.get(`${c.kind}${c.ids[0]}`);
            if (!first) return null;
            return vertical ? (
              <text key={ci} x={2} y={r2(first.y + 4)} style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {lbl}
              </text>
            ) : (
              <text key={ci} x={r2(first.x)} y={12} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {lbl}
              </text>
            );
          })}
          {edges.filter((e) => !e.plan).map((e, i) => <path key={`e${i}`} d={e.d} stroke="var(--viz-grid)" strokeWidth={1} fill="none" />)}
          {edges.filter((e) => e.plan).map((e, i) => <path key={`p${i}`} d={e.d} stroke={VIZ(2)} strokeWidth={2.2} fill="none" />)}
          {task.actions.map((a) => {
            const p = pos.get(`act${a.id}`);
            if (!p) return null;
            const hl = showPlan && inPlan.has(a.id);
            return (
              <g key={`a${a.id}`} onClick={() => cycleCost(a.name)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycleCost(a.name); } }} tabIndex={0} style={{ cursor: 'pointer' }} role="button" aria-label={`${a.name}, ${en ? 'cost' : 'coste'} ${a.cost}`}>
                <rect x={r2(p.x - nodeW / 2)} y={r2(p.y - nodeH / 2)} width={r2(nodeW)} height={nodeH} rx={3} fill="var(--viz-surface)" stroke={hl ? VIZ(2) : 'var(--ink-3)'} strokeWidth={hl ? 2.2 : 1} />
                <text x={r2(p.x)} y={r2(p.y - 2)} textAnchor="middle" style={{ font: `${vertical ? 8.5 : 9.5}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {actLabel(a.name)}
                </text>
                <text x={r2(p.x)} y={r2(p.y + 10)} textAnchor="middle" style={{ font: `600 ${vertical ? 8.5 : 9.5}px var(--font-sans)`, fill: a.cost !== 1 ? VIZ(8) : 'var(--ink-3)' }}>
                  {`c = ${a.cost}`}
                </text>
              </g>
            );
          })}
          {task.atoms.map((name, i) => {
            const p = pos.get(`atom${i}`);
            if (!p) return null;
            const isGoal = goalSet.has(i);
            return (
              <g key={`f${i}`}>
                <rect x={r2(p.x - nodeW / 2)} y={r2(p.y - nodeH / 2)} width={r2(nodeW)} height={nodeH} rx={nodeH / 2} fill={isGoal ? 'color-mix(in srgb, var(--viz-1) 16%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={isGoal ? VIZ(1) : 'var(--ink-2)'} strokeWidth={isGoal ? 2 : 1.2} />
                <text x={r2(p.x)} y={r2(p.y - 2)} textAnchor="middle" style={{ font: `600 ${vertical ? 9 : 10.5}px var(--font-mono)`, fill: 'var(--ink)' }}>
                  {atomLabel(name)}
                </text>
                <text x={r2(p.x)} y={r2(p.y + 10)} textAnchor="middle" style={{ font: `700 ${vertical ? 9 : 10}px var(--font-sans)`, fill: values[i] === INF ? 'var(--ink-3)' : VIZ(5) }}>
                  {fmtV(values[i])}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.35rem' }}>
          <Legend
            items={[
              { label: en ? 'atom (blue border for goal) and its value' : 'átomo (meta con borde azul) y su valor', color: VIZ(5), kind: 'dot' },
              { label: en ? 'action and cost (select to change)' : 'acción con su coste (toca para cambiarlo)', color: 'var(--ink-3)', kind: 'dot' },
              { label: en ? 'FF relaxed plan' : 'plan relajado de FF', color: VIZ(2), kind: 'line' },
            ]}
          />
          <div style={{ font: '0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: '0.2rem' }}>
            {en ? 't@B: the truck is at B; p1∈t: p1 is inside the truck; car, des, con: load, unload, drive. Each node appears in the first layer where it is reachable.' : 't@B: el camión está en B; p1∈t: p1 va dentro del camión; car, des, con: cargar, descargar, conducir. Cada nodo aparece en la primera capa en que es alcanzable.'}
          </div>
        </div>
      </div>
    </Widget>
  );
}
