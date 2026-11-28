import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { weights, starts } from './weights';

type Stage = '0' | '1' | '2';
type Point = [number, number];

const REF_STEPS = 128;
const SPAN = 3.2; // semiancho del plano en unidades de datos
const C = 240;
const K = 200 / SPAN;
const centers: Point[] = [[2, 0], [-2, 0], [0, 2], [0, -2]];
const sx = (x: number) => r2(C + K * x);
const sy = (y: number) => r2(C - K * y);

function velocity(stage: Stage, x: Point, t: number): Point {
  const [w1, b1, w2, b2] = weights[Number(stage)] as [number[][], number[], number[][], number[]];
  const f = [x[0], x[1], t, Math.sin(Math.PI * t), Math.cos(Math.PI * t)];
  let a = b2[0], b = b2[1];
  for (let j = 0; j < b1.length; j++) {
    let z = b1[j];
    for (let i = 0; i < 5; i++) z += f[i] * w1[i][j];
    const h = Math.tanh(z);
    a += h * w2[j][0];
    b += h * w2[j][1];
  }
  return [a, b];
}

/** Euler con n pasos desde x0, evaluando al inicio de cada intervalo, como la celda. */
function path(stage: Stage, x0: Point, n: number): Point[] {
  const out: Point[] = [x0];
  let x: Point = x0;
  for (let i = 0; i < n; i++) {
    const v = velocity(stage, x, i / n);
    x = [x[0] + v[0] / n, x[1] + v[1] / n];
    out.push(x);
  }
  return out;
}

/** Media sobre inicios de la media temporal de |v_i - cuerda|², como «desviación de velocidad» en la celda. */
function dispersion(paths: Point[][]): number {
  let total = 0;
  for (const p of paths) {
    const n = p.length - 1;
    const cx = p[n][0] - p[0][0], cy = p[n][1] - p[0][1];
    let s = 0;
    for (let i = 0; i < n; i++) {
      const vx = (p[i + 1][0] - p[i][0]) * n - cx;
      const vy = (p[i + 1][1] - p[i][1]) * n - cy;
      s += vx * vx + vy * vy;
    }
    total += s / n;
  }
  return total / paths.length;
}

const line = (p: Point[]) => p.map(([x, y]) => sx(x) + ',' + sy(y)).join(' ');

export default function FlowStraightening({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [stage, setStage] = useState<Stage>('0');
  const [steps, setSteps] = useState(1);
  const [progress, setProgress] = useState(100);

  const reference = useMemo(() => starts.map((s) => path(stage, s, REF_STEPS)), [stage]);
  const coarse = useMemo(() => starts.map((s) => path(stage, s, steps)), [stage, steps]);
  const dev = useMemo(() => dispersion(reference), [reference]);
  const k = Math.round((steps * progress) / 100);
  const error =
    coarse.reduce((acc, p, i) => {
      const e = p[steps], r = reference[i][REF_STEPS];
      return acc + Math.hypot(e[0] - r[0], e[1] - r[1]);
    }, 0) / starts.length;

  return (
    <Widget
      hint={en ? "With the initial network and one step, almost everything falls to the center. Switch to Reflow 1 with one step, then increase the steps." : "Con la red inicial y 1 paso, casi todo cae al centro. Cambia a Reflow 1 con 1 paso, y después sube los pasos."}
      onReset={() => { setStage('0'); setSteps(1); setProgress(100); }}
      controls={<>
        <Segmented label={en ? "Network" : "Red"} value={stage} onChange={setStage} options={[
          { value: '0', label: en ? 'Initial' : 'Inicial' }, { value: '1', label: 'Reflow 1' }, { value: '2', label: 'Reflow 2' }]} />
        <Slider label={en ? "Euler steps (NFE)" : "Pasos de Euler (NFE)"} value={steps} min={1} max={32} step={1} onChange={setSteps} format={(v) => String(v)} />
        <Slider label={en ? "Integration progress (%)" : "Progreso de la integración (%)"} value={progress} min={0} max={100} step={1} onChange={setProgress} format={(v) => String(v)} />
      </>}
      readouts={<>
        <Readout label={en ? "Mean final error versus 128 steps" : "Error medio final frente a 128 pasos"} value={num(error, 3)} emphasis />
        <Readout label={en ? "Velocity deviation (128 steps)" : "Desviación de velocidad (128 pasos)"} value={num(dev, 4)} />
        <Readout label={en ? "Displayed step" : "Paso mostrado"} value={k + (en ? ' of ' : ' de ') + steps} />
      </>}
    >
      <svg viewBox="0 0 480 480" role="img" aria-label={en ? "Sixty-four flow trajectories in the plane, with coarse Euler and a 128-step reference" : "Sesenta y cuatro trayectorias del flujo en el plano, con Euler grueso y referencia de 128 pasos"} style={{ width: '100%', maxHeight: 480, display: 'block' }}>
        <defs>
          <clipPath id="p07l07-clip"><rect x="20" y="20" width="440" height="440" /></clipPath>
        </defs>
        <line x1="20" y1={C} x2="460" y2={C} stroke="var(--line-strong)" />
        <line x1={C} y1="20" x2={C} y2="460" stroke="var(--line-strong)" />
        {[-3, -2, -1, 1, 2, 3].map((v) => (
          <g key={v}>
            <line x1={sx(v)} y1={C - 4} x2={sx(v)} y2={C + 4} stroke="var(--ink-3)" />
            {Math.abs(v) > 1 && <text x={sx(v)} y={C + 17} textAnchor="middle" fill="var(--ink-3)" fontSize="11">{v}</text>}
            <line x1={C - 4} y1={sy(v)} x2={C + 4} y2={sy(v)} stroke="var(--ink-3)" />
            {Math.abs(v) > 1 && <text x={C - 8} y={sy(v) + 4} textAnchor="end" fill="var(--ink-3)" fontSize="11">{v}</text>}
          </g>
        ))}
        <g clipPath="url(#p07l07-clip)">
          {centers.map(([x, y]) => (
            <circle key={x + ',' + y} cx={sx(x)} cy={sy(y)} r={r2(0.6 * K)} fill="var(--viz-3)" fillOpacity="0.16" stroke="var(--viz-3)" strokeWidth="1.5" />
          ))}
          {reference.map((p, i) => (
            <polyline key={'r' + i} points={line(p)} fill="none" stroke="var(--ink-3)" strokeDasharray="4 3" strokeWidth="1" />
          ))}
          {coarse.map((p, i) => (
            <polyline key={'c' + i} points={line(p.slice(0, k + 1))} fill="none" stroke="var(--viz-1)" strokeWidth="1.6" strokeOpacity="0.85" />
          ))}
          {starts.map(([x, y], i) => (
            <circle key={'s' + i} cx={sx(x)} cy={sy(y)} r="2.2" fill="none" stroke="var(--ink-2)" strokeWidth="1" />
          ))}
          {coarse.map((p, i) => (
            <circle key={'e' + i} cx={sx(p[k][0])} cy={sy(p[k][1])} r="3" fill="var(--viz-1)" />
          ))}
        </g>
        <text x="452" y={C - 8} textAnchor="end" fill="var(--ink-2)" fontSize="13">x₁</text>
        <text x={C + 8} y="32" fill="var(--ink-2)" fontSize="13">x₂</text>
      </svg>
      <Legend items={[
        { label: en ? 'Euler with selected steps' : 'Euler con los pasos elegidos', color: 'var(--viz-1)' },
        { label: en ? 'Reference: 128-step Euler' : 'Referencia: Euler de 128 pasos', color: 'var(--ink-3)', kind: 'dash' },
        { label: en ? 'Data modes (radius 2σ)' : 'Modos de los datos (radio 2σ)', color: 'var(--viz-3)', kind: 'area' },
        { label: en ? 'Initial noise' : 'Ruido inicial', color: 'var(--ink-2)', kind: 'dot' },
      ]} />
    </Widget>
  );
}
