import { useRef, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, LineChart, num } from '@/widgets/kit';
import { pythonJson } from './session';

type Point = { step: number; train: number; grad: number; groups: Record<string, number> };
type Report = { history: Point[]; validation: number; sample: string };

/** Entrena el GPT real de la sesión Pyodide en lotes cortos y exporta sus pesos. */
export default function TrainingDashboard() {
  const [width, setWidth] = useState('64'); const [layers, setLayers] = useState('2');
  const [rate, setRate] = useState(.001); const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false); const [report, setReport] = useState<Report | null>(null);
  const [valid, setValid] = useState<[number, number][]>([]);
  const [message, setMessage] = useState('Ejecuta primero la celda de instrumentos y crea el modelo.');
  const stop = useRef(false);
  const version = useRef(0);
  async function create() {
    const request = ++version.current;
    setBusy(true);
    try {
      await pythonJson(`(reset_gpt(${Number(width)}, ${Number(layers)}), True)[1]`);
      if (request === version.current) { setReady(true); setReport(null); setValid([]); setMessage('Modelo inicializado.'); }
    } catch (e) { if (request === version.current) { setReady(false); setMessage(`Ejecuta la celda de instrumentos: ${e instanceof Error ? e.message : String(e)}`); } }
    finally { setBusy(false); }
  }
  async function train() {
    if (!ready) return;
    const request = version.current;
    setBusy(true); stop.current = false;
    try {
      for (let i = 0; i < 20 && !stop.current; i++) {
        const value = await pythonJson<Report>(`train_batch(5, ${rate})`);
        if (request !== version.current) break;
        setReport(value);
        const last = value.history[value.history.length - 1];
        setValid(prev => [...prev, [last.step, value.validation] as [number, number]].slice(-100));
        setMessage(`Pasos completados: ${last.step}. Pulsa continuar para más.`);
      }
    } catch (e) { if (request === version.current) setMessage(`Entrenamiento interrumpido: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  async function download() {
    const request = version.current;
    setBusy(true);
    try {
      const encoded = await pythonJson<string>("__import__('base64').b64encode(export_npz(gpt, chars)).decode('ascii')");
      if (request !== version.current) return;
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const a = document.createElement('a'); a.href = url; a.download = 'gpt-numpy.npz'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Pesos exportados en gpt-numpy.npz.');
    } catch (e) { if (request === version.current) setMessage(`No se pudo exportar: ${e instanceof Error ? e.message : String(e)}`); }
    finally { setBusy(false); }
  }
  const latest = report?.history.at(-1);
  return <Widget layout="bottom" hint="Crea el modelo y entrena por bloques de 100 pasos; puedes detenerlo entre bloques de cinco."
    onReset={() => { version.current++; stop.current = true; setReady(false); setReport(null); setValid([]); setWidth('64'); setLayers('2'); setRate(.001); setMessage('Crea un modelo nuevo para comenzar.'); }}
    controls={<div style={{ display: 'grid', gap: '.7rem', gridColumn: '1 / -1', minWidth: 0 }}>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))', gap: '.7rem' }}>
        <Segmented label="Anchura" value={width} onChange={v => { setWidth(v); setReady(false); setReport(null); setValid([]); setMessage('Crea un modelo con esta configuración.'); }} options={[{ value: '32', label: '32' }, { value: '64', label: '64' }]} />
        <Segmented label="Capas" value={layers} onChange={v => { setLayers(v); setReady(false); setReport(null); setValid([]); setMessage('Crea un modelo con esta configuración.'); }} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }]} />
        <Slider label="Tasa máxima" value={rate} min={.0002} max={.003} step={.0001} onChange={setRate} format={v => v.toFixed(4)} />
        <Button onClick={create}>Crear modelo</Button>
        <Button onClick={train} disabled={!ready}>Entrenar 100 pasos</Button>
        <Button onClick={download}>Descargar pesos</Button>
      </fieldset>
      {busy && <Button onClick={() => { stop.current = true; }}>Detener tras el bloque</Button>}
    </div>}
    readouts={latest && <><Readout label="Paso" value={String(latest.step)} /><Readout label="Pérdida de entrenamiento" value={num(latest.train, 3)} /><Readout label="Pérdida de validación" value={num(report!.validation, 3)} /><Readout label="Norma global del gradiente" value={num(latest.grad, 3)} /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}>
      <p role="status" style={{ color: 'var(--ink-2)' }}>{message}</p>
      {report && <>
        <LineChart series={[{ name: 'entrenamiento', color: 'var(--viz-1)', points: report.history.map(p => [p.step, p.train] as [number, number]) }, { name: 'validación', color: 'var(--viz-2)', points: valid }]} x={{ label: 'paso' }} y={{ label: 'entropía cruzada' }} height={200} />
        <p style={{ color: 'var(--ink-2)', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}><strong>Muestra:</strong> {report.sample}</p>
        <p style={{ color: 'var(--ink-2)' }}>Normas por módulo: {Object.entries(latest!.groups).map(([k,v]) => `${k}: ${num(v, 3)}`).join(' · ')}</p>
      </>}
    </div>
  </Widget>;
}
