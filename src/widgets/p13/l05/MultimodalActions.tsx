import { useState } from 'react';
import { Widget, Plot, Polygon, Curve, PointMark, Slider, Button, Readout, Legend, num, rng } from '@/widgets/kit';

/** Dos rutas factibles y la media cuadrática de sus primeras acciones. */
export default function MultimodalActions({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [left, setLeft] = useState(0.6);
  const [seed, setSeed] = useState(19);
  const mean = 1 - 2*left;
  const collision = Math.abs(mean) <= 0.5;
  const chosen = rng(seed).uniform() < left ? -1 : 1;
  return <Widget hint={en ? 'Change the proportion of demonstrations that pass on the left and observe the mean.' : 'Cambia la proporción de demostraciones que pasan por la izquierda y observa la media.'}
    onReset={() => { setLeft(0.6); setSeed(19); }}
    controls={<><Slider label={en ? 'Proportion passing left' : 'Proporción por la izquierda'} min={0} max={1} step={0.05} value={left} onChange={setLeft} /><Button onClick={() => setSeed(s => s+1)}>{en ? 'Choose another mode' : 'Elegir otro modo'}</Button></>}
    readouts={<><Readout label={en ? 'MSE action' : 'Acción MSE'} value={num(mean, 2)} /><Readout label={en ? 'Mean crosses obstacle' : 'La media cruza el obstáculo'} value={collision ? (en ? 'Yes' : 'Sí') : 'No'} /><Readout label={en ? 'Chosen mode' : 'Modo elegido'} value={chosen < 0 ? (en ? 'Left' : 'Izquierda') : (en ? 'Right' : 'Derecha')} /></>}>
    <Legend items={[{ label: en ? 'Demonstrations' : 'Demostraciones', color: 'var(--viz-1)', kind: 'dash' }, { label: en ? 'MSE mean' : 'Media MSE', color: 'var(--viz-5)', kind: 'line' }, { label: en ? 'Sampled mode' : 'Modo muestreado', color: 'var(--viz-2)', kind: 'line' }, { label: en ? 'Obstacle' : 'Obstáculo', color: 'var(--ink-2)', kind: 'area' }]} />
    <div style={{ maxWidth: 400, margin: '0 auto' }}><Plot x={[-1.5,1.5]} y={[-0.2,2.3]} height={300} ariaLabel={en ? 'Two paths around an obstacle and their average' : 'Dos rutas alrededor de un obstáculo y su promedio'}>
      <Polygon points={[[-0.4,0.8],[0.4,0.8],[0.4,1.2],[-0.4,1.2]]} fill="var(--ink-2)" fillOpacity={0.22} stroke="var(--ink-2)" />
      {left > 0 && <Curve points={[[0,0],[-1,1],[0,2]]} color="var(--viz-1)" dashed />}
      {left < 1 && <Curve points={[[0,0],[1,1],[0,2]]} color="var(--viz-1)" dashed />}
      <Curve points={[[0,0],[mean,1],[0,2]]} color="var(--viz-5)" width={3} />
      <Curve points={[[0,0],[chosen,1],[0,2]]} color="var(--viz-2)" width={2} />
      <PointMark at={[0,0]} color="var(--ink-2)" label={en ? 'start' : 'inicio'} />
      <PointMark at={[0,2]} color="var(--ink-2)" label={en ? 'goal' : 'meta'} />
    </Plot></div>
  </Widget>;
}
