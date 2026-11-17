import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';

/** Compara distancias en el grafo recurrente para una alineación monótona de juguete. */
export default function ReversedLags() {
  const [length, setLength] = useState(6);
  const [reversed, setReversed] = useState(false);
  const distances = Array.from({ length }, (_, k) => reversed ? 2 * k + 1 : length);
  return <Widget
    hint="Cambia la longitud y el orden. Cada pareja está alineada por posición; las distancias cuentan transiciones recurrentes."
    onReset={() => { setLength(6); setReversed(false); }}
    controls={<>
      <Slider label="Longitud de ambas frases" value={length} min={2} max={10} step={1} onChange={setLength} />
      <Segmented label="Orden de entrada" value={reversed ? 'rev' : 'normal'} onChange={v => setReversed(v === 'rev')} options={[{ value: 'normal', label: 'Normal' }, { value: 'rev', label: 'Invertido' }]} />
    </>}
    readouts={<><Readout label="Distancia mínima" value={String(Math.min(...distances))} /><Readout label="Distancia media" value={num(distances.reduce((a, b) => a + b, 0) / length, 1)} /></>}
  >
    <div style={{ padding: '1rem', display: 'grid', gap: '0.6rem' }} aria-label="Distancia temporal entre cada palabra y su traducción">
      {distances.map((d, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '4rem minmax(0, 1fr) 3rem', alignItems: 'center', gap: '0.5rem' }}>
        <span style={{ color: 'var(--ink-2)' }}>par {i + 1}</span>
        <div style={{ background: 'var(--surface-3)', borderRadius: '4px', height: '14px' }}><div style={{ background: 'var(--viz-1)', borderRadius: '4px', height: '100%', width: `${100 * d / (2 * length - 1)}%` }} /></div>
        <span style={{ color: 'var(--ink)' }}>{d}</span>
      </div>)}
    </div>
  </Widget>;
}
