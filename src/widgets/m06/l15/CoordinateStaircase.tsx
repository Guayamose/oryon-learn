import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { COL, quad2, fv2, coupling2, cdRun2, gdRun2, f, sci, panelTitle, PlotText } from './lib';

/*
  Interactivo 1 de m06-l15: la escalera de coordenadas.
  Pregunta: ¿cuándo el descenso por coordenadas avanza deprisa y cuándo da pasitos?
  f(x) = ½ xᵀ A x con A = R(θ) diag(1, 1/κ) R(θ)ᵀ. El descenso por coordenadas (exacto, x₁ y luego x₂) dibuja una escalera
  de segmentos paralelos a los ejes; el gradiente con paso 1/L, una trayectoria curva. El lector gira la elipse y cambia κ:
  alineada con los ejes, dos actualizaciones bastan; a 45° y con κ grande, la escalera se alarga. Se compara a igual coste
  (derivadas parciales evaluadas: una por actualización de coordenadas, dos por paso de gradiente).
*/

type Mode = 'both' | 'cd' | 'gd';
const N = 30; // actualizaciones de coordenada animadas
const NMAX = 4000;
const X0: Vec2 = [2.3, 1.55];
const TH0 = 35;
const LK0 = 0.9; // κ ≈ 8
const XR: [number, number] = [-3, 3];
const YR: [number, number] = [-2.2, 2.2];

export default function CoordinateStaircase({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [theta, setTheta] = useState(TH0);
  const [logK, setLogK] = useState(LK0);
  const [x0, setX0] = useState<Vec2>(X0);
  const [mode, setMode] = useState<Mode>('both');
  const stepper = useStepper(N + 1, { interval: 520, startAtEnd: true });
  const narrow = useNarrow();
  const s = stepper.step;

  const kappa = Math.pow(10, logK);
  const A = useMemo(() => quad2(kappa, theta), [kappa, theta]);
  const rho2 = coupling2(A);
  const cd = useMemo(() => cdRun2(A, x0, NMAX), [A, x0]);
  const gd = useMemo(() => gdRun2(A, x0, NMAX), [A, x0]);
  const f0 = fv2(A, x0);
  const fcd = (k: number) => fv2(A, cd[k]);
  const fgd = (k: number) => fv2(A, gd[k]);

  // coste (derivadas parciales) para bajar f a 10⁻⁶ f₀
  const costTo = (get: (k: number) => number, perStep: number) => {
    for (let k = 0; k <= NMAX; k++) if (get(k) <= 1e-6 * f0) return k * perStep;
    return Infinity;
  };
  const costCD = costTo(fcd, 1);
  const costGD = costTo(fgd, 2);

  const levels = useMemo(() => Array.from({ length: 9 }, (_, i) => f0 * Math.pow(0.5, i)), [f0]);
  const fCont = useMemo(() => (a: number, b: number) => fv2(A, [a, b]), [A]);

  const gdSteps = Math.floor(s / 2);
  const show = (m: 'cd' | 'gd') => mode === 'both' || mode === m;

  const seriesFor = (get: (k: number) => number, perStep: number, n: number) => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= n; k++) {
      const v = get(k) / f0;
      if (Number.isFinite(v) && v > 1e-11) pts.push([k * perStep, v]);
    }
    return pts;
  };
  const series = [
    ...(show('cd') ? [{ name: en ? 'Coordinates' : 'Coordenadas', color: COL.cd, points: seriesFor(fcd, 1, N) }] : []),
    ...(show('gd') ? [{ name: en ? 'Gradient 1/L' : 'Gradiente 1/L', color: COL.gd, points: seriesFor(fgd, 2, N / 2) }] : []),
  ].filter((q) => q.points.length > 1);

  // contracción por pasada completa (dos actualizaciones) medida lejos del arranque
  const perSweep = (() => {
    const a = fcd(20);
    const b = fcd(22);
    return a > 1e-300 ? b / a : 0;
  })();
  const perStepGD = (() => {
    const a = fgd(10);
    const b = fgd(11);
    return a > 1e-300 ? b / a : 0;
  })();

  const aligned = rho2 < 1e-6;
  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (aligned) {
    note = { tone: 'good', text: en ? 'With the ellipse axes aligned to the coordinate axes, $\\mat{A}$ is diagonal: each coordinate is solved separately in **two updates**, regardless of $\\kappa$. Gradient descent still pays for poor conditioning.' : 'Con los ejes de la elipse alineados con los de coordenadas, $\\mat{A}$ es diagonal: cada coordenada se resuelve por separado y bastan **dos actualizaciones**, sin importar $\\kappa$. El gradiente, en cambio, sigue pagando el mal condicionamiento.' };
  } else if (rho2 > 0.5) {
    note = { tone: 'warn', text: en ? `The variables are strongly coupled ($\\rho^2 = ${f(rho2, 2)}$): each axis step nearly undoes the previous one and the staircase lengthens. Per sweep, $f$ is reduced only by factor $\\rho^4 = ${f(rho2 * rho2, 3)}$.` : `Las variables están muy acopladas ($\\rho^2 = ${f(rho2, 2)}$): cada paso a lo largo de un eje deshace casi todo lo que hizo el anterior y la escalera se alarga. Por pasada, $f$ solo se reduce por un factor $\\rho^4 = ${f(rho2 * rho2, 3)}$.` };
  } else {
    note = { tone: 'info', text: en ? `Moderate coupling, $\\rho^2 = ${f(rho2, 2)}$: the staircase is short. Each two-update sweep multiplies $f - f^\\star$ by $\\rho^4 = ${f(rho2 * rho2, 3)}$; a gradient step of equal cost with step size $1/L$ asymptotically multiplies it only by $(1 - 1/\\kappa)^2 = ${f(Math.pow(1 - 1 / kappa, 2), 3)}$.` : `Acoplamiento moderado, $\\rho^2 = ${f(rho2, 2)}$: la escalera es corta. Cada pasada de dos actualizaciones multiplica $f - f^\\star$ por $\\rho^4 = ${f(rho2 * rho2, 3)}$, y un paso del gradiente con paso $1/L$, que cuesta lo mismo, a la larga solo por $(1 - 1/\\kappa)^2 = ${f(Math.pow(1 - 1 / kappa, 2), 3)}$.` };
  }

  const h = narrow ? 300 : 380;
  const sCD = Math.min(s, N);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setTheta(TH0);
        setLogK(LK0);
        setX0(X0);
        setMode('both');
        stepper.setPlaying(false);
        stepper.setStep(N);
      }}
      hint={en ? "Drag the starting point (purple), press play and watch the staircase. Align the ellipse with the axes (0° or 90°), then rotate to 45°; increase $\\kappa$ in each case." : "Arrastra el punto de partida (violeta), pulsa reproducir y mira la escalera. Gira la elipse hasta alinearla con los ejes (0° o 90°) y después hasta 45°; sube $\\kappa$ en cada caso."}
      controls={
        <>
          <Slider label={en ? "Ellipse rotation" : "Giro de la elipse"} value={theta} min={0} max={90} step={1} onChange={setTheta} format={(v) => `${v}°`} color={COL.cd} />
          <Slider label={en ? "Condition $\\kappa = L/\\mu$" : "Condición $\\kappa = L/\\mu$"} value={logK} min={0} max={1.7} step={0.01} onChange={setLogK} format={(v) => f(Math.pow(10, v), 1)} />
          <Segmented<Mode>
            label={en ? "Method" : "Método"}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'both', label: en ? 'Both' : 'Ambos' },
              { value: 'cd', label: en ? 'Coordinates' : 'Coordenadas' },
              { value: 'gd', label: en ? 'Gradient' : 'Gradiente' },
            ]}
          />
          <Player locale={locale} stepper={stepper} label={() => `${s} ${en ? 'updates' : 'actualizaciones'}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Coupling $\\rho^2 = a_{12}^2/(a_{11}a_{22})$" : "Acoplamiento $\\rho^2 = a_{12}^2/(a_{11}a_{22})$"} value={f(rho2, 3)} emphasis />
          {show('cd') && <Readout label={en ? "$f/f_0$, coordinates" : "$f/f_0$, coordenadas"} value={sci(fcd(sCD) / f0)} color={COL.cd} />}
          {show('gd') && <Readout label={en ? "$f/f_0$, gradient (same cost)" : "$f/f_0$, gradiente (mismo coste)"} value={sci(fgd(gdSteps) / f0)} color={COL.gd} />}
          {show('cd') && <Readout label={en ? "Factor per sweep, coordinates" : "Factor por pasada, coordenadas"} value={f(perSweep, 3)} color={COL.cd} />}
          {show('gd') && <Readout label={en ? "Factor per step, gradient" : "Factor por paso, gradiente"} value={f(perStepGD, 3)} color={COL.gd} />}
          {show('cd') && <Readout label={en ? "Partial derivatives to $f/f_0 \\le 10^{-6}$, coordinates" : "Derivadas parciales hasta $f/f_0 \\le 10^{-6}$, coordenadas"} value={Number.isFinite(costCD) ? String(costCD) : '> 4000'} color={COL.cd} />}
          {show('gd') && <Readout label={en ? "Partial derivatives to $f/f_0 \\le 10^{-6}$, gradient" : "Derivadas parciales hasta $f/f_0 \\le 10^{-6}$, gradiente"} value={Number.isFinite(costGD) ? String(costGD) : '> 8000'} color={COL.gd} />}
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Contours of $f$ and paths" : "Curvas de nivel de $f$ y trayectorias"} />
          </div>
          <Plot x={XR} y={YR} height={h} grid={false} ticks={false} ariaLabel={en ? "Coordinate descent and gradient paths on quadratic contours" : "Trayectorias del descenso por coordenadas y del gradiente sobre las curvas de nivel de una cuadrática"}>
            <Contours f={fCont} levels={levels} color="var(--viz-4)" width={1} />
            {show('gd') && <Curve points={gd.slice(0, gdSteps + 1)} color={COL.gd} width={2} />}
            {show('gd') && gd.slice(0, gdSteps + 1).map((p, i) => <PointMark key={`g${i}`} at={p} color={COL.gd} r={2.8} />)}
            {show('cd') && <Curve points={cd.slice(0, sCD + 1)} color={COL.cd} width={2.25} />}
            {show('cd') && cd.slice(0, sCD + 1).map((p, i) => <PointMark key={`c${i}`} at={p} color={COL.cd} r={2.8} />)}
            <PointMark at={[0, 0]} color="var(--ink)" r={6} hollow />
            <PlotText at={[0, 0]} offset={[14, -12]} color="var(--ink)">
              x*
            </PlotText>
            <Draggable
              value={x0}
              onChange={(v) => {
                stepper.setPlaying(false);
                setX0([Math.max(XR[0] + 0.1, Math.min(XR[1] - 0.1, v[0])), Math.max(YR[0] + 0.1, Math.min(YR[1] - 0.1, v[1]))]);
              }}
              color="var(--viz-7)"
              r={7}
              label="x₀"
              labelOffset={[-8, -14]}
              name={en ? "Starting point" : "Punto inicial"}
            />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "$f/f_0$ versus partial derivatives evaluated" : "$f/f_0$ según las derivadas parciales evaluadas"} />
          </div>
          <LineChart
            height={h}
            marker={sCD}
            series={series}
            x={{ label: en ? 'partial derivatives evaluated' : 'derivadas parciales evaluadas', domain: [0, N] }}
            y={{ label: 'f / f₀', log: true, domain: [1e-10, 1.5] }}
          />
        </div>
      </div>
      <Legend
        items={[
          { label: en ? 'coordinates (exact)' : 'coordenadas (exacto)', color: COL.cd },
          { label: en ? 'gradient, step $1/L$' : 'gradiente, paso $1/L$', color: COL.gd },
          { label: en ? 'minimum $\\vb{x}^\\star$' : 'mínimo $\\vb{x}^\\star$', color: 'var(--ink)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
