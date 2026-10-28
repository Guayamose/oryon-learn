import { useEffect, useState, type ReactNode } from 'react';
import { Button, Legend, Readout, Segmented, Slider, Widget, num, pct } from '@/widgets/kit';
import { advance, CAPACITY, createState, DEADLINE, EVALS_PER_POSITION, POSITIONS_PER_EPISODE, THINK, type State } from './model';

type Batch = '1' | '2' | '4' | '8' | '16';
const PREVIEW = 1200;
const color = { compute: 'var(--viz-1)', queue: 'var(--viz-2)', service: 'var(--viz-5)' };
const phaseName = { compute: 'calculando', queue: 'en cola', service: 'en inferencia' };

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

export default function SelfPlaySystemDiagram() {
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
  const reuse = state.generated ? num(state.samples / state.generated, 2) : 'sin datos';
  const progress = state.service ? (state.time - state.service.started) / (state.service.finish - state.service.started) : 0;
  const step = (n: number) => setState(previous => advance(previous, Number(batch), n));
  const detail = { color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0' } as const;

  return <Widget layout="bottom" ariaLabel="Simulación didáctica del sistema de autojuego"
    hint="Cambia trabajadores y lote, y reproduce los eventos. Las tasas usan pasos virtuales, no segundos medidos."
    onReset={() => reconfigure(8, '4')}
    controls={<>
      <Slider label="Trabajadores" value={workers} min={1} max={24} step={1} onChange={v => reconfigure(v, batch)} format={v => String(v)} />
      <Segmented label="Máximo del lote" value={batch} onChange={b => reconfigure(workers, b)} options={[
        { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '4' }, { value: '8', label: '8' }, { value: '16', label: '16' },
      ]} />
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
        <Button onClick={() => setRunning(v => !v)}>{running ? 'Pausar' : 'Reproducir'}</Button>
        <Button onClick={() => { setRunning(false); step(1); }}>+1 paso</Button>
        <Button onClick={() => { setRunning(false); step(100); }}>+100 pasos</Button>
        <Button onClick={() => { setRunning(false); setState(createState(workers)); }}>Desde cero</Button>
      </div>
    </>}
    readouts={<>
      <Readout label="Tiempo del modelo" value={`${state.time} pasos`} emphasis />
      <Readout label="Inferencias terminadas / 100 pasos" value={num(rate, 2)} />
      <Readout label="Servidor ocupado" value={pct(utilization, 1)} />
      <Readout label="Espera media en la cola" value={`${num(wait, 2)} pasos`} />
      <Readout label="Lecturas / posiciones generadas" value={reuse} />
    </>}>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.6rem' }}>
      Modelo de eventos discreto: no ejecuta Conecta 4 ni mide la GPU. La vista inicial acumula {PREVIEW} pasos para que ya se vea el flujo; «Desde cero» muestra el arranque.
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.6rem' }}>
      Trabajadores → cola → inferencia → respuesta al trabajador. Episodios → replay → entrenador → nueva versión para episodios futuros.
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))', gap: '0.6rem', alignItems: 'stretch' }}>
      <Card title="1 · Trabajadores">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(24px, 1fr))', gap: 4, marginTop: 8 }}>
          {state.workers.map((worker, id) => <span key={id} title={`Trabajador ${id + 1}: ${phaseName[worker.phase]}, red ${worker.version}`}
            aria-label={`Trabajador ${id + 1}: ${phaseName[worker.phase]}, versión ${worker.version}`}
            style={{ border: `1px solid ${color[worker.phase]}`, background: color[worker.phase], color: 'var(--viz-surface)', borderRadius: 4,
              textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, padding: '0.2rem 0' }}>{id + 1}</span>)}
        </div>
        <p style={detail}>{statusCount('compute')} calculan · {statusCount('queue')} esperan · {statusCount('service')} en servicio</p>
        <p style={detail}>Cada episodio conserva una versión hasta terminar.</p>
      </Card>
      <Card title="2 · Cola FIFO de peticiones">
        <p style={detail}>{state.queue.length} de {workers} trabajadores esperan en cola.</p>
        <Track fraction={state.queue.length / workers} color="var(--viz-2)" label={`${state.queue.length} peticiones en cola`} />
        <p style={detail}>Cuando el servidor está libre, sale un lote si llega al máximo o la petición más antigua espera {DEADLINE} pasos.</p>
      </Card>
      <Card title="3 · Servidor de inferencia">
        <p style={detail}>{state.service ? `Lote activo: ${state.service.workers.length} peticiones` : 'Sin lote activo'}</p>
        <Track fraction={progress} color="var(--viz-5)" label={state.service ? `Lote de ${state.service.workers.length}, avance ${pct(progress)}` : 'Servidor inactivo'} />
        <p style={detail}>Servicio de un lote de tamaño b: 2+b pasos. La respuesta vuelve inmediatamente al trabajador.</p>
      </Card>
      <Card title="4 · Partidas y replay">
        <p style={detail}>{state.episodes} episodios completos · {state.generated} posiciones guardadas en total.</p>
        <p style={detail}>Buffer FIFO: {state.buffer.length} / {CAPACITY} posiciones.</p>
        <Track fraction={state.buffer.length / CAPACITY} color="var(--viz-3)" label={`${state.buffer.length} posiciones de capacidad ${CAPACITY}`} />
        <p style={detail}>{oldest === null ? 'Todavía no hay posiciones.' : `Versión más antigua presente: ${oldest}.`}</p>
      </Card>
      <Card title="5 · Entrenador y publicación">
        <p style={detail}>Actualizaciones: {state.trainSteps} · lecturas: {state.samples}.</p>
        <p style={detail}>Versión publicada: {state.version}. Cada trabajador la adopta al comenzar otro episodio.</p>
        <p style={detail}>El muestreo con reposición no elimina posiciones del buffer.</p>
      </Card>
    </div>
    <div style={{ marginTop: '0.65rem' }}><Legend items={[
      { label: 'Cómputo del trabajador', color: color.compute, kind: 'dot' },
      { label: 'Petición en cola', color: color.queue, kind: 'dot' },
      { label: 'Lote en servicio', color: color.service, kind: 'dot' },
    ]} /></div>
    <p style={detail}>
      Reglas del modelo: cada trabajador calcula {THINK} pasos y mantiene como máximo una petición pendiente; cada posición requiere {EVALS_PER_POSITION} respuestas
      y cada episodio contiene {POSITIONS_PER_EPISODE} posiciones. Si el buffer no está vacío, el entrenador realiza dos lecturas con reposición cada 4 pasos y publica una versión cada 8 actualizaciones.
      Las posiciones, evaluaciones y versiones son contadores didácticos, no partidas ni parámetros reales. Las tasas y la ocupación son acumuladas desde el inicio del modelo;
      un servidor inactivo puede estar esperando peticiones o la formación del lote. El modelo no separa lotes por versión y no representa fallos, transferencias, competencia por CPU ni variabilidad de tiempos.
    </p>
  </Widget>;
}
