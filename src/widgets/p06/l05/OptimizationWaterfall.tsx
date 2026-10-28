import { useState, type ChangeEvent } from 'react';
import { Widget, Select, Readout, Button, fmtBytes, fmtCount, num, pct } from '@/widgets/kit';
import recordedMeasurements from './measured-runs.json';

type Measurement = {
  name: string;
  tokens_per_second: number;
  mfu?: number | null;
  peak_memory_bytes?: number | null;
  config?: Record<string, unknown>;
};

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function parseMeasurements(value: unknown): Measurement[] {
  if (!value || typeof value !== 'object' || !('runs' in value) || !Array.isArray(value.runs)) {
    throw new Error('El JSON debe contener un array llamado runs.');
  }
  if (value.runs.length === 0 || value.runs.length > 200) {
    throw new Error('El array runs debe contener entre 1 y 200 mediciones.');
  }
  return value.runs.map((item: unknown, index: number) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`La medición ${index + 1} debe ser un objeto.`);
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.name !== 'string' || !candidate.name.trim()) throw new Error(`La medición ${index + 1} necesita un nombre.`);
    if (!finite(candidate.tokens_per_second) || candidate.tokens_per_second <= 0) throw new Error(`La tasa de ${candidate.name} debe ser positiva y finita.`);
    if (candidate.mfu != null && (!finite(candidate.mfu) || candidate.mfu < 0)) throw new Error(`El MFU de ${candidate.name} debe ser una fracción no negativa y finita.`);
    if (candidate.peak_memory_bytes != null && (!finite(candidate.peak_memory_bytes) || candidate.peak_memory_bytes < 0)) throw new Error(`La memoria de ${candidate.name} debe ser un número no negativo y finito de bytes.`);
    if (candidate.config != null && (typeof candidate.config !== 'object' || Array.isArray(candidate.config))) throw new Error(`La configuración de ${candidate.name} debe ser un objeto.`);
    return {
      name: candidate.name.trim(),
      tokens_per_second: candidate.tokens_per_second,
      mfu: candidate.mfu as number | null | undefined,
      peak_memory_bytes: candidate.peak_memory_bytes as number | null | undefined,
      config: candidate.config as Record<string, unknown> | undefined,
    };
  });
}

/** Compara tasas, MFU y memoria de configuraciones que se han medido realmente. */
export default function OptimizationWaterfall() {
  const [runs, setRuns] = useState<Measurement[]>(() => parseMeasurements(recordedMeasurements));
  const [source, setSource] = useState('Ejecución registrada en RTX 4060 Laptop, tokens sintéticos y contexto 1024');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [base, setBase] = useState('0');
  const [selected, setSelected] = useState('1');
  const baseline = runs[Number(base)];
  const current = runs[Number(selected)];
  const maximum = runs.reduce((m, run) => Math.max(m, run.tokens_per_second), 0);
  const options = runs.map((run, i) => ({ value: String(i), label: `${i + 1}. ${run.name}` }));

  function load(text: string, origin: string) {
    try {
      const parsed = parseMeasurements(JSON.parse(text));
      setRuns(parsed);
      setBase('0');
      setSelected(parsed.length > 1 ? '1' : '0');
      setSource(origin);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el JSON.');
    }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      load(await file.text(), `archivo ${file.name}`);
    } catch {
      setError('No se pudo leer el archivo.');
    }
    event.target.value = '';
  }

  return <Widget layout="bottom"
    hint="Carga mediciones reales y elige una referencia y otra configuración para compararlas."
    onReset={() => { setBase('0'); setSelected(runs.length > 1 ? '1' : '0'); setError(''); }}
    controls={<>
      <label style={{ display: 'block', color: 'var(--ink)' }}>Cargar JSON de mediciones
        <input type="file" accept="application/json,.json" onChange={loadFile} style={{ display: 'block', width: '100%', marginTop: '0.35rem', color: 'var(--ink)' }} />
      </label>
      <label style={{ display: 'block', color: 'var(--ink)' }}>O pegar el JSON
        <textarea value={input} onChange={event => setInput(event.target.value)} rows={4} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: '0.35rem', padding: '0.45rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--ink-3)', borderRadius: '0.3rem', resize: 'vertical' }} />
      </label>
      <Button onClick={() => load(input, 'JSON pegado')}>Cargar texto</Button>
      {runs.length > 0 && <Select label="Referencia" value={base} onChange={setBase} options={options} />}
      {runs.length > 0 && <Select label="Configuración comparada" value={selected} onChange={setSelected} options={options} />}
    </>}
    readouts={baseline && current ? <>
      <Readout label="Tasa de referencia" value={`${fmtCount(baseline.tokens_per_second)} tokens/s`} />
      <Readout label="Tasa comparada" value={`${fmtCount(current.tokens_per_second)} tokens/s`} />
      <Readout label="Relación comparada / referencia" value={`${num(current.tokens_per_second / baseline.tokens_per_second, 2)} ×`} />
      <Readout label="Cambio relativo" value={pct(current.tokens_per_second / baseline.tokens_per_second - 1)} />
      <Readout label="MFU comparado" value={current.mfu == null ? 'sin dato' : pct(current.mfu)} />
      <Readout label="Pico de memoria comparado" value={current.peak_memory_bytes == null ? 'sin dato' : fmtBytes(current.peak_memory_bytes)} />
    </> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--ink)' }}>No se cargó el registro: {error}</p>}
    {!current ? <div style={{ color: 'var(--ink)', lineHeight: 1.5 }}>
      <p><strong>Aún no hay mediciones cargadas.</strong></p>
      <p>Ejecuta el laboratorio y carga su archivo JSON o pega su contenido. El objeto debe tener un array <code>runs</code>; cada elemento necesita <code>name</code> y <code>tokens_per_second</code>. Puede incluir <code>mfu</code> como fracción, <code>peak_memory_bytes</code> en bytes y <code>config</code> como objeto.</p>
      <p>El panel solo compara configuraciones registradas. Un cambio de un interruptor que no se haya medido no tiene una tasa conocida.</p>
    </div> : <div style={{ minWidth: 0, color: 'var(--ink)', lineHeight: 1.5 }}>
      <p>Origen: {source}. Las barras comparten una escala cuyo máximo es la mayor tasa cargada. Pulsa una barra para compararla con la referencia.</p>
      {source.startsWith('Ejecución registrada') && <p>Esta ejecución usó lote 1, contexto 1024 y dropout desactivado. La memoria indicada es el máximo asignado por PyTorch, no la VRAM total ocupada. Las tasas varían con la carga de la GPU.</p>}
      <div role="group" aria-label="Tasas medidas por configuración" style={{ display: 'grid', gap: '0.5rem' }}>
        {runs.map((run, index) => <button key={index} type="button" onClick={() => setSelected(String(index))} aria-pressed={String(index) === selected} style={{ display: 'block', width: '100%', minWidth: 0, textAlign: 'left', padding: '0.4rem', border: '1px solid var(--ink-3)', borderRadius: '0.3rem', color: 'var(--ink)', background: String(index) === selected ? 'var(--surface-2)' : 'var(--surface)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem' }}><span>{index + 1}. {run.name}{String(index) === base ? ' (referencia)' : ''}</span><span>{fmtCount(run.tokens_per_second)} tokens/s</span></span>
          <span aria-hidden="true" style={{ display: 'block', height: '0.5rem', width: `${100 * run.tokens_per_second / maximum}%`, background: String(index) === selected ? 'var(--viz-5)' : 'var(--viz-1)', marginTop: '0.3rem', borderRadius: '0.2rem' }} />
        </button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '0.7rem', marginTop: '0.8rem' }}>
        {[{ label: 'Referencia', run: baseline }, { label: 'Comparada', run: current }].map(({ label, run }) => <div key={label} style={{ minWidth: 0, padding: '0.6rem', border: '1px solid var(--ink-3)', borderRadius: '0.3rem' }}>
          <strong>{label}: {run.name}</strong>
          <p>MFU: {run.mfu == null ? 'sin dato' : pct(run.mfu)}. Memoria pico: {run.peak_memory_bytes == null ? 'sin dato' : fmtBytes(run.peak_memory_bytes)}.</p>
          {run.config && <details><summary>Configuración registrada</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.8rem' }}>{JSON.stringify(run.config, null, 2)}</pre></details>}
        </div>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.86rem' }}>El cociente compara dos mediciones completas; no atribuye el cambio a una sola opción si cambiaron varias. MFU se interpreta como fracción del pico declarado en el experimento. Comprueba condiciones, denominador, precisión y tipo de memoria antes de comparar.</p>
    </div>}
  </Widget>;
}
