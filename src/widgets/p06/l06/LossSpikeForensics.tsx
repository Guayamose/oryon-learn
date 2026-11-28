import { useState, type ChangeEvent } from 'react';
import { Widget, Select, Slider, Button, Readout, num, r2 } from '@/widgets/kit';
import demo from './spike-demo.json';

type Point = {
  step: number;
  loss: number;
  grad_norm?: number | null;
  grad_norms?: Record<string, number> | null;
  attention_logit_max?: number | null;
  batch?: string | number[] | null;
};
type Run = { name: string; checkpoint?: string; intervention?: string; points: Point[] };
type Series = { name: string; color: string; points: Point[] };

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// Los bytes de control de un lote corrupto no se ven en HTML: se muestran como «·».
const visibleText = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '·');
const format = (value: number) => Math.abs(value) > 0 && Math.abs(value) < 0.001 ? value.toExponential(2) : num(value, 3);

function parseRuns(value: unknown, english = false): Run[] {
  if (!value || typeof value !== 'object' || !('runs' in value) || !Array.isArray(value.runs)) throw new Error(english ? 'JSON must contain an array named runs.' : 'El JSON debe contener un array llamado runs.');
  if (value.runs.length < 1 || value.runs.length > 30) throw new Error(english ? 'Include between 1 and 30 runs.' : 'Incluye entre 1 y 30 ejecuciones.');
  return value.runs.map((item: unknown, index: number) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(english ? `Run ${index + 1} must be an object.` : `La ejecución ${index + 1} debe ser un objeto.`);
    const run = item as Record<string, unknown>;
    if (typeof run.name !== 'string' || !run.name.trim()) throw new Error(english ? `Run ${index + 1} needs a name.` : `La ejecución ${index + 1} necesita un nombre.`);
    if (run.checkpoint != null && typeof run.checkpoint !== 'string') throw new Error(english ? 'checkpoint must be text.' : 'checkpoint debe ser texto.');
    if (run.intervention != null && typeof run.intervention !== 'string') throw new Error(english ? 'intervention must be text.' : 'intervention debe ser texto.');
    if (!Array.isArray(run.points) || run.points.length < 1 || run.points.length > 5000) throw new Error(english ? `Run ${run.name} needs 1 to 5000 points.` : `La ejecución ${run.name} necesita entre 1 y 5000 puntos.`);
    const points = run.points.map((entry: unknown) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(english ? 'Each point must be an object.' : 'Cada punto debe ser un objeto.');
      const p = entry as Record<string, unknown>;
      if (!finite(p.step) || !Number.isInteger(p.step) || p.step < 0 || !finite(p.loss)) throw new Error(english ? 'Each point needs a nonnegative integer step and finite loss.' : 'Cada punto necesita step entero no negativo y loss finita.');
      if (p.grad_norm != null && (!finite(p.grad_norm) || p.grad_norm < 0)) throw new Error(english ? 'grad_norm must be nonnegative and finite.' : 'grad_norm debe ser no negativa y finita.');
      if (p.attention_logit_max != null && !finite(p.attention_logit_max)) throw new Error(english ? 'attention_logit_max must be finite.' : 'attention_logit_max debe ser finito.');
      if (p.grad_norms != null && (typeof p.grad_norms !== 'object' || Array.isArray(p.grad_norms) || Object.values(p.grad_norms).some(v => !finite(v) || v < 0))) throw new Error(english ? 'grad_norms must contain finite nonnegative norms by block.' : 'grad_norms debe contener normas finitas no negativas por bloque.');
      if (p.batch != null && typeof p.batch !== 'string' && (!Array.isArray(p.batch) || p.batch.some(v => !finite(v) || !Number.isInteger(v) || v < 0))) throw new Error(english ? 'batch must be text or a list of nonnegative integer IDs.' : 'batch debe ser texto o una lista de IDs enteros no negativos.');
      return p as Point;
    }).sort((a, b) => a.step - b.step);
    if (points.some((p, i) => i > 0 && p.step === points[i - 1].step)) throw new Error(english ? `Duplicate steps in ${run.name}.` : `Hay pasos duplicados en ${run.name}.`);
    return { name: run.name.trim(), checkpoint: run.checkpoint as string | undefined, intervention: run.intervention as string | undefined, points };
  });
}

const DEMO = parseRuns(demo);
const DEMO_SOURCE = 'ejecución corta registrada del laboratorio (modelo de 2 bloques, incidentes inducidos en la actualización 300)';
const peakOf = (run: Run) => run.points.reduce((best, p, i, points) => p.loss > points[best].loss ? i : best, 0);
const candidatesOf = (runs: Run[], first: number) => runs.flatMap((other, i) => i !== first && runs[first]?.checkpoint && other.checkpoint === runs[first].checkpoint && other.intervention?.trim() ? [{ value: String(i), label: other.intervention }] : []);
const DEMO_FIRST = Math.max(0, DEMO.findIndex(r => r.checkpoint && !r.intervention));
const DEMO_SECOND = DEMO.findIndex(r => r.checkpoint === DEMO[DEMO_FIRST].checkpoint && /saltar/.test(r.intervention ?? ''));

const DEMO_LABELS: Record<string, string> = {
  'Lote aleatorio, original': 'Random batch, original',
  'Lote aleatorio, reproducción': 'Random batch, replay',
  'Tasa ×30, original': 'Rate ×30, original',
  'Tasa ×30, reproducción': 'Rate ×30, replay',
  'Fragmento repetido, original': 'Repeated fragment, original',
  'Fragmento repetido, reproducción': 'Repeated fragment, replay',
  'Ejecución completa (lote aleatorio en la 300)': 'Full run (random batch at update 300)',
  'ninguna (misma reproducción)': 'none (same replay)',
  'saltar el lote de la actualización 300': 'skip update 300 batch',
  'tasa ×0.1 en las actualizaciones 300 a 304': 'rate ×0.1 at updates 300 to 304',
};

function Plot({ title, series, selected, lower, upper, value, english }: { title: string; series: Series[]; selected: number; lower: number; upper: number; value: (point: Point) => number | null | undefined; english: boolean }) {
  const visible = series.map(run => ({ ...run, points: run.points.flatMap(point => {
    const y = value(point);
    return point.step >= lower && point.step <= upper && finite(y) ? [[point.step, y] as [number, number]] : [];
  }) })).filter(run => run.points.length);
  if (!visible.length) return <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.35rem', padding: '0.6rem', color: 'var(--ink)' }}><strong>{title}</strong><p>{english ? 'No measurements in this interval.' : 'Sin mediciones en este intervalo.'}</p></div>;
  const samples = visible.flatMap(run => run.points);
  const ymin = samples.reduce((m, p) => Math.min(m, p[1]), Infinity);
  const ymax = samples.reduce((m, p) => Math.max(m, p[1]), -Infinity);
  const margin = (ymax - ymin || Math.max(Math.abs(ymax), 1)) * 0.08;
  const y0 = ymin - margin, y1 = ymax + margin;
  const x = (step: number) => lower === upper ? 260 : 65 + 390 * (step - lower) / (upper - lower);
  const y = (v: number) => 112 - 90 * (v - y0) / (y1 - y0);
  return <div style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.35rem', padding: '0.5rem', color: 'var(--ink)' }}>
    <strong>{title}</strong>
    <svg viewBox="0 0 480 150" role="img" aria-label={`${title} ${english ? 'per update' : 'por actualización'}`} style={{ display: 'block', width: '100%', height: 'auto' }}>
      {[ymin, ymax].map((n, i) => <g key={i}><line x1="65" x2="455" y1={r2(y(n))} y2={r2(y(n))} stroke="var(--line)" /><text x="59" y={r2(y(n) + 4)} textAnchor="end" fontSize="11" fill="var(--ink-2)">{format(n)}</text></g>)}
      <line x1={r2(x(selected))} x2={r2(x(selected))} y1="16" y2="116" stroke="var(--ink-2)" strokeDasharray="3 3" />
      {visible.map(run => <g key={run.name}><polyline fill="none" stroke={run.color} strokeWidth="2" points={run.points.map(([a, b]) => `${r2(x(a))},${r2(y(b))}`).join(' ')} />{run.points.length <= 80 && run.points.map(([a, b], i) => <circle key={i} cx={r2(x(a))} cy={r2(y(b))} r="2.6" fill={run.color}><title>{`${run.name}, ${english ? 'update' : 'actualización'} ${a}: ${b}`}</title></circle>)}</g>)}
      <text x="65" y="136" fill="var(--ink-2)" fontSize="11">{lower}</text><text x="455" y="136" textAnchor="end" fill="var(--ink-2)" fontSize="11">{upper}</text>
      <text x="260" y="136" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{english ? 'update' : 'actualización'}</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', fontSize: '0.8rem' }}>{visible.map(run => <span key={run.name}><span aria-hidden="true" style={{ color: run.color }}>● </span>{run.name}</span>)}</div>
  </div>;
}

/** Inspecciona un incidente y compara reproducciones medidas desde el mismo checkpoint. */
export default function LossSpikeForensics({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const display = (label: string) => english ? DEMO_LABELS[label] ?? label : label;
  const [runs, setRuns] = useState<Run[]>(DEMO);
  const [source, setSource] = useState(DEMO_SOURCE);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [first, setFirst] = useState(String(DEMO_FIRST));
  const [second, setSecond] = useState(DEMO_SECOND >= 0 ? String(DEMO_SECOND) : 'none');
  const [index, setIndex] = useState(peakOf(DEMO[DEMO_FIRST]));
  const [radius, setRadius] = useState(10);
  const run = runs[Number(first)];
  const point = run?.points[Math.min(index, run.points.length - 1)];
  const candidates = candidatesOf(runs, Number(first));
  const other = candidates.some(item => item.value === second) ? runs[Number(second)] : undefined;
  const otherPoint = other?.points.find(p => p.step === point?.step);
  const lower = point ? run.points[Math.max(0, index - radius)].step : 0;
  const upper = point ? run.points[Math.min(run.points.length - 1, index + radius)].step : 0;
  const series: Series[] = run ? [{ name: 'A', color: 'var(--viz-1)', points: run.points }, ...(other ? [{ name: 'B', color: 'var(--viz-2)', points: other.points }] : [])] : [];
  const blockNorms = (p?: Point) => p?.grad_norms && Object.keys(p.grad_norms).length ? Object.entries(p.grad_norms).map(([name, norm]) => `${name.replace('_', ' ')}: ${format(norm)}`).join(' · ') : english ? 'not recorded' : 'no registradas';

  function select(list: Run[], firstIndex: number, secondValue: string) {
    setFirst(String(firstIndex)); setSecond(secondValue); setIndex(peakOf(list[firstIndex])); setRadius(Math.min(10, Math.max(1, list[firstIndex].points.length - 1)));
  }
  function load(text: string, origin: string) {
    try {
      const parsed = parseRuns(JSON.parse(text), english);
      const start = Math.max(0, parsed.findIndex(r => r.checkpoint && !r.intervention));
      setRuns(parsed); setSource(origin); setError('');
      select(parsed, start, 'none');
    } catch (e) { setError(e instanceof Error ? e.message : english ? 'Could not read JSON.' : 'No se pudo leer el JSON.'); }
  }
  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try { load(await file.text(), `${english ? 'file' : 'archivo'} ${file.name}`); } catch { setError(english ? 'Could not read the file.' : 'No se pudo leer el archivo.'); }
    event.target.value = '';
  }

  return <Widget layout="bottom" hint={english ? 'Choose run A and replay B from the same checkpoint; move the point to examine the incident.' : 'Elige una ejecución A y una reproducción B desde el mismo checkpoint; mueve el punto para recorrer el incidente.'}
    onReset={() => { setRuns(DEMO); setSource(DEMO_SOURCE); setError(''); setInput(''); select(DEMO, DEMO_FIRST, DEMO_SECOND >= 0 ? String(DEMO_SECOND) : 'none'); }}
    controls={<>
      {run && <Select label={english ? 'Run A' : 'Ejecución A'} value={first} onChange={v => { const c = candidatesOf(runs, Number(v)); select(runs, Number(v), c[0]?.value ?? 'none'); }} options={runs.map((r, i) => ({ value: String(i), label: r.intervention ? `${display(r.name)} (${display(r.intervention)})` : display(r.name) }))} />}
      {candidates.length > 0 && <Select label={english ? 'Replay B' : 'Reproducción B'} value={other ? second : 'none'} onChange={setSecond} options={[{ value: 'none', label: english ? 'No comparison' : 'Sin comparación' }, ...candidates.map(candidate => ({ ...candidate, label: display(candidate.label) }))]} />}
      {run && run.points.length > 1 && <Slider label={english ? 'Point of A' : 'Punto de A'} min={0} max={run.points.length - 1} step={1} value={Math.min(index, run.points.length - 1)} onChange={setIndex} format={v => `${english ? 'update' : 'actualización'} ${run.points[v]?.step ?? 0}`} />}
      {run && run.points.length > 2 && <Slider label={english ? 'Points on each side' : 'Puntos a cada lado'} min={1} max={Math.min(200, run.points.length - 1)} step={1} value={Math.min(radius, run.points.length - 1)} onChange={setRadius} />}
      <details style={{ color: 'var(--ink)' }}>
        <summary style={{ cursor: 'pointer' }}>{english ? 'Load your records (forensics.json)' : 'Cargar tus registros (forensics.json)'}</summary>
        <label style={{ display: 'block', marginTop: '0.5rem' }}>{english ? 'JSON file' : 'Archivo JSON'}<input type="file" accept="application/json,.json" onChange={loadFile} style={{ display: 'block', width: '100%', marginTop: '0.35rem', color: 'var(--ink)' }} /></label>
        <label style={{ display: 'block', marginTop: '0.5rem' }}>{english ? 'Or paste JSON' : 'O pega el JSON'}<textarea rows={3} value={input} onChange={event => setInput(event.target.value)} style={{ display: 'block', boxSizing: 'border-box', width: '100%', marginTop: '0.35rem', padding: '0.45rem', color: 'var(--ink)', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '0.3rem', resize: 'vertical' }} /></label>
        <div style={{ marginTop: '0.4rem' }}><Button onClick={() => load(input, english ? 'pasted JSON' : 'JSON pegado')}>{english ? 'Load text' : 'Cargar texto'}</Button></div>
        <p style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>{english ? 'Format:' : 'Formato:'} <code>{'{"runs": [{"name", "checkpoint", "intervention", "points": [{"step", "loss", "grad_norm", "grad_norms", "attention_logit_max", "batch"}]}]}'}</code>. {english ? 'Only' : 'Solo'} <code>step</code> {english ? 'and' : 'y'} <code>loss</code> {english ? 'are required. The lab report command generates it.' : 'son obligatorios. La orden report del laboratorio lo genera.'}</p>
      </details>
    </>}
    readouts={point ? <>
      <Readout label={english ? 'Update' : 'Actualización'} value={`${point.step}`} />
      <Readout label={english ? 'Loss A' : 'Pérdida A'} value={format(point.loss)} />
      {other && <Readout label={english ? 'Loss B' : 'Pérdida B'} value={otherPoint ? format(otherPoint.loss) : english ? 'not recorded' : 'no registrada'} />}
      <Readout label={english ? 'Gradient norm A' : 'Norma del gradiente A'} value={point.grad_norm == null ? english ? 'not recorded' : 'no registrada' : format(point.grad_norm)} />
      <Readout label={english ? 'Max attention logit A' : 'Máx. logit de atención A'} value={point.attention_logit_max == null ? english ? 'not recorded' : 'no registrado' : format(point.attention_logit_max)} />
    </> : undefined}>
    {error && <p role="alert" style={{ color: 'var(--ink)' }}>{english ? 'Record not loaded:' : 'No se cargó el registro:'} {error}</p>}
    {point && <div style={{ minWidth: 0, color: 'var(--ink)', lineHeight: 1.5 }}>
      <p style={{ margin: '0 0 0.5rem' }}>{english ? 'Data' : 'Datos'}: {english && source === DEMO_SOURCE ? 'recorded short lab run (two-block model, incidents induced at update 300)' : source}. A: <strong>{display(run.name)}</strong>{run.intervention ? ` (${display(run.intervention)})` : ''}. {other ? <>B: <strong>{display(other.name)}</strong> ({display(other.intervention ?? '')}). </> : null}{english ? 'Starting checkpoint' : 'Checkpoint de partida'}: {run.checkpoint || (english ? 'none declared (comparison unavailable)' : 'ninguno declarado (sin comparación posible)')}.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 17rem), 1fr))', gap: '0.7rem', minWidth: 0 }}>
        <Plot english={english} title={english ? 'Batch loss (nats per token)' : 'Pérdida del lote (nats por token)'} series={series} selected={point.step} lower={lower} upper={upper} value={p => p.loss} />
        <Plot english={english} title={english ? 'Global gradient norm before clipping' : 'Norma global del gradiente antes del recorte'} series={series} selected={point.step} lower={lower} upper={upper} value={p => p.grad_norm} />
        <Plot english={english} title={english ? 'Maximum attention logit' : 'Máximo de logits de atención'} series={series} selected={point.step} lower={lower} upper={upper} value={p => p.attention_logit_max} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))', gap: '0.7rem', marginTop: '0.7rem' }}>
        {[{ label: 'A', p: point }, ...(other ? [{ label: 'B', p: otherPoint }] : [])].map(({ label, p }) => <div key={label} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.35rem', padding: '0.6rem' }}>
          <strong>{english ? 'Batch' : 'Lote'} {label}, {english ? 'update' : 'actualización'} {point.step}</strong>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '9rem', overflowY: 'auto', fontSize: '0.85rem', margin: '0.3rem 0' }}>{p?.batch == null ? english ? 'Not saved: the log retains the batch only when an alert fires.' : 'No guardado: el registro solo conserva el lote cuando salta una alerta.' : typeof p.batch === 'string' ? visibleText(p.batch) : p.batch.join(', ')}</p>
          <span style={{ fontSize: '0.85rem', color: 'var(--ink-2)' }}>{english ? 'Norms by block' : 'Normas por bloque'}: {blockNorms(p)}</span>
        </div>)}
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.84rem', margin: '0.6rem 0 0' }}>{english ? 'Loading selects the highest loss in A. Lines connect observations; no values are interpolated. A coincident spike and intervention do not prove causality: B changes one thing relative to A from the same state.' : 'Al cargar se selecciona la mayor pérdida de A. Las líneas unen observaciones; no hay valores interpolados. Un pico y una intervención coincidentes no prueban causalidad: B cambia una sola cosa respecto de A partiendo del mismo estado.'}</p>
    </div>}
  </Widget>;
}
