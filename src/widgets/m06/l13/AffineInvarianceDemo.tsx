import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  PointMark,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { lse, runMethod, affineProblem, matVec, inv2, eigSym2, fnum, type Mat, type V2, type Vec } from './lib';

/*
  Interactivo 4 de m06-l13: invariancia afín.
  Pregunta: ¿qué cambia cuando se reparametriza el problema con x = A y?
  A la izquierda, el espacio original; a la derecha, el reparametrizado. En cada uno se dibujan las trayectorias del
  descenso por gradiente (naranja) y de Newton amortiguado (azul) y, discontinuas o como círculos, las trayectorias
  del otro espacio llevadas con A o con A⁻¹. Las de Newton coinciden al milímetro; las del gradiente no.
*/

const WIN = lse.win!;
const X0: V2 = [-0.8, 0.9];

export default function AffineInvarianceDemo({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [la, setLa] = useState(0.6); // log10 del estiramiento del eje 1
  const [lb, setLb] = useState(-0.3); // log10 del estiramiento del eje 2
  const [theta, setTheta] = useState(35);
  const [x0, setX0] = useState<V2>(X0);
  const [showGD, setShowGD] = useState(true);
  const [showNewton, setShowNewton] = useState(true);
  const narrow = useNarrow();

  const A: Mat = useMemo(() => {
    const c = Math.cos((theta * Math.PI) / 180);
    const s = Math.sin((theta * Math.PI) / 180);
    const s1 = 10 ** la;
    const s2 = 10 ** lb;
    return [
      [c * s1, -s * s2],
      [s * s1, c * s2],
    ];
  }, [la, lb, theta]);
  const Ai = useMemo(() => inv2(A) as Mat, [A]);
  const gprob = useMemo(() => affineProblem(lse, A), [A]);
  const y0 = useMemo(() => matVec(Ai, x0) as V2, [Ai, x0]);

  const toX = (p: Vec): V2 => matVec(A, p) as V2;
  const toY = (p: Vec): V2 => matVec(Ai, p) as V2;

  const runs = useMemo(() => {
    const o = { tol: 1e-7, alpha: 1e-4, beta: 0.5 };
    return {
      gdX: runMethod(lse, 'gd', x0, { ...o, maxIter: 80 }),
      gdY: runMethod(gprob, 'gd', y0, { ...o, maxIter: 80 }),
      nX: runMethod(lse, 'damped', x0, { ...o, maxIter: 30 }),
      nY: runMethod(gprob, 'damped', y0, { ...o, maxIter: 30 }),
    };
  }, [gprob, x0, y0]);

  const P = (r: (typeof runs)['gdX']): Vec2[] => r.steps.map((s) => [s.x[0], s.x[1]]);
  const gdX = P(runs.gdX);
  const gdY = P(runs.gdY);
  const nX = P(runs.nX);
  const nY = P(runs.nY);
  const gdYinX = gdY.map(toX);
  const gdXinY = gdX.map(toY);
  const nYinX = nY.map(toX);
  const nXinY = nX.map(toY);

  // ventana del espacio y: caja que envuelve a la ventana de x por A⁻¹
  const yWin = useMemo(() => {
    const cs: V2[] = [
      [WIN.x[0], WIN.y[0]],
      [WIN.x[1], WIN.y[0]],
      [WIN.x[0], WIN.y[1]],
      [WIN.x[1], WIN.y[1]],
    ];
    const ys = cs.map((c) => matVec(Ai, c));
    const x: V2 = [Math.min(...ys.map((p) => p[0])), Math.max(...ys.map((p) => p[0]))];
    const y: V2 = [Math.min(...ys.map((p) => p[1])), Math.max(...ys.map((p) => p[1]))];
    return { x, y };
  }, [Ai]);

  const clampX = (p: Vec2): V2 => [Math.max(WIN.x[0], Math.min(WIN.x[1], p[0])), Math.max(WIN.y[0], Math.min(WIN.y[1], p[1]))];
  const clampY = (p: Vec2): V2 => [Math.max(yWin.x[0], Math.min(yWin.x[1], p[0])), Math.max(yWin.y[0], Math.min(yWin.y[1], p[1]))];

  const iters = (r: (typeof runs)['gdX']) => (r.status === 'converged' ? `${r.steps.length - 1}` : `${en ? 'more than' : 'más de'} ${r.steps.length - 1}`);
  const nDiff = Math.max(
    ...nX.map((p, i) => (i < nYinX.length ? Math.hypot(p[0] - nYinX[i][0], p[1] - nYinX[i][1]) : 0)),
    0,
  );
  const gdLen = Math.min(gdX.length, gdYinX.length);
  const gdDiff = Math.max(...gdX.slice(0, gdLen).map((p, i) => Math.hypot(p[0] - gdYinX[i][0], p[1] - gdYinX[i][1])), 0);
  const kappa = (H: Mat) => {
    const e = eigSym2(H);
    return e.vals[1] / Math.max(e.vals[0], 1e-300);
  };
  // por debajo de 1e-10 la diferencia es ruido de redondeo (y varía entre motores): se muestra como cero
  const dNewtonTxt = nDiff < 1e-10 ? (en ? 'less than 1e-10' : 'menos de 1e-10') : fnum(nDiff, 2);
  const kx = kappa(lse.hess(x0));
  const ky = kappa(gprob.hess(y0));

  const identityish = Math.abs(la) < 0.03 && Math.abs(lb) < 0.03 && Math.abs(theta) < 1;
  const tone: 'info' | 'good' | 'warn' = identityish ? 'info' : 'good';
  const msg = identityish
    ? en ? 'With $\\mat{A} = \\mat{I}$ both parameterizations are the same. Stretch or rotate the space with the controls.' : 'Con $\\mat{A} = \\mat{I}$ las dos reparametrizaciones son la misma. Estira o gira el espacio con los controles.'
    : en ? `Newton: both paths coincide (difference: ${dNewtonTxt}). Gradient descent: the path in $\\vb{y}$, mapped to $\\vb{x}$, deviates up to ${fnum(gdDiff, 2)} from the original, and the iteration count changes from ${iters(runs.gdX)} to ${iters(runs.gdY)}.` : `Newton: las dos trayectorias coinciden (diferencia: ${dNewtonTxt}). Descenso: la trayectoria en $\\vb{y}$, llevada a $\\vb{x}$, se separa hasta ${fnum(gdDiff, 2)} de la original, y el número de iteraciones cambia de ${iters(runs.gdX)} a ${iters(runs.gdY)}.`;

  const reset = () => {
    setLa(0.6);
    setLb(-0.3);
    setTheta(35);
    setX0(X0);
    setShowGD(true);
    setShowNewton(true);
  };

  const plotH = narrow ? 260 : 330;
  const levels = lse.levels ?? [];
  const mkDots = (pts: Vec2[], color: string, r: number, hollow = false) => pts.slice(0, 40).map((p, i) => <PointMark key={i} at={p} color={color} r={r} hollow={hollow} />);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Stretch and rotate parameter space: gradient descent changes its path, Newton does not. Drag the starting point in either plane." : "Estira y gira el espacio de parámetros: el descenso por gradiente cambia de camino, Newton no. Arrastra la salida en cualquiera de los dos planos."}
      controls={
        <>
          <Slider label={en ? "Stretch $\\vb{y}$ axis 1 (factor)" : "Estirar el eje 1 de $\\vb{y}$ (factor)"} value={la} min={-1} max={1} step={0.02} onChange={setLa} format={(v) => fnum(10 ** v, 3)} color="var(--viz-2)" />
          <Slider label={en ? "Stretch $\\vb{y}$ axis 2 (factor)" : "Estirar el eje 2 de $\\vb{y}$ (factor)"} value={lb} min={-1} max={1} step={0.02} onChange={setLb} format={(v) => fnum(10 ** v, 3)} color="var(--viz-3)" />
          <Slider label={en ? "Rotation (degrees)" : "Giro (grados)"} value={theta} min={-90} max={90} step={1} onChange={setTheta} format={(v) => `${v}°`} />
          <Toggle label={en ? "Gradient descent" : "Descenso por gradiente"} checked={showGD} onChange={setShowGD} />
          <Toggle label={en ? "Damped Newton" : "Newton amortiguado"} checked={showNewton} onChange={setShowNewton} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Gradient iterations: in $\\vb{x}$ and $\\vb{y}$" : "Iteraciones del gradiente: en $\\vb{x}$ y en $\\vb{y}$"} value={`${iters(runs.gdX)} ${en ? 'and' : 'y'} ${iters(runs.gdY)}`} />
          <Readout label={en ? "Newton iterations: in $\\vb{x}$ and $\\vb{y}$" : "Iteraciones de Newton: en $\\vb{x}$ y en $\\vb{y}$"} value={`${iters(runs.nX)} ${en ? 'and' : 'y'} ${iters(runs.nY)}`} emphasis />
          <Readout label={en ? "Distance between Newton paths" : "Distancia entre trayectorias de Newton"} value={dNewtonTxt} />
          <Readout label={en ? "Distance between gradient paths" : "Distancia entre trayectorias del gradiente"} value={fnum(gdDiff, 2)} />
          <Readout label={en ? "$\\kappa(\\hess)$ at start, in $\\vb{x}$ and $\\vb{y}$" : "$\\kappa(\\hess)$ en la salida, en $\\vb{x}$ y en $\\vb{y}$"} value={`${fnum(kx, 3)} ${en ? 'and' : 'y'} ${fnum(ky, 3)}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
            <RichText text={en ? "Original space, $f(\\vb{x})$" : "Espacio original, $f(\\vb{x})$"} />
          </div>
          <Plot x={WIN.x} y={WIN.y} height={plotH} grid="major" ariaLabel={en ? "Paths in original space" : "Trayectorias en el espacio original"}>
            <Contours f={(a, b) => lse.f([a, b])} levels={levels} color="var(--ink-3)" width={1.1} />
            <PointMark at={lse.minima[0] as Vec2} color="var(--ink-2)" r={4} hollow />
            {showGD && <Curve points={gdYinX} color="var(--viz-2)" width={1.6} dashed opacity={0.9} />}
            {showGD && <Curve points={gdX} color="var(--viz-2)" width={2.2} />}
            {showGD && mkDots(gdX, 'var(--viz-2)', 2.4)}
            {showNewton && <Curve points={nX} color="var(--viz-1)" width={2.4} />}
            {showNewton && mkDots(nX, 'var(--viz-1)', 3.2)}
            {showNewton && mkDots(nYinX, 'var(--viz-1)', 6.5, true)}
            <Draggable value={x0} onChange={(p) => setX0(clampX(p))} constrain={clampX} color="var(--viz-8)" r={7} label="x_0" labelOffset={[0, -16]} name={en ? "start in original space" : "salida en el espacio original"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
            <RichText text={en ? "Reparameterized space, $g(\\vb{y}) = f(\\mat{A}\\vb{y})$" : "Espacio reparametrizado, $g(\\vb{y}) = f(\\mat{A}\\vb{y})$"} />
          </div>
          <Plot x={yWin.x} y={yWin.y} height={plotH} grid="major" ariaLabel={en ? "Paths in reparameterized space" : "Trayectorias en el espacio reparametrizado"}>
            <Contours f={(a, b) => gprob.f([a, b])} levels={levels} color="var(--ink-3)" width={1.1} />
            <PointMark at={toY(lse.minima[0]) as Vec2} color="var(--ink-2)" r={4} hollow />
            {showGD && <Curve points={gdXinY} color="var(--viz-2)" width={1.6} dashed opacity={0.9} />}
            {showGD && <Curve points={gdY} color="var(--viz-2)" width={2.2} />}
            {showGD && mkDots(gdY, 'var(--viz-2)', 2.4)}
            {showNewton && <Curve points={nY} color="var(--viz-1)" width={2.4} />}
            {showNewton && mkDots(nY, 'var(--viz-1)', 3.2)}
            {showNewton && mkDots(nXinY, 'var(--viz-1)', 6.5, true)}
            <Draggable value={y0} onChange={(p) => setX0(toX(clampY(p)) as V2)} constrain={clampY} color="var(--viz-8)" r={7} label="y_0" labelOffset={[0, -16]} name={en ? "start in reparameterized space" : "salida en el espacio reparametrizado"} />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'gradient in this space' : 'gradiente en este espacio', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'gradient from the other space, mapped here' : 'gradiente del otro espacio, llevado aquí', color: 'var(--viz-2)', kind: 'dash' },
            { label: en ? 'Newton in this space' : 'Newton en este espacio', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'Newton from the other space, mapped here (circles)' : 'Newton del otro espacio, llevado aquí (círculos)', color: 'var(--viz-1)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
