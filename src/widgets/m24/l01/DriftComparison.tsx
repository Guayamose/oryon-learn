import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, Plot, Curve, Legend, Button, num, rng, type Vec2 } from '@/widgets/kit';

/** Compara un error de acción sesgado y otro aleatorio con el mismo cuadrado. */
export default function DriftComparison({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [error, setError] = useState(0.04);
  const [steps, setSteps] = useState(40);
  const [seed, setSeed] = useState(5);
  const paths = useMemo(() => {
    let biased = 0, random = 0;
    const generator = rng(seed);
    const a: [number, number][] = [[0, 0]], b: [number, number][] = [[0, 0]];
    for (let t = 0; t < steps; t++) {
      biased += error;
      random += (generator.uniform() < 0.5 ? error : -error);
      a.push([t + 1, biased]); b.push([t + 1, random]);
    }
    return { a, b };
  }, [error, steps, seed]);
  const ring = (radius: number): Vec2[] => Array.from({ length: 101 }, (_, i) => {
    const angle = 2 * Math.PI * i / 100;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const trajectory = (p: [number, number][]): Vec2[] => {
    const firstExit = p.findIndex(([, x]) => Math.abs(x) >= 1);
    return p.slice(0, firstExit < 0 ? undefined : firstExit + 1).map(([t, x]) => {
    const angle = 2 * Math.PI * t / steps;
    return [(3 + x) * Math.cos(angle), (3 + x) * Math.sin(angle)];
    });
  };
  return <Widget layout="bottom" hint={english ? 'Both sequences have equal squared error at every step. Change the horizon, magnitude or sample; noise can also leave the lane.' : 'Las dos secuencias tienen igual error cuadrático en cada paso. Cambia horizonte, amplitud o muestra; el ruido también puede salir del carril.'} onReset={() => { setError(0.04); setSteps(40); setSeed(5); }}
    controls={<><Slider label={english ? 'Error magnitude' : 'Magnitud del error'} value={error} min={0.01} max={0.1} step={0.01} onChange={setError} /><Slider label={english ? 'Horizon' : 'Horizonte'} value={steps} min={2} max={80} step={2} onChange={setSteps} /><Button onClick={() => setSeed(seed + 1)}>{english ? 'New sample' : 'Nueva muestra'}</Button></>}
    readouts={<><Readout label={english ? 'MSE of both' : 'ECM de ambas'} value={num(error * error, 4)} /><Readout label={english ? 'Final biased deviation' : 'Desvío sesgado final'} value={num(paths.a[steps][1], 2)} /><Readout label={english ? 'Final random deviation' : 'Desvío aleatorio final'} value={num(paths.b[steps][1], 2)} /></>}>
    <Legend items={[{ label: english ? 'Constant bias' : 'Sesgo constante', color: 'var(--viz-1)', kind: 'line' }, { label: english ? 'Random signs' : 'Signos aleatorios', color: 'var(--viz-2)', kind: 'line' }, { label: english ? 'Lane boundaries' : 'Bordes del carril', color: 'var(--ink-2)', kind: 'dash' }]} />
    <Plot x={[-5, 5]} y={[-5, 5]} grid={false} axes={false} height={280} ariaLabel={english ? 'Circular track and two radial-deviation trajectories' : 'Circuito circular y dos trayectorias de desvío radial'}>
      <Curve points={ring(2)} color="var(--ink-2)" dashed />
      <Curve points={ring(4)} color="var(--ink-2)" dashed />
      <Curve points={trajectory(paths.a)} color="var(--viz-1)" width={2.5} />
      <Curve points={trajectory(paths.b)} color="var(--viz-2)" width={2.5} />
    </Plot>
    <LineChart series={[{ name: english ? 'Constant bias' : 'Sesgo constante', points: paths.a, color: 'var(--viz-1)' }, { name: english ? 'Random signs' : 'Signos aleatorios', points: paths.b, color: 'var(--viz-2)' }, { name: english ? 'Outer boundary' : 'Borde exterior', points: [[0, 1], [steps, 1]], color: 'var(--ink-2)', dashed: true }, { name: english ? 'Inner boundary' : 'Borde interior', points: [[0, -1], [steps, -1]], color: 'var(--ink-3)', dashed: true }]} x={{ label: english ? 'step' : 'paso' }} y={{ label: english ? 'lateral deviation' : 'desvío lateral' }} height={220} />
  </Widget>;
}
