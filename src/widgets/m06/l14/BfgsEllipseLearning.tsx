import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  Arrow,
  Parametric,
  PointMark,
  Draggable,
  Segmented,
  Slider,
  Readout,
  Callout,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  RichText,
  type Vec2,
} from '@/widgets/kit';
import { expFmt, bfgsRun2, gdRun2, quadraticProb, rosenProb, eigSym2, inv2, dot, norm, fnum, type Vec, type M2, type Prob2 } from './lib';
import ClientOnly from './ClientOnly';

/*
  Interactivo 2 de m06-l14: BFGS aprende la curvatura.
  Pregunta: ¿cómo consigue BFGS, sin calcular nunca el hessiano, que su dirección acabe siendo la de Newton?
  Izquierda: curvas de nivel, trayectoria y tres direcciones desde el iterado (máxima pendiente, BFGS, Newton).
  Derecha: la elipse {v : v^T M v = λ_ref} del hessiano real (gris) frente a la de la aproximación B_k = H_k^{-1} (azul).
  En una cuadrática, la ecuación secante hace que las dos elipses pasen por el mismo punto en la dirección del último
  paso s_{k-1} (marcado en rojo). Abajo, ||∇f|| de BFGS frente al descenso por gradiente con la misma búsqueda de Wolfe.
*/

type Key = 'quad' | 'rosen';
type Ls = 'wolfe' | 'exact';
type H0 = 'I' | 'scaled';

const START: Record<Key, Vec2> = { quad: [-2.2, 1.6], rosen: [-1.2, 1] };
const WIN: Record<Key, { x: [number, number]; y: [number, number] }> = {
  quad: { x: [-3, 3], y: [-2.4, 2.4] },
  rosen: { x: [-2, 2], y: [-1, 3] },
};
const ROSEN_LEVELS = [0.4, 1.5, 4, 10, 25, 60, 140, 320, 700];

const ellipse = (M: M2, lamRef: number): ((t: number) => Vec2) | null => {
  const e = eigSym2(M);
  if (!(e.vals[0] > 1e-12)) return null;
  const r1 = Math.sqrt(lamRef / e.vals[0]);
  const r2 = Math.sqrt(lamRef / e.vals[1]);
  return (t) => [Math.cos(t) * r1 * e.vecs[0][0] + Math.sin(t) * r2 * e.vecs[1][0], Math.cos(t) * r1 * e.vecs[0][1] + Math.sin(t) * r2 * e.vecs[1][1]];
};

const quadForm = (M: M2, u: Vec) => u[0] * (M[0][0] * u[0] + M[0][1] * u[1]) + u[1] * (M[1][0] * u[0] + M[1][1] * u[1]);

function BfgsEllipseLearningInner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('quad');
  const [kappa, setKappa] = useState(30);
  const [deg, setDeg] = useState(30);
  const [ls, setLs] = useState<Ls>('wolfe');
  const [h0, setH0] = useState<H0>('I');
  const [start, setStart] = useState<Vec2>(START.quad);
  const narrow = useNarrow();

  const prob: Prob2 = useMemo(() => (key === 'quad' ? quadraticProb(kappa, (deg * Math.PI) / 180) : rosenProb), [key, kappa, deg]);
  const lsEff: Ls = key === 'quad' ? ls : 'wolfe';
  const run = useMemo(() => bfgsRun2(prob, start, { ls: lsEff, h0, maxIter: 60, tol: 1e-10 }), [prob, start, lsEff, h0]);
  const total = run.length;
  const stepper = useStepper(total, { interval: 1200 });
  const { step, setStep } = stepper;
  useEffect(() => setStep(0), [key, kappa, deg, ls, h0, start, setStep]);
  const k = Math.min(step, total - 1);
  const S = run[k];
  const last = k === total - 1;

  const win = WIN[key];
  const inWin = (p: Vec2): Vec2 => [Math.max(win.x[0] + 0.1, Math.min(win.x[1] - 0.1, p[0])), Math.max(win.y[0] + 0.1, Math.min(win.y[1] - 0.1, p[1]))];
  const f0 = run[0].f;
  const levels = key === 'quad' ? [0.9, 0.5, 0.25, 0.12, 0.06, 0.03, 0.014, 0.006, 0.0025, 0.001].map((c) => c * f0) : ROSEN_LEVELS;

  // referencia: descenso por gradiente con la misma búsqueda
  const xmax = Math.max(total - 1, 12);
  const gd = useMemo(() => gdRun2(prob, start, xmax, 1e-10), [prob, start, xmax]);
  const clampG = (v: number) => Math.max(v, 1e-13);

  // direcciones (misma longitud en pantalla)
  const L = 0.2 * (win.x[1] - win.x[0]);
  const unit = (v: Vec): Vec2 => {
    const n = norm(v) || 1;
    return [(v[0] / n) * L, (v[1] / n) * L];
  };
  const xk: Vec2 = [S.x[0], S.x[1]];
  const tip = (v: Vec): Vec2 => {
    const u = unit(v);
    return [xk[0] + u[0], xk[1] + u[1]];
  };
  const negG: Vec = [-S.g[0], -S.g[1]];
  const angle = S.dB && S.dN ? (Math.acos(Math.max(-1, Math.min(1, dot(S.dB, S.dN) / (norm(S.dB) * norm(S.dN))))) * 180) / Math.PI : null;
  const angleG = S.dN ? (Math.acos(Math.max(-1, Math.min(1, dot(negG, S.dN) / (norm(negG) * norm(S.dN))))) * 180) / Math.PI : null;

  // elipses
  // misma cota para las dos elipses, la menor de las curvaturas mínimas: así el mayor semieje dibujado mide 1 y
  // las dos caben en el panel (con B_0 = I y un hessiano grande, como en Rosenbrock, la azul se saldría)
  const eT = eigSym2(S.Ht);
  const Bk = inv2(S.H);
  const lamB = eigSym2(Bk).vals[0];
  const cands = [eT.vals[0], lamB].filter((v) => v > 1e-12);
  const lamRef = cands.length ? Math.min(...cands) : 1;
  const ellTrue = ellipse(S.Ht, lamRef);
  const ellB = ellipse(Bk, lamRef);
  const pairPt: Vec2[] = [];
  if (key === 'quad' && S.pair && eT.vals[0] > 0) {
    const s = S.pair.s;
    const nn = norm(s);
    const u = [s[0] / nn, s[1] / nn];
    const r = Math.sqrt(lamRef / quadForm(S.Ht, u));
    pairPt.push([r * u[0], r * u[1]], [-r * u[0], -r * u[1]]);
  }

  const reset = () => {
    setKey('quad');
    setKappa(30);
    setDeg(30);
    setLs('wolfe');
    setH0('I');
    setStart(START.quad);
    stepper.reset();
  };
  const changeKey = (kk: Key) => {
    setKey(kk);
    setStart(START[kk]);
  };

  const path = run.slice(0, k + 1).map((q) => [q.x[0], q.x[1]] as Vec2);
  const nextX: Vec2 | null = k + 1 < total ? [run[k + 1].x[0], run[k + 1].x[1]] : null;

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (last) {
    tone = 'good';
    msg = en ? `Finished at iteration ${k} with $\\norm{\\nabla f} = ${fnum(S.gn, 2)}$, after ${S.evals} evaluations of $f$ and its gradient. The Hessian was never computed or inverted.${key === 'quad' && lsEff === 'exact' ? ' With exact line search on a two-dimensional quadratic, $H_2 = A^{-1}$ exactly: finite termination.' : ''}` : `Terminó en la iteración ${k} con $\\norm{\\nabla f} = ${fnum(S.gn, 2)}$, tras ${S.evals} evaluaciones de $f$ y su gradiente. En ningún momento se calculó, ni se invirtió, el hessiano.${key === 'quad' && lsEff === 'exact' ? ' Con búsqueda exacta en una cuadrática de dimensión 2, $H_2 = A^{-1}$ exactamente: terminación finita.' : ''}`;
  } else if (k === 0) {
    msg = en ? `With $H_0 = I$ the BFGS direction is steepest descent (${fnum(angleG ?? 0, 3)}° from Newton at this point)${h0 === 'scaled' ? ' The scaling $\\gamma I$ is applied after the first $(s, y)$ pair' : ''}. The blue ellipse is a circle: it knows nothing about curvature.` : `Con $H_0 = I$ la dirección de BFGS es la de máxima pendiente (${fnum(angleG ?? 0, 3)}° respecto de Newton en este punto)${h0 === 'scaled' ? '. El escalado $\\gamma I$ se aplicará tras el primer par $(s, y)$' : ''}. La elipse azul es un círculo: no sabe nada de la curvatura.`;
  } else if (S.cond !== null && S.cond < 1.05) {
    tone = 'good';
    msg = en ? ` $\\kappa(H_k\\hess f) = ${fnum(S.cond, 3)}$: BFGS already behaves like Newton (angle ${fnum(angle ?? 0, 2)}°) without knowing $\\hess f$. The ellipses nearly coincide.` : `$\\kappa(H_k\\hess f) = ${fnum(S.cond, 3)}$: BFGS ya se comporta como Newton (ángulo ${fnum(angle ?? 0, 2)}°) sin conocer $\\hess f$. Las dos elipses casi coinciden.`;
  } else {
    msg = en ? `After ${k} $(s, y)$ ${k === 1 ? 'pair' : 'pairs'}, the blue ellipse has deformed${pairPt.length ? ': in the last-step direction (red marks) it matches the true ellipse, by the secant equation' : ''}. The angle to Newton falls to ${fnum(angle ?? 0, 2)}°.` : `Tras ${k} ${k === 1 ? 'par' : 'pares'} $(s, y)$, la elipse azul se ha deformado${pairPt.length ? ': en la dirección del último paso (marcas rojas) coincide con la real, por la ecuación secante' : ''}. El ángulo con Newton baja a ${fnum(angle ?? 0, 2)}°.`;
  }

  const plotH = narrow ? 300 : 340;
  const cols = narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)';

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Press ▶ to see it learn. Drag the starting point. For the quadratic, change the condition number and axis rotation, and compare H₀ = I with the scaled version." : "Pulsa ▶ para ver cómo aprende. Arrastra el punto de salida. Con la cuadrática, mueve el número de condición y el giro de los ejes, y compara H₀ = I con la versión escalada."}
      controls={
        <>
          <Segmented<Key> label={en ? "Function" : "Función"} value={key} onChange={changeKey} options={[{ value: 'quad', label: en ? 'Quadratic' : 'Cuadrática' }, { value: 'rosen', label: 'Rosenbrock' }]} />
          {key === 'quad' && <Slider label={en ? "Condition number $\\kappa$" : "Número de condición $\\kappa$"} value={kappa} min={2} max={200} step={1} onChange={setKappa} format={(v) => fnum(v, 3)} color="var(--viz-1)" />}
          {key === 'quad' && <Slider label={en ? "Axis rotation (degrees)" : "Giro de los ejes (grados)"} value={deg} min={0} max={90} step={1} onChange={setDeg} format={(v) => `${v}°`} color="var(--viz-1)" />}
          {key === 'quad' && <Segmented<Ls> label={en ? "Line search" : "Búsqueda lineal"} value={ls} onChange={setLs} options={[{ value: 'wolfe', label: 'Wolfe' }, { value: 'exact', label: en ? 'Exact' : 'Exacta' }]} />}
          <Segmented<H0> label={en ? "Initial matrix" : "Matriz inicial"} value={h0} onChange={setH0} options={[{ value: 'I', label: en ? 'Identity' : 'Identidad' }, { value: 'scaled', label: en ? 'Scaled' : 'Escalada' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iteration $k$" : "Iteración $k$"} value={`${k} ${en ? 'of' : 'de'} ${total - 1}`} emphasis />
          <Readout label="$\kappa(H_k\,\hess f)$" value={S.cond === null ? (en ? 'undefined' : 'no definido') : fnum(S.cond, 4)} color="var(--viz-1)" />
          <Readout label={en ? "BFGS–Newton angle" : "Ángulo BFGS-Newton"} value={angle === null ? (angleG === null ? 'n.d.' : `${fnum(angleG, 3)}° ${en ? '(to steepest descent)' : '(a la de máx. pendiente)'}`) : `${fnum(angle, 3)}°`} />
          <Readout label="$f(\vb{x}_k)$" value={fnum(S.f)} />
          <Readout label="$\norm{\nabla f(\vb{x}_k)}$" value={fnum(S.gn)} />
          <Readout label={en ? "Cumulative evaluations" : "Evaluaciones acumuladas"} value={String(S.evals)} />
          {S.dB && <Readout label={en ? "Step $\\alpha_k$ and $s_k^\\top y_k$" : "Paso $\\alpha_k$ y $s_k^\\top y_k$"} value={`${fnum(S.alpha, 3)} ${en ? 'and' : 'y'} ${fnum(S.sy, 3)}`} />}
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "The problem: iterates and directions" : "El problema: iterados y direcciones"} />
          </div>
          <Plot x={win.x} y={win.y} height={plotH} grid="major" onClick={(p) => setStart(inWin(p))} ariaLabel={en ? "Contours, BFGS path and steepest descent, BFGS and Newton directions" : "Curvas de nivel, trayectoria de BFGS y direcciones de máxima pendiente, BFGS y Newton"}>
            <Contours f={(a, b) => prob.f([a, b])} levels={levels} color="var(--ink-3)" width={1.1} />
            <PointMark at={key === 'quad' ? [0, 0] : [1, 1]} color="var(--ink-2)" r={4} hollow />
            <Curve points={path} color="var(--viz-8)" width={2} />
            {path.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={2.8} />
            ))}
            {S.dN && <Arrow from={xk} to={tip(S.dN)} color="var(--ink-2)" width={2.2} dashed />}
            <Arrow from={xk} to={tip(negG)} color="var(--viz-3)" width={2.4} />
            {S.dB && <Arrow from={xk} to={tip(S.dB)} color="var(--viz-2)" width={3} />}
            {nextX && <PointMark at={nextX} color="var(--viz-8)" r={3.5} hollow />}
            <PointMark at={xk} color="var(--viz-8)" r={5.5} />
            <Draggable value={start} onChange={(p) => setStart(inWin(p))} constrain={inWin} color="var(--viz-1)" r={7} label="x_0" labelOffset={[0, -16]} name={en ? "starting point" : "punto de partida"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "What it learns: true ellipse versus ellipse of $B_k = H_k^{-1}$" : "Lo que aprende: elipse real frente a elipse de $B_k = H_k^{-1}$"} />
          </div>
          <Plot x={[-1.45, 1.45]} y={[-1.15, 1.15]} height={plotH} grid="major" ariaLabel={en ? "True Hessian ellipse versus BFGS approximation ellipse" : "Elipse del hessiano real frente a la elipse de la aproximación de BFGS"}>
            {ellTrue && <Parametric f={ellTrue} color="var(--ink-2)" width={3} closed />}
            {ellB && <Parametric f={ellB} color="var(--viz-1)" width={2.6} closed />}
            {pairPt.map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={5} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'steepest descent $-\\nabla f$' : 'máxima pendiente $-\\nabla f$', color: 'var(--viz-3)', kind: 'arrow' },
            { label: en ? 'BFGS direction $-H_k\\nabla f$' : 'dirección de BFGS $-H_k\\nabla f$', color: 'var(--viz-2)', kind: 'arrow' },
            { label: en ? 'Newton direction' : 'dirección de Newton', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'iterates' : 'iterados', color: 'var(--viz-8)', kind: 'line' },
            { label: en ? 'true Hessian ellipse' : 'elipse del hessiano real', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? '$B_k$ ellipse' : 'elipse de $B_k$', color: 'var(--viz-1)', kind: 'line' },
            ...(pairPt.length ? [{ label: en ? '$s_{k-1}$ direction (secant)' : 'dirección de $s_{k-1}$ (secante)', color: 'var(--viz-8)', kind: 'dot' as const }] : []),
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player locale={locale} stepper={stepper} label={(i) => `${en ? 'iteration' : 'iteración'} ${i}`} />
      </div>
      <div style={{ marginTop: '0.6rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={en ? "Gradient norm by iteration, BFGS versus gradient descent (same Wolfe search)" : "Norma del gradiente por iteración, BFGS frente a descenso por gradiente (misma búsqueda de Wolfe)"} />
        </div>
        <LineChart
          height={narrow ? 200 : 210}
          marker={k}
          x={{ label: en ? 'iteration' : 'iteración', domain: [0, xmax], format: (v) => String(Math.round(v)), ticks: 6 }}
          y={{ label: '‖∇f‖', log: true, format: expFmt, domain: [1e-13, Math.max(10, ...run.map((q) => q.gn), ...gd) * 3] }}
          series={[
            { name: 'BFGS', color: 'var(--viz-2)', points: run.map((q, i) => [i, clampG(q.gn)] as [number, number]) },
            { name: en ? 'Gradient descent' : 'Descenso por gradiente', color: 'var(--ink-3)', points: gd.slice(0, xmax + 1).map((v, i) => [i, clampG(v)] as [number, number]), dashed: true },
          ]}
        />
      </div>
    </Widget>
  );
}

export default function BfgsEllipseLearning({ locale = 'es' }: { locale?: Locale }) {
  return (
    <ClientOnly minHeight={900}>
      <BfgsEllipseLearningInner locale={locale} />
    </ClientOnly>
  );
}
