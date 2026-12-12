import { useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Slider, Readout, Legend, pct } from '@/widgets/kit';
import data from './rollouts.json';

/** Origen de la T en demostraciones y en tres despliegues medidos. */
export default function RealDrift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(100);
  const episode = data.traces[index];
  const end = Math.min(step, episode.path.length - 1);
  const path = episode.path.slice(0, end + 1).map(p => [p[0], p[1]] as [number, number]);
  const current = path[path.length - 1];
  return <Widget hint={en ? 'Choose an initial state and step through the episode. The cloud is a projection of the data, not the 18-dimensional distance.' : 'Selecciona un estado inicial y recorre el episodio. La nube es una proyección de los datos, no la distancia en 18 dimensiones.'}
    onReset={() => { setIndex(0); setStep(100); }}
    controls={<><Slider label={en ? 'Recorded episode' : 'Episodio registrado'} min={0} max={2} step={1} value={index} onChange={setIndex} format={v => String(data.traces[v].seed)} />
      <Slider label={en ? 'Step' : 'Paso'} min={0} max={299} step={1} value={step} onChange={setStep} /></>}
    readouts={<><Readout label={en ? 'Initial seed' : 'Semilla inicial'} value={String(episode.seed)} /><Readout label={en ? 'Coverage after step' : 'Cobertura tras el paso'} value={pct(episode.coverage[end])} /><Readout label={en ? 'Episode success' : 'Éxito del episodio'} value={episode.success ? (en ? 'Yes' : 'Sí') : 'No'} /></>}>
    <Legend items={[{ label: en ? 'Sampled expert states' : 'Estados expertos muestreados', color: 'var(--ink-3)', kind: 'dot' }, { label: en ? 'T origin under BC (filled circle at current step)' : 'Origen de la T con BC (círculo lleno en el paso actual)', color: 'var(--viz-1)', kind: 'line' }]} />
    <div style={{display:'flex',alignItems:'center',gap:'0.3rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>
      <svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="var(--viz-surface)" stroke="var(--viz-3)" strokeWidth="2" /></svg>
      {en ? 'Target origin (hollow circle)' : 'Origen de la meta (círculo hueco)'}
    </div>
    <div style={{ maxWidth: 460, margin: '0 auto' }}><Plot x={[-100,620]} y={[-60,570]} height={320} ariaLabel={en ? 'Recorded T positions in millimeters' : 'Posiciones registradas de la T en milímetros'}>
      <Polygon points={[[0,0],[512,0],[512,512],[0,512]]} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--line-strong)" />
      {data.cloud.map((p, i) => <PointMark key={i} at={[p[0], p[1]]} color="var(--ink-3)" r={2.5} />)}
      <Curve points={path} color="var(--viz-1)" width={2.5} />
      <PointMark at={current} color="var(--viz-1)" r={5} />
      <PointMark at={[256,256]} color="var(--viz-3)" r={7} hollow />
    </Plot></div>
  </Widget>;
}
