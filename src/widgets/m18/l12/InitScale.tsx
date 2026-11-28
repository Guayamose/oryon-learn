import type { Locale } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Widget, Slider, Button, LineChart, Readout, num } from '@/widgets/kit';
import { localJson } from './session';
import recorded from './recorded.json';

type Trace = { condition: string; seed: number; trace: { step: number; train: number; val: number; grad: number }[] };
type Probe = { scaled: number[]; unscaled: number[]; losses: Trace[] };
const probes = recorded.probes as Record<string, Probe>;
const recordedStatus = 'Sonda grabada: semilla 1912; pérdidas de 300 pasos y semilla 1 en el modelo de dos capas.';

/** Mide la varianza inicial y consulta pérdidas reales de las ablaciones de la sesión local. */
export default function InitScale({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const initialRecordedStatus = en ? "Recorded probe: seed 1912; losses from 300 steps and seed 1 in the two-layer model." : recordedStatus;

  const [depth, setDepth] = useState(6); const [data, setData] = useState<Probe | null>(probes['6']);
  const [status, setStatus] = useState(initialRecordedStatus);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  async function run() {
    const id = ++request.current;
    setBusy(true); setData(null); setStatus(tr("Midiendo en el modelo local...", "Measuring in the local model..."));
    try { const result = await localJson<Probe>(`residual_probe(${depth})`, locale); if (request.current === id) { setData(result); setStatus(tr("Varianzas calculadas con los mismos pesos base y entradas; pérdidas de la ejecución local.", "Variances computed with the same base weights and inputs; losses from the local run.")); } }
    catch (e) { if (request.current === id) setStatus(`${tr("No se pudo medir: ", "Could not measure: ")}${e instanceof Error ? e.message : String(e)}${tr(". Ejecuta las celdas locales.", ". Run the local cells.")}`); }
    finally { if (request.current === id) setBusy(false); }
  }
  const series = data ? [{ name: tr("escalado", "scaled"), color: 'var(--viz-1)', points: data.scaled.map((v,i) => [i,v] as [number,number]) }, { name: tr("sin escala", "unscaled"), color: 'var(--viz-2)', points: data.unscaled.map((v,i) => [i,v] as [number,number]) }] : [];
  const lossSeries = data?.losses.map(row => ({ name: row.condition === 'sin escala' ? tr("sin escala", "unscaled") : row.condition, color: row.condition === 'base' ? 'var(--viz-1)' : 'var(--viz-2)', points: row.trace.map(p => [p.step,p.train] as [number,number]) })) ?? [];
  return <Widget locale={locale} layout="bottom" hint={tr("Calcula para una profundidad y compara también las pérdidas de la semilla 1 en el experimento de dos capas.", "Compute for one depth and compare seed 1 losses in the two-layer experiment as well.")}
    onReset={() => { request.current++; setBusy(false); setDepth(6); setData(probes['6']); setStatus(initialRecordedStatus); }}
    controls={<><Slider label={tr("Profundidad", "Depth")} value={depth} min={1} max={12} step={1} onChange={v => { request.current++; setBusy(false); setDepth(v); setData(probes[String(v)]); setStatus(initialRecordedStatus); }} /><Button onClick={run} disabled={busy}>{busy ? tr("Midiendo...", "Measuring...") : tr("Medir en laboratorio", "Measure in lab")}</Button></>}
    readouts={data && <><Readout label={tr("Varianza final escalada", "Final scaled variance")} value={num(data.scaled.at(-1)!, 4)} /><Readout label={tr("Varianza final sin escala", "Final unscaled variance")} value={num(data.unscaled.at(-1)!, 4)} /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {data && <><LineChart series={series} x={{ label: tr("capa", "layer"), ticks: 6 }} y={{ label: tr("varianza (×10⁻³)", "variance (×10⁻³)"), format: v => num(v * 1000, 1) }} height={180} /><p style={{ color: 'var(--ink-2)' }}>{tr("Pérdida de entrenamiento medida en la ablación de dos capas, semilla 1; no es el mismo barrido de profundidad.", "Training loss measured in the two-layer ablation, seed 1; this is not the same depth sweep.")}</p><LineChart series={lossSeries} x={{ label: tr("paso", "step") }} y={{ label: tr("pérdida", "loss") }} height={180} /></>}
    </div>
  </Widget>;
}
