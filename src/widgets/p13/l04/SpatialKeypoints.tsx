import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Softmax de un mapa artificial con dos picos; muestra el centro esperado. */
export default function SpatialKeypoints({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [temperature, setTemperature] = useState(0.7);
  const [ratio, setRatio] = useState(0.6);
  const logits = (x: number, y: number) => Math.log(
    Math.exp(-((x+0.55)**2+y*y)/0.10) + ratio*Math.exp(-((x-0.55)**2+y*y)/0.10) + 1e-12,
  );
  const expected = useMemo(() => {
    let z = 0, sx = 0, sy = 0;
    for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const x = -1 + i/20, y = -1 + j/20;
      const w = Math.exp(logits(x, y)/temperature);
      z += w; sx += x*w; sy += y*w;
    }
    return [sx/z, sy/z] as [number, number];
  }, [temperature, ratio]);
  return <Widget hint={en ? 'Change temperature and the second peak intensity. The point is the spatial mean, not necessarily a maximum.' : 'Cambia la temperatura y la intensidad del segundo pico. El punto es la media espacial, no necesariamente un máximo.'}
    onReset={() => { setTemperature(0.7); setRatio(0.6); }}
    controls={<><Slider label={en ? 'Temperature' : 'Temperatura'} min={0.2} max={2} step={0.1} value={temperature} onChange={setTemperature} />
      <Slider label={en ? 'Relative intensity of second peak' : 'Intensidad relativa del segundo pico'} min={0.1} max={1} step={0.1} value={ratio} onChange={setRatio} /></>}
    readouts={<><Readout label={en ? 'Expected x coordinate' : 'Coordenada esperada x'} value={num(expected[0], 3)} /><Readout label={en ? 'Expected y coordinate' : 'Coordenada esperada y'} value={num(expected[1], 3)} /></>}>
    <Legend items={[{ label: en ? 'Activation map' : 'Mapa de activación', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'Expected coordinate' : 'Coordenada esperada', color: 'var(--viz-5)', kind: 'dot' }]} />
    <div style={{ maxWidth: 330, margin: '0 auto' }}><Plot x={[-1,1]} y={[-1,1]} height={320} equal={false} ariaLabel={en ? 'Two peaks of the map and their expected coordinate' : 'Dos picos del mapa y su coordenada esperada'}>
      <Contours f={logits} levels={[-8,-6,-4,-2,-1,-0.5]} color="var(--viz-1)" />
      <PointMark at={expected} color="var(--viz-5)" r={6} />
    </Plot></div>
  </Widget>;
}
