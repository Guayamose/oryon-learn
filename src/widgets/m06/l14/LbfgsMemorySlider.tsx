import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, LineChart, BarChart, RichText, fmtCount, useNarrow } from '@/widgets/kit';
import { expFmt, makeLogistic, logisticFg, lbfgsRun, lbfgsCost, fnum, type LbfgsRun } from './lib';
import ClientOnly from './ClientOnly';

/*
  Interactivo 3 de m06-l14: ¿cuánta memoria hace falta?
  Pregunta: ¿cuántos pares (s, y) hay que recordar para conservar casi toda la ventaja de BFGS?
  Regresión logística regularizada con d = 600 variables y n = 300 ejemplos cuyas características decaen como j^(-0.35):
  un hessiano con muchas escalas. Se ejecuta L-BFGS con memoria m (búsqueda de Wolfe, escalado gamma_k) y se ve la
  norma del gradiente por iteración, el número de iteraciones hasta ||g|| <= 1e-6 y el coste en un modelo de flops.
*/

const N = 300;
const D = 600;
const TOL = 1e-6;
const MAXIT = 300;
const INF = 1e9;
const REFS = [1, 2, 3, 5, 10, 20, 50];

let DATA: ReturnType<typeof makeLogistic> | null = null;
const CACHE = new Map<number, LbfgsRun>();
function getRun(m: number): LbfgsRun {
  if (!DATA) DATA = makeLogistic(N, D, 0.35, 3e-3, 7);
  let r = CACHE.get(m);
  if (!r) {
    r = lbfgsRun(logisticFg(DATA), new Array<number>(D).fill(0), m, { tol: TOL, maxIter: MAXIT });
    CACHE.set(m, r);
  }
  return r;
}

const dec = (b: number) => {
  const u = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
  let k = 0;
  let v = b;
  while (v >= 1000 && k < u.length - 1) {
    v /= 1000;
    k++;
  }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[k]}`;
};

function LbfgsMemorySliderInner({ locale }: { locale: Locale }) {
  const en = locale === 'en';
  const [m, setM] = useState(10);
  const [full, setFull] = useState(false);
  const [grad, setGrad] = useState<'1' | '100'>('1');
  const narrow = useNarrow();
  const mEff = full ? INF : m;
  const gf = grad === '1' ? 1 : 100;

  const run = useMemo(() => getRun(mEff), [mEff]);
  const r1 = useMemo(() => getRun(1), []);
  const rInf = useMemo(() => getRun(INF), []);
  const bars = useMemo(() => {
    const ms = Array.from(new Set([...REFS, ...(full ? [] : [m])])).sort((a, b) => a - b);
    return [...ms.map((q) => ({ q, r: getRun(q) })), { q: INF, r: rInf }];
  }, [m, full, rInf]);

  const iters = run.iters;
  const evals = run.evals[run.evals.length - 1];
  const cost = lbfgsCost(run, iters, N, D, gf);
  const costInf = lbfgsCost(rInf, rInf.iters, N, D, gf);
  const stored = full ? iters : Math.min(m, iters);
  const memNow = 8 * 2 * stored * D;
  const loopFlops = 8 * stored * D;
  const gradFlops = 4 * N * D * gf;

  const maxK = Math.max(run.iters, r1.iters, rInf.iters);
  const series = (r: LbfgsRun) => r.gn.map((v, i) => [i, Math.max(v, 1e-9)] as [number, number]);
  const label = full ? (en ? 'm = ∞ (all pairs)' : 'm = ∞ (todos los pares)') : `m = ${m}`;

  const ratio = iters / rInf.iters;
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg: string;
  if (full) {
    msg = en ? `Full memory: ${iters} iterations. This is the reference: L-BFGS here equals BFGS with $\\gamma_k$ scaling at each iteration. Lower $m$ to see what is lost.` : `Memoria completa: ${iters} iteraciones. Es la referencia: aquí L-BFGS equivale a BFGS con el escalado $\\gamma_k$ de cada iteración. Baja $m$ y mira cuánto se pierde.`;
  } else if (m === 1) {
    tone = 'warn';
    msg = en ? `With $m = 1$ only the last pair is kept: ${iters} iterations, ${fnum(ratio, 3)} times full memory. This is memoryless BFGS, closely related to nonlinear conjugate gradient.` : `Con $m = 1$ solo se recuerda el último par: ${iters} iteraciones, ${fnum(ratio, 3)} veces las de la memoria completa. Es BFGS sin memoria, pariente cercano del gradiente conjugado no lineal.`;
  } else if (ratio <= 1.25) {
    tone = 'good';
    msg = en ? `With $m = ${m}$, ${iters} iterations suffice versus ${rInf.iters} with full memory (${fnum(ratio, 3)} times), storing ${dec(memNow)} rather than ${dec(8 * D * D)}.` : `Con $m = ${m}$ bastan ${iters} iteraciones frente a ${rInf.iters} con memoria completa (${fnum(ratio, 3)} veces), almacenando ${dec(memNow)} en lugar de ${dec(8 * D * D)}.`;
  } else {
    msg = en ? `With $m = ${m}$, ${iters} iterations are needed versus ${rInf.iters} with full memory (${fnum(ratio, 3)} times). Increasing $m$ still helps, with diminishing returns.` : `Con $m = ${m}$ hacen falta ${iters} iteraciones frente a ${rInf.iters} con memoria completa (${fnum(ratio, 3)} veces). Subir $m$ sigue compensando, pero con rendimientos decrecientes.`;
  }

  const reset = () => {
    setM(10);
    setFull(false);
    setGrad('1');
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? "Move m. The thick curve is the selected one; the others show m = 1 and full memory. Change gradient cost: if it is expensive, each saved iteration matters more." : "Mueve m. La curva gruesa es la elegida; las otras son m = 1 y memoria completa. Cambia el coste del gradiente: si es caro, cada iteración que se ahorra vale más."}
      controls={
        <>
          <Slider label={en ? "Memory $m$ (stored $(s, y)$ pairs)" : "Memoria $m$ (pares $(s, y)$ guardados)"} value={m} min={1} max={50} step={1} onChange={setM} format={(v) => String(v)} color="var(--viz-1)" disabled={full} />
          <Toggle label={en ? "Full memory ($m = \\infty$)" : "Memoria completa ($m = \\infty$)"} checked={full} onChange={setFull} />
          <Segmented<'1' | '100'> label={en ? "Cost of one gradient evaluation" : "Coste de una evaluación del gradiente"} value={grad} onChange={setGrad} options={[{ value: '1', label: en ? 'Linear model' : 'Modelo lineal' }, { value: '100', label: en ? '100 times more expensive' : '100 veces más caro' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Iterations to $\\norm{\\nabla f} \\le 10^{-6}$" : "Iteraciones hasta $\\norm{\\nabla f} \\le 10^{-6}$"} value={run.converged ? String(iters) : `${en ? 'more than' : 'más de'} ${MAXIT}`} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Evaluations of $f$ and $\\nabla f$" : "Evaluaciones de $f$ y $\\nabla f$"} value={String(evals)} />
          <Readout label={en ? "Modeled cost" : "Coste modelado"} value={`${fmtCount(cost)} flops`} />
          <Readout label={en ? "Cost relative to full memory" : "Coste frente a la memoria completa"} value={`${fnum(cost / costInf, 3)}×`} />
          <Readout label={en ? "Two-loop recursion / gradient, per iteration" : "Recursión de dos bucles / gradiente, por iteración"} value={`${fnum(loopFlops / gradFlops, 2)}`} />
          <Readout label={en ? "Pair memory ($2md$ numbers)" : "Memoria de los pares ($2md$ números)"} value={dec(memNow)} />
          <Readout label={en ? "Full Hessian ($d^2$ numbers)" : "Hessiano completo ($d^2$ números)"} value={dec(8 * D * D)} />
          <Readout label={en ? "With $d = 10^6$ and this $m$" : "Con $d = 10^6$ y este $m$"} value={full ? (en ? 'not applicable' : 'no aplica') : `${dec(8 * 2 * m * 1e6)} ${en ? 'versus' : 'frente a'} ${dec(8e12)}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "Gradient norm by iteration" : "Norma del gradiente por iteración"} />
          </div>
          <LineChart
            height={narrow ? 230 : 280}
            x={{ label: en ? 'iteration' : 'iteración', domain: [0, Math.ceil(maxK / 10) * 10], format: (v) => String(Math.round(v)) }}
            y={{ label: '‖∇f‖', log: true, format: expFmt, domain: [1e-7, 1] }}
            series={[
              { name: 'm = 1', color: 'var(--ink-3)', points: series(r1), dashed: true },
              { name: 'm = ∞', color: 'var(--ink-2)', points: series(rInf), dashed: true },
              { name: label, color: 'var(--viz-1)', points: series(run) },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
            <RichText text={en ? "Iterations to tolerance by $m$" : "Iteraciones hasta la tolerancia, según $m$"} />
          </div>
          <BarChart
            height={narrow ? 230 : 280}
            data={bars.map(({ q, r }) => ({ label: q === INF ? '∞' : String(q), value: r.converged ? r.iters : MAXIT }))}
            highlight={full ? '∞' : String(m)}
            y={{ label: en ? 'iterations' : 'iteraciones' }}
            format={(v) => String(Math.round(v))}
          />
        </div>
      </div>
    </Widget>
  );
}

export default function LbfgsMemorySlider({ locale = 'es' }: { locale?: Locale }) {
  return (
    <ClientOnly minHeight={620}>
      <LbfgsMemorySliderInner locale={locale} />
    </ClientOnly>
  );
}
