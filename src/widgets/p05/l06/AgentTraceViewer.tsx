import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Slider, Readout, fmtTime } from '@/widgets/kit';
import recorded from './AgentTraceData.json';

type TraceEvent = {
  sequence: number;
  event: string;
  decision?: unknown;
  request?: unknown;
  response?: unknown;
  tool_name?: string | null;
  arguments?: unknown;
  observation?: unknown;
  answer?: unknown;
  stop?: unknown;
  correct?: unknown;
  detail?: unknown;
  call_id?: unknown;
  call_index?: unknown;
  notes?: unknown;
  output_tokens?: number | null;
  metrics?: { prompt_eval_count?: number | null; eval_count?: number | null; elapsed_ms?: number | null; done?: boolean | null; done_reason?: string | null };
  server_response?: unknown;
  prompt_eval_count?: number | null;
  eval_count?: number | null;
  elapsed_ms?: number | null;
};
type TraceRun = { id: string; label: string; mode: string; events: TraceEvent[] };
export type TraceTask = { id: string; label: string; prompt: string; runs: TraceRun[] };
export type TraceDataset = { description: string; provenance: string; tasks: TraceTask[] };

function stable(value: unknown): string {
  if (value === undefined) return 'ausente';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => `${JSON.stringify(key)}:${stable(val)}`).join(',')}}`;
}

// Ollama asigna IDs de llamada distintos aunque la operación sea la misma.
function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable);
  if (value === null || typeof value !== 'object') return value;
  const object = value as Record<string, unknown>;
  return Object.fromEntries(Object.entries(object).filter(([key]) => key !== 'tool_call_id').map(([key, item]) => {
    if (key === 'tool_calls' && Array.isArray(item)) return [key, item.map((call) => {
      if (!call || typeof call !== 'object' || Array.isArray(call)) return comparable(call);
      const { id: _generatedId, ...rest } = call as Record<string, unknown>;
      return comparable(rest);
    })];
    return [key, comparable(item)];
  }));
}

// Las diferencias de tiempo y contadores no son diferencias de contenido.
function semantic(event: TraceEvent | undefined): string {
  if (!event) return 'evento ausente';
  return stable(comparable({ event: event.event, decision: event.decision, request: event.request,
    response: event.response, tool_name: event.tool_name, arguments: event.arguments, observation: event.observation,
    answer: event.answer, stop: event.stop, correct: event.correct, detail: event.detail, notes: event.notes,
    done: event.metrics?.done, done_reason: event.metrics?.done_reason }));
}

const cardStyle = { minWidth: 0, border: '1px solid var(--line)', borderRadius: 8, padding: '0.7rem', background: 'var(--viz-surface)' };
const preStyle = { whiteSpace: 'pre-wrap' as const, overflowWrap: 'anywhere' as const, color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0.3rem 0 0' };

const defaultDescriptionEn = 'Recorded probe using an external SciFact abstract and tools for reading, decimal arithmetic, and notes. Both runs sent the same first request at temperature 0 and with a fixed seed. One reached the length limit and one returned an answer. The probe is specific to this setup. Long verbatim excerpts from the abstract, including those reproduced by the model, appear as placeholders with their length and SHA-256. The cell saves the full trace locally.';

function display(value: unknown, en: boolean): string {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2) ?? (en ? "Not recorded" : "No registrado");
}

function EventCard({ title, runLabel, event, position, en }: { title: string; runLabel: string; event?: TraceEvent; position: number; en: boolean }) {
  const fields: [string, unknown][] = event ? [
    [(en ? "Decision or visible text" : "Decisión o texto visible"), event.decision], [(en ? "Request" : "Petición"), event.request], [(en ? "Recorded response" : "Respuesta registrada"), event.response],
    [(en ? "Tool" : "Herramienta"), event.tool_name], [(en ? "Arguments" : "Argumentos"), event.arguments], [(en ? "Observation" : "Observación"), event.observation],
    [(en ? "Final answer" : "Respuesta final"), event.answer], [(en ? "Stopping reason" : "Motivo de parada"), event.stop], [(en ? "Recorded check" : "Comprobación registrada"), event.correct], [(en ? "Detail" : "Detalle"), event.detail],
    [(en ? "Call ID" : "ID de llamada"), event.call_id], [(en ? "Call index" : "Índice de llamada"), event.call_index], [(en ? "Notes" : "Notas"), event.notes], [(en ? "Full server response" : "Respuesta completa del servidor"), event.server_response],
  ].filter(([, value]) => value !== undefined) as [string, unknown][] : [];
  const inputCount = event?.metrics?.prompt_eval_count ?? event?.prompt_eval_count;
  const outputCount = event?.metrics?.eval_count ?? event?.eval_count;
  const elapsed = event?.metrics?.elapsed_ms ?? event?.elapsed_ms;
  return <section style={cardStyle} aria-label={`${title}, ${runLabel}`}>
    <strong style={{ color: 'var(--ink)' }}>{title}: {runLabel}</strong>
    {!event ? <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? "There is no event at this position in this run." : "Esta ejecución no tiene un evento en esta posición."}</p> : <>
      <p style={{ margin: '0.45rem 0', color: 'var(--ink)' }}><strong>{en ? 'Event' : 'Evento'} {position} ({en ? 'sequence' : 'secuencia'} {event.sequence}):</strong> {event.event}</p>
      <p style={{ margin: '0.35rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? 'Evaluated input:' : 'Entrada evaluada:'} {inputCount ?? (en ? 'not recorded' : 'no registrada')} tokens; {en ? 'output:' : 'salida:'} {outputCount ?? (en ? 'not recorded' : 'no registrada')} tokens; {en ? 'time:' : 'tiempo:'} {typeof elapsed === 'number' ? fmtTime(elapsed / 1000) : (en ? 'not recorded' : 'no registrado')}.
      </p>
      {event.metrics?.done_reason && <p style={{ margin: '0.35rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? "Model stopping reason:" : "Terminación del modelo:"} {event.metrics.done_reason}.</p>}
      {event.output_tokens != null && <p style={{ margin: '0.35rem 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{en ? "Recorded cumulative output:" : "Salida acumulada registrada:"} {event.output_tokens} tokens.</p>}
      {fields.map(([label, value]) => <details key={label} style={{ marginTop: '0.45rem', color: 'var(--ink)' }}>
        <summary style={{ cursor: 'pointer', fontSize: 'var(--text-xs)', fontWeight: 650 }}>{label}</summary>
        <pre style={preStyle}>{display(value, en)}</pre>
      </details>)}
    </>}
  </section>;
}

/** Compara ordinalmente dos trazas reales y permite desplegar sus eventos registrados. */
export default function AgentTraceViewer({ data = recorded as TraceDataset, locale = 'es' }: { data?: TraceDataset; locale?: Locale }) {
  const en = locale === 'en';
  const [taskId, setTaskId] = useState('');
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');
  const [index, setIndex] = useState(1);
  const useDefaultEnglish = en && data === recorded;
  const runLabel = (run: TraceRun) => useDefaultEnglish && /^run-\d+$/.test(run.id) ? `Run ${run.id.slice(4)}` : run.label;
  const tasks = data.tasks.filter((task) => task.runs.length >= 2);
  const task = tasks.find((item) => item.id === taskId) ?? tasks[0];
  const left = task?.runs.find((run) => run.id === leftId) ?? task?.runs[0];
  const right = task?.runs.find((run) => run.id === rightId) ?? task?.runs[1];
  const total = Math.max(left?.events.length ?? 0, right?.events.length ?? 0);
  const selected = Math.max(1, Math.min(index, total || 1));
  const firstDiff = useMemo(() => {
    if (!left || !right) return null;
    for (let i = 0; i < Math.max(left.events.length, right.events.length); i++) {
      if (semantic(left.events[i]) !== semantic(right.events[i])) return i + 1;
    }
    return null;
  }, [left, right]);
  const reset = () => { setTaskId(''); setLeftId(''); setRightId(''); setIndex(1); };

  if (!task || !left || !right || !total) return <Widget hint={en ? "The viewer requires at least two runs of the same task." : "El visor necesita al menos dos ejecuciones de una misma tarea."}>
    <p style={{ color: 'var(--ink-2)', margin: 0 }}>{en ? "Load two traces for the same task to compare them." : "Los datos cargados no contienen dos trazas de una misma tarea."}</p>
  </Widget>;
  return <Widget layout="bottom" onReset={reset} hint={en ? "Choose a task and two runs, move through the events, and expand recorded fields to locate the first difference." : "Elige tarea y ejecuciones, mueve el paso y despliega los registros para localizar la primera diferencia."}
    controls={<>
      <Select label={en ? "Task" : "Tarea"} value={task.id} options={tasks.map((x) => ({ value: x.id, label: useDefaultEnglish ? 'Infectivity difference' : x.label }))} onChange={(value) => { setTaskId(value); setLeftId(''); setRightId(''); setIndex(1); }} />
      <Select label={en ? "Left run" : "Ejecución izquierda"} value={left.id} options={task.runs.map((x) => ({ value: x.id, label: runLabel(x) }))} onChange={(value) => { setLeftId(value); setIndex(1); }} />
      <Select label={en ? "Right run" : "Ejecución derecha"} value={right.id} options={task.runs.map((x) => ({ value: x.id, label: runLabel(x) }))} onChange={(value) => { setRightId(value); setIndex(1); }} />
      {total > 1 && <Slider label={en ? "Event index" : "Evento en orden"} min={1} max={total} step={1} value={selected} onChange={setIndex} format={String} />}
    </>}
    readouts={<><Readout label={en ? "Events left / right" : "Eventos izquierda / derecha"} value={`${left.events.length} / ${right.events.length}`} /><Readout label={en ? "First difference by order" : "Primera diferencia por orden"} value={firstDiff === null ? (en ? "None observed" : "No observada") : (en ? `Event ${firstDiff}` : `Evento ${firstDiff}`)} emphasis /></>}
  >
    <p style={{ margin: '0 0 0.5rem', color: 'var(--ink)' }}><strong>{en ? "Task:" : "Tarea:"}</strong> {task.prompt}</p>
    <p style={{ margin: '0 0 0.65rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{useDefaultEnglish ? defaultDescriptionEn : data.description}</p>
    <p style={{ margin: '0 0 0.35rem', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      {en ? "Events in order: " : "Eventos por orden: borde "}<span style={{ color: 'var(--viz-2)', fontWeight: 650 }}>{en ? "orange with ≠" : "naranja con ≠"}</span>{en ? " if the content differs, " : " si el contenido difiere, "}<span style={{ color: 'var(--viz-3)', fontWeight: 650 }}>{en ? "aqua with =" : "aguamarina con ="}</span>{en ? " if it matches." : " si coincide."}
    </p>
    <div role="group" aria-label={en ? "Select event for comparison" : "Seleccionar evento de la comparación"} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.7rem' }}>
      {Array.from({ length: total }, (_, i) => {
        const differs = semantic(left.events[i]) !== semantic(right.events[i]);
        return <button key={i} type="button" aria-pressed={selected === i + 1}
          aria-label={(en ? `Event ${i + 1}: ${differs ? 'different content' : 'same content'}` : `Evento ${i + 1}: ${differs ? 'contenido distinto' : 'contenido igual'}`)}
          onClick={() => setIndex(i + 1)} style={{ border: `2px solid ${differs ? 'var(--viz-2)' : 'var(--viz-3)'}`,
            borderRadius: 6, padding: '0.3rem 0.5rem', background: selected === i + 1 ? 'var(--surface-3)' : 'var(--viz-surface)',
            color: 'var(--ink)', fontWeight: selected === i + 1 ? 700 : 400, cursor: 'pointer' }}>
          {i + 1}{differs ? ' ≠' : ' ='}
        </button>;
      })}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 17rem), 1fr))', gap: '0.65rem', minWidth: 0 }}>
      <EventCard title={en ? 'Left' : 'Izquierda'} runLabel={runLabel(left)} en={en} event={left.events[selected - 1]} position={selected} />
      <EventCard title={en ? 'Right' : 'Derecha'} runLabel={runLabel(right)} en={en} event={right.events[selected - 1]} position={selected} />
    </div>
    <p style={{ margin: '0.65rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
      {en ? "Events align by position. The comparison uses visible content fields, omits server-assigned call IDs, counts, and timing, and treats missing events as differences. Token counts come from the API and can omit cached prefixes. Timing describes the recorded run." : "Se comparan eventos por su orden, no por equivalencia causal. La diferencia usa los campos visibles de contenido y excluye IDs de llamada asignados por el servidor, contadores y tiempos; si falta un evento, también hay diferencia. Los tokens son los contadores registrados por la API y pueden omitir prefijos cacheados. El tiempo describe solo esta ejecución."}
    </p>
    <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)', overflowWrap: 'anywhere' }}>{useDefaultEnglish ? data.provenance.replace('Fuente:', 'Source:').replace('documento', 'document').replace(' de scifact.zip', ' of scifact.zip').replace('modelo', 'model').replace('temperatura', 'temperature').replace('semilla', 'seed').replace('trazas JSONL', 'JSONL traces').replace('protocolo', 'protocol').replace('Tiempos de una sola ejecución: dependen del hardware y de la carga del servidor.', 'Timings describe a single run and depend on hardware and server load.') : data.provenance}</p>
  </Widget>;
}
