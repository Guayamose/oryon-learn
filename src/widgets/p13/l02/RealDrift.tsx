import { useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Slider, Readout, Legend, pct } from '@/widgets/kit';
import data from './rollouts.json';

/** Origen de la T en demostraciones y en tres despliegues medidos. */
export default function RealDrift() {
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(100);
  const episode = data.traces[index];
  const end = Math.min(step, episode.path.length - 1);
  const path = episode.path.slice(0, end + 1).map(p => [p[0], p[1]] as [number, number]);
  const current = path[path.length - 1];
  return <Widget hint="Selecciona un estado inicial y recorre el episodio. La nube es una proyección de los datos, no la distancia en 18 dimensiones."
    onReset={() => { setIndex(0); setStep(100); }}
    controls={<><Slider label="Episodio registrado" min={0} max={2} step={1} value={index} onChange={setIndex} format={v => String(data.traces[v].seed)} />
      <Slider label="Paso" min={0} max={299} step={1} value={step} onChange={setStep} /></>}
    readouts={<><Readout label="Semilla inicial" value={String(episode.seed)} /><Readout label="Cobertura tras el paso" value={pct(episode.coverage[end])} /><Readout label="Éxito del episodio" value={episode.success ? 'Sí' : 'No'} /></>}>
    <Legend items={[{ label: 'Estados expertos muestreados', color: 'var(--ink-3)', kind: 'dot' }, { label: 'Origen de la T con BC', color: 'var(--viz-1)', kind: 'line' }, { label: 'Origen de la meta', color: 'var(--viz-3)', kind: 'dot' }]} />
    <div style={{ maxWidth: 460, margin: '0 auto' }}><Plot x={[-100,620]} y={[-60,570]} height={320} ariaLabel="Posiciones registradas de la T en milímetros">
      <Polygon points={[[0,0],[512,0],[512,512],[0,512]]} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--line-strong)" />
      {data.cloud.map((p, i) => <PointMark key={i} at={[p[0], p[1]]} color="var(--ink-3)" r={2.5} />)}
      <Curve points={path} color="var(--viz-1)" width={2.5} />
      <PointMark at={current} color="var(--viz-1)" r={5} />
      <PointMark at={[256,256]} color="var(--viz-3)" r={5} />
    </Plot></div>
  </Widget>;
}
