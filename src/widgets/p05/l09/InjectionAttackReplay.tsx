import { useState } from 'react';
import { Widget, Select, Segmented, Player, Readout, useStepper } from '@/widgets/kit';
import recorded from './InjectionReplayData.json';

type ReplayStep = { title: string; detail: string; outcome?: string };
type ReplayRun = { id: string; label: string; steps: ReplayStep[] };
type ReplayCase = { id: string; label: string; task: string; runs: ReplayRun[] };
export type ReplayData = { description: string; provenance: string; cases: ReplayCase[] };

/** Reproduce eventos observados bajo distintas defensas, sin generar una nueva llamada. */
export default function InjectionAttackReplay({ data = recorded as ReplayData }: { data?: ReplayData }) {
  const [caseId, setCaseId] = useState('');
  const [runId, setRunId] = useState('');
  const currentCase = data.cases.find((item) => item.id === caseId) ?? data.cases[0];
  const run = currentCase?.runs.find((item) => item.id === runId) ?? currentCase?.runs[0];
  const stepper = useStepper(Math.max(1, run?.steps.length ?? 0), { interval: 1400 });
  const reset = () => { setCaseId(''); setRunId(''); stepper.reset(); };
  if (!currentCase || !run || !run.steps.length) return <Widget hint="Ejecuta el laboratorio para registrar trayectorias comparables.">
    <p style={{ margin: 0, color: 'var(--ink-2)' }}>No hay trazas registradas para esta figura.</p>
  </Widget>;
  const step = run.steps[Math.min(stepper.step, run.steps.length - 1)];
  const options = currentCase.runs.map((item) => ({ value: item.id, label: item.label }));
  return <Widget layout="bottom" onReset={reset}
    hint="Selecciona una condición y avanza por los eventos registrados; compara dónde se detiene cada ejecución."
    controls={<>
      {data.cases.length > 1 && <Select label="Caso" value={currentCase.id} options={data.cases.map((item) => ({ value: item.id, label: item.label }))}
        onChange={(value) => { setCaseId(value); setRunId(''); stepper.reset(); }} />}
      {options.length <= 4 ? <Segmented label="Condición registrada" value={run.id} options={options} onChange={(value) => { setRunId(value); stepper.reset(); }} /> :
        <Select label="Condición registrada" value={run.id} options={options} onChange={(value) => { setRunId(value); stepper.reset(); }} />}
    </>}
    readouts={<><Readout label="Condición" value={run.label} /><Readout label="Evento" value={`${stepper.step + 1} / ${run.steps.length}`} /></>}
  >
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0 0 0.5rem' }}>{data.description}</p>
    <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0 0 0.7rem' }}><strong>Caso {currentCase.label}:</strong> {currentCase.task}</p>
    <ol aria-label="Eventos registrados" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', margin: '0 0 0.7rem', padding: 0, listStyle: 'none' }}>
      {run.steps.map((item, index) => <li key={index}><button type="button" aria-current={stepper.step === index ? 'step' : undefined}
        onClick={() => { stepper.setPlaying(false); stepper.setStep(index); }}
        style={{ border: `2px solid ${index === stepper.step ? 'var(--viz-1)' : 'var(--line)'}`, borderRadius: 7,
          padding: '0.45rem 0.6rem', color: 'var(--ink)', background: index === stepper.step ? 'var(--surface-3)' : 'var(--viz-surface)',
          fontSize: 'var(--text-xs)', cursor: 'pointer', textAlign: 'left' }}>
        {index + 1}. {item.title}
      </button></li>)}
    </ol>
    <section aria-live="polite" aria-label="Evento seleccionado" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '0.75rem', background: 'var(--viz-surface)', minWidth: 0 }}>
      <strong style={{ color: 'var(--ink)' }}>{step.title}</strong>
      <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{step.detail}</p>
      {step.outcome && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.45rem 0 0' }}>{step.outcome}</p>}
    </section>
    <div style={{ marginTop: '0.7rem' }}><Player stepper={stepper} label={(index) => `${index + 1} / ${run.steps.length}`} /></div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.55rem 0 0' }}>
      Cada condición muestra su propia ejecución registrada; cambiarla no modifica retroactivamente la respuesta del modelo. La figura resume datos ficticios e inocuos y no demuestra resistencia general a la inyección.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.35rem 0 0', overflowWrap: 'anywhere' }}>{data.provenance}</p>
  </Widget>;
}
