import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, Callout, RichText, Legend, Button } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, Frame, SvgText, panelTitle, logScaleOf, scaleOf, linearTicks, pathOf, fitGBDT, predict, sigmoid, marginCols, logLoss, type Cols, type Model } from './lib';

/*
  Interactivo 2 de m11-l20: imponer monotonía.
  Modelo explícito (el mismo de la celda de la lección, con otra muestra): ingresos ~ lognormal(3.3, 0.5) en miles de euros,
  ratio de deuda ~ U(0, 1), edad ~ U(20, 70) y
    logit P(devolver) = 1.2 log(ingresos / 27) − 2 (deuda − 0.5) − ((edad − 45) / 18)² + 0.8.
  La probabilidad crece con los ingresos (la restricción está justificada) y tiene forma de U invertida en la edad
  (imponer que crezca no lo está). Se entrenan en el navegador dos GBDT logísticos de Newton (η = 0.1, profundidad 3,
  λ = 1, min_child_weight = 1, 64 contenedores): sin restricción y con restricción creciente en la variable elegida.
  La dependencia parcial y las curvas ICE se calculan sobre 150 filas de validación; el error de validación, sobre 4000.
*/

const NVAL = 4000;
const NPD = 150;
const NICE = 10;
const GRID = 90;

type VarKey = 'ing' | 'edad';

function sample(n: number, seed: number): { X: Cols; y: Float64Array; z: Float64Array } {
  const r = rng(seed);
  const ing = new Float64Array(n);
  const deuda = new Float64Array(n);
  const edad = new Float64Array(n);
  const y = new Float64Array(n);
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    ing[i] = Math.exp(3.3 + 0.5 * r.normal());
    deuda[i] = r.uniform();
    edad[i] = 20 + 50 * r.uniform();
    z[i] = trueLogit(ing[i], deuda[i], edad[i]);
    y[i] = r.uniform() < sigmoid(z[i]) ? 1 : 0;
  }
  return { X: [ing, deuda, edad], y, z };
}

const trueLogit = (ing: number, deuda: number, edad: number) => 1.2 * Math.log(ing / 27) - 2 * (deuda - 0.5) - ((edad - 45) / 18) ** 2 + 0.8;

const VARS: Record<VarKey, { k: number; name: string; lo: number; hi: number; log: boolean; unit: string }> = {
  ing: { k: 0, name: 'ingresos', lo: 9, hi: 85, log: true, unit: 'ingresos (miles de euros al año, escala log)' },
  edad: { k: 2, name: 'edad', lo: 20, hi: 70, log: false, unit: 'edad (años)' },
};

function curves(m: Model | null, rows: number[][], k: number, grid: number[], truth = false) {
  // devuelve la dependencia parcial (media de probabilidades) y las ICE de las primeras NICE filas
  const pd = new Array(grid.length).fill(0);
  const ice: number[][] = [];
  let viol = 0;
  rows.forEach((row, ri) => {
    const x = row.slice();
    const c: number[] = [];
    grid.forEach((v, gi) => {
      x[k] = v;
      const p = truth ? sigmoid(trueLogit(x[0], x[1], x[2])) : sigmoid(predict(m as Model, x));
      pd[gi] += p / rows.length;
      c.push(p);
    });
    for (let gi = 1; gi < c.length; gi++) if (c[gi] < c[gi - 1] - 1e-12) viol++;
    if (ri < NICE) ice.push(c);
  });
  let pdViol = 0;
  for (let gi = 1; gi < pd.length; gi++) if (pd[gi] < pd[gi - 1] - 1e-12) pdViol++;
  return { pd, ice, viol, pdViol };
}

export default function MonotoneConstraint({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [vk, setVk] = useState<VarKey>('ing');
  const [on, setOn] = useState(false);
  const [n, setN] = useState(800);
  const [nTrees, setNTrees] = useState(150);
  const [seed, setSeed] = useState(1);
  const V = VARS[vk];

  const train = useMemo(() => sample(n, 100 + seed), [n, seed]);
  const val = useMemo(() => sample(NVAL, 7), []);
  const rows = useMemo(() => Array.from({ length: NPD }, (_, i) => [val.X[0][i], val.X[1][i], val.X[2][i]]), [val]);
  const grid = useMemo(
    () => Array.from({ length: GRID }, (_, i) => (V.log ? Math.exp(Math.log(V.lo) + ((Math.log(V.hi) - Math.log(V.lo)) * i) / (GRID - 1)) : V.lo + ((V.hi - V.lo) * i) / (GRID - 1))),
    [V],
  );
  // Los GBDT se entrenan solo en el navegador (en el servidor, con 0 árboles): una diferencia en el último bit de
  // Math.exp entre servidor y navegador puede cambiar un desempate entre cortes y romper la hidratación.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const opts = { loss: 'logistic' as const, nTrees: ready ? nTrees : 0, eta: 0.1, maxBins: 64, depth: 3, lambda: 1, minChild: 1 };
  const free = useMemo(() => fitGBDT(train.X, train.y, opts), [train, nTrees, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const cons = useMemo(() => {
    const mono = [0, 0, 0];
    mono[V.k] = 1;
    return fitGBDT(train.X, train.y, { ...opts, mono });
  }, [train, nTrees, V, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const res = useMemo(() => {
    const cf = curves(free, rows, V.k, grid);
    const cc = curves(cons, rows, V.k, grid);
    const ct = curves(null, rows, V.k, grid, true);
    const lf = logLoss(val.y, marginCols(free, val.X));
    const lc = logLoss(val.y, marginCols(cons, val.X));
    let lt = 0;
    for (let i = 0; i < NVAL; i++) lt += Math.log1p(Math.exp(-Math.abs(val.z[i]))) + Math.max(val.z[i], 0) - val.y[i] * val.z[i];
    lt /= NVAL;
    const ltrF = logLoss(train.y, marginCols(free, train.X));
    const ltrC = logLoss(train.y, marginCols(cons, train.X));
    return { cf, cc, ct, lf, lc, lt, ltrF, ltrC };
  }, [free, cons, rows, grid, V, val, train]);

  // tasas empíricas de devolución por deciles de la variable en entrenamiento
  const bins = useMemo(() => {
    const col = train.X[V.k];
    const order = Array.from(col.keys()).sort((a, b) => col[a] - col[b]);
    const out: { x: number; p: number; n: number }[] = [];
    const K = 10;
    for (let b = 0; b < K; b++) {
      const ids = order.slice(Math.floor((b * order.length) / K), Math.floor(((b + 1) * order.length) / K));
      let sx = 0;
      let sy = 0;
      for (const i of ids) {
        sx += V.log ? Math.log(col[i]) : col[i];
        sy += train.y[i];
      }
      const xm = V.log ? Math.exp(sx / ids.length) : sx / ids.length;
      if (xm >= V.lo && xm <= V.hi) out.push({ x: xm, p: sy / ids.length, n: ids.length });
    }
    return out;
  }, [train, V]);

  const main = on ? res.cc : res.cf;
  const ghost = on ? res.cf : res.cc;
  const mainColor = on ? 'var(--viz-1)' : 'var(--viz-8)';
  const ghostColor = on ? 'var(--viz-8)' : 'var(--viz-1)';

  const W = Math.max(260, w);
  const H = narrow ? 270 : 300;
  const mg = { l: 42, r: 12, t: 14, b: 36 };
  const sx = V.log ? logScaleOf(V.lo, V.hi, mg.l, W - mg.r) : scaleOf(V.lo, V.hi, mg.l, W - mg.r);
  const yLo = 0.2;
  const yHi = 1;
  const sy = scaleOf(yLo, yHi, H - mg.b, mg.t);
  const xTicks = V.log ? [10, 20, 30, 50, 80].map((v) => ({ v, label: String(v) })) : linearTicks(V.lo, V.hi, narrow ? 4 : 5);
  const yTicks = linearTicks(yLo, yHi, 4);
  const line = (c: number[]) => pathOf(grid.map((v, i) => [sx(v), sy(c[i])]));

  const dVal = res.lc - res.lf;
  const justified = vk === 'ing';
  const msg = english ? (!on ? `Without the constraint, partial dependence decreases in ${res.cf.pdViol} of ${GRID - 1} grid segments and ICE curves for 150 customers decrease in ${res.cf.viol} segments. Enable the constraint.` : justified ? `With the constraint no segment decreases (ICE: ${res.cc.viol}). Validation error changes by ${dVal >= 0 ? '+' : '−'}${num(Math.abs(dVal), 4)}: monotonicity is domain knowledge and acts as regularization here.` : `Age does not have an increasing effect (the truth, in grey, is an inverted U). The constraint forces the curve to flatten after its peak and validation error rises by ${num(dVal, 4)}.`) : !on
    ? `Sin restricción, la dependencia parcial baja en ${res.cf.pdViol} de ${GRID - 1} tramos de la malla y las curvas ICE de 150 clientes bajan en ${res.cf.viol} tramos. Activa la restricción.`
    : justified
      ? `Con la restricción ningún tramo baja (ICE: ${res.cc.viol}). El error de validación cambia en ${dVal >= 0 ? '+' : '−'}${num(Math.abs(dVal), 4)}: aquí la monotonía es conocimiento del dominio y actúa como regularización.`
      : `La edad no tiene un efecto creciente (la verdad, en gris, es una U invertida). La restricción obliga a la curva a aplanarse tras el máximo y el error de validación sube ${num(dVal, 4)}.`;
  const tone = on && !justified ? 'warn' : on ? 'good' : 'info';

  const reset = () => {
    setVk('ing');
    setOn(false);
    setN(800);
    setNTrees(150);
    setSeed(1);
  };

  return (
    <Widget
      onReset={reset}
      hint={english ? "Enable the constraint and compare the main curve with the dashed one. Reduce the number of examples to see more jaggedness, increase the trees, and try imposing monotonicity on age." : "Activa la restricción y compara la curva principal con la discontinua. Baja el número de ejemplos para ver más dientes, sube los árboles, y prueba a imponer monotonía en la edad."}
      controls={
        <>
          <Segmented label={english ? "Constrained and plotted variable" : "Variable restringida y dibujada"} value={vk} onChange={setVk} options={[{ value: 'ing', label: english ? 'income' : 'ingresos' }, { value: 'edad', label: english ? 'age' : 'edad' }]} />
          <Toggle label={english ? "Impose increasing monotonicity" : "Imponer monotonía creciente"} checked={on} onChange={setOn} />
          <Slider label={english ? "Training examples" : "Ejemplos de entrenamiento"} value={n} min={300} max={3000} step={100} onChange={setN} format={(v) => String(v)} />
          <Slider label={english ? "Trees ($\\eta = 0.1$)" : "Árboles ($\\eta = 0.1$)"} value={nTrees} min={25} max={300} step={25} onChange={setNTrees} format={(v) => String(v)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Unconstrained validation log-loss" : "Log-loss de validación sin restricción"} value={num(res.lf, 4)} color="var(--viz-8)" />
          <Readout label={english ? "Constrained validation log-loss" : "Log-loss de validación con restricción"} value={num(res.lc, 4)} color="var(--viz-1)" emphasis={on} />
          <Readout label={english ? "True-model log-loss (bound)" : "Log-loss del modelo verdadero (cota)"} value={num(res.lt, 4)} color="var(--ink-2)" />
          <Readout label={english ? "Training: without and with constraint" : "Entrenamiento: sin y con restricción"} value={`${num(res.ltrF, 4)} ${english ? "and" : "y"} ${num(res.ltrC, 4)}`} />
          <Readout label={english ? `Decreasing ICE segments (of ${NPD * (GRID - 1)})` : `Tramos ICE que bajan (de ${NPD * (GRID - 1)})`} value={english ? `${res.cf.viol} without, ${res.cc.viol} with` : `${res.cf.viol} sin, ${res.cc.viol} con`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={english ? `Repayment probability versus ${vk === "ing" ? "income" : "age"}: partial dependence (thick), 10 ICE curves (thin), and observed rate by decile (dots)` : `Probabilidad de devolver frente a ${V.name}: dependencia parcial (gruesa), 10 curvas ICE (finas) y tasa observada por deciles (puntos)`} />
        </div>
        <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={english ? (vk === "ing" ? "income (thousands of euros per year, log scale)" : "age (years)") : V.unit} ariaLabel={english ? `Partial dependence of repayment probability versus ${vk === "ing" ? "income" : "age"}` : `Dependencia parcial de la probabilidad de devolver frente a ${V.name}`}>
          {main.ice.map((c, i) => (
            <path key={`i${i}`} d={line(c)} fill="none" stroke={mainColor} strokeWidth={1} opacity={0.28} />
          ))}
          <path d={line(res.ct.pd)} fill="none" stroke="var(--ink-2)" strokeWidth={2} opacity={0.75} />
          <path d={line(ghost.pd)} fill="none" stroke={ghostColor} strokeWidth={1.6} strokeDasharray="5 4" opacity={0.85} />
          <path d={line(main.pd)} fill="none" stroke={mainColor} strokeWidth={2.6} />
          {bins.map((b, i) => (
            <circle key={`b${i}`} cx={sx(b.x)} cy={sy(Math.max(yLo, b.p))} r={3.6} fill="var(--viz-surface)" stroke="var(--viz-2)" strokeWidth={1.8} />
          ))}
          <SvgText x={W - mg.r - 4} y={H - mg.b - 8} anchor="end" size={10.5} color={mainColor}>
            {on ? (english ? 'with constraint' : 'con restricción') : (english ? 'without constraint' : 'sin restricción')}
          </SvgText>
        </Frame>
      </div>
      <Legend
        items={[
          { label: on ? (english ? 'Constrained GBDT' : 'GBDT con restricción') : (english ? 'Unconstrained GBDT' : 'GBDT sin restricción'), color: mainColor, kind: 'line' },
          { label: on ? (english ? 'without constraint' : 'sin restricción') : (english ? 'with constraint' : 'con restricción'), color: ghostColor, kind: 'dash' },
          { label: english ? 'true partial dependence' : 'dependencia parcial verdadera', color: 'var(--ink-2)', kind: 'line' },
          { label: english ? 'observed rate by decile' : 'tasa observada por decil', color: 'var(--viz-2)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
