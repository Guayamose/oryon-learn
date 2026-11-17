import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';
import data from './gradient-data.json';

/** Histograma precalculado de dos tensores de gradiente de una ejecución identificada. */
export default function GradientHistogram() {
  const [layer, setLayer] = useState(0);
  const [exponent, setExponent] = useState(0);
  const selected = data.layers[layer];
  const entry = selected.entries[exponent + 20];
  return <Widget hint="Cambia la capa y el exponente de escala. Las barras muestran log₂ de la magnitud antes de convertir a FP16 o BF16." onReset={() => { setLayer(0); setExponent(0); }}
    controls={<><Slider label="Bloque" value={layer} min={0} max={1} step={1} onChange={setLayer} /><Slider label="Exponente de escala: 2 elevado a" value={exponent} min={-20} max={30} step={1} onChange={setExponent} /></>}
    readouts={<><Readout label="Tensor" value={selected.name} /><Readout label="FP16 convertidos a cero" value={String(entry.underflow)} /><Readout label="FP16 infinitos" value={String(entry.overflow)} /><Readout label="BF16 convertidos a cero / infinitos" value={`${entry.bf_zero} / ${entry.bf_overflow}`} /></>}>
    <BarChart data={entry.bins.map((value, i) => ({label: String(i + 1), value}))} y={{label:'Número de componentes'}} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Intervalos de log₂ |gradiente escalado|: 1: menor que -24; 2: -24 a -16; 3: -16 a -12; 4: -12 a -8; 5: -8 a -4; 6: -4 a 0; 7: 0 a 8; 8: 8 a 16; 9: desde 16. Los extremos interiores pertenecen al intervalo siguiente.</p>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Referencias: FP16 normal comienza en 2⁻¹⁴, su subnormal mínimo es 2⁻²⁴ y su máximo es 65504, justo por debajo de 2¹⁶. BF16 normal comienza en 2⁻¹²⁶ y su máximo finito está justo por debajo de 2¹²⁸. Los contadores usan la conversión, no las fronteras aproximadas de las barras.</p>
  </Widget>;
}
