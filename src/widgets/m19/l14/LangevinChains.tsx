import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Contours, Curve, Legend, Plot, PointMark, Segmented, Slider, Widget, num, rng, type Vec2 } from '@/widgets/kit';
import { energy, gradient, trained, type EBM } from './ebm';

type Start = 'ruido' | 'datos' | 'buffer';
const MAX_STEPS = 400;
const CHAINS = 64;
const SEED = 1414;

function simulate(model: EBM, start: Start, h: number, noise: number): Vec2[][] {
  const random = rng(SEED);
  const initialRandom = rng(SEED + 1);
  const weights = model.frames[model.frames.length - 1].negative;
  let points: Vec2[] = Array.from({ length: CHAINS }, (_, i): Vec2 => start === 'ruido' ? [initialRandom.normal(0, model.restart_std), initialRandom.normal(0, model.restart_std)] : [...(start === 'datos' ? model.data_points[i] : model.persistent_buffer[i])]);
  const frames = [points.map(p => [...p] as Vec2)];
  const sigma = Math.sqrt(2 * h) * noise;
  for (let step = 0; step < MAX_STEPS; step++) {
    points = points.map(([x, y]): Vec2 => {
      const [gx, gy] = gradient(x, y, weights, model);
      return [x - h * gx + sigma * random.normal(), y - h * gy + sigma * random.normal()];
    });
    frames.push(points);
  }
  return frames;
}

function View({ model, locale }: { model: EBM; locale: Locale }) {
  const en = locale === 'en';
  const [start, setStart] = useState<Start>('ruido');
  const [h, setH] = useState(model.step_size);
  const [noise, setNoise] = useState(1);
  const [step, setStep] = useState(20);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const weights = model.frames[model.frames.length - 1].negative;
  const trajectories = useMemo(() => simulate(model, start, h, noise), [model, start, h, noise]);
  const samples = trajectories[step];
  const meanEnergy = samples.reduce((sum, [x, y]) => sum + energy(x, y, weights, model), 0) / samples.length;
  const levels = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
      const e = energy(-4 + i * 0.4, -4 + j * 0.4, weights, model);
      lo = Math.min(lo, e); hi = Math.max(hi, e);
    }
    return Array.from({ length: 9 }, (_, i) => lo + (i + 1) * (hi - lo) / 10);
  }, [model]);
  const field = (x: number, y: number) => energy(x, y, weights, model);
  return <Widget locale={locale} layout="bottom" hint={en ? "Compare the same seed at 20 and 400 steps. Then change the initialization, step size or noise." : "Compara la misma semilla a 20 y 400 pasos; cambia después la inicialización, el paso o el ruido."} onReset={() => { setStart('ruido'); setH(model.step_size); setNoise(1); setStep(20); }}
    controls={<><Segmented label={en ? "Initialization" : "Inicialización"} value={start} onChange={setStart} options={[{ value: 'ruido', label: (en ? "Noise" : 'Ruido') }, { value: 'datos', label: (en ? "Data" : 'Datos') }, { value: 'buffer', label: (en ? "Persistent buffer" : 'Búfer persistente') }]} /><Slider label={en ? "Steps" : "Pasos"} value={step} min={0} max={MAX_STEPS} step={1} onChange={setStep} /><Slider label={en ? "Step size h" : "Tamaño de paso h"} value={h} min={0.005} max={0.15} step={0.005} onChange={setH} /><Slider label={en ? "Noise factor" : "Factor de ruido"} value={noise} min={0} max={2} step={0.1} onChange={setNoise} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Mean chain energy" : "Energía media de las cadenas"}</span><br /><strong>{num(meanEnergy, 3)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Noise standard deviation per step" : "Desviación del ruido por paso"}</span><br /><strong>{num(Math.sqrt(2 * h) * noise, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Particles" : "Partículas"}</span><br /><strong>{CHAINS}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? "The contours show the final energy from the same training run. The traces follow a fixed subset of chains from their initial states." : "Las curvas de nivel son la energía final del mismo entrenamiento; los trazos siguen una selección fija de cadenas desde el inicio."}</p>
      <div style={{ maxWidth: 540, margin: '0 auto' }}>{mounted ? <Plot x={[-4, 4]} y={[-4, 4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Langevin chains and fitted EBM energy contours" : "Cadenas de Langevin y niveles del EBM entrenado"}>
        <Contours f={field} levels={levels} color="var(--line-strong)" width={1} resolution={65} />
        {Array.from({ length: 8 }, (_, k) => <Curve key={k} points={trajectories.slice(0, step + 1).map(frame => frame[k * 8])} color="var(--viz-3)" width={1.2} dashed opacity={0.75} />)}
        {samples.map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={2.8} />)}
      </Plot> : <div style={{ height: 350 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Current particles" : 'Partículas actuales'), color: 'var(--viz-1)' }, { label: (en ? "Eight chain trajectories (dashed)" : 'Trayectorias de ocho cadenas (discontinuas)'), color: 'var(--viz-3)', kind: 'dash' }, { label: (en ? "Energy contours (solid)" : 'Niveles de energía (continuos)'), color: 'var(--line-strong)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>Each chain follows x′ = x − h∇E(x) + q√(2h)ξ, where ξ is standard normal and q is the noise factor. The transition noise uses seed {SEED}, and random starts use {SEED + 1}, so settings share the same noise draws. The {CHAINS} chains use the same final energy field and {MAX_STEPS} precomputed steps per setting. “Data” uses the first training examples. “Persistent buffer” uses the first stored persistent particles from the end of training. Changing h, q or the initialization regenerates the trajectory. Changing the displayed length steps through that trajectory. The chains have no restarts in this visualization.</> : <>Para cada cadena: x′ = x − h∇E(x) + q√(2h)ξ, con ξ normal estándar y q el factor de ruido. Semilla {SEED} para el ruido de las transiciones y {SEED + 1} para el inicio aleatorio; así se comparten los mismos incrementos entre configuraciones. Las {CHAINS} cadenas usan el mismo campo final y {MAX_STEPS} pasos precalculados por configuración. «Datos» toma las primeras observaciones del conjunto de entrenamiento; «búfer» toma las primeras partículas persistentes guardadas al terminar el ajuste. Al cambiar h, q o el origen se vuelve a simular; al cambiar solo la longitud se recorre la misma trayectoria. No se reinician cadenas durante esta visualización.</>}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>At q = 1, the continuous-time stochastic differential equation has stationary density proportional to exp(−E). Finite step sizes introduce bias, and 400 steps by themselves do not establish convergence. Changing q changes the dynamics. At q = 0 the dynamics reduce to deterministic descent. The plot clips points outside its axes and the mean includes every chain. Differences between short and long runs here do not establish asymptotic behavior or how another EBM would behave.</> : <>Cuando q = 1, la EDO estocástica continua tiene densidad estacionaria proporcional a exp(−E), pero la discretización de paso finito introduce sesgo y 400 pasos no prueban convergencia. Con q ≠ 1 cambia la dinámica; con q = 0 es descenso determinista. El plano recorta las posiciones exteriores a los ejes visibles, pero el promedio incluye todas las cadenas. Que las muestras cortas o largas se vean distintas en esta ejecución no demuestra por sí solo el comportamiento asintótico ni el de otro EBM.</>}</p>
    </div>
  </Widget>;
}

export default function LangevinChains({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  return trained ? <View model={trained} locale={locale} /> : <Widget locale={locale} hint={en ? "EBM training in progress" : "Entrenamiento EBM en curso"}><p>{en ? "The training result is not available yet." : "El resultado del entrenamiento aún no está disponible."}</p></Widget>;
}
