import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Slider, Readout, Callout, RichText, LineChart, useNarrow, num } from '@/widgets/kit';
import { COL, big, sci, makeProblem, runGD, runSGD, firstBelow, type Problem, type BudgetRun } from './lib';

/*
  Interactivo 2 de m06-l18: mismo presupuesto, distinto método.
  Pregunta: ¿cuándo compensa un gradiente ruidoso que cuesta 1 frente a uno exacto que cuesta n?
  Regresión logística regularizada (d = 10) con n y λ editables. Se dibuja f − f* frente a los gradientes
  individuales evaluados (o frente a las iteraciones, para ver el error clásico de comparar mal) para GD con paso 1/L,
  SGD de un ejemplo y SGD con minibatch, ambos con η_k = η₀/(1 + η₀ μ k). Una precisión objetivo ε
  permite leer cuántos gradientes necesita cada método: SGD gana con precisión moderada y GD con precisión alta.
*/

const NS = [200, 1000, 5000, 20000];
const LAMS = [0.03, 0.01, 0.003];
const BATCHES = [2, 4, 8, 16, 32, 64, 128];

const probCache = new Map<string, Problem>();
const gdCache = new Map<string, BudgetRun>();
const sgdCache = new Map<string, BudgetRun>();
const remember = <V,>(m: Map<string, V>, key: string, make: () => V): V => {
  const hit = m.get(key);
  if (hit) return hit;
  if (m.size > 24) m.delete(m.keys().next().value as string);
  const v = make();
  m.set(key, v);
  return v;
};

type XAxis = 'evals' | 'steps';

export default function GdVsSgdBudget({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(2000);
  const [lam, setLam] = useState(0.01);
  const [bi, setBi] = useState(4);
  const [a, setA] = useState(0.5);
  const [logEps, setLogEps] = useState(-2);
  const [xaxis, setXaxis] = useState<XAxis>('evals');
  const narrow = useNarrow();

  const B = BATCHES[bi];
  const P = useMemo(() => remember(probCache, `${n}|${lam}`, () => makeProblem(n, lam)), [n, lam]);
  const gd = useMemo(() => remember(gdCache, `${n}|${lam}`, () => runGD(P)), [P, n, lam]);
  const sgd = useMemo(() => remember(sgdCache, `${n}|${lam}|1|${a}`, () => runSGD(P, 1, a)), [P, n, lam, a]);
  const mini = useMemo(() => remember(sgdCache, `${n}|${lam}|${B}|${a}`, () => runSGD(P, B, a)), [P, n, lam, B, a]);

  const eps = Math.pow(10, logEps);
  const floor = 1e-7;
  const key = xaxis;
  const toSeries = (r: BudgetRun) =>
    r.gap
      .map((g, i) => [r[key][i], Math.min(1, Math.max(floor, g))] as [number, number])
      .filter(([x, g]) => x >= 1 && g > floor);
  const xMax = xaxis === 'evals' ? P.total : Math.max(...[gd, sgd, mini].map((r) => r.steps[r.steps.length - 1]));
  const series = [
    { name: en ? 'GD (full gradient)' : 'GD (gradiente completo)', color: COL.gd, points: toSeries(gd) },
    { name: en ? 'SGD (1 example)' : 'SGD (1 ejemplo)', color: COL.sgd, points: toSeries(sgd) },
    { name: `${en ? 'SGD with minibatch' : 'SGD con minibatch'}, $B = ${B}$`, color: COL.mini, points: toSeries(mini) },
    { name: en ? 'target accuracy' : 'precisión objetivo', color: 'var(--ink-3)', dashed: true, points: [[1, eps], [xMax, eps]] as [number, number][] },
  ];

  const need = (r: BudgetRun) => ({ e: firstBelow(r, eps, 'evals'), s: firstBelow(r, eps, 'steps') });
  const ng = need(gd);
  const ns = need(sgd);
  const nm = need(mini);
  const fmt = (v: { e: number; s: number }) => (Number.isFinite(v.e) ? (xaxis === 'evals' ? `${big(v.e)} grad.` : `${big(v.s)} iter.`) : (en ? 'not reached' : 'sin llegar'));

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (xaxis === 'steps') {
    status = { tone: 'warn', text: en ? 'Counting iterations, GD looks unbeatable: each GD iteration costs $n$ gradients while each SGD step costs 1. That comparison does not measure cost. Switch back to evaluated gradients.' : 'Contando iteraciones, GD parece imbatible: cada una de sus iteraciones cuesta $n$ gradientes y cada paso de SGD cuesta 1. Esa comparación no mide el coste. Vuelve a «Gradientes evaluados».' };
  } else if (!Number.isFinite(ng.e) && Number.isFinite(ns.e)) {
    status = { tone: 'good', text: en ? 'GD does not reach this accuracy within budget but SGD does: each GD iteration costs $n$ gradients.' : 'GD no llega a esta precisión dentro del presupuesto y SGD sí: cada iteración de GD cuesta $n$ gradientes.' };
  } else if (Number.isFinite(ng.e) && Math.min(ns.e, nm.e) > ng.e * 1.05) {
    status = { tone: 'warn', text: en ? 'At this accuracy GD needs fewer gradients: it converges linearly, whereas SGD with $1/k$ step size only converges as $1/k$. Larger $n$ delays the crossover.' : 'Con esta precisión GD ya necesita menos gradientes: converge linealmente, y SGD con paso $1/k$ solo como $1/k$. Cuanto mayor es $n$, más tarde llega este cruce.' };
  } else if (Number.isFinite(ng.e) && Number.isFinite(Math.min(ns.e, nm.e))) {
    status = { tone: 'good', text: en ? `SGD needs about ${num(ng.e / Math.min(ns.e, nm.e), 1)} times fewer gradients than GD for this accuracy. Lower $\\varepsilon$ until the blue curve crosses the orange one.` : `SGD necesita unas ${num(ng.e / Math.min(ns.e, nm.e), 1)} veces menos gradientes que GD para esta precisión. Baja $\\varepsilon$ hasta que la curva azul cruce a la naranja.` };
  } else {
    status = { tone: 'info', text: en ? 'No method reaches that accuracy within the available budget (at most about 1.5 million gradients).' : 'Ningún método llega a esa precisión con el presupuesto disponible (unos 1.5 millones de gradientes como máximo).' };
  }

  const h = narrow ? 260 : 360;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setN(2000);
        setLam(0.01);
        setBi(4);
        setA(0.5);
        setLogEps(-2);
        setXaxis('evals');
      }}
      hint={en ? "Read the number of gradients each method needs for accuracy $\\varepsilon$ (dashed line). Lower $\\varepsilon$, increase $n$ and change the horizontal axis." : "Lee el número de gradientes que necesita cada método para la precisión $\\varepsilon$ (línea de trazos). Baja $\\varepsilon$, sube $n$ y cambia el eje horizontal."}
      controls={
        <>
          <Segmented<string> label={en ? "Examples $n$" : "Ejemplos $n$"} value={String(n)} onChange={(v) => setN(Number(v))} options={NS.map((v) => ({ value: String(v), label: v >= 1000 ? `${v / 1000}k` : String(v) }))} />
          <Segmented<string> label={en ? "Regularization $\\lambda = \\mu$" : "Regularización $\\lambda = \\mu$"} value={String(lam)} onChange={(v) => setLam(Number(v))} options={LAMS.map((v) => ({ value: String(v), label: String(v) }))} />
          <Slider label={en ? "Third method batch $B$" : "Lote del tercer método $B$"} value={bi} min={0} max={BATCHES.length - 1} step={1} onChange={setBi} format={(v) => String(BATCHES[v])} color={COL.mini} />
          <Slider label={en ? "Initial SGD step ($\\eta_0 L_{\\max}$)" : "Paso inicial de SGD ($\\eta_0 L_{\\max}$)"} value={a} min={0.1} max={1.5} step={0.05} onChange={setA} format={(v) => num(v, 2)} color={COL.sgd} />
          <Slider label={en ? "Accuracy $\\varepsilon$ in $f - f^\\star$" : "Precisión $\\varepsilon$ en $f - f^\\star$"} value={logEps} min={-6} max={-1} step={0.1} onChange={setLogEps} format={(v) => sci(Math.pow(10, v))} />
          <Segmented<XAxis>
            label={en ? "Horizontal axis" : "Eje horizontal"}
            value={xaxis}
            onChange={setXaxis}
            options={[
              { value: 'evals', label: en ? 'Gradients evaluated' : 'Gradientes evaluados' },
              { value: 'steps', label: en ? 'Iterations' : 'Iteraciones' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "GD to $\\varepsilon$" : "GD hasta $\\varepsilon$"} value={fmt(ng)} color={COL.gd} />
          <Readout label={en ? "SGD to $\\varepsilon$" : "SGD hasta $\\varepsilon$"} value={fmt(ns)} color={COL.sgd} emphasis />
          <Readout label={`${en ? 'Batch' : 'Lote'} $B = ${B}$ ${en ? 'to' : 'hasta'} $\\varepsilon$`} value={fmt(nm)} color={COL.mini} />
          <Readout label={en ? "Condition $\\kappa = L/\\mu$" : "Condición $\\kappa = L/\\mu$"} value={num(P.kappa, 0)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <LineChart
        height={h}
        series={series}
        endDots={false}
        x={{ label: xaxis === 'evals' ? (en ? 'individual gradients evaluated (log scale)' : 'gradientes individuales evaluados (escala log)') : (en ? 'iterations (log scale)' : 'iteraciones (escala log)'), log: true, domain: [1, xMax], format: (v) => (v >= 1e6 ? `${v / 1e6}M` : v >= 1000 ? `${v / 1000}k` : String(v)) }}
        y={{ label: en ? 'f − f* (log scale)' : 'f − f* (escala log)', log: true, domain: [floor, 1] }}
      />
    </Widget>
  );
}
