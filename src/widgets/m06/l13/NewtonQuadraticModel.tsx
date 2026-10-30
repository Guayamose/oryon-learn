import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  Arrow,
  Parametric,
  PointMark,
  Segmented,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { lse, rosenbrock, himmelblau, runMethod, quadModel, fnum, type Method, type Problem, type V2 } from './lib';

/*
  Interactivo 1 de m06-l13: saltar al mínimo del modelo.
  Pregunta: ¿qué hace Newton en cada iteración y qué pasa cuando el modelo cuadrático no es un cuenco?
  En cada iterado se dibuja el paraboloide de Taylor de segundo orden (curvas de nivel azules, que pasan por x_k) y el
  siguiente iterado es su punto estacionario. Con Himmelblau cerca del origen el modelo es una cúpula y Newton puro
  sube hasta la cima. El lector cambia a Newton amortiguado (retroceso con corrección del hessiano) o a región de
  confianza y ve cómo se arregla.
*/

type Key = 'lse' | 'rosen' | 'himmel';
const PROBS: Record<Key, Problem> = { lse, rosen: rosenbrock, himmel: himmelblau };
const LABEL: Record<Key, string> = { lse: 'Convexa', rosen: 'Rosenbrock', himmel: 'Himmelblau' };
const START: Record<Key, V2> = { lse: [-1.4, 1.1], rosen: [-1.2, 1], himmel: [0.4, 0.2] };
const MLABEL: Record<Method, string> = { pure: 'Puro', damped: 'Amortiguado', trust: 'Confianza', gd: 'Gradiente' };
const KIND_LABEL = { min: 'cuenco: el paso baja', saddle: 'silla: hay direcciones de bajada y de subida', max: 'cúpula: el «mínimo» del modelo es un máximo' } as const;

export default function NewtonQuadraticModel() {
  const [key, setKey] = useState<Key>('himmel');
  const [method, setMethod] = useState<Method>('pure');
  const [start, setStart] = useState<V2>(START.himmel);
  const [delta0, setDelta0] = useState(1);
  const [showModel, setShowModel] = useState(true);
  const narrow = useNarrow();
  const prob = PROBS[key];
  const win = prob.win!;

  const run = useMemo(
    () => runMethod(prob, method, start, { maxIter: 40, tol: 1e-9, alpha: 0.1, beta: 0.5, delta0, deltaMax: 6 }),
    [prob, method, start, delta0],
  );
  const total = run.steps.length;
  const stepper = useStepper(total, { interval: 1100 });
  const { step, setStep } = stepper;
  const k = Math.min(step, total - 1);
  const s = run.steps[k];
  const next = k + 1 < total ? run.steps[k + 1] : null;

  useEffect(() => setStep(0), [key, method, start, delta0, setStep]);

  const x: V2 = [s.x[0], s.x[1]];
  const qm = useMemo(() => quadModel(prob, x), [prob, x[0], x[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const inWin = (p: Vec2): Vec2 => [Math.max(win.x[0], Math.min(win.x[1], p[0])), Math.max(win.y[0], Math.min(win.y[1], p[1]))];
  const changeKey = (kk: Key) => {
    setKey(kk);
    setStart(START[kk]);
    if (kk === 'lse' && method === 'gd') setMethod('pure');
  };
  const reset = () => {
    setKey('himmel');
    setMethod('pure');
    setStart(START.himmel);
    setDelta0(1);
    setShowModel(true);
    stepper.reset();
  };

  // niveles del modelo: pasan por x_k (c = ±1) y se reparten a ambos lados del punto estacionario
  const modelLevels = useMemo(() => {
    if (!qm.stationary) return [] as number[];
    const w = Math.max(Math.abs(qm.f - qm.ms), 1e-6 * (1 + Math.abs(qm.f)));
    const c = [0.03, 0.12, 0.35, 0.7, 1, 1.7, 2.8, 4.5, 7, 11, 17];
    const out = qm.kind === 'min' ? c.map((v) => qm.ms + w * v) : qm.kind === 'max' ? c.map((v) => qm.ms - w * v) : [...c.map((v) => qm.ms + w * v), ...c.map((v) => qm.ms - w * v)];
    return out.sort((a, b) => a - b);
  }, [qm]);
  const modelFn = useMemo(
    () => (px: number, py: number) => {
      const dx = px - x[0];
      const dy = py - x[1];
      return qm.f + qm.g[0] * dx + qm.g[1] * dy + 0.5 * (qm.H[0][0] * dx * dx + 2 * qm.H[0][1] * dx * dy + qm.H[1][1] * dy * dy);
    },
    [qm, x[0], x[1]], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const pathSoFar = run.steps.slice(0, k + 1).map((q) => [q.x[0], q.x[1]] as Vec2);
  const target: V2 | null = next ? [next.x[0], next.x[1]] : null;
  const fNext = next ? next.f : NaN;
  const df = next ? fNext - s.f : NaN;
  const converged = !next && run.status === 'converged';
  const lastPt = run.steps[total - 1];
  const lastKind = quadModel(prob, [lastPt.x[0], lastPt.x[1]]).kind;

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (converged) {
    tone = lastKind === 'min' ? 'good' : 'warn';
    msg =
      lastKind === 'min'
        ? `Convergió en ${k} iteraciones: $\\norm{\\nabla f} < 10^{-9}$ y el hessiano es definido positivo, un mínimo local.`
        : `Terminó en un punto con $\\nabla f = 0$, pero el hessiano tiene autovalor mínimo $${fnum(lastPt.minEig)}$: es ${lastKind === 'max' ? 'un máximo local' : 'una silla'}, no un mínimo. Newton busca ceros del gradiente, no mínimos.`;
  } else if (run.status === 'diverged' && !next) {
    tone = 'warn';
    msg = 'El iterado se fue lejos de la región de interés: Newton puro no controla la longitud del paso.';
  } else if (!next && run.status === 'stalled' && method === 'pure') {
    tone = 'warn';
    msg = 'Newton puro se detuvo lejos del mínimo: en este iterado el hessiano es numéricamente singular y el sistema no tiene solución fiable. El salto completo lo llevó a una zona casi plana.';
  } else if (!next) {
    msg = 'La búsqueda terminó sin llegar a la tolerancia.';
  } else if (qm.kind !== 'min' && method === 'pure') {
    tone = 'warn';
    msg =
      qm.kind === 'max'
        ? `El modelo es una cúpula ($\\lambda_{\\min}(\\hess f) = ${fnum(qm.vals[0])}$): el paso de Newton va a su cima y ${df > 0 ? `$f$ sube ${fnum(df)}` : '$f$ cambia'}. El decremento $\\lambda^2 = \\nabla f\\T \\hess f^{-1} \\nabla f$ sale negativo.`
        : `El modelo es una silla ($\\lambda_{\\min} = ${fnum(qm.vals[0])}$): el punto estacionario del modelo no es un mínimo y el paso puede subir ($\\Delta f = ${fnum(df)}$).`;
  } else if (method === 'pure' && df > 0) {
    tone = 'warn';
    msg = `Aunque el modelo es un cuenco, el salto completo cae fuera de donde el modelo es fiable y $f$ sube ${fnum(df)}. Newton puro no comprueba que el paso mejore.`;
  } else if (method === 'damped') {
    msg =
      s.tau > 0
        ? `El hessiano no es definido positivo: se le suma $\\tau = ${fnum(s.tau)}$ en la diagonal (Cholesky con desplazamiento) y el retroceso elige $t = ${fnum(s.t)}$.`
        : s.t < 1
          ? `Paso de Newton con retroceso: $t = ${fnum(s.t)}$ (el paso completo no cumple Armijo). Es la fase amortiguada.`
          : 'Paso de Newton completo ($t = 1$) aceptado por Armijo: ya estás en la fase cuadrática o cerca.';
  } else if (method === 'trust') {
    msg =
      s.rho === undefined
        ? ''
        : s.accepted && s.rho < 0.25
          ? `Radio $\\Delta = ${fnum(s.delta ?? 0)}$, $\\rho = ${fnum(s.rho)}$: $f$ baja, así que el paso se acepta, pero mucho menos de lo prometido y el radio se encoge.`
        : s.accepted
          ? `Radio $\\Delta = ${fnum(s.delta ?? 0)}$, $\\rho = ${fnum(s.rho)}$: el modelo predijo bien, se acepta el paso${s.rho > 0.75 ? ' y el radio puede crecer' : ''}.`
          : `Radio $\\Delta = ${fnum(s.delta ?? 0)}$, $\\rho = ${fnum(s.rho)}$: el modelo no se fía a esta distancia, se rechaza el paso y el radio se encoge.`;
  } else {
    msg = `Modelo convexo con $\\lambda_{\\min} = ${fnum(qm.vals[0])}$: el paso de Newton lleva exactamente al mínimo del paraboloide.`;
  }

  const plotH = narrow ? 300 : 400;
  const stepArrowColor = 'var(--viz-2)';

  return (
    <Widget
      onReset={reset}
      hint="Pulsa ▶ para ver las iteraciones. Arrastra el punto azul para cambiar la salida. Con Himmelblau, Newton puro sube a una cima: prueba Amortiguado y Confianza."
      controls={
        <>
          <Segmented<Key>
            label="Función"
            value={key}
            onChange={changeKey}
            options={(Object.keys(PROBS) as Key[]).map((kk) => ({ value: kk, label: LABEL[kk] }))}
          />
          <Segmented<Method>
            label="Método"
            value={method}
            onChange={setMethod}
            options={(['pure', 'damped', 'trust'] as Method[]).map((m) => ({ value: m, label: MLABEL[m] }))}
          />
          {method === 'trust' && (
            <Slider label="Radio inicial $\Delta_0$" value={delta0} min={0.1} max={4} step={0.1} onChange={setDelta0} format={(v) => fnum(v, 2)} color="var(--viz-3)" />
          )}
          <Toggle label="Mostrar el modelo cuadrático" checked={showModel} onChange={setShowModel} />
        </>
      }
      readouts={
        <>
          <Readout label="Iteración $k$" value={`${k} de ${total - 1}`} emphasis />
          <Readout label="$f(\vb{x}_k)$" value={fnum(s.f)} />
          <Readout label="$\norm{\nabla f(\vb{x}_k)}$" value={fnum(s.gnorm)} />
          <Readout label="$\lambda_{\min}(\hess f)$" value={fnum(qm.vals[0])} color={qm.kind === 'min' ? undefined : 'var(--viz-8)'} />
          <Readout label="Decremento $\lambda^2$" value={method === 'trust' && s.gnorm < 1e-9 ? '0' : fnum(s.lam2)} />
          {method === 'damped' && <Readout label="Paso $t$ y $\tau$" value={`${fnum(s.t, 2)} y ${fnum(s.tau, 2)}`} />}
          {method === 'trust' && s.rho !== undefined && <Readout label="$\Delta$ y $\rho$" value={`${fnum(s.delta ?? 0, 2)} y ${fnum(s.rho, 2)}`} />}
          {next && <Readout label="Cambio de $f$ en este paso" value={fnum(df)} color={df > 0 ? 'var(--viz-8)' : undefined} />}
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={win.x} y={win.y} height={plotH} grid="major" onClick={(p) => setStart(inWin(p) as V2)} ariaLabel={`Curvas de nivel de ${LABEL[key]}, modelo cuadrático local e iterados de Newton`}>
            <Contours f={(a, b) => prob.f([a, b])} levels={prob.levels ?? []} color="var(--ink-3)" width={1.1} />
            {showModel && modelLevels.length > 0 && <Contours f={modelFn} levels={modelLevels} color="var(--viz-1)" width={1.7} resolution={110} />}
            {prob.minima.map((m, i) => (
              <PointMark key={i} at={m as Vec2} color="var(--ink-2)" r={4} hollow />
            ))}
            {method === 'trust' && s.delta !== undefined && <Parametric f={(t) => [x[0] + s.delta! * Math.cos(t), x[1] + s.delta! * Math.sin(t)]} color="var(--viz-3)" width={2.2} />}
            <Curve points={pathSoFar} color="var(--viz-8)" width={2} />
            {pathSoFar.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={2.8} />
            ))}
            {showModel && qm.stationary && <PointMark at={qm.stationary as Vec2} color="var(--viz-7)" r={6} hollow />}
            {target && <Arrow from={x} to={target} color={stepArrowColor} width={2.4} dashed={method === 'trust' && next !== null && next.x[0] === s.x[0] && next.x[1] === s.x[1]} />}
            <PointMark at={x} color="var(--viz-8)" r={5.5} />
            <Draggable value={start} onChange={(p) => setStart(inWin(p) as V2)} constrain={inWin} color="var(--viz-1)" r={7} label="x_0" labelOffset={[0, -16]} name="punto de partida" />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: 'curvas de nivel de $f$', color: 'var(--ink-3)', kind: 'line' },
                { label: 'modelo cuadrático en $\\vb{x}_k$', color: 'var(--viz-1)', kind: 'line' },
                { label: 'punto estacionario del modelo', color: 'var(--viz-7)', kind: 'dot' },
                { label: 'iterados', color: 'var(--viz-8)', kind: 'line' },
                { label: 'paso', color: stepArrowColor, kind: 'line' },
                ...(method === 'trust' ? [{ label: 'región de confianza', color: 'var(--viz-3)', kind: 'line' as const }] : []),
                { label: 'mínimos de $f$', color: 'var(--ink-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <Player stepper={stepper} label={(i) => `iteración ${i}`} />
        <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>
          <RichText text={`En $\\vb{x}_k$ el modelo es ${KIND_LABEL[qm.kind]}.`} />
        </div>
      </div>
    </Widget>
  );
}
