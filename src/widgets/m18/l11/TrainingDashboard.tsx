import type { Locale } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Point = { step: number; train: number; grad: number; groups: Record<string, number> };
type Report = { history: Point[]; validation: number; sample: string };

/** Entrena el GPT real de la sesión Pyodide en lotes cortos y exporta sus pesos. */
export default function TrainingDashboard({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [width, setWidth] = useState('64'); const [layers, setLayers] = useState('2');
  const [rate, setRate] = useState(.001); const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false); const [report, setReport] = useState<Report | null>(null);
  const [valid, setValid] = useState<[number, number][]>([]);
  const [message, setMessage] = useState(tr("Ejecuta primero la celda de instrumentos y crea el modelo.", "First run the instrumentation cell and create the model."));
  const stop = useRef(false);
  const version = useRef(0);
  async function create() {
    const request = ++version.current;
    setBusy(true);
    try {
      await pythonJson(`(reset_gpt(${Number(width)}, ${Number(layers)}), True)[1]`, locale);
      if (request === version.current) { setReady(true); setReport(null); setValid([]); setMessage(tr("Modelo inicializado.", "Model initialized.")); }
    } catch (e) { if (request === version.current) { setReady(false); setMessage(`${tr("Ejecuta la celda de instrumentos: ", "Run the instrumentation cell: ")}${e instanceof Error ? e.message : String(e)}`); } }
    finally { setBusy(false); }
  }
  async function train() {
    if (!ready) return;
    const request = version.current;
    setBusy(true); stop.current = false;
    try {
      for (let i = 0; i < 20 && !stop.current; i++) {
        const value = await pythonJson<Report>(`train_batch(5, ${rate})`, locale);
        if (request !== version.current) break;
        setReport(value);
        const last = value.history[value.history.length - 1];
        setValid(prev => [...prev, [last.step, value.validation] as [number, number]].slice(-100));
        setMessage(`${tr("Pasos completados: ", "Steps completed: ")}${last.step}${tr(". Pulsa continuar para más.", ". Select continue for more.")}`);
      }
    } catch (e) { if (request === version.current) setMessage(`${tr("Entrenamiento interrumpido: ", "Training interrupted: ")}${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  async function download() {
    const request = version.current;
    setBusy(true);
    try {
      const encoded = await pythonJson<string>("__import__('base64').b64encode(export_npz(gpt, chars)).decode('ascii')", locale);
      if (request !== version.current) return;
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const a = document.createElement('a'); a.href = url; a.download = 'gpt-numpy.npz'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(tr("Pesos exportados en gpt-numpy.npz.", "Weights exported to gpt-numpy.npz."));
    } catch (e) { if (request === version.current) setMessage(`${tr("No se pudo exportar: ", "Could not export: ")}${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  const latest = report?.history.at(-1);
  return <Widget locale={locale} layout="bottom" hint={tr("Crea el modelo y entrena por bloques de 100 pasos; puedes detenerlo entre bloques de cinco.", "Create the model and train in blocks of 100 steps; you can stop between blocks of five.")}
    onReset={() => { version.current++; stop.current = true; setReady(false); setReport(null); setValid([]); setWidth('64'); setLayers('2'); setRate(.001); setMessage(tr("Crea un modelo nuevo para comenzar.", "Create a new model to begin.")); }}
    controls={<div style={{ display: 'grid', gap: '.7rem', gridColumn: '1 / -1', minWidth: 0 }}>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))', gap: '.7rem' }}>
        <Segmented label={tr("Anchura", "Width")} value={width} onChange={v => { setWidth(v); setReady(false); setReport(null); setValid([]); setMessage(tr("Crea un modelo con esta configuración.", "Create a model with this configuration.")); }} options={[{ value: '32', label: '32' }, { value: '64', label: '64' }]} />
        <Segmented label={tr("Capas", "Layers")} value={layers} onChange={v => { setLayers(v); setReady(false); setReport(null); setValid([]); setMessage(tr("Crea un modelo con esta configuración.", "Create a model with this configuration.")); }} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }]} />
        <Slider label={tr("Tasa máxima", "Maximum rate")} value={rate} min={.0002} max={.003} step={.0001} onChange={setRate} format={v => v.toFixed(4)} />
        <Button onClick={create}>{tr("Crear modelo", "Create model")}</Button>
        <Button onClick={train} disabled={!ready}>{tr("Entrenar 100 pasos", "Train 100 steps")}</Button>
        <Button onClick={download}>{tr("Descargar pesos", "Download weights")}</Button>
      </fieldset>
      {busy && <Button onClick={() => { stop.current = true; }}>{tr("Detener tras el bloque", "Stop after the block")}</Button>}
    </div>}
    readouts={latest && <><Readout label={tr("Paso", "Step")} value={String(latest.step)} /><Readout label={tr("Pérdida de entrenamiento", "Training loss")} value={num(latest.train, 3)} /><Readout label={tr("Pérdida de validación", "Validation loss")} value={num(report!.validation, 3)} /><Readout label={tr("Norma global del gradiente", "Global gradient norm")} value={num(latest.grad, 3)} /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}>
      <p role="status" style={{ color: 'var(--ink-2)' }}>{message}</p>
      {report && <>
        <LineChart series={[{ name: tr("entrenamiento (continua)", "training (solid)"), color: 'var(--viz-1)', points: report.history.map(p => [p.step, p.train] as [number, number]) }, { name: tr("validación (discontinua)", "validation (dashed)"), color: 'var(--viz-2)', dashed: true, points: valid }]} x={{ label: tr("paso", "step") }} y={{ label: tr("entropía cruzada", "cross-entropy") }} height={200} />
        <p style={{ color: 'var(--ink-2)', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}><strong>{tr("Muestra:", "Sample:")}</strong> {report.sample}</p>
        <p style={{ color: 'var(--ink-2)' }}>{tr("Normas por módulo: ", "Norms by module: ")}{Object.entries(latest!.groups).map(([k,v]) => `${k}: ${num(v, 3)}`).join(' · ')}</p>
      </>}
    </div>
  </Widget>;
}
