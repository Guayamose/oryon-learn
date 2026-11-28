import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Curve, Draggable, Legend, Plot, PointMark, Slider, Widget, num, r2, rng, usePlot, type Vec2 } from '@/widgets/kit';
import { mixture } from './math';

const N = 40, STEPS = 160, H = 0.015, SEED = 1515;
type Centers = [Vec2, Vec2];

function samplePaths(centers: Centers, sigma: number) {
  const random = rng(SEED);
  let samples: Vec2[] = Array.from({ length: N }, () => [random.normal(0, 2), random.normal(0, 2)]);
  const frames = [samples];
  for (let i = 0; i < STEPS; i++) {
    samples = samples.map(p => {
      const score = mixture(p, centers, sigma).score;
      return [p[0] + H * score[0] + Math.sqrt(2 * H) * random.normal(), p[1] + H * score[1] + Math.sqrt(2 * H) * random.normal()] as Vec2;
    });
    frames.push(samples);
  }
  return frames;
}

function DensityTiles({ centers, sigma, multiplier }: { centers: Centers; sigma: number; multiplier: number }) {
  const { xDomain, yDomain, sx, sy } = usePlot();
  const n = 24, dx = (xDomain[1] - xDomain[0]) / n, dy = (yDomain[1] - yDomain[0]) / n;
  return <g>{Array.from({ length: n * n }, (_, k) => {
    const x = xDomain[0] + (k % n) * dx, y = yDomain[0] + Math.floor(k / n) * dy;
    const value = Math.exp(mixture([x + dx / 2, y + dy / 2], centers, sigma).logDensity) * multiplier;
    return <rect key={k} x={r2(sx(x))} y={r2(sy(y + dy))} width={r2(sx(x + dx) - sx(x) + 0.3)} height={r2(sy(y) - sy(y + dy) + 0.3)} fill="var(--viz-1)" fillOpacity={0.6 * (1 - Math.exp(-8 * value))} />;
  })}</g>;
}

export default function ScoreFieldExplorer({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [centers, setCenters] = useState<Centers>([[-1.4, 0], [1.4, 0]]);
  const [sigma, setSigma] = useState(0.7);
  const [scale, setScale] = useState(0);
  const [step, setStep] = useState(20);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const paths = useMemo(() => samplePaths(centers, sigma), [centers, sigma]);
  const atOrigin = mixture([0, 0], centers, sigma);
  const vectors = Array.from({ length: 49 }, (_, i) => {
    const start: Vec2 = [-3 + (i % 7), -3 + Math.floor(i / 7)];
    const [x, y] = mixture(start, centers, sigma).score;
    const length = Math.hypot(x, y), factor = length ? 0.36 * Math.tanh(length / 3) / length : 0;
    return { start, end: [start[0] + factor * x, start[1] + factor * y] as Vec2 };
  });
  const change = (index: 0 | 1, p: Vec2) => setCenters(current => current.map((v, i) => i === index ? [Math.max(-2.8, Math.min(2.8, p[0])), Math.max(-2.8, Math.min(2.8, p[1]))] : v) as Centers);
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the means, change the density scale, and follow the particles. The constant scale factor leaves the score unchanged." : "Arrastra las medias, cambia la escala de densidad y sigue las partículas; el score no depende del factor constante."} onReset={() => { setCenters([[-1.4, 0], [1.4, 0]]); setSigma(0.7); setScale(0); setStep(20); }}
    controls={<><Slider label={en ? "Standard deviation per component" : "Desviación de cada componente"} value={sigma} min={0.5} max={1.5} step={0.05} onChange={setSigma} /><Slider label={en ? "log₁₀ of the factor C" : "log₁₀ del factor C"} value={scale} min={-3} max={3} step={0.25} onChange={setScale} /><Slider label={en ? "Langevin steps" : "Pasos de Langevin"} value={step} min={0} max={STEPS} step={1} onChange={setStep} /></>}
    readouts={<><div><span style={{ color: 'var(--ink-2)' }}>{en ? "log(C p) at the origin" : "log(C p) en el origen"}</span><br /><strong>{num(atOrigin.logDensity + scale * Math.LN10, 3)}</strong></div><div><span style={{ color: 'var(--ink-2)' }}>{en ? "Score at the origin" : "Score en el origen"}</span><br /><strong>({num(atOrigin.score[0], 3)}, {num(atOrigin.score[1], 3)})</strong></div><div><span style={{ color: 'var(--ink-2)' }}>C</span><br /><strong>{num(10 ** scale, 3)}</strong></div></>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{en ? "Shading shows C p(x), arrows show the score direction, and points follow Langevin dynamics." : "Las zonas azules representan C p(x); las flechas muestran la dirección del score y los puntos siguen Langevin."}</p>
      <div style={{ maxWidth: 540, margin: '0 auto' }}>{mounted ? <Plot x={[-4, 4]} y={[-4, 4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Scaled density, score and Langevin chains" : "Densidad escalada, score y cadenas de Langevin"}>
        <DensityTiles centers={centers} sigma={sigma} multiplier={10 ** scale} />
        {vectors.map((v, i) => <Arrow key={i} from={v.start} to={v.end} color="var(--ink-2)" width={1.3} />)}
        {Array.from({ length: 4 }, (_, k) => <Curve key={k} points={paths.slice(0, step + 1).map(frame => frame[k])} color="var(--viz-3)" width={1.1} opacity={0.6} />)}
        {paths[step].map((p, i) => <PointMark key={i} at={p} color="var(--viz-3)" r={2.2} />)}
        {centers.map((p, i) => <Draggable key={i} value={p} onChange={q => change(i as 0 | 1, q)} color="var(--viz-2)" name={`${en ? 'Mean' : 'Media'} ${i + 1}`} />)}
      </Plot> : <div style={{ height: 350 }} />}</div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'C p(x)', color: 'var(--viz-1)' }, { label: (en ? "Editable means" : 'Medias editables'), color: 'var(--viz-2)' }, { label: (en ? "Particles and trajectories" : 'Partículas y trayectorias'), color: 'var(--viz-3)' }, { label: (en ? "Score direction" : 'Dirección del score'), color: 'var(--ink-2)', kind: 'line' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>{en ? <>The mixture weights are 1/2, and each component has covariance σ² I. When C ≠ 1, C p is unnormalized. The constant cancels in ∇log(C p). Opacity uses the fixed scale 0.6(1 − exp(−8 C p)), which saturates at high values. Arrow lengths are compressed to make the directions readable. The widget advances {N} chains with x′ = x + h score(x) + √(2h) ξ, h = {num(H, 3)}, and seed {SEED}, and shows four trajectories. The finite time and discretization do not guarantee convergence. The plot clips points outside its axes.</> : <>La mezcla tiene pesos 1/2 y covarianza σ² I en cada componente. C p es una función sin normalizar cuando C ≠ 1: su constante se cancela en ∇log(C p). La opacidad usa la escala fija 0,6(1 − exp(−8 C p)), que se satura para valores altos; la longitud de las flechas también se comprime para conservar legibilidad, así que representa dirección, no magnitud lineal. Se integran {N} cadenas con x′ = x + h score(x) + √(2h) ξ, h = {num(H, 3)}, semilla {SEED}; se muestran cuatro trayectorias. El tiempo finito y la discretización no garantizan que hayan convergido. El plano recorta puntos fuera de los ejes.</>}</p>
    </div>
  </Widget>;
}
