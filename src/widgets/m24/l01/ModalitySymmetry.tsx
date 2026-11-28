import { useState } from 'react';
import { Widget, Segmented, Readout, BarChart } from '@/widgets/kit';

type Mode = 'imagen' | 'puntos' | 'audio';
/** Muestra invariancia y equivariancia con vectores discretos y modelos explícitos. */
export default function ModalitySymmetry({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [mode, setMode] = useState<Mode>('imagen');
  const [transformed, setTransformed] = useState(false);
  const base = [0, 1, 3, 2, 0, 0];
  const shifts: Record<Mode, number[]> = { imagen: [0, 0, 1, 3, 2, 0], puntos: [3, 0, 2, 0, 1, 0], audio: [0, 0, 1, 3, 2, 0] };
  const x = transformed ? shifts[mode] : base;
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  const third = x[2];
  return <Widget layout="bottom" hint={english ? 'Apply the transformation. The global mean ignores order; a particular position does not. Image and audio shifts use zeros.' : 'Aplica la transformación. La media global ignora orden; una posición concreta no. La imagen y el audio usan desplazamiento con ceros.'} onReset={() => { setMode('imagen'); setTransformed(false); }}
    controls={<><Segmented label={english ? 'Structure' : 'Estructura'} value={mode} onChange={setMode} options={[{ value: 'imagen', label: english ? '1D image' : 'Imagen 1D' }, { value: 'puntos', label: english ? 'Set' : 'Conjunto' }, { value: 'audio', label: 'Audio' }]} /><Segmented label={english ? 'Input' : 'Entrada'} value={transformed ? 'transformada' : 'original'} onChange={(v) => setTransformed(v === 'transformada')} options={[{ value: 'original', label: 'Original' }, { value: 'transformada', label: english ? 'Transformed' : 'Transformada' }]} /></>}
    readouts={<><Readout label={english ? 'Global mean' : 'Media global'} value={mean.toFixed(2)} /><Readout label={english ? 'Value at position 3' : 'Valor en posición 3'} value={third.toFixed(2)} /></>}>
    <BarChart data={x.map((value, i) => ({ label: String(i + 1), value }))} y={{ label: mode === 'puntos' ? (english ? 'point attribute' : 'atributo del punto') : (english ? 'intensity' : 'intensidad') }} />
  </Widget>;
}
