import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Arrow, Button, Curve, Draggable, Legend, Plot, PointMark, Readout, Select, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import { eigenvalues, field, linearization, trajectory, type Method, type Point } from './diracMath';

const INITIAL: Point = [1.2, 0.8];
const LIMIT = 3;
const STEPS = 200;
const METHODS: { value: Method; label: string; labelEn: string }[] = [
  { value: 'simultaneous', label: 'Simultáneo', labelEn: 'Simultaneous' },
  { value: 'alternating', label: 'Alternado: D primero', labelEn: 'Alternating: D first' },
  { value: 'extragradient', label: 'Extragradiente', labelEn: 'Extragradient' },
  { value: 'r1', label: 'R1: simultáneo', labelEn: 'R1: simultaneous' },
  { value: 'wgan-gp', label: 'WGAN-GP: simultáneo', labelEn: 'WGAN-GP: simultaneous' },
];
const clampPoint = ([x, y]: Vec2): Vec2 => [Math.max(-2.8, Math.min(2.8, x)), Math.max(-2.8, Math.min(2.8, y))];
function formatEigen({ re, im }: { re: number; im: number }) {
  if (Math.abs(im) < 1e-10) return num(re, 3);
  return `${num(re, 3)} ${im > 0 ? '+' : '−'} ${num(Math.abs(im), 3)}i`;
}

/** Descenso del generador y ascenso del discriminador en Dirac-GAN. */
export default function DiracPhasePortrait({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<Method>('simultaneous');
  const [start, setStart] = useState<Point>(INITIAL);
  const [rate, setRate] = useState(0.3);
  const [gamma, setGamma] = useState(0.5);
  const [index, setIndex] = useState(100);
  const [playing, setPlaying] = useState(false);
  const trace = useMemo(() => trajectory(start, method, rate, gamma, STEPS), [start, method, rate, gamma]);
  const chosen = Math.min(index, trace.points.length - 1);
  const current = trace.points[chosen];
  const linear = linearization(method, rate, gamma);
  const eigen = linear && eigenvalues(linear.field);
  const updates = linear && eigenvalues(linear.step);
  const rho = updates && Math.max(...updates.map(({ re, im }) => Math.hypot(re, im)));
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setIndex((n) => n >= trace.points.length - 1 ? 0 : n + 1), 90);
    return () => window.clearInterval(timer);
  }, [playing, trace.points.length]);
  const vectorArrows = useMemo(() => {
    const arrows: { start: Vec2; end: Vec2 }[] = [];
    for (let x = -2.4; x <= 2.401; x += 0.8) for (let y = -2.4; y <= 2.401; y += 0.8) {
      if (method === 'wgan-gp' && Math.abs(y) < 1e-8) continue;
      const v = field([x, y], method, gamma);
      const length = Math.hypot(...v);
      if (length < 1e-8) continue;
      arrows.push({ start: [x, y], end: [x + v[0] / length * 0.28, y + v[1] / length * 0.28] });
    }
    return arrows;
  }, [method, gamma]);
  const reset = () => { setPlaying(false); setMethod('simultaneous'); setStart(INITIAL); setRate(0.3); setGamma(0.5); setIndex(100); };
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the starting point and compare methods and step sizes. The continuous field and the discrete update have different stability diagnostics." : "Arrastra el punto inicial y compara métodos y tamaños de paso; el campo continuo y el radio espectral del mapa discreto son objetos distintos."} onReset={reset}
    controls={<>
      <Select label={en ? "Method" : "Método"} value={method} onChange={(v) => { setMethod(v as Method); setPlaying(false); }} options={METHODS.map(({ value, label, labelEn }) => ({ value, label: en ? labelEn : label }))} />
      <Slider label={en ? "Step size η" : "Tamaño de paso η"} value={rate} min={0.05} max={1.2} step={0.05} onChange={setRate} />
      {(method === 'r1' || method === 'wgan-gp') && <Slider label={en ? "Strength γ" : "Intensidad γ"} value={gamma} min={0.1} max={2} step={0.1} onChange={setGamma} />}
      <Slider label={en ? "Displayed iteration" : "Iteración mostrada"} value={chosen} min={0} max={Math.max(1, trace.points.length - 1)} step={1} onChange={(n) => { setPlaying(false); setIndex(n); }} />
      <Button onClick={() => setPlaying((p) => !p)}>{playing ? (en ? "Pause" : "Pausar") : (en ? "Play trajectory" : "Reproducir trayectoria")}</Button>
    </>}
    readouts={<>
      <Readout label={en ? "Iteration" : "Iteración"} value={String(chosen)} />
      <Readout label={en ? "Current θ, ψ" : "θ, ψ actuales"} value={`(${num(current[0], 3)}, ${num(current[1], 3)})`} />
      <Readout label={en ? "Distance to the origin" : "Distancia al origen"} value={num(Math.hypot(...current), 3)} />
      <Readout label={en ? "Field eigenvalue 1" : "Autovalor 1 del campo"} value={eigen ? formatEigen(eigen[0]) : (en ? "Undefined at the origin" : "No existe en el origen")} />
      <Readout label={en ? "Field eigenvalue 2" : "Autovalor 2 del campo"} value={eigen ? formatEigen(eigen[1]) : (en ? "Undefined at the origin" : "No existe en el origen")} />
      <Readout label={en ? "Update spectral radius" : "Radio espectral del paso"} value={rho === null ? (en ? "Undefined" : "No definido") : num(rho, 4)} emphasis />
    </>}>
    <Legend items={[
      { label: (en ? "Continuous field direction" : "Dirección del campo continuo"), color: 'var(--ink-3)', kind: 'arrow' },
      { label: (en ? "Discrete iterations" : "Iteraciones discretas"), color: 'var(--viz-1)', kind: 'line' },
      { label: (en ? "Drag the starting point" : "Inicio: arrastra"), color: 'var(--viz-2)', kind: 'dot' },
      { label: (en ? "Selected iteration" : "Iteración elegida"), color: 'var(--viz-3)', kind: 'dot' },
    ]} />
    <div style={{ maxWidth: 470, margin: '0 auto' }}>
      <Plot x={[-LIMIT, LIMIT]} y={[-LIMIT, LIMIT]} grid="major" xStep={1} yStep={1} ariaLabel={en ? "Dirac-GAN phase portrait and discrete trajectory" : "Retrato de fases y trayectoria discreta del Dirac-GAN"}>
        <g pointerEvents="none">
          {vectorArrows.map((arrow, i) => <Arrow key={i} from={arrow.start} to={arrow.end} color="var(--ink-3)" width={1} headSize={5} opacity={0.7} />)}
          <Curve points={trace.points.slice(0, chosen + 1)} color="var(--viz-1)" width={2} />
          <PointMark at={current} color="var(--viz-3)" r={5} />
          <PointMark at={[0, 0]} color="var(--ink)" r={3} />
        </g>
        <Draggable value={start} onChange={(p) => { setPlaying(false); setStart(clampPoint(p)); }} constrain={clampPoint} color="var(--viz-2)" r={7} name={en ? "starting point" : "punto inicial"} />
      </Plot>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', textAlign: 'center', margin: '0.25rem 0 0' }}>{en ? "Horizontal axis: θ. Vertical axis: ψ." : "Eje horizontal: θ; eje vertical: ψ."}</div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {en ? "The real Dirac mass is at 0 and the generated mass at θ, with linear logit ψx and a non-saturating generator. In the first four modes the field is (ψσ(−θψ), −θσ(θψ) − γψ), with γ = 0 except in R1. Gray arrows show the normalized local direction. The blue line joins the actual iterates. Alternation updates ψ before θ, while extragradient evaluates the field at a provisional point." : "Dirac real en 0 y falso en θ, logit lineal ψx y generador no saturante. En los cuatro primeros modos el campo es (ψσ(−θψ), −θσ(θψ) − γψ), con γ = 0 salvo en R1. Las flechas grises muestran solo la dirección local, normalizada; la línea azul une las iteraciones calculadas sin normalizar. El alternado actualiza primero ψ y luego θ; extragradiente evalúa el campo en un punto provisional."}
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {en ? 'The eigenvalues belong to the continuous field Jacobian at (0, 0). The spectral radius belongs to the discrete-step Jacobian there. A radius below one gives local linear stability and a radius above one gives local instability. A radius of one leaves the nonlinear behavior undecided. The trajectories use the full equations.' : 'Los autovalores pertenecen al jacobiano del campo continuo en (0, 0); el radio espectral pertenece al jacobiano de un paso discreto allí. Un radio menor que uno implica estabilidad local lineal, mayor que uno inestabilidad local; un radio igual a uno no decide el comportamiento no lineal. Las trayectorias mostradas usan las ecuaciones completas, no la linealización.'} {trace.escaped ? (en ? "Calculation stopped when the magnitude exceeded 1000. The curve can leave the visible plane." : "El cálculo se detuvo al superar magnitud 1000; la curva puede salir del plano visible.") : (en ? "The curve can leave the visible plane." : "La curva puede salir del plano visible.")}
    </p>
    {method === 'wgan-gp' && <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {en ? "This mode uses a linear Wasserstein critic and subtracts γ(|ψ|−1)²/2. The penalty is nondifferentiable at ψ = 0. The simulation chooses sign(0) = 0 as a convention. There is no ordinary Jacobian or ordinary eigenvalues at the origin, so the R1 local guarantee does not carry over." : "Aquí se cambia al crítico Wasserstein lineal y se resta γ(|ψ|−1)²/2. Su derivada no existe en ψ = 0: la simulación toma sign(0) = 0 como convenio, no como derivada. No hay jacobiano ni autovalores ordinarios en el origen; esta penalización no hereda la garantía local de R1."}
    </p>}
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>
      {en ? 'Model and analysis: Mescheder, Geiger, and Nowozin' : 'Modelo y análisis: Mescheder, Geiger y Nowozin'}, <a href="https://arxiv.org/abs/1801.04406" target="_blank" rel="noopener noreferrer">Which Training Methods for GANs do actually Converge?</a>{en ? ', Sections 2 and 3 and Appendix C. The figure shows a finite trajectory under the stated convention.' : ', secciones 2 y 3 y apéndice C. La visualización usa un número finito de pasos y el convenio señalado, no constituye una demostración de convergencia global.'}
    </p>
  </Widget>;
}
