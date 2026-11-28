import { useMemo, useState } from 'react';
import { Readout, Segmented, Slider, Widget, num, r2, rng, useNarrow } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';

type Vec = [number, number];
type Mat = [number, number, number, number];
type Input = 'zero' | 'pulse' | 'step' | 'noise';
type Frame = { linear: Vec; nonlinear: Vec; local: number | null; tangent: number };
const STEPS = 20;
const length = (v: Vec) => Math.hypot(v[0], v[1]);
const vector = (v: Vec) => `(${num(v[0], 3)}, ${num(v[1], 3)})`;
const product = (a: Mat, b: Mat): Mat => [a[0]*b[0]+a[1]*b[2], a[0]*b[1]+a[1]*b[3], a[2]*b[0]+a[3]*b[2], a[2]*b[1]+a[3]*b[3]];

// Norma espectral de una matriz real 2×2, sin restar autovalores cercanos.
function norm2(m: Mat): number {
  return (Math.hypot(m[0] + m[3], m[2] - m[1]) +
    Math.hypot(m[0] - m[3], m[2] + m[1])) / 2;
}

function trajectory(radius: number, degrees: number, initial: Vec, drive: Input, amplitude: number): Frame[] {
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const A: Mat = [radius*c, -radius*s, radius*s, radius*c];
  let linear: Vec = [...initial], nonlinear: Vec = [...initial];
  let tangent: Mat = [1, 0, 0, 1];
  const random = rng(17090);
  const frames: Frame[] = [{ linear, nonlinear, local: null, tangent: 1 }];
  for (let t = 1; t <= STEPS; t++) {
    const x = drive === 'noise' ? amplitude * (2 * random.uniform() - 1)
      : drive === 'step' || (drive === 'pulse' && t === 1) ? amplitude : 0;
    const nextLinear: Vec = [A[0]*linear[0] + A[1]*linear[1] + x, A[2]*linear[0] + A[3]*linear[1]];
    const z: Vec = [A[0]*nonlinear[0] + A[1]*nonlinear[1] + x, A[2]*nonlinear[0] + A[3]*nonlinear[1]];
    const nextNonlinear: Vec = [Math.tanh(z[0]), Math.tanh(z[1])];
    const d0 = 1 - nextNonlinear[0]**2, d1 = 1 - nextNonlinear[1]**2;
    const local: Mat = [d0*A[0], d0*A[1], d1*A[2], d1*A[3]];
    tangent = product(local, tangent);
    linear = nextLinear; nonlinear = nextNonlinear;
    frames.push({ linear, nonlinear, local: norm2(local), tangent: norm2(tangent) });
  }
  return frames;
}

export default function RNNDynamics({ locale: localeOverride }: { locale?: Locale } = {}) {
  const locale = useWidgetLocale(localeOverride);
  const english = locale === 'en';
  const narrow = useNarrow();
  const [radius, setRadius] = useState(0.9), [degrees, setDegrees] = useState(45);
  const [x0, setX0] = useState(0.3), [y0, setY0] = useState(0.1), [input, setInput] = useState<Input>('pulse');
  const [amplitude, setAmplitude] = useState(0.6), [step, setStep] = useState(8);
  const frames = useMemo(() => trajectory(radius, degrees, [x0, y0], input, amplitude), [radius, degrees, x0, y0, input, amplitude]);
  const current = frames[step];
  const values = frames.map(frame => [Math.log1p(length(frame.linear)), Math.log1p(length(frame.nonlinear))] as Vec);
  const maxY = Math.max(1e-12, ...values.flat());
  const px = (t: number) => r2(44 + t / STEPS * 530);
  const py = (value: number) => r2(190 - 165 * value / maxY);
  const points = (index: 0 | 1) => values.map((value, t) => `${px(t)},${py(value[index])}`).join(' ');
  const phaseLimit = Math.max(1, ...frames.flatMap(frame => [...frame.linear, ...frame.nonlinear].map(Math.abs)));
  const phasePoint = (v: Vec): Vec => [r2(220 + 105 * v[0] / phaseLimit), r2(125 - 105 * v[1] / phaseLimit)];
  const phasePath = (key: 'linear' | 'nonlinear') => frames.map(frame => phasePoint(frame[key]).join(',')).join(' ');
  const reset = () => { setRadius(0.9); setDegrees(45); setX0(0.3); setY0(0.1); setInput('pulse'); setAmplitude(0.6); setStep(8); };

  return <Widget locale={locale} layout="bottom" ariaLabel={english ? 'Linear and tanh RNN dynamics' : 'Dinámica de una RNN lineal y con tanh'} onReset={reset}
    hint={english ? 'Change the radius, angle, and input. Move through time and compare the state and its Jacobians.' : 'Cambia el radio, el ángulo y la entrada. Recorre el tiempo y compara el estado y sus Jacobianos.'}
    controls={<>
      <Slider label={english ? 'Radius r' : 'Radio r'} min={0} max={2} step={0.1} value={radius} onChange={setRadius} format={value => num(value, 1)} />
      <Slider label={english ? 'Angle θ in degrees' : 'Ángulo θ en grados'} min={-180} max={180} step={15} value={degrees} onChange={setDegrees} />
      <Slider label={english ? 'Initial state h₀, x coordinate' : 'Estado inicial h₀, coordenada x'} min={-1} max={1} step={0.1} value={x0} onChange={setX0} format={value => num(value, 1)} />
      <Slider label={english ? 'Initial state h₀, y coordinate' : 'Estado inicial h₀, coordenada y'} min={-1} max={1} step={0.1} value={y0} onChange={setY0} format={value => num(value, 1)} />
      <Segmented<Input> label={english ? 'Scalar input' : 'Entrada escalar'} value={input} onChange={setInput} options={[{ value: 'zero', label: english ? 'Zero' : 'Cero' }, { value: 'pulse', label: english ? 'Pulse' : 'Pulso' }, { value: 'step', label: english ? 'Step' : 'Escalón' }, { value: 'noise', label: english ? 'Noise' : 'Ruido' }]} />
      {input !== 'zero' && <Slider label={english ? 'Input amplitude' : 'Amplitud de entrada'} min={-1} max={1} step={0.1} value={amplitude} onChange={setAmplitude} format={value => num(value, 1)} />}
      <Slider label={english ? 'Step t' : 'Paso t'} min={0} max={STEPS} step={1} value={step} onChange={setStep} />
    </>}
    readouts={<>
      <Readout label={english ? 'Linear state' : 'Estado lineal'} value={vector(current.linear)} />
      <Readout label={english ? 'Tanh state' : 'Estado con tanh'} value={vector(current.nonlinear)} />
      <Readout label={english ? 'Local tanh Jacobian norm' : 'Norma Jacobiano local tanh'} value={current.local === null ? (english ? 'No transition' : 'Sin transición') : num(current.local, 4)} />
      <Readout label={english ? 'Accumulated tanh Jacobian norm' : 'Norma Jacobiano acumulado tanh'} value={num(current.tangent, 4)} />
    </>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{english ? 'Explicit model: A = rR(θ), h₀ = ' : 'Modelo explícito: A = rR(θ), h₀ = '}{vector([x0, y0])}. {english ? 'At each step, z = A h + (input, 0); compare h = z with h = tanh(z). The pulse acts only at t=1 and the step at every time. Noise is uniform between negative amplitude and amplitude, with fixed seed 17090 and the same sample for both trajectories. Bias is zero.' : 'En cada paso, z = A h + (entrada, 0); se compara h = z con h = tanh(z). El pulso actúa solo en t=1 y el escalón en todos los pasos. El ruido es uniforme entre menos amplitud y amplitud, con semilla fija 17090 y la misma muestra para ambas trayectorias. El sesgo es cero.'}</p>
    <svg viewBox="0 0 600 220" role="img" aria-label={english ? `Graph of linear and tanh state norms over 20 steps, with step ${step} selected. Numerical readouts appear beside the graph.` : `Gráfico de normas de los estados lineal y tanh durante 20 pasos, con paso ${step} seleccionado. Las lecturas numéricas aparecen junto al gráfico.`} style={{ display: 'block', width: '100%', height: 'auto', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 5 }}>
      <line x1="44" y1="190" x2="574" y2="190" stroke="var(--line)" /><line x1="44" y1="25" x2="44" y2="190" stroke="var(--line)" />
      <line x1={px(step)} y1="25" x2={px(step)} y2="190" stroke="var(--ink-2)" strokeDasharray="3 4" />
      <polyline points={points(0)} fill="none" stroke="var(--viz-1)" strokeWidth="3" /><polyline points={points(1)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 4" />
      <circle cx={px(step)} cy={py(values[step][0])} r="5" fill="var(--viz-1)" /><circle cx={px(step)} cy={py(values[step][1])} r="5" fill="var(--viz-2)" />
      <text x={narrow ? 44 : 4} y={narrow ? 19 : 29} fill="var(--ink)" fontSize={narrow ? 20 : 13}>{num(maxY, 2)}</text><text x="26" y="194" fill="var(--ink)" fontSize={narrow ? 20 : 13}>0</text>
      <text x="42" y="214" fill="var(--ink)" fontSize={narrow ? 20 : 13}>0</text><text x="549" y="214" fill="var(--ink)" fontSize={narrow ? 20 : 13}>20</text>
    </svg>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 'var(--text-sm)', margin: '8px 0' }}><span><span aria-hidden="true" style={{ color: 'var(--viz-1)' }}>━━</span> {english ? 'Linear' : 'Lineal'}</span><span><span aria-hidden="true" style={{ color: 'var(--viz-2)' }}>┄┄</span> {english ? 'With tanh' : 'Con tanh'}</span><span>{english ? 'Vertical axis' : 'Eje vertical'}: ln(1 + ||h||₂)</span></div>
    <svg viewBox="0 0 440 250" role="img" aria-label={english ? `Trajectory of both states in the plane, with step ${step} selected. The same scale factor applies to both axes.` : `Trayectoria de los dos estados en el plano, con paso ${step} seleccionado. El mismo factor de escala se aplica a ambos ejes.`} style={{ display: 'block', width: '100%', maxWidth: 600, height: 'auto', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 5 }}>
      <line x1="90" y1="125" x2="350" y2="125" stroke="var(--line)" /><line x1="220" y1="10" x2="220" y2="240" stroke="var(--line)" />
      <polyline points={phasePath('linear')} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /><polyline points={phasePath('nonlinear')} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" strokeDasharray="7 4" />
      <circle cx={phasePoint(current.linear)[0]} cy={phasePoint(current.linear)[1]} r="4.5" fill="var(--viz-1)" /><circle cx={phasePoint(current.nonlinear)[0]} cy={phasePoint(current.nonlinear)[1]} r="4.5" fill="var(--viz-2)" />
      <text x="334" y="142" fill="var(--ink)" fontSize={narrow ? 16 : 13}>x</text><text x="228" y="22" fill="var(--ink)" fontSize={narrow ? 16 : 13}>y</text>
    </svg>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'State plane: both axes share a scale adjusted to the largest absolute coordinate across both trajectories (' : 'Plano de estados: los dos ejes comparten escala, ajustada a la mayor coordenada absoluta de ambas trayectorias ('}{num(phaseLimit, 3)}). {english ? 'A very large linear trajectory can compress the tanh trajectory near the origin.' : 'Una trayectoria lineal muy grande puede comprimir la de tanh cerca del origen.'}</p>
    <p aria-live="polite" style={{ fontSize: 'var(--text-sm)' }}>{english ? 'Step' : 'Paso'} {step}: {english ? 'linear state norm' : 'norma del estado lineal'} {num(length(current.linear), 4)}, {english ? 'with tanh' : 'con tanh'} {num(length(current.nonlinear), 4)}. {english ? 'The accumulated linear norm with respect to h₀ is' : 'La norma acumulada lineal respecto de h₀ es'} rᵗ = {num(radius ** step, 4)}.</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'For tanh, Jₜ = diag(1 − hₜ²) A. The spectral norm of the local Jacobian and of the product Jₜ ··· J₁, in that order, are computed along this trajectory; at t=0 the empty product is the identity. These are infinitesimal state sensitivities, not losses or gradients of a trained model.' : 'Para tanh, Jₜ = diag(1 − hₜ²) A. Se calcula la norma espectral del Jacobiano local y del producto Jₜ ··· J₁, en ese orden, a lo largo de esta trayectoria; en t=0 el producto vacío es la identidad. Son sensibilidades infinitesimales al estado, no pérdidas ni gradientes de un modelo entrenado.'}</p>
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{english ? 'If r<1, the transition is contractive in Euclidean norm for two states with the same input. If r>1, the linear system may grow and tanh may saturate, but neither necessarily happens on every trajectory: try zero initial state and zero input. The logarithmic vertical scale is ln(1+norm), not the norm itself.' : 'Si r<1, la transición es contractiva en norma euclídea para dos estados con la misma entrada. Si r>1, el sistema lineal puede crecer y tanh puede saturarse, pero nada de esto sucede necesariamente en toda trayectoria: prueba estado inicial cero y entrada cero. La escala vertical logarítmica es ln(1+norma), no la norma directa.'}</p>
  </Widget>;
}
