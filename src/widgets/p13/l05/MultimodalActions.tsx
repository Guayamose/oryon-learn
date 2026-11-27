import { useState } from 'react';
import { Widget, Plot, Polygon, Curve, PointMark, Slider, Button, Readout, Legend, num, rng } from '@/widgets/kit';

/** Dos rutas factibles y la media cuadrática de sus primeras acciones. */
export default function MultimodalActions() {
  const [left, setLeft] = useState(0.6);
  const [seed, setSeed] = useState(19);
  const mean = 1 - 2*left;
  const collision = Math.abs(mean) <= 0.5;
  const chosen = rng(seed).uniform() < left ? -1 : 1;
  return <Widget hint="Cambia la proporción de demostraciones que pasan por la izquierda y observa la media."
    onReset={() => { setLeft(0.6); setSeed(19); }}
    controls={<><Slider label="Proporción por la izquierda" min={0} max={1} step={0.05} value={left} onChange={setLeft} /><Button onClick={() => setSeed(s => s+1)}>Elegir otro modo</Button></>}
    readouts={<><Readout label="Acción MSE" value={num(mean, 2)} /><Readout label="La media cruza el obstáculo" value={collision ? 'Sí' : 'No'} /><Readout label="Modo elegido" value={chosen < 0 ? 'Izquierda' : 'Derecha'} /></>}>
    <Legend items={[{ label: 'Demostraciones', color: 'var(--viz-1)', kind: 'dash' }, { label: 'Media MSE', color: 'var(--viz-5)', kind: 'line' }, { label: 'Modo muestreado', color: 'var(--viz-2)', kind: 'line' }, { label: 'Obstáculo', color: 'var(--ink-2)', kind: 'area' }]} />
    <div style={{ maxWidth: 400, margin: '0 auto' }}><Plot x={[-1.5,1.5]} y={[-0.2,2.3]} height={300} ariaLabel="Dos rutas alrededor de un obstáculo y su promedio">
      <Polygon points={[[-0.4,0.8],[0.4,0.8],[0.4,1.2],[-0.4,1.2]]} fill="var(--ink-2)" fillOpacity={0.22} stroke="var(--ink-2)" />
      {left > 0 && <Curve points={[[0,0],[-1,1],[0,2]]} color="var(--viz-1)" dashed />}
      {left < 1 && <Curve points={[[0,0],[1,1],[0,2]]} color="var(--viz-1)" dashed />}
      <Curve points={[[0,0],[mean,1],[0,2]]} color="var(--viz-5)" width={3} />
      <Curve points={[[0,0],[chosen,1],[0,2]]} color="var(--viz-2)" width={2} />
      <PointMark at={[0,0]} color="var(--ink-2)" label="inicio" />
      <PointMark at={[0,2]} color="var(--ink-2)" label="meta" />
    </Plot></div>
  </Widget>;
}
