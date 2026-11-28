import { useMemo, useState } from 'react';
import { Widget, Plot, Contours, Curve, PointMark, Draggable, Slider, Readout, LineChart, Player, useStepper, Legend, Callout, RichText, fmt, type Vec2 } from '@/widgets/kit';

const STEPS = 40;

/**
 * Descenso por gradiente sobre una cuadrática mal condicionada: f(x, y) = (a x² + y²) / 2.
 * El usuario elige el punto inicial y la tasa de aprendizaje y ve el zigzag y la divergencia cuando η > 2/a.
 */
export default function GradientDescentDemo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [a, setA] = useState(8);
  const [eta, setEta] = useState(0.2);
  const [x0, setX0] = useState<Vec2>([-3.2, 2.2]);
  const f = useMemo(() => (x: number, y: number) => 0.5 * (a * x * x + y * y), [a]);
  const path = useMemo(() => {
    const pts: Vec2[] = [x0];
    for (let k = 0; k < STEPS; k++) {
      const [x, y] = pts[pts.length - 1];
      const nx = x - eta * a * x;
      const ny = y - eta * y;
      if (!Number.isFinite(nx) || Math.abs(nx) > 1e6) break;
      pts.push([nx, ny]);
    }
    return pts;
  }, [x0, eta, a]);
  const stepper = useStepper(path.length, { interval: 220, startAtEnd: true });
  const k = Math.min(stepper.step, path.length - 1);
  const levels = useMemo(() => [0.05, 0.2, 0.5, 1, 2, 4, 8, 16, 32, 64], []);
  const losses = path.map((p, i) => [i, Math.max(1e-12, f(p[0], p[1]))] as [number, number]);
  const diverges = eta > 2 / a;

  return (
    <Widget
      locale={locale}
      hint={en ? "Drag the starting point. Try $\\eta$ just above and below $2/a$." : "Arrastra el punto inicial. Prueba $\\eta$ justo por encima y por debajo de $2/a$."}
      controls={
        <>
          <Slider label={en ? "Learning rate $\\eta$" : "Tasa de aprendizaje $\\eta$"} value={eta} min={0.01} max={0.4} step={0.005} onChange={setEta} format={(v) => v.toFixed(3)} />
          <Slider label={en ? "Curvature $a$" : "Curvatura $a$"} value={a} min={1} max={20} step={0.5} onChange={setA} format={(v) => v.toFixed(1)} />
          <Player stepper={stepper} label={(s) => `iter. ${s}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$f(\vb{x}_k)$" value={fmt(f(path[k][0], path[k][1]), 3)} emphasis />
          <Readout label={en ? "Threshold $2/a$" : "Umbral $2/a$"} value={fmt(2 / a, 3)} />
          {diverges ? (
            <Callout tone="warn">
              <RichText text={en ? "$\\eta > 2/a$: the $x$ component oscillates with growing amplitude." : "$\\eta > 2/a$: la componente $x$ oscila con amplitud creciente."} />
            </Callout>
          ) : (
            <Callout tone="good">
              <RichText text={en ? "Converges: $\\abs{1 - \\eta a} < 1$." : "Converge: $\\abs{1 - \\eta a} < 1$."} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ padding: '2px 4px 8px' }}>
        <Legend items={[{ label: en ? 'descent trajectory' : 'trayectoria del descenso', color: 'var(--viz-2)', kind: 'line' }, { label: en ? 'level curves of $f$' : 'curvas de nivel de $f$', color: 'var(--viz-1)', kind: 'line' }]} />
      </div>
      <Plot x={[-4, 4]} y={[-3, 3]} ariaLabel={en ? "Level curves and gradient descent trajectory" : "Curvas de nivel y trayectoria del descenso por gradiente"}>
        <Contours f={f} levels={levels} color={(_, i) => `color-mix(in srgb, var(--viz-1) ${30 + i * 7}%, var(--viz-grid))`} width={1.1} />
        <Curve points={path.slice(0, k + 1)} color="var(--viz-2)" width={2} />
        {path.slice(1, k + 1).map((p, i) => (
          <PointMark key={i} at={p} r={3} color="var(--viz-2)" />
        ))}
        <PointMark at={[0, 0]} r={4} color="var(--ink-2)" hollow label="\vb{x}^*" />
        <Draggable value={x0} onChange={(p) => { setX0(p); stepper.setStep(STEPS); }} color="var(--viz-2)" label="\vb{x}_0" snap={0.1} name={en ? "starting point" : "punto inicial"} />
      </Plot>
      <div style={{ padding: '10px 4px 0' }}>
        <LineChart series={[{ name: en ? 'loss' : 'pérdida', points: losses.slice(0, k + 1) }]} y={{ log: true, label: 'f(x_k)' }} x={{ label: en ? 'iteration' : 'iteración', domain: [0, STEPS] }} height={170} />
      </div>
    </Widget>
  );
}
