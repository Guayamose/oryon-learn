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

function View({ model }: { model: EBM }) {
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
  return <Widget layout="bottom" hint="Compara la misma semilla a 20 y 400 pasos; cambia después la inicialización, el paso o el ruido." onReset={() => { setStart('ruido'); setH(model.step_size); setNoise(1); setStep(20); }}
    controls={<><Segmented label="Inicialización" value={start} onChange={setStart} options={[{ value: 'ruido', label: 'Ruido' }, { value: 'datos', label: 'Datos' }, { value: 'buffer', label: 'Búfer persistente' }]} /><Slider label="Pasos" value={step} min={0} max={MAX_STEPS} step={1} onChange={setStep} /><Slider label="Tamaño de paso h" value={h} min={0.005} max={0.15} step={0.005} onChange={setH} /><Slider label="Factor de ruido" value={noise} min={0} max={2} step={0.1} onChange={setNoise} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>Energía media de las cadenas</span><br /><strong>{num(meanEnergy, 3)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Desviación del ruido por paso</span><br /><strong>{num(Math.sqrt(2 * h) * noise, 4)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>Partículas</span><br /><strong>{CHAINS}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>Las curvas de nivel son la energía final del mismo entrenamiento; los trazos siguen una selección fija de cadenas desde el inicio.</p>
      <div style={{ maxWidth: 540, margin: '0 auto' }}>{mounted ? <Plot x={[-4, 4]} y={[-4, 4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel="Cadenas de Langevin y niveles del EBM entrenado">
        <Contours f={field} levels={levels} color="var(--line-strong)" width={1} resolution={65} />
        {Array.from({ length: 8 }, (_, k) => <Curve key={k} points={trajectories.slice(0, step + 1).map(frame => frame[k * 8])} color="var(--viz-3)" width={1.2} opacity={0.55} />)}
        {samples.map((p, i) => <PointMark key={i} at={p} color="var(--viz-1)" r={2.8} />)}
      </Plot> : <div style={{ height: 350 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'Partículas actuales', color: 'var(--viz-1)' }, { label: 'Trayectorias de ocho cadenas', color: 'var(--viz-3)', kind: 'line' }, { label: 'Niveles de energía', color: 'var(--line-strong)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Para cada cadena: x′ = x − h∇E(x) + q√(2h)ξ, con ξ normal estándar y q el factor de ruido. Semilla {SEED} para el ruido de las transiciones y {SEED + 1} para el inicio aleatorio; así se comparten los mismos incrementos entre configuraciones. Las {CHAINS} cadenas usan el mismo campo final y {MAX_STEPS} pasos precalculados por configuración. «Datos» toma las primeras observaciones del conjunto de entrenamiento; «búfer» toma las primeras partículas persistentes guardadas al terminar el ajuste. Al cambiar h, q o el origen se vuelve a simular; al cambiar solo la longitud se recorre la misma trayectoria. No se reinician cadenas durante esta visualización.</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>Cuando q = 1, la EDO estocástica continua tiene densidad estacionaria proporcional a exp(−E), pero la discretización de paso finito introduce sesgo y 400 pasos no prueban convergencia. Con q ≠ 1 cambia la dinámica; con q = 0 es descenso determinista. El plano recorta las posiciones exteriores a los ejes visibles, pero el promedio incluye todas las cadenas. Que las muestras cortas o largas se vean distintas en esta ejecución no demuestra por sí solo el comportamiento asintótico ni el de otro EBM.</p>
    </div>
  </Widget>;
}

export default function LangevinChains() {
  return trained ? <View model={trained} /> : <Widget hint="Entrenamiento EBM en curso"><p>El resultado del entrenamiento aún no está disponible.</p></Widget>;
}
