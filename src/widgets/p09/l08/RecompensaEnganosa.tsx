import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Plot, Curve, PointMark, Legend, num, type Vec2 } from '@/widgets/kit';
import episodes from './reward-data.json';

/** Reproduce episodios MuJoCo para comparar intención y recompensa defectuosa. */
export default function RecompensaEnganosa({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'esperar' | 'empujar'>('esperar');
  const [step, setStep] = useState(0);
  const ep = episodes.find(x => x.strategy === mode)!;
  const frame = ep.trace[step];
  const tip = frame.tip as Vec2, puck = frame.puck as Vec2, goal = frame.goal as Vec2;
  const total = ep.trace.slice(0, step + 1).reduce((sum, row) => sum + row.reward_bad, 0);
  const path = ep.trace.slice(0, step + 1).map(row => row.puck as Vec2);
  const distance = Math.hypot(puck[0] - goal[0], puck[1] - goal[1]);
  return <Widget
    hint={en ? "Switch controllers and step through the episode. The point rewards proximity even if the puck never reaches the goal." : "Cambia de controlador y recorre el episodio. El punto premia proximidad aunque el disco no alcance la meta."}
    onReset={() => { setMode('esperar'); setStep(0); }}
    controls={<>
      <Segmented label={en ? "Scripted controller" : "Controlador programado"} value={mode} onChange={v => { setMode(v); setStep(0); }} options={[
        { value: 'esperar', label: (en ? "Wait" : "Esperar") }, { value: 'empujar', label: (en ? "Push" : "Empujar") },
      ]} />
      <Slider label={en ? "Step index (from 0)" : "Índice de paso (desde 0)"} min={0} max={ep.trace.length - 1} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label={en ? "Cumulative reward" : "Recompensa acumulada"} value={num(total, 0)} />
      <Readout label={en ? "Puck-to-goal distance" : "Distancia del disco a la meta"} value={`${num(distance, 4)} m`} />
      <Readout label={en ? "Success" : "Éxito"} value={frame.success ? (en ? "Yes" : "Sí") : 'No'} />
    </>}
  >
    <Legend items={[
      { label: (en ? "Tip" : "Punta"), color: 'var(--viz-1)', kind: 'dot' },
      { label: (en ? "Puck and trajectory" : "Disco y trayectoria"), color: 'var(--viz-2)', kind: 'line' },
      { label: (en ? "Goal" : "Meta"), color: 'var(--viz-3)', kind: 'dot' },
    ]} />
    <Plot x={[0.35, 0.72]} y={[-0.12, 0.12]} equal height={290} axes={false} ticks={false} ariaLabel={en ? "Positions of the tip, puck, and goal in the plane of the table" : "Posiciones de punta, disco y meta en el plano de la mesa"}>
      {path.length > 1 && <Curve points={path} color="var(--viz-2)" width={2} />}
      <PointMark at={tip} color="var(--viz-1)" r={6} />
      <PointMark at={puck} color="var(--viz-2)" r={6} />
      <PointMark at={goal} color="var(--viz-3)" r={6} />
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', padding: '0.35rem' }}>{en ? "Top view in meters. The readout gives the distance." : "Vista superior en metros; la distancia numérica figura en las lecturas."}</div>
  </Widget>;
}
