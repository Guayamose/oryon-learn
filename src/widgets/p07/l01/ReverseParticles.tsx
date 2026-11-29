import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2, rng } from '@/widgets/kit';
import { alpha, centers, exactScore, learnedScore, tMin, type Point } from './model';

type Method = 'sde' | 'ode' | 'ddpm';
type Score = 'exact' | 'learned';
type Prior = 'exact' | 'normal';
const count = 2000;
const M = 1000;                      // partículas y puntos de referencia que entran en la MMD²
const S = 52;                        // píxeles por unidad; el plano visible es [-4, 4]²

/** Trayectoria completa: snapshot k = estado tras k pasos, en un único Float64Array. */
function simulate(method: Method, score: Score, prior: Prior, steps: number): Float64Array {
  const random = rng(42), a = alpha(1), dt = (1 - tMin) / steps;
  const out = new Float64Array((steps + 1) * count * 2);
  const p = new Float64Array(count * 2);
  for (let j = 0; j < count; j++) {
    if (prior === 'exact') {
      const c = centers[random.int(0, 3)];
      p[2 * j] = Math.sqrt(a) * (c[0] + random.normal(0, .3)) + Math.sqrt(1 - a) * random.normal();
      p[2 * j + 1] = Math.sqrt(a) * (c[1] + random.normal(0, .3)) + Math.sqrt(1 - a) * random.normal();
    } else { p[2 * j] = random.normal(); p[2 * j + 1] = random.normal(); }
  }
  out.set(p, 0);
  const field = score === 'exact' ? exactScore : learnedScore;
  for (let i = 0; i < steps; i++) {
    const t = 1 - i * dt;
    const previous = alpha(t - dt), now = alpha(t), ratio = now / previous, b = 1 - ratio;
    const noise = method === 'sde' ? Math.sqrt(8 * dt) : method === 'ddpm' ? Math.sqrt(b * (1 - previous) / (1 - now)) : 0;
    for (let j = 0; j < count; j++) {
      const x = p[2 * j], y = p[2 * j + 1], s = field([x, y], t);
      if (method === 'ode') { p[2 * j] = x + 4 * (x + s[0]) * dt; p[2 * j + 1] = y + 4 * (y + s[1]) * dt; }
      else if (method === 'sde') { p[2 * j] = x + (4 * x + 8 * s[0]) * dt + noise * random.normal(); p[2 * j + 1] = y + (4 * y + 8 * s[1]) * dt + noise * random.normal(); }
      else { p[2 * j] = (x + b * s[0]) / Math.sqrt(ratio) + noise * random.normal(); p[2 * j + 1] = (y + b * s[1]) / Math.sqrt(ratio) + noise * random.normal(); }
    }
    out.set(p, (i + 1) * count * 2);
  }
  return out;
}

/** Muestra fija de la marginal exacta p_t, para la MMD². */
function reference(t: number): Float64Array {
  const random = rng(7), a = alpha(t), out = new Float64Array(2 * M);
  for (let j = 0; j < M; j++) {
    const c = centers[random.int(0, 3)];
    out[2 * j] = Math.sqrt(a) * (c[0] + random.normal(0, .3)) + Math.sqrt(1 - a) * random.normal();
    out[2 * j + 1] = Math.sqrt(a) * (c[1] + random.normal(0, .3)) + Math.sqrt(1 - a) * random.normal();
  }
  return out;
}

/** Estimador insesgado de MMD² con núcleo exp(-|x-y|²/2), como en la celda de la lección. */
function mmd2(x: Float64Array, offset: number, y: Float64Array) {
  const k = (u: Float64Array, i: number, v: Float64Array, j: number) =>
    Math.exp(-((u[i] - v[j]) ** 2 + (u[i + 1] - v[j + 1]) ** 2) / 2);
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
    if (i !== j) { xx += k(x, offset + 2 * i, x, offset + 2 * j); yy += k(y, 2 * i, y, 2 * j); }
    xy += k(x, offset + 2 * i, y, 2 * j);
  }
  return xx / (M * (M - 1)) + yy / (M * (M - 1)) - 2 * xy / (M * M);
}

export default function ReverseParticles({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<Method>('ode');
  const [score, setScore] = useState<Score>('exact');
  const [prior, setPrior] = useState<Prior>('exact');
  const [steps, setSteps] = useState(20);
  const [progress, setProgress] = useState(100);
  const path = useMemo(() => simulate(method, score, prior, steps), [method, score, prior, steps]);
  const completed = Math.round(steps * progress / 100);
  const time = 1 - completed * (1 - tMin) / steps;
  const offset = completed * count * 2;
  const discrepancy = useMemo(() => mmd2(path, offset, reference(time)), [path, offset, time]);
  const a = alpha(time), root = Math.sqrt(a), sd = Math.sqrt(1 - a + .09 * a);
  const points: Point[] = [];
  const share = [0, 0, 0, 0];
  let outside = 0;
  for (let j = 0; j < count; j++) {
    const x = path[offset + 2 * j], y = path[offset + 2 * j + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) { outside++; continue; }
    // modo más cercano entre los centros contraídos √ᾱ(t)·μ_k
    let best = 0, bestD = Infinity;
    centers.forEach(([u, z], k) => { const d = (x - root * u) ** 2 + (y - root * z) ** 2; if (d < bestD) { bestD = d; best = k; } });
    share[best]++;
    if (Math.abs(x) > 4 || Math.abs(y) > 4) outside++;
    else points.push([x, y]);
  }
  const shareText = share.map(c => String(Math.round(100 * c / count))).join(' · ');
  return <Widget locale={locale} hint={en ? 'Time runs backward from 1 to 0.002. With 20 steps, even the oracle distorts the modes. Increase the step count and compare the oracle and network using the same method.' : 'El tiempo retrocede de 1 a 0.002. Con 20 pasos el oráculo ya deforma los modos; súbelos y compara después el oráculo y la red con el mismo método.'}
    onReset={() => { setMethod('ode'); setScore('exact'); setPrior('exact'); setSteps(20); setProgress(100); }}
    controls={<>
      <Segmented label={en ? 'Sampler' : 'Muestreador'} value={method} onChange={setMethod} options={[
        { value: 'sde', label: 'SDE' }, { value: 'ode', label: en ? 'ODE' : 'EDO' }, { value: 'ddpm', label: 'DDPM' }]} />
      <Segmented label="Score" value={score} onChange={setScore} options={[
        { value: 'exact', label: en ? 'Exact' : 'Exacto' }, { value: 'learned', label: en ? 'Learned' : 'Aprendido' }]} />
      <Segmented label={en ? 'Start' : 'Inicio'} value={prior} onChange={setPrior} options={[
        { value: 'exact', label: en ? 'Exact p₁' : 'p₁ exacta' }, { value: 'normal', label: 'N(0, I)' }]} />
      <Slider label={en ? 'Integration steps' : 'Pasos de integración'} value={steps} min={10} max={200} step={10} onChange={setSteps} format={v => String(v)} />
      <Slider label={en ? 'Reverse progress (%)' : 'Progreso inverso (%)'} value={progress} min={0} max={100} step={1} onChange={setProgress} format={v => String(v)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Current time' : 'Tiempo actual'} value={num(time, 3)} emphasis />
      <Readout label={en ? 'Steps completed' : 'Pasos realizados'} value={String(completed)} />
      <Readout label={en ? 'MMD² against p_t' : 'MMD² frente a p_t'} value={num(discrepancy, 4)} emphasis />
      <Readout label={en ? 'Share by mode (%)' : 'Reparto por modo (%)'} value={shareText} />
      <Readout label={en ? 'Outside the displayed plane' : 'Fuera del plano mostrado'} value={String(outside)} />
    </>}>
    <svg viewBox="0 0 480 480" role="img" aria-label={en ? 'Particles generated by reverse diffusion and circles for components of the exact marginal' : 'Partículas generadas mediante difusión inversa y círculos de las componentes de la marginal exacta'} style={{ width: '100%', maxHeight: 480 }}>
      <defs><clipPath id="diffusion-particles-clip"><rect x="32" y="32" width="416" height="416" /></clipPath></defs>
      <rect x="32" y="32" width="416" height="416" fill="none" stroke="var(--line)" />
      <line x1="32" y1="240" x2="448" y2="240" stroke="var(--axis)" />
      <line x1="240" y1="32" x2="240" y2="448" stroke="var(--axis)" />
      <g clipPath="url(#diffusion-particles-clip)" fill="var(--viz-1)" opacity=".5">
        {points.map(([x, y], i) => <circle key={i} cx={r2(240 + S * x)} cy={r2(240 - S * y)} r="2.1" />)}
      </g>
      <g clipPath="url(#diffusion-particles-clip)" fill="none" stroke="var(--viz-2)" strokeWidth="1.8" strokeDasharray="5 4">
        {centers.map(([u, z], k) => <circle key={k} cx={r2(240 + S * root * u)} cy={r2(240 - S * root * z)} r={r2(2 * S * sd)} />)}
      </g>
      <text x="32" y="466" fill="var(--ink-2)" fontSize="14" textAnchor="middle">−4</text>
      <text x="448" y="466" fill="var(--ink-2)" fontSize="14" textAnchor="middle">4</text>
      <text x="452" y="236" fill="var(--ink-2)" fontSize="14">x₁</text>
      <text x="246" y="26" fill="var(--ink-2)" fontSize="14">x₂</text>
    </svg>
    <Legend items={[
      { label: en ? '2000 particles (fixed seed)' : '2000 partículas (semilla fija)', color: 'var(--viz-1)', kind: 'dot' },
      { label: en ? 'Components of p_t: two-standard-deviation circle' : 'Componentes de p_t: círculo de dos desviaciones', color: 'var(--viz-2)', kind: 'dash' },
    ]} />
  </Widget>;
}
