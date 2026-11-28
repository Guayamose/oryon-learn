import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Select, Toggle, Readout, useNarrow, useStepper, Player, r2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

const nodes = ['A', 'S', 'T', 'L', 'B', 'E', 'X', 'D'] as const;
type Node = typeof nodes[number];
const parents: Record<Node, Node[]> = { A: [], S: [], T: ['A'], L: ['S'], B: ['S'], E: ['T', 'L'], X: ['E'], D: ['E', 'B'] };
const pos: Record<Node, [number, number]> = { A: [60, 35], S: [260, 35], T: [60, 100], L: [190, 100], B: [330, 100], E: [125, 165], X: [65, 230], D: [270, 230] };
const labels: Record<Node, string> = { A: 'Viaje', S: 'Hábito', T: 'T', L: 'L', B: 'B', E: 'E', X: 'Prueba', D: 'Síntoma' };
const edges = nodes.flatMap(n => parents[n].map(p => [p, n] as [Node, Node]));
function probability(n: Node, v: Record<Node, number>): number {
  switch (n) {
    case 'A': return .01; case 'S': return .5;
    case 'T': return v.A ? .05 : .01; case 'L': return v.S ? .1 : .01;
    case 'B': return v.S ? .6 : .3; case 'E': return v.T || v.L ? 1 : 0;
    case 'X': return v.E ? .98 : .05; case 'D': return v.E ? (v.B ? .9 : .7) : (v.B ? .8 : .1);
  }
}
function ball(x: Node, observed: Node[]) {
  const z = new Set(observed), ancestors = new Set(observed), stack = [...observed];
  while (stack.length) for (const p of parents[stack.pop()!]) if (!ancestors.has(p)) { ancestors.add(p); stack.push(p); }
  const children = (n: Node) => nodes.filter(c => parents[c].includes(n));
  const queue: [Node, 'up' | 'down'][] = [[x, 'up']], seen = new Set<string>(), reached = new Set<Node>(), active = new Set<string>();
  const steps: { reached: Set<Node>; active: Set<string>; node: Node }[] = [];
  while (queue.length) {
    const [n, dir] = queue.shift()!, key = `${n}:${dir}`;
    if (seen.has(key)) continue;
    seen.add(key); if (!z.has(n)) reached.add(n);
    const go = (v: Node, d: 'up' | 'down') => { active.add([n, v].sort().join(':')); queue.push([v, d]); };
    if (dir === 'up' && !z.has(n)) { parents[n].forEach(p => go(p, 'up')); children(n).forEach(c => go(c, 'down')); }
    if (dir === 'down') { if (!z.has(n)) children(n).forEach(c => go(c, 'down')); if (ancestors.has(n)) parents[n].forEach(p => go(p, 'up')); }
    steps.push({ reached: new Set(reached), active: new Set(active), node: n });
  }
  return { reached, active, steps };
}
function conditionalTable(x: Node, y: Node, z: Node[]) {
  const sums = new Map<string, number[]>();
  for (let mask = 0; mask < 256; mask++) {
    const v = Object.fromEntries(nodes.map((n, i) => [n, (mask >> i) & 1])) as Record<Node, number>;
    let p = 1; for (const n of nodes) { const q = probability(n, v); p *= v[n] ? q : 1 - q; }
    const key = z.map(n => v[n]).join(''), table = sums.get(key) || [0, 0, 0, 0]; table[2 * v[x] + v[y]] += p; sums.set(key, table);
  }
  return [...sums.entries()].flatMap(([key, t]) => { const s = t.reduce((a, b) => a + b, 0); if (s <= 1e-12) return []; const px = (t[2] + t[3])/s, py = (t[1] + t[3])/s, pxy = t[3]/s; return [{ key, px, py, pxy, delta: Math.abs(pxy - px*py) }]; });
}

/** Explora alcanzabilidad de Bayes-ball y contrasta la independencia con enumeración exacta. */
export default function BayesBall({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [x, setX] = useState<Node>('T'), [y, setY] = useState<Node>('L'), [obs, setObs] = useState<Node[]>([]);
  const narrow = useNarrow(), observed = obs.filter(n => n !== x && n !== y);
  const state = useMemo(() => ball(x, observed), [x, observed.join(',')]);
  const stepper = useStepper(state.steps.length, {startAtEnd: true, interval: 500});
  useEffect(() => { stepper.setPlaying(false); stepper.setStep(state.steps.length - 1); }, [state]);
  const frame = state.steps[stepper.step] || state.steps[state.steps.length - 1];
  const rows = useMemo(() => conditionalTable(x, y, observed), [x, y, observed.join(',')]);
  const delta = Math.max(0, ...rows.map(r => r.delta));
  const englishLabels: Record<Node, string> = { A: 'Travel', S: 'Habit', T: 'T', L: 'L', B: 'B', E: 'E', X: 'Test', D: 'Symptom' };
  const choices = nodes.map(n => ({ value: n, label: `${n} (${en ? englishLabels[n] : labels[n]})` }));
  return <Widget locale={localeOverride} layout="bottom" hint={en ? 'Choose two different nodes and mark evidence. Try T and L before and after observing E or its descendant X.' : 'Elige dos nodos distintos y marca evidencia. Prueba T y L antes y después de observar E o su descendiente X.'} onReset={() => { setX('T'); setY('L'); setObs([]); }} controls={<>
    <Select label={en ? 'Source' : 'Origen'} value={x} options={choices} onChange={v => { setX(v); if (v === y) setY(x); }} />
    <Select label={en ? 'Target' : 'Destino'} value={y} options={choices} onChange={v => { setY(v); if (v === x) setX(y); }} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem 1rem' }}>{nodes.filter(n => n !== x && n !== y).map(n => <Toggle key={n} label={`${en ? 'Observe' : 'Observar'} ${n}`} checked={observed.includes(n)} onChange={v => setObs(v ? [...observed, n] : observed.filter(k => k !== n))} />)}</div>
  </>} readouts={<><Readout label={en ? 'Graphical criterion' : 'Criterio gráfico'} value={state.reached.has(y) ? (en ? 'active path' : 'camino activo') : (en ? 'separated' : 'separados')} /><Readout label={en ? 'Maximum exact conditional discrepancy' : 'Máxima discrepancia condicional exacta'} value={delta.toFixed(5)} /></>}>
    <svg viewBox="0 0 390 270" role="img" aria-label={en ? 'Directed network with evidence nodes marked and paths explored by the ball' : 'Red dirigida. Nodos de evidencia marcados y caminos explorados por la bola'} style={{ width: '100%', maxHeight: narrow ? 270 : 340 }}>
      <defs><marker id="bb-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)" /></marker></defs>
      {edges.map(([a, b]) => { const [ax, ay] = pos[a], [bx, by] = pos[b], dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), k = 19 / d; return <line key={a+b} x1={r2(ax+dx*k)} y1={r2(ay+dy*k)} x2={r2(bx-dx*k)} y2={r2(by-dy*k)} stroke={frame.active.has([a,b].sort().join(':')) ? 'var(--viz-1)' : 'var(--line-strong)'} strokeWidth={frame.active.has([a,b].sort().join(':')) ? 3 : 1.5} markerEnd="url(#bb-arrow)" />; })}
      {nodes.map(n => <g key={n} role={n !== x && n !== y ? 'button' : undefined} tabIndex={n !== x && n !== y ? 0 : undefined} aria-label={n !== x && n !== y ? (en ? 'Toggle observation of ' : 'Cambiar observación de ') + n : undefined} onClick={() => { if (n !== x && n !== y) setObs(observed.includes(n) ? observed.filter(k => k !== n) : [...observed, n]); }} onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && n !== x && n !== y) { e.preventDefault(); setObs(observed.includes(n) ? observed.filter(k => k !== n) : [...observed, n]); } }}><circle cx={pos[n][0]} cy={pos[n][1]} r="17" fill={observed.includes(n) ? 'var(--surface-3)' : 'var(--viz-surface)'} stroke={n === x || n === y ? 'var(--viz-5)' : frame.reached.has(n) ? 'var(--viz-1)' : 'var(--line-strong)'} strokeWidth={n === frame.node ? 4 : 2} /><text x={pos[n][0]} y={pos[n][1]+5} textAnchor="middle" fill="var(--ink)" fontSize="14">{n}</text></g>)}
    </svg>
    <Player locale={localeOverride} stepper={stepper} label={step => (en ? 'Step ' : 'Paso ') + (step + 1) + (en ? ' of ' : ' de ') + state.steps.length + ': ' + (state.steps[step]?.node || '')} />
    <div style={{ color: 'var(--ink-2)', fontSize: '0.85rem' }}>{en ? 'Blue: explored paths; filled gray: observed; magenta: query. The numerical value summarizes every possible evidence configuration with positive probability.' : 'Azul: recorridos explorados; gris relleno: observado; magenta: consulta. El valor numérico resume todas las configuraciones posibles de la evidencia con probabilidad positiva.'}</div>
    <div style={{overflow:'auto', maxHeight:'12rem', marginTop:'.8rem'}}>{narrow ? rows.map(row=><div key={row.key} style={{fontSize:'.85rem',padding:'.5rem 0',borderBottom:'1px solid var(--line)'}}>{en ? 'Evidence' : 'Evidencia'} {observed.join(', ') || (en ? 'empty' : 'vacía')}: {row.key || (en ? 'none' : 'ninguna')}<br/>P({x}=1): {row.px.toFixed(4)}; P({y}=1): {row.py.toFixed(4)}<br/>{en ? 'Joint' : 'Conjunta'}: {row.pxy.toFixed(4)}; {en ? 'product' : 'producto'}: {(row.px*row.py).toFixed(4)}</div>) : <table style={{width:'100%',fontSize:'.85rem',borderCollapse:'collapse',textAlign:'right'}}><thead><tr><th scope="col">{en ? 'Evidence' : 'Evidencia'} {observed.join(', ') || (en ? 'empty' : 'vacía')}</th><th scope="col">P({x}=1)</th><th scope="col">P({y}=1)</th><th scope="col">P({x}=1, {y}=1)</th><th scope="col">{en ? 'Product' : 'Producto'}</th></tr></thead><tbody>{rows.map(row=><tr key={row.key}><th scope="row">{row.key || (en ? 'none' : 'ninguna')}</th><td>{row.px.toFixed(4)}</td><td>{row.py.toFixed(4)}</td><td>{row.pxy.toFixed(4)}</td><td>{(row.px*row.py).toFixed(4)}</td></tr>)}</tbody></table>}</div>
  </Widget>;
}
