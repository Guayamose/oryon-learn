import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';

/** Compara distancias en el grafo recurrente para una alineación monótona de juguete. */
export default function ReversedLags({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [length, setLength] = useState(6);
  const [reversed, setReversed] = useState(false);
  const distances = Array.from({ length }, (_, k) => reversed ? 2 * k + 1 : length);
  return <Widget locale={locale}
    hint={tr("Cambia la longitud y el orden. Cada pareja está alineada por posición; las distancias cuentan transiciones recurrentes.", "Change the length and order. Each pair is position-aligned; distances count recurrent transitions.")}
    onReset={() => { setLength(6); setReversed(false); }}
    controls={<>
      <Slider label={tr("Longitud de ambas frases", "Length of both sentences")} value={length} min={2} max={10} step={1} onChange={setLength} />
      <Segmented label={tr("Orden de entrada", "Input order")} value={reversed ? 'rev' : 'normal'} onChange={v => setReversed(v === 'rev')} options={[{ value: 'normal', label: 'Normal' }, { value: 'rev', label: tr("Invertido", "Reversed") }]} />
    </>}
    readouts={<><Readout label={tr("Distancia mínima", "Minimum distance")} value={String(Math.min(...distances))} /><Readout label={tr("Distancia media", "Mean distance")} value={num(distances.reduce((a, b) => a + b, 0) / length, 1)} /></>}
  >
    <div style={{ padding: '1rem', display: 'grid', gap: '0.6rem' }} aria-label={tr("Distancia temporal entre cada palabra y su traducción", "Time distance between each word and its translation")}>
      {distances.map((d, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '4rem minmax(0, 1fr) 3rem', alignItems: 'center', gap: '0.5rem' }}>
        <span style={{ color: 'var(--ink-2)' }}>{tr("par ", "pair ")}{i + 1}</span>
        <div style={{ background: 'var(--surface-3)', borderRadius: '4px', height: '14px' }}><div style={{ background: 'var(--viz-1)', borderRadius: '4px', height: '100%', width: `${100 * d / (2 * length - 1)}%` }} /></div>
        <span style={{ color: 'var(--ink)' }}>{d}</span>
      </div>)}
    </div>
  </Widget>;
}
