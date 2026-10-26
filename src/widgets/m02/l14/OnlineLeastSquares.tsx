import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, Slider, Toggle, Readout, Legend, Player, LineChart, RichText, usePlot, useStepper, fmt } from '@/widgets/kit';
import { RLS_CHANGE, RLS_DELTA, RLS_T, rlsTrajectory, sci } from './lib';

/*
  Regresión que aprende punto a punto: mínimos cuadrados recursivos.
  Pregunta: ¿se puede mantener la recta de mínimos cuadrados al día sin resolver de nuevo el problema
  entero? Cada punto nuevo es una actualización de rango uno de XᵀX, así que Sherman-Morrison actualiza
  P = (XᵀX)⁻¹ en O(d²). En cada paso la recta coincide con la solución por lotes (lectura en vivo de la
  diferencia). El factor de olvido λ pondera los puntos viejos por λ^edad y permite seguir una relación
  que cambia a mitad del flujo.
*/

const C = {
  rls: 'var(--viz-2)',
  batch: 'var(--ink)',
  truth: 'var(--ink-3)',
  pts: 'var(--viz-1)',
  innov: 'var(--viz-8)',
  slope: 'var(--viz-2)',
  icpt: 'var(--viz-1)',
};

/** Puntos con opacidad λ^edad: lo que el estimador todavía «recuerda». */
function Points({ xs, ys, upto, lambda }: { xs: number[]; ys: number[]; upto: number; lambda: number }) {
  const { sx, sy } = usePlot();
  const out = [];
  // pesos λ^edad por productos sucesivos (Math.pow podría diferir en el último bit entre servidor y cliente)
  const wts = new Array<number>(upto + 1);
  let acc = 1;
  for (let i = upto; i >= 0; i--) {
    wts[i] = Math.round(acc * 1e4) / 1e4;
    acc *= lambda;
  }
  for (let i = 0; i <= upto; i++) {
    const w = wts[i];
    const cur = i === upto;
    out.push(
      <circle
        key={i}
        cx={sx(xs[i])}
        cy={sy(ys[i])}
        r={cur ? 5.5 : 3.6}
        fill={cur ? 'var(--viz-5)' : C.pts}
        fillOpacity={cur ? 1 : Math.max(0.07, 0.85 * w)}
        stroke="var(--viz-surface)"
        strokeWidth={cur ? 2 : 1}
      />,
    );
  }
  return <g>{out}</g>;
}

/**
 * Mínimos cuadrados recursivos con Sherman-Morrison: la recta se actualiza punto a punto, coincide con la
 * solución por lotes y, con olvido exponencial, sigue una relación que cambia con el tiempo.
 */
export default function OnlineLeastSquares() {
  const [lambda, setLambda] = useState(1);
  const [drift, setDrift] = useState(true);
  const traj = useMemo(() => rlsTrajectory(lambda, drift), [lambda, drift]);
  const stepper = useStepper(RLS_T, { interval: 160 });
  useEffect(() => {
    stepper.setStep(RLS_CHANGE + 24);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const s = Math.min(stepper.step, RLS_T - 1);
  const st = traj[s];
  const prev = s > 0 ? traj[s - 1].theta : ([0, 0] as [number, number]);
  const xs = useMemo(() => traj.map((p) => p.x), [traj]);
  const ys = useMemo(() => traj.map((p) => p.y), [traj]);

  const d0 = st.theta[0] - st.batch[0];
  const d1 = st.theta[1] - st.batch[1];
  const diff = Math.sqrt(d0 * d0 + d1 * d1);
  const trP = st.P[0][0] + st.P[1][1];

  const series = useMemo(
    () => [
      { name: 'pendiente estimada', points: traj.map((p, i) => [i + 1, p.theta[1]] as [number, number]), color: C.slope },
      { name: 'pendiente real', points: traj.map((p, i) => [i + 1, p.truth[1]] as [number, number]), color: 'var(--ink-2)', dashed: true },
      { name: 'ordenada estimada', points: traj.map((p, i) => [i + 1, p.theta[0]] as [number, number]), color: C.icpt },
      { name: 'ordenada real', points: traj.map((p, i) => [i + 1, p.truth[0]] as [number, number]), color: 'var(--ink-3)', dashed: true },
    ],
    [traj],
  );

  const reset = () => {
    setLambda(1);
    setDrift(true);
    stepper.setPlaying(false);
    stepper.setStep(RLS_CHANGE + 24);
  };

  return (
    <Widget
      onReset={reset}
      hint="Pulsa ▶ para que lleguen los puntos. Con la relación cambiante, compara $\lambda = 1$ con $\lambda \approx 0.93$."
      controls={
        <>
          <Slider label="Factor de olvido $\lambda$" value={lambda} min={0.8} max={1} step={0.005} onChange={setLambda} format={(v) => v.toFixed(3)} />
          <Toggle label={`Cambio en t = ${RLS_CHANGE}`} checked={drift} onChange={setDrift} />
        </>
      }
      readouts={
        <>
          <Readout label="Punto $t$" value={`${s + 1} de ${RLS_T}`} />
          <Readout label="Recta estimada" value={`y = ${fmt(st.theta[0], 2)} ${st.theta[1] < 0 ? '−' : '+'} ${fmt(Math.abs(st.theta[1]), 2)} x`} color={C.rls} />
          <Readout label="$\lVert \hat{\theta}_{\text{RLS}} - \hat{\theta}_{\text{lotes}} \rVert$" value={diff === 0 ? '0' : sci(diff, 1)} emphasis />
          <Readout label="Innovación $y_t - \hat{y}_t$" value={fmt(st.innov, 2)} color={C.innov} />
          <Readout label="Ganancia $\lVert \vb{g}_t \rVert$" value={fmt(Math.sqrt(st.gain[0] * st.gain[0] + st.gain[1] * st.gain[1]), 3)} />
          <Readout label="$\tr \mat{P}_t$" value={trP < 0.01 ? sci(trP, 2) : fmt(trP, 3)} />
          <Readout label="Memoria efectiva $1/(1-\lambda)$" value={lambda >= 0.9999 ? '∞' : `${(1 / (1 - lambda)).toFixed(0)} puntos`} />
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Player stepper={stepper} label={(k) => `t = ${k + 1}`} />
        <Plot x={[-1.15, 1.15]} y={[-2.3, 2.5]} equal={false} aspect={0.6} xLabel="x" yLabel="y" ticks>
          <FunctionGraph f={(x) => st.truth[0] + st.truth[1] * x} color={C.truth} width={1.4} dashed />
          <Points xs={xs} ys={ys} upto={s} lambda={lambda} />
          <FunctionGraph f={(x) => prev[0] + prev[1] * x} color={C.rls} width={1.4} opacity={0.35} />
          <Segment from={[st.x, st.pred]} to={[st.x, st.y]} color={C.innov} width={2.2} />
          <FunctionGraph f={(x) => st.theta[0] + st.theta[1] * x} color={C.rls} width={2.8} />
          <FunctionGraph f={(x) => st.batch[0] + st.batch[1] * x} color={C.batch} width={1.3} dashed />
        </Plot>
        <Legend
          items={[
            { label: 'RLS (Sherman-Morrison)', color: C.rls, kind: 'line' },
            { label: 'por lotes, resuelta de cero', color: C.batch, kind: 'dash' },
            { label: 'relación real', color: C.truth, kind: 'dash' },
            { label: 'punto nuevo', color: 'var(--viz-5)', kind: 'dot' },
            { label: 'su innovación', color: C.innov, kind: 'line' },
          ]}
        />
        <LineChart series={series} x={{ label: 'punto t', domain: [1, RLS_T] }} y={{ label: 'parámetro', domain: [-1.6, 1.6] }} height={190} marker={s + 1} />
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', lineHeight: 1.5 }}>
          <RichText text={`A priori $\\mat{P}_0 = \\mat{I}/\\delta$ con $\\delta = ${RLS_DELTA}$; la solución por lotes minimiza la misma suma ponderada, $\\sum_i \\lambda^{t-i}(y_i - \\vb{x}_i\\T\\theta)^2 + \\lambda^t\\delta\\lVert\\theta\\rVert^2$, resolviendo el sistema $2 \\times 2$ de cero en cada paso.`} />
        </div>
      </div>
    </Widget>
  );
}
