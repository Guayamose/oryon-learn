import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, BarChart } from '@/widgets/kit';
import data from './gradient-data.json';

/** Histograma precalculado de dos tensores de gradiente de una ejecución identificada. */
export default function GradientHistogram({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [layer, setLayer] = useState(0);
  const [exponent, setExponent] = useState(0);
  const selected = data.layers[layer];
  const entry = selected.entries[exponent + 20];
  return <Widget hint={en ? "Change the layer and scale exponent. The bars show the log₂ magnitude before conversion to FP16 or BF16." : "Cambia la capa y el exponente de escala. Las barras muestran log₂ de la magnitud antes de convertir a FP16 o BF16."} onReset={() => { setLayer(0); setExponent(0); }}
    controls={<><Slider label={en ? "Block" : "Bloque"} value={layer} min={0} max={1} step={1} onChange={setLayer} /><Slider label={en ? "Scale exponent for base 2" : "Exponente de escala: 2 elevado a"} value={exponent} min={-20} max={30} step={1} onChange={setExponent} /></>}
    readouts={<><Readout label="Tensor" value={selected.name} /><Readout label={en ? "Rounded to zero in FP16" : "FP16 convertidos a cero"} value={String(entry.underflow)} /><Readout label={en ? "FP16 infinities" : "FP16 infinitos"} value={String(entry.overflow)} /><Readout label={en ? "BF16 zeros / infinities" : "BF16 convertidos a cero / infinitos"} value={`${entry.bf_zero} / ${entry.bf_overflow}`} /></>}>
    <BarChart data={entry.bins.map((value, i) => ({label: String(i + 1), value}))} y={{label:en ? "Number of components" : "Número de componentes"}} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{en ? "Bins for log₂ |scaled gradient| are 1 below -24, 2 from -24 to -16, 3 from -16 to -12, 4 from -12 to -8, 5 from -8 to -4, 6 from -4 to 0, 7 from 0 to 8, 8 from 8 to 16, and 9 from 16 upward. Interior edges belong to the next bin." : "Intervalos de log₂ |gradiente escalado|: 1: menor que -24; 2: -24 a -16; 3: -16 a -12; 4: -12 a -8; 5: -8 a -4; 6: -4 a 0; 7: 0 a 8; 8: 8 a 16; 9: desde 16. Los extremos interiores pertenecen al intervalo siguiente."}</p>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{en ? "The smallest positive normal FP16 value is 2⁻¹⁴, its smallest positive subnormal is 2⁻²⁴, and its maximum is 65504, just below 2¹⁶. The smallest positive normal BF16 value is 2⁻¹²⁶ and its maximum finite value is just below 2¹²⁸. The counters reflect the actual conversion." : "Referencias: FP16 normal comienza en 2⁻¹⁴, su subnormal mínimo es 2⁻²⁴ y su máximo es 65504, justo por debajo de 2¹⁶. BF16 normal comienza en 2⁻¹²⁶ y su máximo finito está justo por debajo de 2¹²⁸. Los contadores usan la conversión, no las fronteras aproximadas de las barras."}</p>
  </Widget>;
}
