import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Polygon, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

type Experiment = { times: number[]; states: number[][][]; log_density: number[][]; cumulative_nfe: number[]; model_seed: number; train_seed: number; validation_seed: number; test_seed: number; batch_seed: number; probe_seed: number; particle_seed: number; particle_count: number; training_updates: number; best_step: number; rtol: number; atol: number; initial_test_nll: number; final_test_nll: number; checkpoint_origin: string };
const records = import.meta.glob<Experiment>('./cnf-*.json', { eager: true, import: 'default' });
const experiment = Object.values(records)[0];

/** Trayectorias y logdensidad evaluadas por el solver del experimento local. */
export default function CnfTrajectories({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!experiment) return <Widget locale={locale} hint={en ? "FFJORD trajectories require a reproducible run." : "Las trayectorias de FFJORD están pendientes del ensayo reproducible."}><p>{en ? <>The recorded experiment is not available yet.</> : <>El experimento medido aún no está disponible.</>}</p></Widget>;
  const { times, states, log_density: logDensity, cumulative_nfe: nfe } = experiment;
  const current = states[index];
  const ordered = [...logDensity[index]].sort((a, b) => a - b);
  const median = ordered[Math.floor(ordered.length / 2)];
  const maxAbs = Math.max(3, ...states.flat(2).map(Math.abs)) * 1.05;
  const meanLogDensity = logDensity[index].reduce((sum, value) => sum + value, 0) / current.length;
  const inBoard = (p: number[]) => p[0] >= -2 && p[0] < 2 && p[1] >= -2 && p[1] < 2 && (Math.floor(p[0] + 2) % 2 === Math.floor(p[1] + 2) % 2);
  const initialInside = states[0].filter(inBoard).length;
  const finalInside = states[states.length - 1].filter(inBoard).length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Step through time to follow the particles and their log densities." : "Avanza por el tiempo para seguir las partículas y la evolución de su logdensidad."} onReset={() => setIndex(0)}
    controls={<Slider label={en ? "Saved time" : "Instante guardado"} value={index} min={0} max={times.length - 1} step={1} onChange={setIndex} format={i => num(times[i], 3)} />}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Time</> : <>Tiempo</>}</span><br /><strong>{num(times[index], 3)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Cumulative field evaluations</> : <>Evaluaciones acumuladas del campo</>}</span><br /><strong>{nfe[index]}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? <>Mean particle log density</> : <>Media de logdensidad de partículas</>}</span><br /><strong>{num(meanLogDensity, 3)} nats</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? <>Each point tracks a particle from the experiment. Its color compares its log density with the median at that time. The shaded squares show the support of the target checkerboard.</> : <>Cada punto sigue una partícula del experimento; el color compara su logdensidad con la mediana del instante. Las celdas sombreadas muestran el soporte del tablero objetivo.</>}</p>
      <div style={{ maxWidth: 480, margin: '0 auto' }}>{mounted ? <Plot x={[-maxAbs, maxAbs]} y={[-maxAbs, maxAbs]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Recorded trajectories of the continuous flow" : "Trayectorias medidas del flujo continuo"}>
        {Array.from({ length: 16 }, (_, k) => { const i = k % 4, j = Math.floor(k / 4); return i % 2 === j % 2 ? <Polygon key={`board-${k}`} points={[[i - 2, j - 2], [i - 1, j - 2], [i - 1, j - 1], [i - 2, j - 1]]} fill="var(--viz-4)" fillOpacity={0.1} stroke="none" /> : null; })}
        {current.filter((_, i) => i % Math.max(1, Math.ceil(current.length / 16)) === 0).map((_, i) => {
          const particle = i * Math.max(1, Math.ceil(current.length / 16));
          return <Curve key={particle} points={states.slice(0, index + 1).map(frame => frame[particle] as Vec2)} color="var(--viz-3)" opacity={0.6} width={1} />;
        })}
        {current.map((p, i) => <PointMark key={i} at={p as Vec2} color={logDensity[index][i] >= median ? 'var(--viz-1)' : 'var(--viz-2)'} r={2.5} />)}
      </Plot> : <div style={{ height: 350 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Log density at or above the median" : 'Logdensidad igual o superior a la mediana'), color: 'var(--viz-1)' }, { label: (en ? "Log density below the median" : 'Logdensidad inferior a la mediana'), color: 'var(--viz-2)' }, { label: (en ? "Selected trajectories" : 'Trayectorias seleccionadas'), color: 'var(--viz-3)', kind: 'line' }, { label: (en ? "Target checkerboard support" : 'Soporte del tablero objetivo'), color: 'var(--viz-4)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>The field was trained for {experiment.training_updates} updates. The checkpoint at step {experiment.best_step} had the best validation NLL with an exact trace, as recorded by train_cnf_widget.py. Seeds: model {experiment.model_seed}, training {experiment.train_seed}, validation {experiment.validation_seed}, test {experiment.test_seed}, minibatches {experiment.batch_seed}, probes {experiment.probe_seed}, and {experiment.particle_count} particles with seed {experiment.particle_seed}. Mean exact-trace test NLL in nats per example: {num(experiment.initial_test_nll, 3)} initially and {num(experiment.final_test_nll, 3)} at the end. Of these {experiment.particle_count} particles, {initialInside} start in the target squares, {finalInside} finish inside them, and {experiment.particle_count - finalInside} finish outside. The result comes from a short run and approximates the target checkerboard.</> : <>Campo entrenado en una ejecución breve de {experiment.training_updates} pasos; se recuperó el checkpoint del paso {experiment.best_step} con mejor NLL de validación. {experiment.checkpoint_origin} Semillas: modelo {experiment.model_seed}, entrenamiento {experiment.train_seed}, validación {experiment.validation_seed}, test {experiment.test_seed}, lotes {experiment.batch_seed}, sondas {experiment.probe_seed} y {experiment.particle_count} partículas {experiment.particle_seed}. NLL media en test con traza exacta: {num(experiment.initial_test_nll, 3)} inicial y {num(experiment.final_test_nll, 3)} final nats por ejemplo. En esta muestra, {initialInside} de {experiment.particle_count} partículas empiezan en las celdas objetivo y {finalInside} terminan en ellas; {experiment.particle_count - finalInside} quedan fuera. Es un ajuste breve, no una reproducción exacta del tablero.</>}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>The density uses an exact trace in two dimensions. DOPRI5 uses rtol = {experiment.rtol} and atol = {experiment.atol}. The evaluation count accumulates across {times.length - 1} solver runs restarted between saved times. Lines connect those saved times. Color is relative to the median at each time, so it cannot be compared on an absolute scale across times. The mean log density summarizes these particles. Test NLL is reported separately.</> : <>La densidad se obtiene con traza exacta en dos dimensiones. DOPRI5 usa rtol = {experiment.rtol} y atol = {experiment.atol}; el NFE mostrado acumula las evaluaciones de {times.length - 1} integraciones reiniciadas entre instantes guardados, no de una única integración continua. Las líneas unen esos instantes y el color es relativo a la mediana de cada instante, no una escala absoluta comparable entre tiempos. La media de logdensidad describe estas partículas, no la NLL de test.</>}</p>
    </div>
  </Widget>;
}
