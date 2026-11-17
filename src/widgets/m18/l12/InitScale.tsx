import { useRef, useState } from 'react';
import { Widget, Slider, Button, LineChart, Readout, num } from '@/widgets/kit';
import { localJson } from './session';
import recorded from './recorded.json';

type Trace = { condition: string; seed: number; trace: { step: number; train: number; val: number; grad: number }[] };
type Probe = { scaled: number[]; unscaled: number[]; losses: Trace[] };
const probes = recorded.probes as Record<string, Probe>;
const recordedStatus = 'Sonda grabada: semilla 1912; pérdidas de 300 pasos y semilla 1 en el modelo de dos capas.';

/** Mide la varianza inicial y consulta pérdidas reales de las ablaciones de la sesión local. */
export default function InitScale() {
  const [depth, setDepth] = useState(6); const [data, setData] = useState<Probe | null>(probes['6']);
  const [status, setStatus] = useState(recordedStatus);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  async function run() {
    const id = ++request.current;
    setBusy(true); setData(null); setStatus('Midiendo en el modelo local...');
    try { const result = await localJson<Probe>(`residual_probe(${depth})`); if (request.current === id) { setData(result); setStatus('Varianzas calculadas con los mismos pesos base y entradas; pérdidas de la ejecución local.'); } }
    catch (e) { if (request.current === id) setStatus(`No se pudo medir: ${e instanceof Error ? e.message : String(e)}. Ejecuta las celdas locales.`); }
    finally { if (request.current === id) setBusy(false); }
  }
  const series = data ? [{ name: 'escalado', color: 'var(--viz-1)', points: data.scaled.map((v,i) => [i,v] as [number,number]) }, { name: 'sin escala', color: 'var(--viz-2)', points: data.unscaled.map((v,i) => [i,v] as [number,number]) }] : [];
  const lossSeries = data?.losses.map(row => ({ name: row.condition, color: row.condition === 'base' ? 'var(--viz-1)' : 'var(--viz-2)', points: row.trace.map(p => [p.step,p.train] as [number,number]) })) ?? [];
  return <Widget layout="bottom" hint="Calcula para una profundidad y compara también las pérdidas de la semilla 1 en el experimento de dos capas."
    onReset={() => { request.current++; setBusy(false); setDepth(6); setData(probes['6']); setStatus(recordedStatus); }}
    controls={<><Slider label="Profundidad" value={depth} min={1} max={12} step={1} onChange={v => { request.current++; setBusy(false); setDepth(v); setData(probes[String(v)]); setStatus(recordedStatus); }} /><Button onClick={run} disabled={busy}>{busy ? 'Midiendo...' : 'Medir en laboratorio'}</Button></>}
    readouts={data && <><Readout label="Varianza final escalada" value={num(data.scaled.at(-1)!, 4)} /><Readout label="Varianza final sin escala" value={num(data.unscaled.at(-1)!, 4)} /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {data && <><LineChart series={series} x={{ label: 'capa', ticks: 6 }} y={{ label: 'varianza (×10⁻³)', format: v => num(v * 1000, 1) }} height={180} /><p style={{ color: 'var(--ink-2)' }}>Pérdida de entrenamiento medida en la ablación de dos capas, semilla 1; no es el mismo barrido de profundidad.</p><LineChart series={lossSeries} x={{ label: 'paso' }} y={{ label: 'pérdida' }} height={180} /></>}
    </div>
  </Widget>;
}
