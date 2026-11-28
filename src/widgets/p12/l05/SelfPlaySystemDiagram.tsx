import { useEffect, useState, type ReactNode } from 'react';
import { Button, Legend, Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';
import { advance, CAPACITY, createState, DEADLINE, EVALS_PER_POSITION, POSITIONS_PER_EPISODE, THINK, type State } from './model';

type Batch = '1' | '2' | '4' | '8' | '16';
const PREVIEW = 1200;
const color = { compute: 'var(--viz-1)', queue: 'var(--viz-2)', service: 'var(--viz-5)' };
const phaseName = { compute: 'calculando', queue: 'en cola', service: 'en inferencia' };
const phaseNameEn = { compute: 'computing', queue: 'queued', service: 'in inference' };

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section style={{ minWidth: 0, border: '1px solid var(--line-strong)', borderRadius: 8, padding: '0.7rem', background: 'var(--surface)' }}>
    <strong style={{ fontSize: 'var(--text-sm)' }}>{title}</strong>{children}
  </section>;
}

function Track({ fraction, color: tone, label }: { fraction: number; color: string; label: string }) {
  return <div role="img" aria-label={label} style={{ height: 8, border: '1px solid var(--line-strong)', borderRadius: 4, marginTop: 5, overflow: 'hidden', background: 'var(--viz-surface)' }}>
    <div style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%`, height: '100%', background: tone }} />
  </div>;
}

export default function SelfPlaySystemDiagram({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [workers, setWorkers] = useState(8);
  const [batch, setBatch] = useState<Batch>('4');
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<State>(() => advance(createState(8), 4, PREVIEW));
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setState(previous => advance(previous, Number(batch), 8)), 160);
    return () => window.clearInterval(timer);
  }, [running, batch]);
  const reconfigure = (n: number, b: Batch) => {
    setRunning(false); setWorkers(n); setBatch(b); setState(advance(createState(n), Number(b), PREVIEW));
  };
  const oldest = state.buffer.length ? Math.min(...state.buffer) : null;
  const statusCount = (phase: 'compute' | 'queue' | 'service') => state.workers.filter(w => w.phase === phase).length;
  const utilization = state.time ? state.busy / state.time : 0;
  const rate = state.time ? 100 * state.completed / state.time : 0;
  const wait = state.dispatched ? state.waitingSum / state.dispatched : 0;
  const reuse = state.generated ? num(state.samples / state.generated, 2) : (en ? 'no data' : 'sin datos');
  const progress = state.service ? (state.time - state.service.started) / (state.service.finish - state.service.started) : 0;
  const step = (n: number) => setState(previous => advance(previous, Number(batch), n));
  const detail = { color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' } as const;

  return <Widget layout="bottom" ariaLabel={en ? 'Teaching simulation of self-play system' : 'Simulación didáctica del sistema de autojuego'}
    hint={en ? 'Change workers and batch size, then play events. Rates use virtual steps, not measured seconds.' : 'Cambia trabajadores y lote, y reproduce los eventos. Las tasas usan pasos virtuales, no segundos medidos.'}
    onReset={() => reconfigure(8, '4')}
    controls={<>
      <Slider label={en ? 'Workers' : 'Trabajadores'} value={workers} min={1} max={24} step={1} onChange={v => reconfigure(v, batch)} format={v => String(v)} />
      <Segmented label={en ? 'Maximum batch' : 'Máximo del lote'} value={batch} onChange={b => reconfigure(workers, b)} options={[
        { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <Button onClick={() => setRunning(v => !v)}>{running ? (en ? 'Pause' : 'Pausar') : (en ? 'Play' : 'Reproducir')}</Button>
        <Button onClick={() => { setRunning(false); step(1); }}>{en ? '+1 step' : '+1 paso'}</Button>
        <Button onClick={() => { setRunning(false); step(100); }}>{en ? '+100 steps' : '+100 pasos'}</Button>
        <Button onClick={() => { setRunning(false); setState(createState(workers)); }}>{en ? 'From zero' : 'Desde cero'}</Button>
      </div>
    </>}
    readouts={<>
      <Readout label={en ? 'Model time' : 'Tiempo del modelo'} value={`${state.time} ${en ? 'steps' : 'pasos'}`} emphasis />
      <Readout label={en ? 'Completed inferences / 100 steps' : 'Inferencias terminadas / 100 pasos'} value={num(rate, 2)} />
      <Readout label={en ? 'Server busy' : 'Servidor ocupado'} value={pct(utilization, 1)} />
      <Readout label={en ? 'Mean queue wait' : 'Espera media en la cola'} value={`${num(wait, 2)} ${en ? 'steps' : 'pasos'}`} />
      <Readout label={en ? 'Reads / generated positions' : 'Lecturas / posiciones generadas'} value={reuse} />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.6rem' }}>
      {en ? `Discrete-event model: it does not run Connect 4 or measure the GPU. The initial view accumulates ${PREVIEW} steps to show flow; “From zero” shows startup.` : `Modelo de eventos discreto: no ejecuta Conecta 4 ni mide la GPU. La vista inicial acumula ${PREVIEW} pasos para que ya se vea el flujo; «Desde cero» muestra el arranque.`}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.6rem' }}>
      {en ? 'Workers → queue → inference → worker response. Episodes → replay → trainer → new version for future episodes.' : 'Trabajadores → cola → inferencia → respuesta al trabajador. Episodios → replay → entrenador → nueva versión para episodios futuros.'}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))', gap: '0.6rem', alignItems: 'stretch' }}>
      <Card title={en ? '1 · Workers' : '1 · Trabajadores'}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(24px, 1fr))', gap: 4, marginTop: 8 }}>
          {state.workers.map((worker, id) => <span key={id} title={`${en ? 'Worker' : 'Trabajador'} ${id + 1}: ${(en ? phaseNameEn : phaseName)[worker.phase]}, ${en ? 'network' : 'red'} ${worker.version}`}
            aria-label={`${en ? 'Worker' : 'Trabajador'} ${id + 1}: ${(en ? phaseNameEn : phaseName)[worker.phase]}, ${en ? 'version' : 'versión'} ${worker.version}`}
            style={{ border: `1px solid ${color[worker.phase]}`, background: color[worker.phase], color: 'var(--viz-surface)', borderRadius: 4,
              textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, padding: '0.2rem 0' }}>{id + 1}</span>)}
        </div>
        <p style={detail}>{en ? `${statusCount('compute')} computing · ${statusCount('queue')} waiting · ${statusCount('service')} in service` : `${statusCount('compute')} calculan · ${statusCount('queue')} esperan · ${statusCount('service')} en servicio`}</p>
        <p style={detail}>{en ? 'Each episode retains one version until completion.' : 'Cada episodio conserva una versión hasta terminar.'}</p>
      </Card>
      <Card title={en ? '2 · FIFO request queue' : '2 · Cola FIFO de peticiones'}>
        <p style={detail}>{en ? `${state.queue.length} of ${workers} workers are queued.` : `${state.queue.length} de ${workers} trabajadores esperan en cola.`}</p>
        <Track fraction={state.queue.length / workers} color="var(--viz-2)" label={`${state.queue.length} ${en ? 'queued requests' : 'peticiones en cola'}`} />
        <p style={detail}>{en ? `When the server is free, a batch dispatches at the maximum or when the oldest request waits ${DEADLINE} steps.` : `Cuando el servidor está libre, sale un lote si llega al máximo o la petición más antigua espera ${DEADLINE} pasos.`}</p>
      </Card>
      <Card title={en ? '3 · Inference server' : '3 · Servidor de inferencia'}>
        <p style={detail}>{state.service ? `${en ? 'Active batch' : 'Lote activo'}: ${state.service.workers.length} ${en ? 'requests' : 'peticiones'}` : (en ? 'No active batch' : 'Sin lote activo')}</p>
        <Track fraction={progress} color="var(--viz-5)" label={state.service ? `${en ? 'Batch of' : 'Lote de'} ${state.service.workers.length}, ${en ? 'progress' : 'avance'} ${pct(progress)}` : (en ? 'Server idle' : 'Servidor inactivo')} />
        <p style={detail}>{en ? 'Service for a batch of size b: 2+b steps. The response immediately returns to the worker.' : 'Servicio de un lote de tamaño b: 2+b pasos. La respuesta vuelve inmediatamente al trabajador.'}</p>
      </Card>
      <Card title={en ? '4 · Games and replay' : '4 · Partidas y replay'}>
        <p style={detail}>{en ? `${state.episodes} completed episodes · ${state.generated} positions stored in total.` : `${state.episodes} episodios completos · ${state.generated} posiciones guardadas en total.`}</p>
        <p style={detail}>FIFO buffer: {state.buffer.length} / {CAPACITY} {en ? 'positions' : 'posiciones'}.</p>
        <Track fraction={state.buffer.length / CAPACITY} color="var(--viz-3)" label={`${state.buffer.length} ${en ? 'positions, capacity' : 'posiciones de capacidad'} ${CAPACITY}`} />
        <p style={detail}>{oldest === null ? (en ? 'No positions yet.' : 'Todavía no hay posiciones.') : `${en ? 'Oldest version present' : 'Versión más antigua presente'}: ${oldest}.`}</p>
      </Card>
      <Card title={en ? '5 · Trainer and publication' : '5 · Entrenador y publicación'}>
        <p style={detail}>{en ? `Updates: ${state.trainSteps} · reads: ${state.samples}.` : `Actualizaciones: ${state.trainSteps} · lecturas: ${state.samples}.`}</p>
        <p style={detail}>{en ? `Published version: ${state.version}. Each worker adopts it at the start of another episode.` : `Versión publicada: ${state.version}. Cada trabajador la adopta al comenzar otro episodio.`}</p>
        <p style={detail}>{en ? 'Sampling with replacement does not remove positions from the buffer.' : 'El muestreo con reposición no elimina posiciones del buffer.'}</p>
      </Card>
    </div>
    <div style={{ marginTop: '0.65rem' }}><Legend items={[
      { label: en ? 'Worker computation' : 'Cómputo del trabajador', color: color.compute, kind: 'dot' },
      { label: en ? 'Queued request' : 'Petición en cola', color: color.queue, kind: 'dot' },
      { label: en ? 'Batch in service' : 'Lote en servicio', color: color.service, kind: 'dot' },
    ]} /></div>
    <p style={detail}>
      {en ? `Model rules: each worker computes ${THINK} steps and holds at most one pending request; each position needs ${EVALS_PER_POSITION} responses and each episode contains ${POSITIONS_PER_EPISODE} positions. If the buffer is nonempty, the trainer performs two reads with replacement every 4 steps and publishes a version every 8 updates. Positions, evaluations, and versions are teaching counters, not real games or parameters. Rates and utilization accumulate from model start; an idle server may be awaiting requests or batch formation. The model does not separate batches by version or represent failures, transfers, CPU contention, or timing variability.` : `Reglas del modelo: cada trabajador calcula ${THINK} pasos y mantiene como máximo una petición pendiente; cada posición requiere ${EVALS_PER_POSITION} respuestas y cada episodio contiene ${POSITIONS_PER_EPISODE} posiciones. Si el buffer no está vacío, el entrenador realiza dos lecturas con reposición cada 4 pasos y publica una versión cada 8 actualizaciones. Las posiciones, evaluaciones y versiones son contadores didácticos, no partidas ni parámetros reales. Las tasas y la ocupación son acumuladas desde el inicio del modelo; un servidor inactivo puede estar esperando peticiones o la formación del lote. El modelo no separa lotes por versión y no representa fallos, transferencias, competencia por CPU ni variabilidad de tiempos.`}
    </p>
  </Widget>;
}
