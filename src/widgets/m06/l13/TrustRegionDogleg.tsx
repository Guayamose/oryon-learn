import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  Arrow,
  Parametric,
  PointMark,
  Segment,
  Segmented,
  Slider,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  LineChart,
  RichText,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { lse, rosenbrock, himmelblau, trTrial, trExact, dogleg, cauchyPoint, quadModel, fnum, type Problem, type TrSolver, type V2 } from './lib';

/*
  Interactivo 3 de m06-l13: la región de confianza.
  Pregunta: ¿qué paso propone cada solucionador del subproblema, y cómo decide ρ si el radio crece o se encoge?
  Sobre las curvas de nivel de f se dibuja el modelo cuadrático en x_k, el círculo ‖p‖ ≤ Δ, la solución exacta del
  subproblema (violeta), el punto de Cauchy (naranja), el dogleg (magenta, con su poligonal 0 → p^U → p^B) y la
  trayectoria p(Δ) de las soluciones exactas. El lector arrastra Δ y lee la reducción predicha, la real y su cociente ρ;
  «Dar paso» aplica la regla de aceptación y de actualización del radio.
*/

type Key = 'lse' | 'rosen' | 'himmel';
const PROBS: Record<Key, Problem> = { lse, rosen: rosenbrock, himmel: himmelblau };
const LABEL: Record<Key, string> = { rosen: 'Rosenbrock', himmel: 'Himmelblau', lse: 'Convexa' };
const START: Record<Key, V2> = { rosen: [-1.2, 1], himmel: [0.4, 0.2], lse: [-1.4, 1.1] };
const DELTA0: Record<Key, number> = { rosen: 0.3, himmel: 0.8, lse: 1.2 };
const DMAX: Record<Key, number> = { rosen: 1.5, himmel: 4, lse: 3 };
const WIN: Record<Key, { x: V2; y: V2 }> = {
  rosen: { x: [-1.7, 1.5], y: [-0.2, 1.9] },
  himmel: { x: [-5, 5], y: [-5, 5] },
  lse: { x: [-2.6, 1.6], y: [-1.5, 1.5] },
};
const SOLVER_LABEL: Record<TrSolver, string> = { exact: 'Exacto', dogleg: 'Dogleg', cauchy: 'Cauchy' };
const ETA = 0.1;

const hyp = (p: Vec2 | V2) => Math.hypot(p[0], p[1]);

export default function TrustRegionDogleg({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('lse');
  const [x, setX] = useState<V2>(START.lse);
  const [delta, setDelta] = useState(DELTA0.lse);
  const [solver, setSolver] = useState<TrSolver>('dogleg');
  const [showPath, setShowPath] = useState(true);
  const [path, setPath] = useState<V2[]>([START.lse]);
  const [event, setEvent] = useState<string>('');
  const narrow = useNarrow();
  const prob = PROBS[key];
  const win = WIN[key];
  const dmax = DMAX[key];

  const inWin = (p: Vec2): V2 => [Math.max(win.x[0], Math.min(win.x[1], p[0])), Math.max(win.y[0], Math.min(win.y[1], p[1]))];
  const qm = useMemo(() => quadModel(prob, x), [prob, x]);
  const g = qm.g;
  const B = qm.H;

  const exact = useMemo(() => trExact(g, B, delta), [g, B, delta]);
  const cauchy = useMemo(() => cauchyPoint(g, B, delta), [g, B, delta]);
  const dl = useMemo(() => dogleg(g, B, delta), [g, B, delta]);
  const trial = useMemo(() => trTrial(prob, x, delta, solver), [prob, x, delta, solver]);
  const trialE = useMemo(() => trTrial(prob, x, delta, 'exact'), [prob, x, delta]);
  const trialD = useMemo(() => trTrial(prob, x, delta, 'dogleg'), [prob, x, delta]);
  const trialC = useMemo(() => trTrial(prob, x, delta, 'cauchy'), [prob, x, delta]);

  // trayectoria p(Δ) de las soluciones exactas
  const exactPath = useMemo(() => {
    const out: Vec2[] = [];
    for (let i = 0; i <= 60; i++) {
      const d = 0.005 + (i / 60) * dmax;
      const s = trExact(g, B, d);
      out.push([x[0] + s.p[0], x[1] + s.p[1]]);
    }
    return out;
  }, [g, B, x, dmax]);

  // reducción predicha y real frente a Δ para el solucionador elegido
  const sweep = useMemo(() => {
    const pred: [number, number][] = [];
    const act: [number, number][] = [];
    for (let i = 1; i <= 36; i++) {
      const d = (i / 36) * dmax;
      const t = trTrial(prob, x, d, solver);
      pred.push([d, t.pred]);
      act.push([d, t.actual]);
    }
    return { pred, act };
  }, [prob, x, solver, dmax]);
  const yAll = [...sweep.pred, ...sweep.act].map((p) => p[1]).filter(Number.isFinite);
  const yHi = Math.max(1e-6, ...yAll);
  const yLo = Math.min(0, ...yAll);

  // curvas de nivel del modelo
  const modelLevels = useMemo(() => {
    if (!qm.stationary) return [] as number[];
    const w = Math.max(Math.abs(qm.f - qm.ms), 1e-6 * (1 + Math.abs(qm.f)));
    const c = [0.03, 0.12, 0.35, 0.7, 1, 1.7, 2.8, 4.5, 7, 11];
    const out = qm.kind === 'min' ? c.map((v) => qm.ms + w * v) : qm.kind === 'max' ? c.map((v) => qm.ms - w * v) : [...c.map((v) => qm.ms + w * v), ...c.map((v) => qm.ms - w * v)];
    return out.sort((a, b) => a - b);
  }, [qm]);
  const modelFn = useMemo(
    () => (px: number, py: number) => {
      const dx = px - x[0];
      const dy = py - x[1];
      return qm.f + g[0] * dx + g[1] * dy + 0.5 * (B[0][0] * dx * dx + 2 * B[0][1] * dx * dy + B[1][1] * dy * dy);
    },
    [qm, g, B, x],
  );

  const pStep = trial.p;
  const target: V2 = [x[0] + pStep[0], x[1] + pStep[1]];
  const onBoundary = hyp(pStep) >= delta * (1 - 1e-6);
  const gnorm = hyp(g);

  const reset = () => {
    setKey('lse');
    setX(START.lse);
    setDelta(DELTA0.lse);
    setSolver('dogleg');
    setShowPath(true);
    setPath([START.lse]);
    setEvent('');
  };
  const changeKey = (k: Key) => {
    setKey(k);
    setX(START[k]);
    setDelta(DELTA0[k]);
    setPath([START[k]]);
    setEvent('');
  };
  const moveX = (p: Vec2) => {
    const q = inWin(p);
    setX(q);
    setPath([q]);
    setEvent('');
  };
  const doStep = () => {
    if (gnorm < 1e-9) return;
    const rho = trial.rho;
    const accepted = rho > ETA;
    let nd = delta;
    let why = '';
    if (rho < 0.25) {
      nd = delta / 4;
      why = en ? `$\\rho = ${fnum(rho, 2)} < 1/4$: the model predicted poorly; the radius is divided by 4` : `$\\rho = ${fnum(rho, 2)} < 1/4$: el modelo predijo mal, el radio se divide por 4`;
    } else if (rho > 0.75 && onBoundary) {
      nd = Math.min(2 * delta, dmax);
      why = en ? `$\\rho = ${fnum(rho, 2)} > 3/4$ and the step reached the boundary: the radius doubles` : `$\\rho = ${fnum(rho, 2)} > 3/4$ y el paso tocó la frontera: el radio se duplica`;
    } else {
      why = en ? `$\\rho = ${fnum(rho, 2)}$: the radius stays unchanged` : `$\\rho = ${fnum(rho, 2)}$: el radio se mantiene`;
    }
    why += accepted ? (en ? ' and the step is accepted.' : ' y el paso se acepta.') : (en ? ` and the step is rejected ($\\rho \\le ${ETA}$).` : ` y el paso se rechaza ($\\rho \\le ${ETA}$).`);
    if (accepted) {
      setX(target);
      setPath((pp) => [...pp, target]);
    }
    setDelta(Math.max(0.01, nd));
    setEvent(why);
  };

  const rhoColor = trial.rho > 0.75 ? 'var(--viz-6)' : trial.rho < 0.25 ? 'var(--viz-8)' : undefined;
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (gnorm < 1e-9) {
    tone = 'good';
    msg = en ? 'The gradient is zero: you are at a stationary point.' : 'El gradiente es cero: estás en un punto estacionario.';
  } else if (trial.rho > 0.75) {
    tone = 'good';
    msg = en ? `$\\rho = ${fnum(trial.rho, 2)}$: actual reduction nearly matches the prediction. If the step hits the boundary, the algorithm would expand the region.` : `$\\rho = ${fnum(trial.rho, 2)}$: la reducción real casi coincide con la predicha. Con paso en la frontera, el algoritmo ampliaría la región.`;
  } else if (trial.rho < 0.25) {
    tone = 'warn';
    msg = en ? `$\\rho = ${fnum(trial.rho, 2)}$: the model predicts ${fnum(trial.pred)} and the function yields ${fnum(trial.actual)}. The model is unreliable at this radius; reduce $\\Delta$.` : `$\\rho = ${fnum(trial.rho, 2)}$: el modelo promete ${fnum(trial.pred)} y la función da ${fnum(trial.actual)}. Con este radio el modelo no es fiable; reduce $\\Delta$.`;
  } else {
    msg = en ? `$\\rho = ${fnum(trial.rho, 2)}$: acceptable, neither good enough to expand nor bad enough to shrink.` : `$\\rho = ${fnum(trial.rho, 2)}$: aceptable, ni lo bastante bueno para ampliar ni lo bastante malo para encoger.`;
  }

  const plotH = narrow ? 300 : 380;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag Δ: with small radii the three steps agree and ρ is 1; with large radii the model fails and ρ falls. At the origin on Himmelblau the model is a dome: dogleg does not exist, but the exact solution does." : "Arrastra Δ: con radios pequeños los tres pasos coinciden y ρ vale 1; con radios grandes el modelo falla y ρ cae. Con Himmelblau en el origen el modelo es una cúpula: el dogleg no existe y la solución exacta sí."}
      controls={
        <>
          <Segmented<Key> label={en ? "Function" : "Función"} value={key} onChange={changeKey} options={(Object.keys(PROBS) as Key[]).map((k) => ({ value: k, label: en && k === 'lse' ? 'Convex' : LABEL[k] }))} />
          <Slider label={en ? "Radius $\\Delta$" : "Radio $\\Delta$"} value={delta} min={0.01} max={dmax} step={0.01} onChange={setDelta} format={(v) => fnum(v, 2)} color="var(--viz-3)" />
          <Segmented<TrSolver> label={en ? "Step solver" : "Solucionador del paso"} value={solver} onChange={setSolver} options={(['exact', 'dogleg', 'cauchy'] as TrSolver[]).map((s) => ({ value: s, label: en && s === 'exact' ? 'Exact' : SOLVER_LABEL[s] }))} />
          <Toggle label={en ? "Path $p(\\Delta)$ of exact solutions" : "Camino $p(\\Delta)$ de soluciones exactas"} checked={showPath} onChange={setShowPath} />
          <Button variant="primary" onClick={doStep} disabled={gnorm < 1e-9}>
            {en ? 'Take step (ρ rule)' : 'Dar paso (regla de ρ)'}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Predicted reduction" : "Reducción predicha"} value={fnum(trial.pred)} />
          <Readout label={en ? "Actual reduction" : "Reducción real"} value={fnum(trial.actual)} />
          <Readout label={en ? "Ratio $\\rho$" : "Cociente $\\rho$"} value={fnum(trial.rho, 2)} color={rhoColor} emphasis />
          <Readout label={en ? "$\\norm{\\vb{p}}$ and $\\Delta$" : "$\\norm{\\vb{p}}$ y $\\Delta$"} value={`${fnum(hyp(pStep), 3)} ${en ? 'and' : 'y'} ${fnum(delta, 3)}`} />
          <Readout label={en ? "Predicted: exact, dogleg, Cauchy" : "Predicha: exacta, dogleg, Cauchy"} value={`${fnum(trialE.pred, 2)}, ${dl ? fnum(trialD.pred, 2) : (en ? 'does not exist' : 'no existe')}, ${fnum(trialC.pred, 2)}`} />
          <Readout label={en ? "Multiplier $\\lambda$ (exact)" : "Multiplicador $\\lambda$ (exacta)"} value={fnum(exact.lambda, 3)} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
          {event && (
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-2)' }}>
              <RichText text={`${en ? 'Last step' : 'Último paso'}: ${event}`} />
            </div>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={win.x} y={win.y} height={plotH} grid="major" ariaLabel={en ? `Trust region on contours of ${LABEL[key]}` : `Región de confianza sobre las curvas de nivel de ${LABEL[key]}`}>
            <Contours f={(a, b) => prob.f([a, b])} levels={prob.levels ?? []} color="var(--ink-3)" width={1.1} />
            {modelLevels.length > 0 && <Contours f={modelFn} levels={modelLevels} color="var(--viz-1)" width={1.5} resolution={110} />}
            {prob.minima.map((m, i) => (
              <PointMark key={i} at={m as Vec2} color="var(--ink-2)" r={4} hollow />
            ))}
            {path.length > 1 && <Curve points={path} color="var(--viz-8)" width={2} />}
            {path.slice(0, -1).map((p, i) => (
              <PointMark key={i} at={p} color="var(--viz-8)" r={3} />
            ))}
            {showPath && <Curve points={exactPath} color="var(--viz-7)" width={1.6} dashed opacity={0.8} />}
            <Parametric f={(t) => [x[0] + delta * Math.cos(t), x[1] + delta * Math.sin(t)]} color="var(--viz-3)" width={2.4} />
            {dl && (
              <>
                <Segment from={x} to={[x[0] + dl.pU[0], x[1] + dl.pU[1]]} color="var(--viz-5)" width={1.6} dashed />
                <Segment from={[x[0] + dl.pU[0], x[1] + dl.pU[1]]} to={[x[0] + dl.pB[0], x[1] + dl.pB[1]]} color="var(--viz-5)" width={1.6} dashed />
              </>
            )}
            <Arrow from={x} to={target} color="var(--ink)" width={2.2} />
            <PointMark at={[x[0] + exact.p[0], x[1] + exact.p[1]]} color="var(--viz-7)" r={5.5} />
            {dl && <PointMark at={[x[0] + dl.p[0], x[1] + dl.p[1]]} color="var(--viz-5)" r={5} />}
            <PointMark at={[x[0] + cauchy[0], x[1] + cauchy[1]]} color="var(--viz-2)" r={4.5} />
            <Draggable value={x} onChange={moveX} constrain={(p) => inWin(p)} color="var(--viz-1)" r={7} label="x_k" labelOffset={[0, -16]} name={en ? "current iterate" : "iterado actual"} />
          </Plot>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'quadratic model' : 'modelo cuadrático', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'region $\\norm{\\vb{p}} \\le \\Delta$' : 'región $\\norm{\\vb{p}} \\le \\Delta$', color: 'var(--viz-3)', kind: 'line' },
                { label: en ? 'exact solution' : 'solución exacta', color: 'var(--viz-7)', kind: 'dot' },
                { label: en ? 'dogleg and its path' : 'dogleg y su poligonal', color: 'var(--viz-5)', kind: 'dot' },
                { label: en ? 'Cauchy point' : 'punto de Cauchy', color: 'var(--viz-2)', kind: 'dot' },
                ...(showPath ? [{ label: en ? 'exact path $\\vb{p}(\\Delta)$' : 'camino $\\vb{p}(\\Delta)$ exacto', color: 'var(--viz-7)', kind: 'dash' as const }] : []),
                { label: en ? 'chosen step' : 'paso elegido', color: 'var(--ink)', kind: 'arrow' as const },
                { label: en ? 'accepted iterates' : 'iterados aceptados', color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            series={[
              { name: en ? 'model predicted reduction' : 'reducción predicha por el modelo', points: sweep.pred, color: 'var(--viz-1)' },
              { name: en ? 'actual reduction in $f$' : 'reducción real de $f$', points: sweep.act, color: 'var(--viz-2)' },
            ]}
            x={{ label: en ? 'radius Δ' : 'radio Δ', domain: [0, dmax] }}
            y={{ label: `${en ? 'reduction' : 'reducción'} (${en && solver === 'exact' ? 'Exact' : SOLVER_LABEL[solver]})`, domain: [Math.min(yLo, 0), yHi * 1.05] }}
            height={narrow ? 190 : 210}
            marker={delta}
            endDots={false}
          />
        </div>
      </div>
    </Widget>
  );
}
