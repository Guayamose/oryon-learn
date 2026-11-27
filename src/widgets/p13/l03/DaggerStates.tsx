import { useState } from 'react';
import { Widget, Plot, Polygon, PointMark, Slider, Readout, Legend } from '@/widgets/kit';
import data from './states.json';

/** Proyección bidimensional de observaciones reales recogidas en tres rondas. */
export default function DaggerStates() {
  const [round, setRound] = useState(1);
  const selected = data.rounds[round - 1];
  return <Widget hint="Cambia de ronda. Cada punto coloreado representa una consulta al experto en un estado de la mezcla."
    onReset={() => setRound(1)}
    controls={<Slider label="Ronda de agregación" min={1} max={3} step={1} value={round} onChange={setRound} />}
    readouts={<><Readout label="Probabilidad de ejecutar al experto" value={String(selected.beta)} /><Readout label="Etiquetas de la ronda" value={String(selected.states.length)} /></>}>
    <Legend items={[{ label: 'Demostraciones iniciales', color: 'var(--ink-3)', kind: 'dot' }, { label: 'Estados etiquetados', color: 'var(--viz-1)', kind: 'dot' }]} />
    <div style={{ maxWidth: 460, margin: '0 auto' }}><Plot x={[-100,620]} y={[-60,570]} height={320} ariaLabel="Posiciones del objeto en datos iniciales y DAgger">
      <Polygon points={[[0,0],[512,0],[512,512],[0,512]]} fill="var(--viz-surface)" fillOpacity={0} stroke="var(--line-strong)" />
      {data.initial.map((p, i) => <PointMark key={`i${i}`} at={[p[0], p[1]]} color="var(--ink-3)" r={2.5} />)}
      {selected.states.map((p, i) => <PointMark key={`s${i}`} at={[p[0], p[1]]} color="var(--viz-1)" r={3} />)}
    </Plot></div>
  </Widget>;
}
