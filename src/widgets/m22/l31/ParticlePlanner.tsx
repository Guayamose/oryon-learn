import { useMemo, useState } from 'react';
import { Widget, Button, Select, BarChart, Readout, rng, num } from '@/widgets/kit';

type Action = 'izquierda' | 'derecha' | 'abrir';
type Observation = 'borde' | 'puerta' | 'centro';
const actions: Action[] = ['izquierda', 'derecha', 'abrir'];
const observations: Observation[] = ['borde', 'puerta', 'centro'];
const place = (s: number): Observation => s === 0 || s === 4 ? 'borde' : s === 2 ? 'centro' : 'puerta';
const transition = (s: number, a: Action) => a === 'izquierda' ? Math.max(0, s - 1) : a === 'derecha' ? Math.min(4, s + 1) : s;
const likelihood = (s: number, o: Observation) => place(s) === o ? .85 : .075;
type Stats = { n: number; sum: number; children: Record<string, Node> };
type Node = { n: number; stats: Stats[] };
const node = (): Node => ({ n: 0, stats: actions.map(() => ({ n: 0, sum: 0, children: {} })) });

function plan(particles: number[]) {
  const random = rng(9381), root = node();
  function sampleObservation(s: number): Observation {
    const u = random.uniform();
    if (u < .85) return place(s);
    const other = observations.filter(o => o !== place(s));
    return other[u < .925 ? 0 : 1];
  }
  function simulate(s: number, current: Node, depth: number): number {
    if (depth === 0) return 0;
    const unexplored = current.stats.findIndex(x => x.n === 0);
    const index = unexplored >= 0 ? unexplored : current.stats.reduce((best, x, i, arr) =>
      x.sum / x.n + 8 * Math.sqrt(Math.log(current.n) / x.n) > arr[best].sum / arr[best].n + 8 * Math.sqrt(Math.log(current.n) / arr[best].n) ? i : best, 0);
    const a = actions[index], stats = current.stats[index];
    let total: number;
    if (a === 'abrir') total = s === 2 ? 5 : -5;
    else {
      const next = transition(s, a), o = sampleObservation(next);
      const reward = next === s ? -1 : -.2;
      if (!stats.children[o]) stats.children[o] = node();
      total = reward + .95 * simulate(next, stats.children[o], depth - 1);
    }
    current.n++; stats.n++; stats.sum += total; return total;
  }
  for (let i = 0; i < 500; i++) simulate(particles[random.int(0, particles.length - 1)], root, 4);
  return root.stats;
}

/** Filtrado de un robot en pasillo y árbol POMCP generado desde sus partículas. */
export default function ParticlePlanner() {
  const initial = () => Array.from({ length: 200 }, (_, i) => i < 100 ? 1 : 3);
  const [particles, setParticles] = useState<number[]>(initial);
  const [action, setAction] = useState<Action>('derecha');
  const [observation, setObservation] = useState<Observation>('centro');
  const [step, setStep] = useState(0);
  const [note, setNote] = useState('Prior: puertas idénticas en las posiciones 1 y 3.');
  const stats = useMemo(() => plan(particles), [particles]);
  const selected = stats.reduce((best, s, i) => s.n > stats[best].n ? i : best, 0);
  const advance = () => {
    const moved = particles.map(s => transition(s, action));
    const weights = moved.map(s => likelihood(s, observation));
    const sum = weights.reduce((a, b) => a + b, 0);
    const random = rng(300 + step); const cumulative: number[] = []; let acc = 0;
    weights.forEach(w => { acc += w / sum; cumulative.push(acc); });
    const result = moved.map(() => { const u = random.uniform(); const i = cumulative.findIndex(x => u <= x); return moved[i < 0 ? moved.length - 1 : i]; });
    setParticles(result); setStep(step + 1);
    setNote(`Acción ${action}, observación ${observation}: propagación y remuestreo con semilla ${300 + step}.`);
  };
  return <Widget hint="Elige un movimiento y la observación recibida; la búsqueda vuelve a planificar desde las partículas." onReset={() => { setParticles(initial()); setAction('derecha'); setObservation('centro'); setStep(0); setNote('Prior: puertas idénticas en las posiciones 1 y 3.'); }}
    controls={<><Select label="Movimiento" value={action} onChange={setAction} options={[{ value: 'izquierda', label: 'Izquierda' }, { value: 'derecha', label: 'Derecha' }]} /><Select label="Observación" value={observation} onChange={setObservation} options={observations.map(o => ({ value: o, label: o }))} /><Button onClick={advance}>Actualizar creencia</Button></>}
    readouts={<><Readout label="Acción más visitada" value={actions[selected]} /><Readout label="Simulaciones / horizonte" value="500 / 4" />{stats.map((s, i) => <Readout key={actions[i]} label={`${actions[i]}: visitas, valor medio`} value={`${s.n}, ${num(s.sum / s.n, 2)}`} />)}</>}>
    <div style={{ padding: '.4rem .5rem', color: 'var(--ink-2)' }}>{note}</div>
    <BarChart data={[0, 1, 2, 3, 4].map(s => ({ label: `${s} ${place(s)}`, value: particles.filter(x => x === s).length }))} />
    <div style={{ padding: '.5rem', color: 'var(--ink-2)' }}>
      <strong>Ramas de la raíz</strong>
      {stats.map((s, i) => <div key={actions[i]} style={{ paddingTop: '.25rem' }}>
        {actions[i]}: {actions[i] === 'abrir' ? `${s.n} visitas, termina` : observations.map(o => `${o} ${s.children[o]?.n ?? 0}`).join(' · ')}
      </div>)}
    </div>
  </Widget>;
}
