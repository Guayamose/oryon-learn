import { useState } from 'react';
import { Readout, Segmented, Slider, Widget, num } from '@/widgets/kit';

type Mode = 'padding' | 'sort' | 'bucket' | 'packed';
const BASE = [5, 2, 4, 1, 5, 3, 4, 1];
type Row = { id: number; length: number };

function stateAfter(length: number, steps: number): number {
  let h = 0;
  for (let t = 0; t < steps; t++) h = Math.tanh(.7 * h + (t < length ? .4 : 0) + .2);
  return h;
}

export default function PackingVisualizer({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [mode, setMode] = useState<Mode>('padding'), [first, setFirst] = useState(5), [batchIndex, setBatchIndex] = useState<'0' | '1'>('0');
  const data: Row[] = BASE.map((length, id) => ({ id, length: id === 0 ? first : length }));
  const ordered = mode === 'bucket' ? [...data].sort((a, b) => b.length - a.length || a.id - b.id) : data;
  const batches = [ordered.slice(0, 4), ordered.slice(4, 8)].map(rows => mode === 'sort' || mode === 'packed' ? [...rows].sort((a, b) => b.length - a.length || a.id - b.id) : rows);
  const selected = batches[Number(batchIndex)], maxLength = Math.max(...selected.map(row => row.length));
  const sizes = Array.from({ length: maxLength }, (_, t) => selected.filter(row => row.length > t).length);
  const active = data.reduce((sum, row) => sum + row.length, 0);
  const padded = batches.reduce((sum, rows) => sum + rows.length * Math.max(...rows.map(row => row.length)), 0);
  const reset = () => { setMode('padding'); setFirst(5); setBatchIndex('0'); };
  return <Widget layout="bottom" ariaLabel={en?"Sequence padding and packing":"Relleno y empaquetado de secuencias"} onReset={reset}
    hint={en?"Change length and organization: sorting alone does not reduce padding in the same batch.":"Cambia la longitud y la organización: ordenar por sí solo no reduce el relleno del mismo lote."}
    controls={<>
      <Segmented<Mode> label={en?"Organization":"Organización"} value={mode} onChange={setMode} options={[{ value: 'padding', label: (en?"Padding":"Relleno") }, { value: 'sort', label: (en?"Sort":"Ordenar") }, { value: 'bucket', label: (en?"Bucket":"Agrupar") }, { value: 'packed', label: (en?"Pack":"Empaquetar") }]} />
      <Slider label={en?"Length of sequence 1":"Longitud de la secuencia 1"} min={1} max={6} step={1} value={first} onChange={setFirst} />
      <Segmented<'0' | '1'> label={en?"Displayed batch":"Lote mostrado"} value={batchIndex} onChange={setBatchIndex} options={[{ value: '0', label: '1' }, { value: '1', label: '2' }]} />
    </>}
    readouts={<>
      <Readout label={en?"Total valid tokens":"Tokens válidos totales"} value={num(active, 0)} />
      <Readout label={en?"Padding cells":"Celdas de relleno"} value={num(padded - active, 0)} />
      <Readout label={en?"Steps computed if packed":"Pasos calculados si se empaqueta"} value={num(active, 0)} />
      <Readout label={en?"Displayed batch size":"Tamaño del lote mostrado"} value={num(selected.length, 0)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Eight illustrative sequences, two batches of four. Bucketing sorts globally by length; sorting reorders only within each batch. Packing processes only valid positions and retains indices to recover the original order.</> : <>Ocho secuencias didácticas, dos lotes de cuatro. Agrupar ordena globalmente por longitud; ordenar reordena solo dentro de cada lote. Empaquetar recorre únicamente posiciones válidas y conserva índices para recuperar el orden original.</>}</p>
    <div style={{ display: 'grid', gap: 6 }}>{selected.map(row => <div key={row.id} style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
      <strong style={{ width: 42, fontSize: 'var(--text-sm)' }}>s{row.id + 1}</strong>
      {Array.from({ length: maxLength }, (_, t) => <span key={t} aria-label={t < row.length ? en ? `Valid step ${t + 1}` : `Paso ${t + 1} válido` : en ? `Padding step ${t + 1}` : `Paso ${t + 1} de relleno`} style={{ width: 27, height: 26, display: 'grid', placeItems: 'center', borderRadius: 4, border: '1px solid var(--line)', background: t < row.length ? 'var(--viz-1)' : 'var(--surface-2)', color: t < row.length ? 'var(--surface)' : 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{t < row.length ? t + 1 : '·'}</span>)}
      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? "valid: " : "válido: "}{num(stateAfter(row.length, row.length), 3)}{en ? " · after padding: " : " · tras padding: "} {num(stateAfter(row.length, maxLength), 3)}</span>
    </div>)}</div>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{en ? <>Displayed batch batch_sizes: [{sizes.join(", ")}]. The sum is {sizes.reduce((a, b) => a + b, 0)} valid steps; padding cells still exist in padded input even when a packed representation does not process them.</> : <>batch_sizes del lote mostrado: [{sizes.join(', ')}]. La suma es {sizes.reduce((a, b) => a + b, 0)} pasos válidos; las celdas de relleno siguen existiendo en una entrada acolchada aunque una representación empaquetada no las procese.</>}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{en ? <>States come from the explicit recurrence hₜ=tanh(0.7hₜ₋₁+0.4xₜ+0.2), with x=1 for content and 0 for padding. A zero input does not freeze state. To compare final outputs, both the valid state and the state after processing all padding are shown, even in packed mode.</> : <>Los estados son de la recurrencia explícita hₜ=tanh(0,7hₜ₋₁+0,4xₜ+0,2), con x=1 en contenido y 0 en relleno. Un cero de entrada no congela el estado. Para la comparación de salida final se muestra el estado válido y el que resultaría de procesar todo el padding, incluso en modo empaquetado.</>}</p>
  </Widget>;
}
