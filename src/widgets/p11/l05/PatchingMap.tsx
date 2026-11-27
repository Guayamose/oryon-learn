import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';
import data from './ioi.json';

/** Mapa de intervenciones medidas, con direcciones y posiciones diferenciadas. */
export default function PatchingMap() {
  const [view, setView] = useState<'heads' | 'positions'>('heads');
  const [direction, setDirection] = useState<'forward' | 'reverse'>('forward');
  const [selected, setSelected] = useState<[number, number]>([8, 10]);
  const matrix = view === 'heads' ? (direction === 'forward' ? data.heads : data.reverse)
    : (direction === 'forward' ? data.positions : data.positions_reverse);
  const [row, col] = selected;
  const value = matrix[row][Math.min(col, matrix[row].length - 1)];
  const scale = Math.max(...matrix.flat().map(Math.abs));
  const cellColor = (v: number) => `color-mix(in srgb, ${v < 0 ? 'var(--div-neg)' : 'var(--div-pos)'} ${Math.round(8 + 72 * Math.abs(v) / scale)}%, var(--viz-surface))`;
  return <Widget layout="bottom" hint="Elige una celda; cambia la dirección y la granularidad." onReset={() => { setView('heads'); setDirection('forward'); setSelected([8, 10]); }}
    controls={<>
      <Segmented label="Dirección" value={direction} onChange={setDirection} options={[
        { value: 'forward', label: 'Limpia a corrupta' }, { value: 'reverse', label: 'Corrupta a limpia' },
      ]} />
      <Segmented label="Granularidad" value={view} onChange={(v) => { setView(v); setSelected([0, 0]); }} options={[
        { value: 'heads', label: 'Por cabeza' }, { value: 'positions', label: 'Por posición' },
      ]} />
    </>}
    readouts={<><Readout label={view === 'positions' ? 'Capa, posición' : 'Capa, cabeza'} value={`${row}.${Math.min(col, matrix[row].length - 1)}`} /><Readout label={direction === 'reverse' ? 'Fracción perdida' : 'Fracción recuperada'} value={num(value, 3)} emphasis /></>}>
    <div style={{ overflowX: 'auto', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `2rem repeat(${matrix[0].length}, minmax(1.35rem, 1fr))`, gap: 2, minWidth: 0, alignItems: 'center' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>Capa</span>
        {matrix[0].map((_, i) => <span key={`h${i}`} style={{ textAlign: 'center', fontSize: '0.7rem', color: 'var(--ink-2)' }}>{i}</span>)}
        {matrix.flatMap((values, l) => [<span key={`l${l}`} style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{l}</span>, ...values.map((v, h) => <button key={`${l}-${h}`} type="button" aria-label={`Capa ${l}, ${view === 'positions' ? 'posición' : 'cabeza'} ${h}, ${num(v, 3)}`} aria-pressed={row === l && col === h} onClick={() => setSelected([l, h])} style={{ height: '1.65rem', minWidth: 0, padding: 0, background: cellColor(v), border: row === l && col === h ? '2px solid var(--ink)' : '1px solid var(--line)', borderRadius: '2px', cursor: 'pointer' }} />)])}
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>Azul: valor negativo. Rojo: positivo. Intensidad relativa al máximo absoluto del mapa elegido. Índices desde cero; cuatro pares IOI, GPT-2 publicado. En el mapa de posiciones desplaza horizontalmente si hace falta.</p>
  </Widget>;
}
