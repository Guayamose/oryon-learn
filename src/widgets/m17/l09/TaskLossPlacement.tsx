import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2, useNarrow } from '@/widgets/kit';

type Task = 'classification' | 'tagging' | 'language' | 'conditioned';
type Mode = 'teacher' | 'free';
type Step = { input: string; output: string; target: string; valid: boolean; loss: boolean };
const MAX_STEPS = 5;

function buildSteps(task: Task, length: number, mode: Mode): Step[] {
  const autoregressive = task === 'language' || task === 'conditioned';
  const validSteps = autoregressive ? length + 1 : length;
  return Array.from({ length: MAX_STEPS }, (_, i) => {
    const t = i + 1;
    if (t > validSteps) return { input: 'PAD', output: 'sin', target: 'sin', valid: false, loss: false };
    if (task === 'classification') {
      const final = t === length;
      return { input: `x${t}`, output: final ? 'ŷ' : 'sin', target: final ? 'clase' : 'sin', valid: true, loss: final };
    }
    if (task === 'tagging') return { input: `x${t}`, output: `ŷ${t}`, target: `y${t}`, valid: true, loss: true };
    const teacher = mode === 'teacher';
    const input = t === 1 ? 'BOS' : teacher ? `x${t - 1}` : `ŷ${t - 1}`;
    const target = teacher ? (t === length + 1 ? 'EOS' : `x${t}`) : 'sin';
    return { input, output: `ŷ${t}`, target, valid: true, loss: teacher };
  });
}

export default function TaskLossPlacement() {
  const [task, setTask] = useState<Task>('classification');
  const [length, setLength] = useState(3);
  const [mode, setMode] = useState<Mode>('teacher');
  const narrow = useNarrow();
  const autoregressive = task === 'language' || task === 'conditioned';
  const steps = buildSteps(task, length, mode);
  const losses = steps.filter(step => step.loss).length;
  const valid = steps.filter(step => step.valid).length;
  const width = narrow ? 360 : 620;
  const position = (i: number) => r2(80 + i * (width - 112) / 4);
  const reset = () => { setTask('classification'); setLength(3); setMode('teacher'); };

  return <Widget layout="bottom" ariaLabel="Ubicación de la pérdida en tareas recurrentes" onReset={reset}
    hint="Cambia la tarea y la longitud para localizar sus entradas, salidas y objetivos válidos."
    controls={<>
      <Segmented<Task> label="Tarea" value={task} onChange={setTask} options={[
        { value: 'classification', label: 'Clasificar' }, { value: 'tagging', label: 'Etiquetar' },
        { value: 'language', label: 'Lenguaje' }, { value: 'conditioned', label: 'Imagen a texto' },
      ]} />
      <Slider label="Longitud de contenido" min={1} max={4} step={1} value={length} onChange={setLength} />
      {autoregressive && <Segmented<Mode> label="Uso de la secuencia" value={mode} onChange={setMode} options={[
        { value: 'teacher', label: 'Teacher forcing' }, { value: 'free', label: 'Generación libre' },
      ]} />}
    </>}
    readouts={<>
      <Readout label="Pasos válidos" value={String(valid)} />
      <Readout label="Términos de pérdida" value={String(losses)} emphasis />
      <Readout label="Estado inicial" value={task === 'conditioned' ? 'Proyección de imagen' : 'Fijado a cero'} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Esquema simbólico: los nodos representan la misma transición recurrente compartida. Los colores muestran dónde hay un objetivo y no son salidas de una red entrenada. {task === 'conditioned' && 'La imagen inicializa h₀ mediante una proyección; no es un token adicional.'}</p>
    <svg viewBox={`0 0 ${width} 244`} role="img" aria-label={`Esquema de ${valid} pasos válidos, con ${losses} términos de pérdida. La tabla siguiente contiene todas las entradas y objetivos.`} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <text x="2" y="37" fill="var(--ink-2)" fontSize="11">Entrada</text>
      <text x="2" y="100" fill="var(--ink-2)" fontSize="11">Estado</text>
      <text x="2" y="157" fill="var(--ink-2)" fontSize="11">Salida</text>
      <text x="2" y="211" fill="var(--ink-2)" fontSize="11">Objetivo</text>
      {steps.map((step, i) => {
        const cx = position(i);
        const previous = i > 0 ? position(i - 1) : null;
        return <g key={i}>
          {previous !== null && <line x1={r2(previous + 19)} y1="96" x2={r2(cx - 19)} y2="96" stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray={step.valid ? undefined : '3 3'} />}
          <text x={cx} y="18" textAnchor="middle" fill="var(--ink-2)" fontSize="11">t={i + 1}</text>
          <text x={cx} y="37" textAnchor="middle" fill={step.valid ? 'var(--ink)' : 'var(--ink-2)'} fontSize="11">{step.input}</text>
          <line x1={cx} y1="44" x2={cx} y2="76" stroke="var(--line)" />
          <rect x={r2(cx - 18)} y="77" width="36" height="38" rx="5" fill={step.valid ? 'var(--surface-2)' : 'var(--surface)'} stroke={step.valid ? 'var(--viz-1)' : 'var(--line)'} strokeDasharray={step.valid ? undefined : '3 3'} />
          <text x={cx} y="101" textAnchor="middle" fill="var(--ink)" fontSize="11">h{i + 1}</text>
          <line x1={cx} y1="116" x2={cx} y2="139" stroke="var(--line)" />
          <text x={cx} y="156" textAnchor="middle" fill="var(--ink)" fontSize="11">{step.output}</text>
          <rect x={r2(cx - 21)} y="179" width="42" height="43" rx="5" fill={step.loss ? 'var(--viz-2)' : 'var(--surface-2)'} />
          <text x={cx} y="198" textAnchor="middle" fill={step.loss ? 'var(--surface)' : 'var(--ink-2)'} fontSize="11">{step.target}</text>
          <text x={cx} y="214" textAnchor="middle" fill={step.loss ? 'var(--surface)' : 'var(--ink-2)'} fontSize="10">m={step.loss ? 1 : 0}</text>
        </g>;
      })}
    </svg>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)', textAlign: 'center' }}>
      <caption style={{ textAlign: 'left', fontWeight: 600 }}>Detalle de entradas y supervisión</caption>
      <thead><tr><th scope="col">Paso</th><th scope="col">Entrada</th><th scope="col">Salida</th><th scope="col">Objetivo</th><th scope="col">Máscara de pérdida</th></tr></thead>
      <tbody>{steps.map((step, i) => <tr key={i} style={{ borderTop: '1px solid var(--line)' }}><th scope="row">{i + 1}</th><td>{step.input}</td><td>{step.output}</td><td>{step.target}</td><td>{step.loss ? 1 : 0}</td></tr>)}</tbody>
    </table></div>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{task === 'classification' ? `La cabeza de clasificación se aplica solo al estado h${length}, el último válido.` : task === 'tagging' ? `Cada uno de los ${num(length, 0)} tokens válidos tiene una etiqueta.` : mode === 'teacher' ? 'BOS predice el primer token y el último token de contenido predice EOS. Se suman los objetivos válidos.' : 'En este recorrido libre se realimenta cada muestra y no se evalúa ninguna pérdida supervisada. Es un horizonte máximo ilustrativo: EOS podría terminar antes.'}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>Las posiciones PAD no aportan pérdida. La máscara de pérdida por sí sola no congela el estado: para recuperar el último estado válido, hay que guardar ese estado o impedir las transiciones de relleno. Las salidas y decisiones son simbólicas.</p>
  </Widget>;
}
