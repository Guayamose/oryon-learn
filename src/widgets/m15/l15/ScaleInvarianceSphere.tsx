import { useMemo, useState } from 'react';
import { Arrow3D, Curve3D, Points3D, Scene3D } from '@/widgets/kit/Scene3D';
import { Legend, Readout, Slider, Widget, num, r2, useThemeTokens, useWidth } from '@/widgets/kit';
import type { Vec3 } from '@/widgets/kit';

const STEPS = 120;
const TARGET: Vec3 = [0, 0, 1];
const INITIAL: Vec3 = [Math.SQRT1_2, Math.SQRT1_2, 0];
const SPHERE_RINGS: Vec3[][] = [
  ...[-0.5, 0, 0.5].map(z => Array.from({ length: 65 }, (_, i): Vec3 => {
    const angle = 2 * Math.PI * i / 64, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(angle), r * Math.sin(angle), z];
  })),
  ...[0, 1, 2, 3].map(k => Array.from({ length: 65 }, (_, i): Vec3 => {
    const angle = 2 * Math.PI * i / 64, azimuth = Math.PI * k / 4;
    return [Math.sin(angle) * Math.cos(azimuth), Math.sin(angle) * Math.sin(azimuth), Math.cos(angle)];
  })),
];
type State = { w: Vec3; u: Vec3; radius: number; loss: number; h: number; angle: number };
const norm = (v: Vec3) => Math.hypot(...v);
const mul = (v: Vec3, c: number): Vec3 => [c * v[0], c * v[1], c * v[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Descenso discreto exacto para L(w)=1−(w/‖w‖)·a; no hay ruido de minibatch. */
function trajectory(radius: number, eta: number, lambda: number): State[] {
  let w = mul(INITIAL, radius);
  const result: State[] = [];
  for (let t = 0; t <= STEPS; t++) {
    const r = norm(w), u = mul(w, 1 / r), dot = u[2];
    const tangent = add(TARGET, mul(u, -dot));
    const h = norm(tangent), q = 1 - eta * lambda;
    result.push({ w, u, radius: r, loss: 1 - dot, h, angle: Math.atan2(eta * h, q * r * r) });
    w = add(mul(w, q), mul(tangent, eta / r));
  }
  return result;
}

/** Muestra invariancia radial y las trayectorias discretas sobre la esfera. */
export default function ScaleInvarianceSphere({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [radius, setRadius] = useState(1);
  const [eta, setEta] = useState(0.2);
  const [lambda, setLambda] = useState(0.05);
  const [step, setStep] = useState(4);
  const [rayScale, setRayScale] = useState(2);
  const trajectories = useMemo(() => [trajectory(radius, eta, 0), trajectory(radius, eta, lambda)], [radius, eta, lambda]);
  const [plain, decay] = trajectories.map(t => t[step]);
  const tangent = add(TARGET, mul(decay.u, -decay.u[2]));
  const tangentArrow = add(decay.u, mul(tangent, 0.7));
  const colors = useThemeTokens();
  const [chartRef, width] = useWidth<HTMLDivElement>(320);
  const height = 190, left = 48, right = 16, top = 12, bottom = 38;
  const maximum = Math.max(...trajectories.flatMap(tr => tr.map(s => s.radius))) * 1.05;
  const sx = (t: number) => left + (width - left - right) * t / STEPS;
  const sy = (r: number) => top + (height - top - bottom) * (1 - r / maximum);
  const paths = trajectories.map(tr => tr.map((s, t) => `${t ? 'L' : 'M'}${r2(sx(t))},${r2(sy(s.radius))}`).join(' '));
  const radialEquilibrium = decay.h > 0 ? Math.pow(eta * decay.h ** 2 / (2 * lambda - eta * lambda ** 2), 0.25) : 0;
  const fmt = (v: number) => v > 0 && v < 0.0001 ? v.toExponential(2) : num(v, 4);

  return <Widget layout="bottom"
    hint={en ? 'Change radius, decay, and step; drag the sphere to rotate it.' : 'Cambia el radio, el decay y el paso; arrastra la esfera para girarla.'}
    onReset={() => { setRadius(1); setEta(0.2); setLambda(0.05); setStep(4); setRayScale(2); }}
    controls={<>
      <Slider label={en ? 'Initial radius' : 'Radio inicial'} min={0.5} max={2} step={0.1} value={radius} onChange={setRadius} format={v => num(v, 1)} />
      <Slider label="Learning rate η" min={0.02} max={0.3} step={0.01} value={eta} onChange={setEta} format={v => num(v, 2)} />
      <Slider label="Weight decay λ" min={0.01} max={0.1} step={0.01} value={lambda} onChange={setLambda} format={v => num(v, 2)} />
      <Slider label={en ? 'Step' : 'Paso'} min={0} max={STEPS} step={1} value={step} onChange={setStep} />
      <Slider label={en ? 'Positive ray factor c' : 'Factor positivo del rayo c'} min={0.5} max={3} step={0.1} value={rayScale} onChange={setRayScale} format={v => num(v, 1)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Loss of w and c·w' : 'Pérdida de w y c·w'} value={fmt(decay.loss)} emphasis />
      <Readout label={en ? 'Radius without decay' : 'Radio sin decay'} value={fmt(plain.radius)} color="var(--viz-1)" />
      <Readout label={en ? 'Radius with decay' : 'Radio con decay'} value={fmt(decay.radius)} color="var(--viz-2)" />
      <Readout label={en ? '‖gradient at w‖' : '‖gradiente en w‖'} value={fmt(decay.h / decay.radius)} />
      <Readout label={en ? '‖gradient at c·w‖' : '‖gradiente en c·w‖'} value={fmt(decay.h / (rayScale * decay.radius))} />
      <Readout label={en ? 'Next angle with decay' : 'Ángulo siguiente con decay'} value={fmt(decay.angle * 180 / Math.PI) + '°'} />
      <Readout label={en ? 'Instantaneous equilibrium radius' : 'Radio de equilibrio instantáneo'} value={fmt(radialEquilibrium)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}>{en ? 'In fixed batch X = ' : 'En el lote fijo X = '}{'{±√3 e₁, ±√3 e₂, ±√3 e₃}'}, {en ? 'the mean of Xw is zero and its variance is ‖w‖². With ε = 0, γ = 1 and β = 0, normalized output depends only on u = w/‖w‖. The chosen loss is L = 1 − u·a, with a = (0, 0, 1).' : 'la media de Xw es cero y su varianza es ‖w‖². Con ε = 0, γ = 1 y β = 0, la salida normalizada solo depende de u = w/‖w‖. La pérdida elegida es L = 1 − u·a, con a = (0, 0, 1).'}</p>
      <Legend items={[{ label: en ? 'Without decay' : 'Sin decay', color: 'var(--viz-1)', kind: 'line' }, { label: en ? 'With decay' : 'Con decay', color: 'var(--viz-2)', kind: 'line' }, { label: en ? 'Tangent descent direction' : 'Dirección de descenso tangente', color: 'var(--viz-3)', kind: 'line' }]} />
      <Scene3D height={310} camera={[2.4, -3.2, 2.2]} extent={1} grid={false} ariaLabel={en ? 'Sphere of directions: trajectories with and without decay and tangent descent direction' : 'Esfera de direcciones: trayectorias con y sin decay, y dirección tangente de descenso'}>
        {SPHERE_RINGS.map((points, i) => <Curve3D key={i} points={points} color={colors.ink3} width={1} />)}
        {step > 0 && <Curve3D points={trajectories[0].slice(0, step + 1).map(s => s.u)} color={colors.viz[0]} width={3} />}
        {step > 0 && <Curve3D points={trajectories[1].slice(0, step + 1).map(s => s.u)} color={colors.viz[1]} width={3} />}
        <Points3D points={[plain.u]} color={colors.viz[0]} size={0.075} />
        <Points3D points={[decay.u]} color={colors.viz[1]} size={0.075} />
        <Arrow3D from={decay.u} to={tangentArrow} color={colors.viz[2]} width={0.025} />
        <Arrow3D to={TARGET} color={colors.viz[3]} width={0.025} />
      </Scene3D>
      <p style={{ fontSize: 'var(--text-xs)', margin: '0.2rem 0 0.6rem' }}>{en ? 'The sphere represents unit directions, not weight radii. The vector from the origin points to target a; the tangent arrow shows descent for the state with decay. The trajectories may overlap.' : 'La esfera representa direcciones unitarias, no radios de los pesos. El vector desde el origen apunta al objetivo a; la flecha tangente indica descenso para el estado con decay. Las dos trayectorias pueden solaparse.'}</p>
      <strong style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>{en ? 'Actual weight norm over steps' : 'Norma real de los pesos durante los pasos'}</strong>
      <div ref={chartRef} style={{ width: '100%', minWidth: 0 }}>
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={en ? 'Weight radius with and without decay versus step' : 'Radio de los pesos con y sin decay en función del paso'} style={{ display: 'block', width: '100%', height: 'auto' }}>
          {[0, 0.5, 1].map(f => <g key={f}><line x1={left} x2={width-right} y1={r2(sy(f*maximum))} y2={r2(sy(f*maximum))} stroke="var(--line)" /><text x={left-7} y={r2(sy(f*maximum)+4)} textAnchor="end" fill="var(--ink-2)" fontSize={11}>{num(f*maximum, 2)}</text></g>)}
          {[0, 60, 120].map(t => <text key={t} x={r2(sx(t))} y={height-bottom+16} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{t}</text>)}
          {paths.map((path, i) => <path key={i} d={path} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth={2.5} />)}
          <line x1={r2(sx(step))} x2={r2(sx(step))} y1={top} y2={height-bottom} stroke="var(--ink-3)" strokeDasharray="3 3" />
          <text x={r2((left+width-right)/2)} y={height-3} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{en ? 'SGD step' : 'Paso de SGD'}</text>
        </svg>
      </div>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.4rem 0' }}>{en ? 'With h = ‖a − (u·a)u‖ and q = 1 − ηλ, the step is w′ = qw + (η/‖w‖)[a − (u·a)u]. Orthogonality gives ‖w′‖² = q²‖w‖² + η²h²/‖w‖². The displayed angle is the exact next step, not the approximation ηh/‖w‖².' : 'Con h = ‖a − (u·a)u‖ y q = 1 − ηλ, el paso es w′ = qw + (η/‖w‖)[a − (u·a)u]. La ortogonalidad da ‖w′‖² = q²‖w‖² + η²h²/‖w‖². El ángulo mostrado corresponde al próximo paso exacto, no a la aproximación ηh/‖w‖².'}</p>
      <p style={{ fontSize: 'var(--text-sm)', margin: '0.4rem 0 0' }}>{en ? 'The instantaneous equilibrium radius satisfies r⁴ = ηh²/(2λ − ηλ²): it equates radii before and after a step if h is frozen. Here h changes during learning; at the target h tends to zero and decay keeps reducing the radius. This simulation uses the fixed full batch, without momentum or noise. With ε > 0 or fixed evaluation statistics invariance is no longer exact; w = 0 is undefined.' : 'El radio de equilibrio instantáneo satisface r⁴ = ηh²/(2λ − ηλ²): iguala el radio antes y después de un paso si se congela h. Aquí h cambia al aprender; al alcanzar el objetivo, h tiende a cero y el decay sigue reduciendo el radio. Esta simulación usa el lote completo fijo, sin momentum y sin ruido. Con ε > 0 o estadísticas de evaluación fijas la invariancia deja de ser exacta; w = 0 no está definido.'}</p>
    </div>
  </Widget>;
}
