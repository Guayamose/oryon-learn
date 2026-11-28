import { useMemo, useState } from 'react';
import { Curve, Legend, Player, Plot, PointMark, Readout, Segment, Slider, Widget, num, pct, rng, useNarrow, useStepper, type Vec2 } from '@/widgets/kit';

const COUNT = 96;
const STEPS = 500;
const SIGMA = 5;
const LEFT = -1.5;
const RIGHT = 1.5;
const C = 0.7;
const q = (x: number) => 1 + C * x + C * C * x * x;
const potential = (x: number) => (x * x - 1) ** 2 * q(x);
const derivative = (x: number) => 4 * x * (x * x - 1) * q(x) + (x * x - 1) ** 2 * (C + 2 * C * C * x);

// Reflexión en los extremos para una variable confinada a [LEFT, RIGHT].
function reflect(x: number): number {
  const length = RIGHT - LEFT;
  const p = ((x - LEFT) % (2 * length) + 2 * length) % (2 * length);
  return LEFT + (p <= length ? p : 2 * length - p);
}
function barrier(): number {
  let a = 0, b = 0.5;
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (derivative(m) > 0) a = m; else b = m;
  }
  return (a + b) / 2;
}
const DIVIDE = barrier();
const CURVE: Vec2[] = Array.from({ length: 301 }, (_, i) => {
  const x = LEFT + (RIGHT - LEFT) * i / 300;
  return [x, potential(x)];
});

/** Cadena discreta SGD con ruido gaussiano; cada trayectoria conserva la misma semilla entre controles. */
function trajectories(eta: number, batch: number): number[][] {
  const random = rng(411);
  let points: number[] = Array.from({ length: COUNT }, (_, i) => i < COUNT / 2 ? -1 : 1);
  const frames = [[...points]];
  const noise = eta * SIGMA / Math.sqrt(batch);
  for (let t = 0; t < STEPS; t++) {
    points = points.map(x => reflect(x - eta * derivative(x) + noise * random.normal()));
    frames.push(points);
  }
  return frames;
}

// Cuadratura por puntos medios de la densidad estacionaria de la difusión reflejada idealizada.
function equilibriumLeft(temperature: number): number {
  let left = 0, total = 0;
  const n = 1600;
  for (let i = 0; i < n; i++) {
    const x = LEFT + (RIGHT - LEFT) * (i + 0.5) / n;
    const weight = Math.exp(-potential(x) / temperature);
    total += weight;
    if (x < DIVIDE) left += weight;
  }
  return left / total;
}

/** Muestra la influencia de η/B en SGD discreto y compara con una difusión idealizada. */
export default function SGDTemperature({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [eta, setEta] = useState(0.04);
  const [batch, setBatch] = useState(2);
  const narrow = useNarrow();
  const stepper = useStepper(STEPS + 1, { interval: 90 });
  const frames = useMemo(() => trajectories(eta, batch), [eta, batch]);
  const points = frames[stepper.step];
  const leftCount = points.filter(x => x < DIVIDE).length;
  const temperature = eta * SIGMA * SIGMA / (2 * batch);
  const equilibrium = equilibriumLeft(temperature);
  const bins = Array.from({ length: 24 }, () => 0);
  points.forEach(x => { bins[Math.min(23, Math.max(0, Math.floor((x - LEFT) / (RIGHT - LEFT) * 24)))]++; });
  const top = Math.max(1, ...bins);
  const avgLoss = points.reduce((sum, x) => sum + potential(x), 0) / COUNT;
  return <Widget layout="bottom"
    hint={en ? 'Play the trajectories and change η or B. Compare finite occupancy with the equilibrium reference.' : 'Reproduce las trayectorias y cambia η o B. Compara la ocupación finita con la referencia de equilibrio.'}
    onReset={() => { setEta(0.04); setBatch(2); stepper.reset(); }}
    controls={<>
      <Slider label={en ? 'Learning rate η' : 'Tasa de aprendizaje η'} min={0.005} max={0.05} step={0.005} value={eta} onChange={v => { setEta(v); stepper.reset(); }} format={v => num(v, 3)} />
      <Slider label={en ? 'Batch size B' : 'Tamaño del lote B'} min={1} max={64} step={1} value={batch} onChange={v => { setBatch(v); stepper.reset(); }} />
    </>}
    readouts={<>
      <Readout label={en ? 'Step' : 'Paso'} value={String(stepper.step)} />
      <Readout label={en ? 'Particles in left well' : 'Partículas en el pozo izquierdo'} value={pct(leftCount / COUNT, 1)} color="var(--viz-1)" />
      <Readout label={en ? 'Ideal continuous equilibrium, left' : 'Equilibrio continuo ideal, izquierda'} value={pct(equilibrium, 1)} color="var(--viz-5)" />
      <Readout label={en ? 'Model T' : 'T del modelo'} value={num(temperature, 4)} />
      <Readout label={en ? 'Mean particle loss' : 'Pérdida media de las partículas'} value={num(avgLoss, 4)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}>{en ? 'Explicit potential U(x) = (x² − 1)²(1 + 0.7x + 0.49x²), with equal-height minima at −1 and 1. The left minimum is flatter: their curvatures are 6.32 and 17.52, respectively.' : 'Potencial explícito U(x) = (x² − 1)²(1 + 0.7x + 0.49x²), con mínimos de igual altura en −1 y 1. El mínimo izquierdo es más plano: sus curvaturas son 6.32 y 17.52, respectivamente.'}</p>
      <Player stepper={stepper} label={s => `${en ? 'step' : 'paso'} ${s} / ${STEPS}`} />
      <div style={{ marginTop: '0.6rem' }}><Legend items={[
        { label: en ? 'Potential U' : 'Potencial U', color: 'var(--ink-2)', kind: 'line' },
        { label: en ? 'Current particles' : 'Partículas actuales', color: 'var(--viz-1)', kind: 'dot' },
        { label: en ? 'Division between wells' : 'División entre pozos', color: 'var(--viz-5)', kind: 'dash' },
      ]} /></div>
      <Plot x={[LEFT, RIGHT]} y={[-0.2, 5.4]} equal={false} height={narrow ? 250 : 300} grid="major" xStep={0.5} yStep={1} margin={{ bottom: 30, left: 38, right: 14, top: 10 }} xLabel="x" ariaLabel={en ? 'Two-well potential and current particle positions' : 'Potencial de dos pozos y posiciones actuales de las partículas'}>
        <Curve points={CURVE} color="var(--ink-2)" width={2} />
        <Segment from={[DIVIDE, 0]} to={[DIVIDE, potential(DIVIDE)]} color="var(--viz-5)" dashed />
        {points.map((x, i) => <PointMark key={i} at={[x, potential(x)]} color="var(--viz-1)" r={3} />)}
      </Plot>
      <strong style={{ color: 'var(--ink)' }}>{en ? 'Empirical distribution of' : 'Distribución empírica de las'} {COUNT} {en ? 'particles' : 'partículas'}</strong>
      <p style={{ margin: '0.3rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'Equal intervals between' : 'Intervalos iguales entre'} {LEFT} {en ? 'and' : 'y'} {RIGHT}; {en ? 'the tallest bar represents' : 'la barra más alta representa'} {top} {en ? 'particles. The scale adjusts each step.' : 'partículas. La escala se ajusta en cada paso.'}</p>
      <div role="img" aria-label={`${en ? 'Position histogram; counts from left to right' : 'Histograma de posiciones; recuentos de izquierda a derecha'}: ${bins.join(', ')}`} style={{ height: '6rem', display: 'flex', alignItems: 'end', gap: '2px', borderBottom: '1px solid var(--line)' }}>
        {bins.map((n, i) => <div key={i} title={`${n} ${en ? 'particles' : 'partículas'}`} style={{ flex: '1 1 0', minWidth: 0, height: `${100 * n / top}%`, background: 'var(--viz-1)' }} />)}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}><span>{LEFT}</span><span>{en ? 'position x' : 'posición x'}</span><span>{RIGHT}</span></div>
      <p style={{ margin: '0.65rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'Update: x ← reflection[x − ηU′(x) + η·5·ξ/√B], with independent standard normal ξ. Half start at each minimum and trajectories reflect at the endpoints. Seed 411 fixes the samples; moving a control restarts the simulation.' : 'Actualización: x ← reflexión[x − ηU′(x) + η·5·ξ/√B], con ξ normal estándar independiente. Se inicia la mitad en cada mínimo y se reflejan las trayectorias en los extremos. La semilla 411 fija las muestras; mover un control reinicia la simulación.'}</p>
      <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'In the idealized continuous diffusion with this isotropic noise and reflection, T = η·5²/(2B) and the stationary density is proportional to exp(−U/T). The equilibrium readout integrates that density numerically on both sides of the barrier x ≈ ' : 'En la difusión continua idealizada con este ruido isotrópico y reflexión, T = η·5²/(2B) y la densidad estacionaria es proporcional a exp(−U/T). La lectura de equilibrio integra esa densidad numéricamente a ambos lados de la barrera x ≈ '}{num(DIVIDE, 4)}. {en ? 'Particles follow finite discrete steps: they may not have crossed the barrier or reached equilibrium, and large η introduces discretization error. In real networks noise can depend on position, be anisotropic and non-Gaussian; η/B does not define a universal temperature.' : 'Las partículas siguen pasos discretos finitos: pueden no haber cruzado la barrera ni alcanzado el equilibrio, y η grande introduce error de discretización. En redes reales el ruido puede depender de la posición, ser anisótropo y no gaussiano; η/B no define una temperatura universal.'}</p>
    </div>
  </Widget>;
}
