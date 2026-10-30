import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Polygon,
  Curve,
  PointMark,
  Draggable,
  Slider,
  Toggle,
  Readout,
  Callout,
  Legend,
  LineChart,
  Player,
  RichText,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { polyFromVerts, centralPath, primalDual2, inside, fnum, tnum } from './lib';

/*
  Interactivo 3 de m06-l16: residuos primal-dual.
  Pregunta: ¿qué hace el parámetro de centrado σ y por qué los residuos bajan exactamente en el factor (1 − α)?
  LP 2D en forma Ax + s = b, s ≥ 0, con duales z ≥ 0. El método arranca con s = z = 1 y un x0 cualquiera (arrastrable,
  incluso fuera del polígono): no es factible. Cada iteración es un paso de Newton sobre las KKT perturbadas
  sᵢzᵢ = σμ, recortado a una fracción η = 0.99 del paso máximo que mantiene s, z > 0. Se ven la trayectoria de x frente
  al camino central, los residuos ‖r_p‖, ‖r_d‖ y μ en escala logarítmica, y la longitud del paso α y el σ usados.
*/

const VERTS: Vec2[] = [
  [0.3, 0.4],
  [3.4, 0.2],
  [4.0, 1.9],
  [2.6, 3.0],
  [0.5, 2.4],
];
const P = polyFromVerts(VERTS);
const NC = Math.hypot(0.55, 1);
const C: Vec2 = [-0.55 / NC, -1 / NC];
const X0: Vec2 = [-0.3, 3.2];
const SIGMA0 = 0.3;
const GRID = Array.from({ length: 121 }, (_, i) => -2 + i * 0.05);
const CP = centralPath(P, C, GRID);
const CP_PTS: Vec2[] = [CP.xc, ...CP.x];
const WIN = { x: [-0.6, 4.6] as [number, number], y: [-0.6, 3.6] as [number, number] };
const clampWin = (p: Vec2): Vec2 => [Math.max(-0.5, Math.min(4.5, p[0])), Math.max(-0.5, Math.min(3.5, p[1]))];

const supTen = (v: number) => {
  const k = Math.round(Math.log10(v));
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return `10${k < 0 ? '⁻' : ''}${String(Math.abs(k))
    .split('')
    .map((d) => sup[Number(d)])
    .join('')}`;
};
const floorLog = (v: number) => Math.max(1e-12, v);

export default function PrimalDualResiduals() {
  const [x0, setX0] = useState<Vec2>(X0);
  const [sigma, setSigma] = useState(SIGMA0);
  const [mehrotra, setMehrotra] = useState(false);
  const narrow = useNarrow();

  const run = useMemo(() => primalDual2(P, C, x0, { sigma, mehrotra, maxIter: 60 }), [x0, sigma, mehrotra]);
  const total = run.steps.length;
  const stepper = useStepper(total, { interval: 700 });
  const { step, setStep } = stepper;
  useEffect(() => setStep(total - 1), [x0, sigma, mehrotra, total, setStep]);
  const k = Math.min(step, total - 1);
  const cur = run.steps[k];
  const prev = k > 0 ? run.steps[k - 1] : null;

  const traj = run.steps.slice(0, k + 1).map((s) => s.x);
  const series = [
    { name: 'residuo primal', points: run.steps.map((s, i) => [i, floorLog(s.rp)] as [number, number]), color: 'var(--viz-1)' },
    { name: 'residuo dual', points: run.steps.map((s, i) => [i, floorLog(s.rd)] as [number, number]), color: 'var(--viz-3)' },
    { name: 'μ = sᵀz/m', points: run.steps.map((s, i) => [i, floorLog(s.mu)] as [number, number]), color: 'var(--viz-2)' },
  ];
  const stepSeries = [
    { name: 'paso α', points: run.steps.slice(0, -1).map((s, i) => [i, s.alpha] as [number, number]), color: 'var(--viz-7)' },
    { name: 'σ usado', points: run.steps.slice(0, -1).map((s, i) => [i, s.sigma] as [number, number]), color: 'var(--ink-3)', dashed: true },
  ];

  const reset = () => {
    setX0(X0);
    setSigma(SIGMA0);
    setMehrotra(false);
  };

  const feasibleIdx = run.steps.findIndex((s) => s.rp < 1e-9);
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (!run.converged) {
    tone = 'warn';
    msg =
      sigma >= 0.995 && !mehrotra
        ? 'Con $\\sigma = 1$ cada paso apunta al punto del camino central con el mismo $\\mu$: los residuos lineales se anulan, pero tras la primera iteración $\\mu$ deja de bajar y el método no termina.'
        : `Tras 60 iteraciones no ha llegado a la tolerancia $10^{-9}$: con $\\sigma = ${tnum(sigma, 2)}$ una vez factible, cada iteración multiplica $\\mu$ por $1 - \\alpha(1 - \\sigma) \\ge \\sigma$.`;
  } else {
    tone = 'good';
    msg = `Convergió en ${total - 1} iteraciones${mehrotra ? ' con el predictor-corrector de Mehrotra' : ''}. ${
      feasibleIdx > 0 ? `$\\norm{\\vb{r}_p}$ bajó de $10^{-9}$ en la iteración ${feasibleIdx}: desde ahí $\\vb{x}_k$ es factible salvo redondeo.` : ''
    }`;
  }

  const ratio = prev && prev.rp > 1e-12 ? cur.rp / prev.rp : NaN;

  return (
    <Widget
      onReset={reset}
      hint="Pulsa ▶ para recorrer las iteraciones. Arrastra el punto azul (el arranque, aunque esté fuera) y cambia $\sigma$ o activa Mehrotra."
      controls={
        <>
          <Slider label="Centrado $\sigma$" value={sigma} min={0} max={1} step={0.01} onChange={setSigma} format={(v) => fnum(v, 2)} color="var(--viz-2)" disabled={mehrotra} />
          <Toggle label="Predictor-corrector de Mehrotra" checked={mehrotra} onChange={setMehrotra} />
        </>
      }
      readouts={
        <>
          <Readout label="Iteración $k$" value={`${k} de ${total - 1}`} emphasis />
          <Readout label="Residuo primal $\norm{\vb{r}_p}$" value={fnum(cur.rp, 3)} />
          <Readout label="Residuo dual $\norm{\vb{r}_d}$" value={fnum(cur.rd, 3)} />
          <Readout label="$\mu = \vb{s}\T\vb{z}/m$" value={fnum(cur.mu, 3)} />
          {prev && <Readout label="Paso anterior $\alpha$ y $\sigma$" value={`${fnum(prev.alpha, 3)} y ${fnum(prev.sigma, 3)}`} />}
          {prev && (
            <Readout
              label="Cociente de $\norm{\vb{r}_p}$ frente a $1 - \alpha$"
              value={Number.isFinite(ratio) ? `${fnum(ratio, 4)} y ${fnum(1 - prev.alpha, 4)}` : 'ya era nulo'}
            />
          )}
          <Readout label="$\vb{x}_k$ dentro del polígono" value={inside(P, cur.x) ? 'sí' : 'no'} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={WIN.x} y={WIN.y} height={narrow ? 280 : 340} grid="major" ticks={false} ariaLabel="Trayectoria del método primal-dual frente al camino central">
            <Polygon points={VERTS} fill="var(--viz-1)" fillOpacity={0.07} stroke="var(--ink-3)" width={1.5} />
            <Curve points={CP_PTS} color="var(--ink-3)" width={2} dashed />
            <PointMark at={VERTS[3]} color="var(--ink-2)" r={6} hollow />
            <Curve points={traj} color="var(--viz-8)" width={2} />
            {traj.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={2.8} />
            ))}
            <PointMark at={cur.x} color="var(--viz-8)" r={5.5} />
            <Draggable value={x0} onChange={(p) => setX0(clampWin(p))} constrain={clampWin} color="var(--viz-1)" r={7} label="\vb{x}_0" labelOffset={[10, -14]} name="punto de arranque" />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: 'camino central', color: 'var(--ink-3)', kind: 'dash' },
                { label: 'iterados $\\vb{x}_k$', color: 'var(--viz-8)', kind: 'line' },
                { label: 'arranque $\\vb{x}_0$', color: 'var(--viz-1)', kind: 'dot' },
                { label: 'vértice óptimo', color: 'var(--ink-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
            <RichText text="Residuos y $\mu$ (escala logarítmica)" />
          </div>
          <LineChart series={series} x={{ label: 'iteración k', domain: [0, Math.max(5, total - 1)] }} y={{ log: true, domain: [1e-12, 100], format: supTen }} height={narrow ? 220 : 230} marker={k} endDots={false} />
          <div style={{ font: '600 0.8rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.4rem 0 0.2rem 0.2rem' }}>
            <RichText text="Longitud del paso $\alpha$ y $\sigma$ en cada iteración" />
          </div>
          <LineChart series={stepSeries} x={{ label: 'iteración k', domain: [0, Math.max(5, total - 1)] }} y={{ domain: [0, 1], ticks: 3 }} height={narrow ? 150 : 150} marker={k} endDots={false} />
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player stepper={stepper} label={(i) => `iteración ${i}`} />
      </div>
    </Widget>
  );
}
