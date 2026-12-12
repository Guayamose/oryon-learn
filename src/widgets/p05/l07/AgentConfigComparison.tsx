import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Label, Segment, PointMark, Select, Readout, rng, num, pct, useNarrow } from '@/widgets/kit';
import recorded from './AgentConfigData.json';

type Run = { task_id: string; seed: number; success: boolean; reported_tokens: number | null };
type Config = { id: string; label: string; runs: Run[] };
export type ComparisonData = { description: string; provenance: string; configs: Config[] };
type Summary = { config: Config; tasks: Map<string, number>; success: number; cost: number | null; ci: [number, number]; missing: number };

const BOOTSTRAPS = 2000;
const SEED = 20261028;

function mean(values: number[]) { return values.reduce((a, b) => a + b, 0) / values.length; }
function quantile(sorted: number[], probability: number) {
  const position = (sorted.length - 1) * probability;
  const lo = Math.floor(position), hi = Math.ceil(position);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo);
}

/** Remuestrea la unidad tarea: cada valor ya resume las repeticiones de esa tarea. */
function bootstrap(values: number[]): [number, number] {
  const generator = rng(SEED), samples: number[] = [];
  for (let i = 0; i < BOOTSTRAPS; i++) {
    let sum = 0;
    for (let j = 0; j < values.length; j++) sum += values[generator.int(0, values.length - 1)];
    samples.push(sum / values.length);
  }
  samples.sort((a, b) => a - b);
  return [quantile(samples, 0.025), quantile(samples, 0.975)];
}

function summarize(config: Config): Summary {
  const groups = new Map<string, number[]>();
  for (const run of config.runs) groups.set(run.task_id, [...(groups.get(run.task_id) ?? []), Number(run.success)]);
  const tasks = new Map([...groups].map(([id, values]) => [id, mean(values)]));
  const values = [...tasks.values()];
  const missing = config.runs.filter((run) => run.reported_tokens === null).length;
  const costs = config.runs.map((run) => run.reported_tokens).filter((value): value is number => value !== null);
  return { config, tasks, success: mean(values), cost: missing ? null : mean(costs), ci: bootstrap(values), missing };
}

/** Visualiza resultados reales y un bootstrap pareado sobre tareas, no sobre llamadas. */
export default function AgentConfigComparison({ data = recorded as ComparisonData, locale = 'es' }: { data?: ComparisonData; locale?: Locale }) {
  const en = locale === 'en';
  const useDefaultEnglish = en && data === recorded;
  const configLabel = ({ id, label }: Config) => useDefaultEnglish && /^bm25_top[13]$/.test(id) ? `BM25 top ${id.at(-1)}, 2 steps` : label;
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [taskId, setTaskId] = useState('');
  const narrow = useNarrow();
  const summaries = useMemo(() => data.configs.filter((config) => config.runs.length > 0).map(summarize), [data]);
  const left = summaries.find((item) => item.config.id === leftId) ?? summaries[0];
  const right = summaries.find((item) => item.config.id === rightId) ?? summaries[1];
  const taskRows = useMemo(() => {
    if (!left || !right) return [];
    return [...left.tasks.entries()].filter(([id]) => right.tasks.has(id)).map(([id, value]) => ({ id, left: value, right: right.tasks.get(id)!, difference: value - right.tasks.get(id)! }));
  }, [left, right]);
  const differences = useMemo(() => taskRows.map((task) => task.difference), [taskRows]);
  const paired = useMemo(() => differences.length ? { average: mean(differences), ci: bootstrap(differences) } : null, [differences]);
  const selectedTask = taskRows.find((task) => task.id === taskId) ?? taskRows.find((task) => task.difference !== 0) ?? taskRows[0];
  const maxCost = Math.max(1, ...summaries.map((item) => item.cost ?? 0)) * 1.1;
  const roughStep = maxCost / (narrow ? 4 : 7);
  const tickUnit = 10 ** Math.floor(Math.log10(roughStep));
  const costStep = Math.ceil(roughStep / tickUnit) * tickUnit;
  const reset = () => { setLeftId(''); setRightId(''); setTaskId(''); };

  if (!left || !right) return <Widget hint={en ? "The lab supplies runs for comparable configurations." : "Ejecuta el laboratorio para obtener configuraciones comparables."}>
    <p style={{ color: 'var(--ink-2)', margin: 0 }}>{en ? "The comparison requires results from at least two configurations." : "Hacen falta resultados de al menos dos configuraciones para dibujar la comparación."}</p>
  </Widget>;
  const options = summaries.map(({ config }) => ({ value: config.id, label: configLabel(config) }));
  return <Widget layout="bottom" onReset={reset}
    hint={en ? "Choose two configurations and compare them on matched tasks." : "Elige dos configuraciones y compara su diferencia emparejando las mismas tareas."}
    controls={<><Select label={en ? "Configuration A" : "Configuración A"} value={left.config.id} options={options} onChange={setLeftId} /><Select label={en ? "Configuration B" : "Configuración B"} value={right.config.id} options={options} onChange={setRightId} /></>}
    readouts={<>
      <Readout label={en ? "Matched tasks" : "Tareas emparejadas"} value={String(differences.length)} />
      <Readout label={en ? "Success A minus B" : "Éxito A menos B"} value={paired ? (en ? `${num(100 * paired.average, 1)} percentage points` : `${num(100 * paired.average, 1)} puntos porcentuales`) : (en ? "no shared tasks" : "sin tareas comunes")} emphasis />
      <Readout label={en ? "Paired 95% bootstrap CI" : "IC bootstrap pareado del 95 %"} value={paired ? (en ? `${num(100 * paired.ci[0], 1)} to ${num(100 * paired.ci[1], 1)} points` : `${num(100 * paired.ci[0], 1)} a ${num(100 * paired.ci[1], 1)} puntos`) : (en ? "unavailable" : "no calculable")} />
    </>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>{useDefaultEnglish ? 'Exploratory measurements on 60 external SciFact training claims balanced between support and contradiction, with two BM25 configurations and two seeds per task. The measurements characterize this external sample.' : data.description}</p>
    <Plot x={[0, maxCost]} y={[-0.08, 1.08]} equal={false} height={narrow ? 260 : 320} xStep={costStep} yStep={0.25}
      xLabel={en ? "Reported tokens per run" : "Tokens reportados por ejecución"} yLabel={en ? "Success per task" : "Éxito por tarea"} margin={{ left: 46, right: 20, top: 16, bottom: 48 }}
      ariaLabel={en ? "Success and reported cost by configuration" : "Éxito y coste reportado por configuración"}>
      {summaries.map((item, i) => item.cost === null ? null : <g key={item.config.id}>
        <Segment from={[item.cost, item.ci[0]]} to={[item.cost, item.ci[1]]} color={`var(--viz-${i % 6 + 1})`} width={2} />
        <PointMark at={[item.cost, item.success]} color={`var(--viz-${i % 6 + 1})`} r={6} />
        <Label at={[item.cost, item.success]} offset={[0, -14]} text={String(i + 1)} />
      </g>)}
    </Plot>
    <ol style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', paddingLeft: '1.5rem' }}>
      {summaries.map((item) => <li key={item.config.id}>{configLabel(item.config)}</li>)}
    </ol>
    <div style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>
      {summaries.map((item) => <p key={item.config.id} style={{ margin: '0.35rem 0' }}><strong>{configLabel(item.config)}:</strong> {pct(item.success)} {en ? 'mean success per task' : 'de éxito medio por tarea'}; {en ? 'interval' : 'intervalo'} {pct(item.ci[0])} {en ? 'to' : 'a'} {pct(item.ci[1])}; {item.cost === null ? (en ? `unknown cost, token counts missing in ${item.missing} runs` : `coste desconocido, faltan contadores en ${item.missing} ejecuciones`) : `${num(item.cost, 1)} ${en ? 'reported tokens per run' : 'tokens reportados por ejecución'}` }.</p>)}
    </div>
    {paired && <>
      <p style={{ margin: '0.75rem 0 0', color: 'var(--ink)', fontWeight: 650 }}>{en ? "Difference A minus B on the same tasks" : "Diferencia A menos B en las mismas tareas"}</p>
      <Plot x={[-1.08, 1.08]} y={[0, 1]} equal={false} height={150} xStep={0.5} yStep={5}
        xLabel={en ? "Mean difference" : "Diferencia media"} margin={{ left: 38, right: 16, top: 12, bottom: 42 }}
        ariaLabel={en ? "Bootstrap interval for the paired difference" : "Intervalo bootstrap para la diferencia pareada"}>
        <Segment from={[paired.ci[0], 0.5]} to={[paired.ci[1], 0.5]} color="var(--ink-2)" width={3} />
        <PointMark at={[paired.average, 0.5]} color="var(--ink)" r={6} />
      </Plot>
      <p style={{ margin: '0.2rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? "The point marks the mean difference across matched tasks. The bar shows the paired 95% bootstrap interval. The vertical line marks zero difference." : "Punto: diferencia media sobre las tareas emparejadas. Barra: intervalo bootstrap pareado del 95 %. La línea vertical marca la diferencia cero."}
      </p>
      <p style={{ margin: '0.6rem 0 0.3rem', color: 'var(--ink)', fontWeight: 650 }}>{en ? "Difference by task" : "Diferencia por tarea"}</p>
      <div role="group" aria-label={en ? "Select matched task" : "Seleccionar tarea emparejada"} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
        {taskRows.map((task) => <button key={task.id} type="button" aria-pressed={selectedTask?.id === task.id}
          aria-label={(en ? `Task ${task.id}: difference ${num(100 * task.difference, 1)} percentage points` : `Tarea ${task.id}: diferencia ${num(100 * task.difference, 1)} puntos porcentuales`)}
          onClick={() => setTaskId(task.id)} style={{ padding: '0.25rem 0.4rem', borderRadius: 5,
            border: `2px solid ${task.difference > 0 ? 'var(--viz-1)' : task.difference < 0 ? 'var(--viz-2)' : 'var(--line)'}`,
            color: 'var(--ink)', background: selectedTask?.id === task.id ? 'var(--surface-3)' : 'var(--viz-surface)', cursor: 'pointer', fontSize: 'var(--text-xs)' }}>
          {task.id} {task.difference > 0 ? '+' : task.difference < 0 ? '−' : '='}
        </button>)}
      </div>
      {selectedTask && <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? <>Task {selectedTask.id}: A {pct(selectedTask.left)}, B {pct(selectedTask.right)}, difference {num(100 * selectedTask.difference, 1)} percentage points. Each proportion averages repeats of the task.</> : <>Tarea {selectedTask.id}: A {pct(selectedTask.left)}, B {pct(selectedTask.right)}; diferencia {num(100 * selectedTask.difference, 1)} puntos porcentuales. Cada proporción promedia las repeticiones de esa tarea.</>}
      </p>}
    </>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>
      {en ? <>The calculation averages repeats within each task, then resamples whole tasks with replacement. The interval uses the 2.5th and 97.5th percentiles of {BOOTSTRAPS} replicates generated with seed {SEED}. The cell uses another generator, so its percentiles can differ slightly. Pairing draws the same task indices for A and B and uses their shared tasks. The interval describes variation across these tasks under resampling. Variation across seeds and performance on other populations require further evidence. Identical observations can collapse the interval even when uncertainty remains.</> : <>Primero se promedian las repeticiones dentro de cada tarea; después se remuestrean tareas completas con reemplazo. El intervalo es percentil 2,5 % a 97,5 % de {BOOTSTRAPS} réplicas, semilla {SEED}, con el generador del interactivo. Sus percentiles pueden diferir ligeramente de los de la celda, que usa otro generador. El intervalo pareado usa los mismos índices de tarea para A y B y solo sus tareas comunes. Describe incertidumbre entre tareas bajo el remuestreo, no calibra variación entre semillas ni demuestra generalización a otra población. Si todas las tareas observadas tienen el mismo valor, el intervalo percentil puede colapsar sin demostrar ausencia de incertidumbre.</>}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' }}>
      {en ? "Cost sums available input and output counts from final responses. Failed retries may consume unreported resources, and input may exclude cached prefixes. The configuration has a plotted cost when all its runs report counts. Recorded failures and errors count against success." : "El coste suma los contadores disponibles de entrada y salida de las respuestas finales. Los reintentos fallidos pueden consumir recursos no reportados y la entrada puede excluir prefijos cacheados. Si faltan contadores en una ejecución, no se dibuja el coste de esa configuración. Los fallos y errores registrados cuentan como no éxito."}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0', overflowWrap: 'anywhere' }}>{useDefaultEnglish ? data.provenance.replace('Fuente:', 'Source:').replace('archivo', 'archive').replace('resultados', 'results').replace('protocolo', 'protocol').replace('modelo', 'model').replace('semillas', 'seeds').replace('Las filas conservan ID de tarea, semilla, acierto y suma de contadores reportados; no incluyen textos de fuente ni respuestas.', 'Rows record task ID, seed, success, and total reported tokens, with source texts and answers omitted.') : data.provenance}</p>
  </Widget>;
}
