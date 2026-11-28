import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Segmented, Readout, num } from '@/widgets/kit';
import data from './ioi.json';

/** Mapa de intervenciones medidas, con direcciones y posiciones diferenciadas. */
export default function PatchingMap({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [view, setView] = useState<'heads' | 'positions'>('heads');
  const [direction, setDirection] = useState<'forward' | 'reverse'>('forward');
  const [selected, setSelected] = useState<[number, number]>([8, 10]);
  const matrix = view === 'heads' ? (direction === 'forward' ? data.heads : data.reverse)
    : (direction === 'forward' ? data.positions : data.positions_reverse);
  const [row, col] = selected;
  const value = matrix[row][Math.min(col, matrix[row].length - 1)];
  const scale = Math.max(...matrix.flat().map(Math.abs));
  const cellColor = (v: number) => `color-mix(in srgb, ${v < 0 ? 'var(--div-neg)' : 'var(--div-pos)'} ${Math.round(8 + 72 * Math.abs(v) / scale)}%, var(--viz-surface))`;
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Choose a cell; change direction and granularity.':'Elige una celda; cambia la dirección y la granularidad.'} onReset={() => { setView('heads'); setDirection('forward'); setSelected([8, 10]); }}
    controls={<>
      <Segmented label={en?'Direction':'Dirección'} value={direction} onChange={setDirection} options={[
        { value: 'forward', label: en?'Clean to corrupt':'Limpia a corrupta' }, { value: 'reverse', label: en?'Corrupt to clean':'Corrupta a limpia' },
      ]} />
      <Segmented label={en?'Granularity':'Granularidad'} value={view} onChange={(v) => { setView(v); setSelected([0, 0]); }} options={[
        { value: 'heads', label: en?'By head':'Por cabeza' }, { value: 'positions', label: en?'By position':'Por posición' },
      ]} />
    </>}
    readouts={<><Readout label={view === 'positions' ? (en?'Layer, position':'Capa, posición') : (en?'Layer, head':'Capa, cabeza')} value={`${row}.${Math.min(col, matrix[row].length - 1)}`} /><Readout label={direction === 'reverse' ? (en?'Fraction lost':'Fracción perdida') : (en?'Fraction recovered':'Fracción recuperada')} value={num(value, 3)} emphasis /></>}>
    <div style={{ overflowX: 'auto', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `2rem repeat(${matrix[0].length}, minmax(1.35rem, 1fr))`, gap: 2, minWidth: 0, alignItems: 'center' }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{en?'Layer':'Capa'}</span>
        {matrix[0].map((_, i) => <span key={`h${i}`} style={{ textAlign: 'center', fontSize: '0.7rem', color: 'var(--ink-2)' }}>{i}</span>)}
        {matrix.flatMap((values, l) => [<span key={`l${l}`} style={{ fontSize: '0.75rem', color: 'var(--ink-2)' }}>{l}</span>, ...values.map((v, h) => <button key={`${l}-${h}`} type="button" aria-label={`${en?'Layer':'Capa'} ${l}, ${view === 'positions' ? (en?'position':'posición') : (en?'head':'cabeza')} ${h}, ${num(v, 3)}`} aria-pressed={row === l && col === h} onClick={() => setSelected([l, h])} style={{ height: '1.65rem', minWidth: 0, padding: 0, background: cellColor(v), border: row === l && col === h ? '2px solid var(--ink)' : '1px solid var(--line)', borderRadius: '2px', cursor: 'pointer' }} />)])}
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{en?'Blue: negative value. Red: positive. Intensity is relative to the absolute maximum of the selected map. Zero-based indices; four IOI pairs, published GPT-2. Scroll the position map horizontally if needed.':'Azul: valor negativo. Rojo: positivo. Intensidad relativa al máximo absoluto del mapa elegido. Índices desde cero; cuatro pares IOI, GPT-2 publicado. En el mapa de posiciones desplaza horizontalmente si hace falta.'}</p>
  </Widget>;
}
