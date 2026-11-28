import type { Locale } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Widget, Select, Button, LineChart, Readout, num } from '@/widgets/kit';
import { localJson } from './session';
import recorded from './recorded.json';

type Row = { condition: string; seed: number; trace: { step: number; train: number; val: number; grad: number }[] };
const conditions = ['sin warmup', 'beta2 0.999', 'sin recorte', 'decay total', 'sin escala', 'dropout'];
const recordedStatus = 'Ejecución grabada: 300 pasos y tres semillas, con el mismo lote fijo de validación.';

/** Superpone medias de tres semillas realmente ejecutadas en el laboratorio local. */
export default function RunComparator({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const conditionLabels: Record<string, string> = { 'sin warmup': 'no warmup', 'beta2 0.999': 'beta2 0.999', 'sin recorte': 'no clipping', 'decay total': 'full decay', 'sin escala': 'unscaled', dropout: 'dropout' };
  const conditionLabel = (value: string) => en ? (conditionLabels[value] ?? value) : value;
  const initialRecordedStatus = en ? "Recorded run: 300 steps and three seeds, with the same fixed validation batch." : recordedStatus;

  const [condition, setCondition] = useState(conditions[0]); const [rows, setRows] = useState<Row[] | null>(recorded.records);
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(initialRecordedStatus);
  const request = useRef(0);
  async function run() {
    const id = ++request.current;
    setBusy(true); setRows(null); setStatus(tr("Leyendo resultados...", "Reading results..."));
    try {
      const result = await localJson<Row[]>(`[r for r in ablation_records if r['condition'] in ('base', ${JSON.stringify(condition)})]`, locale);
      if (result.length !== 6) throw new Error(tr("Faltan las tres semillas de alguna condición", "Three seeds are missing for one condition"));
      if (request.current === id) { setRows(result); setStatus(tr("Media por paso de tres semillas; estos datos pertenecen a la última ejecución local.", "Mean per step over three seeds; these data belong to the latest local run.")); }
    } catch (e) { if (request.current === id) setStatus(`${tr("No se pudo leer: ", "Could not read: ")}${e instanceof Error ? e.message : String(e)}${tr(". Ejecuta las ablaciones.", ". Run the ablations.")}`); }
    finally { if (request.current === id) setBusy(false); }
  }
  function meanTrace(name: string): [number, number][] {
    const group = rows!.filter(r => r.condition === name);
    return group[0].trace.map((point, i) => [point.step, group.reduce((s,r) => s+r.trace[i].val, 0)/group.length]);
  }
  const a = rows ? meanTrace('base') : [], b = rows ? meanTrace(condition) : [];
  return <Widget locale={locale} layout="bottom" hint={tr("Selecciona un cambio y compara su curva de validación con la receta base.", "Select a change and compare its validation curve with the baseline recipe.")}
    onReset={() => { request.current++; setBusy(false); setCondition(conditions[0]); setRows(recorded.records); setStatus(initialRecordedStatus); }}
    controls={<><Select label={tr("Cambio", "Change")} value={condition} onChange={v => { request.current++; setBusy(false); setCondition(v); setRows(recorded.records); setStatus(initialRecordedStatus); }} options={conditions.map(value => ({ value, label: conditionLabel(value) }))} /><Button onClick={run} disabled={busy}>{busy ? tr("Consultando...", "Loading...") : tr("Leer ablaciones", "Read ablations")}</Button></>}
    readouts={rows && <><Readout label={tr("Validación final base", "Final baseline validation")} value={num(a.at(-1)![1], 3)} /><Readout label={tr("Validación final cambio", "Final changed validation")} value={num(b.at(-1)![1], 3)} /><Readout label={tr("Semillas por condición", "Seeds per condition")} value="3" /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {rows && <><LineChart series={[{ name: 'base', points: a, color: 'var(--viz-1)' }, { name: conditionLabel(condition), points: b, color: 'var(--viz-2)' }]} x={{ label: tr("paso", "step") }} y={{ label: tr("pérdida de validación", "validation loss") }} height={220} /><p style={{ color: 'var(--ink-2)' }}>{tr("Semillas individuales al final: ", "Individual final seeds: ")}{rows.filter(r => r.condition === condition).map(r => num(r.trace.at(-1)!.val, 3)).join(' · ')}{tr(". Una ejecución corta no demuestra diferencias estables.", ". A short run does not establish stable differences.")}</p></>}
    </div>
  </Widget>;
}
