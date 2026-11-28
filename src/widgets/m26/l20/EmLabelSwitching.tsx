import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Player, Readout, Toggle, Widget, num, rng, useStepper, type Series } from '@/widgets/kit';

const N = 180;
const STEPS = 80;
const INITIAL_SEED = 2620;
const MIN_PROBABILITY = 1e-8;
const MIN_SIGMA = 0.05;
const COLORS = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-8)'];
const RUN_NAMES = ['Inicio A', 'Inicio A permutado', 'Inicio simétrico', 'Inicio extremo'];

type Pair = [number, number];
type Matrix = [Pair, Pair];
type Model = { pi: Pair; transition: Matrix; mu: Pair; sigma: Pair };
type Expectation = { ll: number; gamma: Pair[]; xiSum: Matrix; occupancy: Pair };
type Snapshot = { model: Model; ll: number; occupancy: Pair };

/** Muestra de un HMM gaussiano explícito, idéntica entre inicializaciones. */
export function simulateHmm(seed: number): number[] {
  const random = rng(seed);
  const y: number[] = [];
  let state = random.uniform() < 2 / 3 ? 0 : 1;
  for (let t = 0; t < N; t++) {
    if (t > 0) state = random.uniform() < (state === 0 ? 0.95 : 0.08) ? 0 : 1;
    y.push((state === 0 ? -1 : 1) + 0.6 * random.normal());
  }
  return y;
}

function logAdd(a: number, b: number): number {
  const largest = Math.max(a, b);
  if (largest === -Infinity) return -Infinity;
  return largest + Math.log(Math.exp(a - largest) + Math.exp(b - largest));
}

function logDensity(y: number, mean: number, sigma: number): number {
  return -0.5 * (Math.log(2 * Math.PI * sigma * sigma) + ((y - mean) / sigma) ** 2);
}

/** Forward y backward logarítmicos: γₜ(i) y recuentos esperados ξₜ(i,j). */
export function expectation(y: number[], model: Model): Expectation {
  const n = y.length;
  const emissions: Pair[] = y.map((value) => [logDensity(value, model.mu[0], model.sigma[0]), logDensity(value, model.mu[1], model.sigma[1])]);
  const la: Matrix = [[Math.log(model.transition[0][0]), Math.log(model.transition[0][1])], [Math.log(model.transition[1][0]), Math.log(model.transition[1][1])]];
  const forward: Pair[] = Array.from({ length: n }, () => [0, 0]);
  const backward: Pair[] = Array.from({ length: n }, () => [0, 0]);
  forward[0] = [Math.log(model.pi[0]) + emissions[0][0], Math.log(model.pi[1]) + emissions[0][1]];
  for (let t = 1; t < n; t++) for (let j = 0; j < 2; j++) {
    forward[t][j] = emissions[t][j] + logAdd(forward[t - 1][0] + la[0][j], forward[t - 1][1] + la[1][j]);
  }
  const ll = logAdd(forward[n - 1][0], forward[n - 1][1]);
  for (let t = n - 2; t >= 0; t--) for (let i = 0; i < 2; i++) {
    backward[t][i] = logAdd(la[i][0] + emissions[t + 1][0] + backward[t + 1][0], la[i][1] + emissions[t + 1][1] + backward[t + 1][1]);
  }
  const occupancy: Pair = [0, 0];
  const xiSum: Matrix = [[0, 0], [0, 0]];
  const gamma: Pair[] = [];
  for (let t = 0; t < n; t++) {
    const norm = logAdd(forward[t][0] + backward[t][0], forward[t][1] + backward[t][1]);
    const row: Pair = [Math.exp(forward[t][0] + backward[t][0] - norm), Math.exp(forward[t][1] + backward[t][1] - norm)];
    gamma.push(row); occupancy[0] += row[0]; occupancy[1] += row[1];
    if (t < n - 1) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      xiSum[i][j] += Math.exp(forward[t][i] + la[i][j] + emissions[t + 1][j] + backward[t + 1][j] - ll);
    }
  }
  return { ll, gamma, xiSum, occupancy };
}

function bounded(p: number): number { return Math.max(MIN_PROBABILITY, Math.min(1 - MIN_PROBABILITY, p)); }

/** Máximo de Q con límites explícitos: filas de transición y desviaciones típicas. */
function maximize(y: number[], before: Model, e: Expectation): Model {
  const first = bounded(e.gamma[0][0]);
  const transition = [0, 1].map((i) => {
    const total = e.xiSum[i][0] + e.xiSum[i][1];
    const p = total > 1e-280 ? bounded(e.xiSum[i][0] / total) : before.transition[i][0];
    return [p, 1 - p] as Pair;
  }) as Matrix;
  const mu: Pair = [0, 0]; const sigma: Pair = [0, 0];
  for (let i = 0; i < 2; i++) {
    const weight = e.occupancy[i];
    if (weight < 1e-280) { mu[i] = before.mu[i]; sigma[i] = before.sigma[i]; continue; }
    mu[i] = y.reduce((sum, value, t) => sum + e.gamma[t][i] * value, 0) / weight;
    const variance = y.reduce((sum, value, t) => sum + e.gamma[t][i] * (value - mu[i]) ** 2, 0) / weight;
    sigma[i] = Math.sqrt(Math.max(MIN_SIGMA ** 2, variance));
  }
  return { pi: [first, 1 - first], transition, mu, sigma };
}

export function emTrajectory(y: number[], initial: Model): Snapshot[] {
  const snapshots: Snapshot[] = [];
  let model = initial;
  for (let iteration = 0; iteration <= STEPS; iteration++) {
    const e = expectation(y, model);
    snapshots.push({ model, ll: e.ll, occupancy: e.occupancy });
    if (iteration < STEPS) model = maximize(y, model, e);
  }
  return snapshots;
}

function startingModels(y: number[]): Model[] {
  return [
    { pi: [0.5, 0.5], transition: [[0.8, 0.2], [0.2, 0.8]], mu: [-0.6, 0.7], sigma: [0.8, 0.8] },
    { pi: [0.5, 0.5], transition: [[0.8, 0.2], [0.2, 0.8]], mu: [0.7, -0.6], sigma: [0.8, 0.8] },
    { pi: [0.5, 0.5], transition: [[0.5, 0.5], [0.5, 0.5]], mu: [0, 0], sigma: [1, 1] },
    { pi: [0.99, 0.01], transition: [[0.98, 0.02], [0.5, 0.5]], mu: [0, Math.max(...y)], sigma: [1.5, 0.07] },
  ];
}

/** Solo cambia nombres, filas y columnas: no altera ninguna verosimilitud. */
function ordered(snapshot: Snapshot, reorder: boolean): Snapshot {
  const { model, occupancy } = snapshot;
  if (!reorder || model.mu[0] <= model.mu[1]) return snapshot;
  return {
    ll: snapshot.ll,
    occupancy: [occupancy[1], occupancy[0]],
    model: { pi: [model.pi[1], model.pi[0]], mu: [model.mu[1], model.mu[0]], sigma: [model.sigma[1], model.sigma[0]], transition: [[model.transition[1][1], model.transition[1][0]], [model.transition[0][1], model.transition[0][0]]] },
  };
}

export default function EmLabelSwitching({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [seed, setSeed] = useState(INITIAL_SEED);
  const [reorder, setReorder] = useState(false);
  const stepper = useStepper(STEPS + 1, { interval: 250 });
  const y = useMemo(() => simulateHmm(seed), [seed]);
  const runs = useMemo(() => startingModels(y).map((model) => emTrajectory(y, model)), [y]);
  const step = stepper.step;
  const best = runs.reduce((winner, run, i) => run[step].ll > runs[winner][step].ll ? i : winner, 0);
  const minDelta = Math.min(...runs.flatMap((run) => run.slice(1).map((value, i) => value.ll - run[i].ll)));
  const curves: Series[] = runs.map((run, i) => ({ name: tr(RUN_NAMES[i]), color: COLORS[i], dashed: i === 1, points: run.map((value, iteration) => [iteration, value.ll]) }));
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Reproduce EM, compara los cuatro inicios y ordena las etiquetas por media.")} onReset={() => { setSeed(INITIAL_SEED); setReorder(false); stepper.reset(); }} controls={<>
    <Toggle label={tr("Ordenar etiquetas por media")} checked={reorder} onChange={setReorder} />
    <Button onClick={() => { setSeed((previous) => previous + 1); stepper.reset(); }}>{""}{tr("Nueva muestra")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Iteración")} value={`${step} / ${STEPS}`} />
    <Readout label={tr("Mejor entre estos inicios")} value={tr(RUN_NAMES[best])} />
    <Readout label={tr("Log-verosimilitud mejor")} value={num(runs[best][step].ll, 2)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("Cuatro ajustes de un mismo HMM sobre las mismas")}{" "}{N} {""}{tr("observaciones. Las curvas de A y A permutado coinciden porque solo intercambian nombres de estados.")}{""}</p>
    <LineChart series={curves} x={{ label: tr("iteración EM") }} marker={step} height={230} hover={false} endDots={false} />
    <Player locale={locale} stepper={stepper} label={(current) => `${en ? "iteration" : "iteración"} ${current} / ${STEPS}`} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '0.6rem', margin: '0.8rem 0.3rem' }}>
      {runs.map((run, i) => {
        const current = ordered(run[step], reorder); const m = current.model;
        return <section key={RUN_NAMES[i]} style={{ border: '1px solid var(--line)', borderRadius: '0.35rem', padding: '0.5rem 0.6rem', minWidth: 0 }} aria-label={tr(RUN_NAMES[i])}>
          <div style={{ color: COLORS[i], fontWeight: 700, fontSize: 'var(--text-sm)' }}>{tr(RUN_NAMES[i])} · log L = {num(current.ll, 2)}</div>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Medias:")}{" "}{num(m.mu[0], 3)}, {num(m.mu[1], 3)} · σ: {num(m.sigma[0], 3)}, {num(m.sigma[1], 3)}</div>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Ocupación esperada:")}{" "}{num(current.occupancy[0], 2)}, {num(current.occupancy[1], 2)} {en ? 'of' : 'de'} {N}</div>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>π: ({num(m.pi[0], 3)}, {num(m.pi[1], 3)}) · P: [{num(m.transition[0][0], 3)}, {num(m.transition[0][1], 3)}; {num(m.transition[1][0], 3)}, {num(m.transition[1][1], 3)}]</div>
        </section>;
      })}
    </div>
    <p style={paragraph}>{""}{tr("La ocupación esperada es la suma de probabilidades suavizadas de cada estado; no es un conteo entero. Una ocupación cercana a cero o una σ en el mínimo señala una solución degenerada o débilmente identificada. El inicio simétrico puede permanecer en una solución sin separación; el extremo empieza con una media en el máximo observado. Los valores de los paneles están redondeados: una probabilidad mostrada como 0,000 puede ser positiva.")}{""}</p>
    <p style={paragraph}>{""}{tr("El ajuste maximiza la verosimilitud de un HMM gaussiano con medias, varianzas, distribución inicial y transiciones libres. Se limita cada probabilidad a [")}{""}{MIN_PROBABILITY}, 1 − {MIN_PROBABILITY}{""}{tr("] y cada σ a ser al menos")}{" "}{MIN_SIGMA}{""}{tr("; estas restricciones hacen explícita la frontera y evitan una varianza cero. La mayor caída entre iteraciones calculadas es")}{" "}{num(Math.max(0, -minDelta), 8)}{""}{tr(": diferencias diminutas pueden deberse al redondeo numérico.")}{""}</p>
    <p style={paragraph}>{""}{tr("Ordenar medias permuta también las probabilidades iniciales, las filas y columnas de P y las ocupaciones: es una convención de nombres, no una mejora del ajuste. El mejor de estos cuatro inicios no demuestra ser un máximo global; un punto fijo simétrico tampoco demuestra por sí mismo que sea un máximo local.")}{""}</p>
    <p style={paragraph}>{""}{tr("La serie se genera con P = [0,95, 0,05; 0,08, 0,92], distribución inicial (2/3, 1/3), medias (−1, 1) y desviaciones (0,6, 0,6), mediante una semilla reproducible. Forward y backward se calculan en logaritmos; la actualización usa recuentos esperados del suavizador. Repetir con otra muestra puede producir resultados distintos.")}{""}</p>
  </Widget>;
}
