import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Curve, PointMark, Legend, num, type Vec2 } from '@/widgets/kit';
import episodes from './reward-data.json';

/** Reproduce episodios MuJoCo para comparar intención y recompensa defectuosa. */
export default function RecompensaEnganosa() {
  const [mode, setMode] = useState<'esperar' | 'empujar'>('esperar');
  const [step, setStep] = useState(0);
  const ep = episodes.find(x => x.strategy === mode)!;
  const frame = ep.trace[step];
  const tip = frame.tip as Vec2, puck = frame.puck as Vec2, goal = frame.goal as Vec2;
  const total = ep.trace.slice(0, step + 1).reduce((sum, row) => sum + row.reward_bad, 0);
  const path = ep.trace.slice(0, step + 1).map(row => row.puck as Vec2);
  const distance = Math.hypot(puck[0] - goal[0], puck[1] - goal[1]);
  return <Widget
    hint="Cambia de controlador y recorre el episodio. El punto premia proximidad aunque el disco no alcance la meta."
    onReset={() => { setMode('esperar'); setStep(0); }}
    controls={<>
      <Segmented label="Controlador programado" value={mode} onChange={v => { setMode(v); setStep(0); }} options={[
        { value: 'esperar', label: 'Esperar' }, { value: 'empujar', label: 'Empujar' },
      ]} />
      <Slider label="Índice de paso (desde 0)" min={0} max={ep.trace.length - 1} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label="Recompensa acumulada" value={num(total, 0)} />
      <Readout label="Distancia del disco a la meta" value={`${num(distance, 4)} m`} />
      <Readout label="Éxito" value={frame.success ? 'Sí' : 'No'} />
    </>}
  >
    <Legend items={[
      { label: 'Punta', color: 'var(--viz-1)', kind: 'dot' },
      { label: 'Disco y trayectoria', color: 'var(--viz-2)', kind: 'line' },
      { label: 'Meta', color: 'var(--viz-3)', kind: 'dot' },
    ]} />
    <Plot x={[0.35, 0.72]} y={[-0.12, 0.12]} equal height={290} axes={false} ticks={false} ariaLabel="Posiciones de punta, disco y meta en el plano de la mesa">
      {path.length > 1 && <Curve points={path} color="var(--viz-2)" width={2} />}
      <PointMark at={tip} color="var(--viz-1)" r={6} />
      <PointMark at={puck} color="var(--viz-2)" r={6} />
      <PointMark at={goal} color="var(--viz-3)" r={6} />
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0.35rem' }}>Vista superior en metros; la distancia numérica figura en las lecturas.</div>
  </Widget>;
}
