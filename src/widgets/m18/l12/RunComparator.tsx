import { useRef, useState } from 'react';
import { Widget, Select, Button, LineChart, Readout, num } from '@/widgets/kit';
import { localJson } from './session';
import recorded from './recorded.json';

type Row = { condition: string; seed: number; trace: { step: number; train: number; val: number; grad: number }[] };
const conditions = ['sin warmup', 'beta2 0.999', 'sin recorte', 'decay total', 'sin escala', 'dropout'];
const recordedStatus = 'Ejecución grabada: 300 pasos y tres semillas, con el mismo lote fijo de validación.';

/** Superpone medias de tres semillas realmente ejecutadas en el laboratorio local. */
export default function RunComparator() {
  const [condition, setCondition] = useState(conditions[0]); const [rows, setRows] = useState<Row[] | null>(recorded.records);
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(recordedStatus);
  const request = useRef(0);
  async function run() {
    const id = ++request.current;
    setBusy(true); setRows(null); setStatus('Leyendo resultados...');
    try {
      const result = await localJson<Row[]>(`[r for r in ablation_records if r['condition'] in ('base', ${JSON.stringify(condition)})]`);
      if (result.length !== 6) throw new Error('Faltan las tres semillas de alguna condición');
      if (request.current === id) { setRows(result); setStatus('Media por paso de tres semillas; estos datos pertenecen a la última ejecución local.'); }
    } catch (e) { if (request.current === id) setStatus(`No se pudo leer: ${e instanceof Error ? e.message : String(e)}. Ejecuta las ablaciones.`); }
    finally { if (request.current === id) setBusy(false); }
  }
  function meanTrace(name: string): [number, number][] {
    const group = rows!.filter(r => r.condition === name);
    return group[0].trace.map((point, i) => [point.step, group.reduce((s,r) => s+r.trace[i].val, 0)/group.length]);
  }
  const a = rows ? meanTrace('base') : [], b = rows ? meanTrace(condition) : [];
  return <Widget layout="bottom" hint="Selecciona un cambio y compara su curva de validación con la receta base."
    onReset={() => { request.current++; setBusy(false); setCondition(conditions[0]); setRows(recorded.records); setStatus(recordedStatus); }}
    controls={<><Select label="Cambio" value={condition} onChange={v => { request.current++; setBusy(false); setCondition(v); setRows(recorded.records); setStatus(recordedStatus); }} options={conditions.map(value => ({ value, label: value }))} /><Button onClick={run} disabled={busy}>{busy ? 'Consultando...' : 'Leer ablaciones'}</Button></>}
    readouts={rows && <><Readout label="Validación final base" value={num(a.at(-1)![1], 3)} /><Readout label="Validación final cambio" value={num(b.at(-1)![1], 3)} /><Readout label="Semillas por condición" value="3" /></>}
  >
    <div style={{ padding: '.8rem', minWidth: 0 }}><p role="status" style={{ color: 'var(--ink-2)' }}>{status}</p>
      {rows && <><LineChart series={[{ name: 'base', points: a, color: 'var(--viz-1)' }, { name: condition, points: b, color: 'var(--viz-2)' }]} x={{ label: 'paso' }} y={{ label: 'pérdida de validación' }} height={220} /><p style={{ color: 'var(--ink-2)' }}>Semillas individuales al final: {rows.filter(r => r.condition === condition).map(r => num(r.trace.at(-1)!.val, 3)).join(' · ')}. Una ejecución corta no demuestra diferencias estables.</p></>}
    </div>
  </Widget>;
}
