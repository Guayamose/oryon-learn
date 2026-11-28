import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Draggable,
  Contours,
  Curve,
  PointMark,
  Segmented,
  Slider,
  Readout,
  Callout,
  Legend,
  LineChart,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { FIT_MODELS, makeFit, runGaussNewton, runLM, fitReference, gnRate, fnum, type V2 } from './lib';

/*
  Interactivo 5 de m06-l13: Gauss-Newton y Levenberg-Marquardt.
  Pregunta: ¿cuándo Gauss-Newton se comporta como Newton y cuándo no, y qué añade Levenberg-Marquardt?
  Ajuste de una curva de dos parámetros (a, b). A la izquierda el plano de parámetros con las curvas de nivel del coste
  y las trayectorias de GN (naranja) y LM (violeta); a la derecha, los datos y las curvas ajustadas; debajo, el error
  frente a la iteración en escala logarítmica con la tasa lineal que predice el radio espectral de (JᵀJ)⁻¹S. El
  ruido σ controla el tamaño del residuo en el óptimo: con σ = 0 el término ignorado S es nulo.
*/

type MKey = 'exp' | 'mm';
const GN_COLOR = 'var(--viz-2)';
const LM_COLOR = 'var(--viz-7)';

export default function GaussNewtonLM({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mkey, setMkey] = useState<MKey>('exp');
  const [sigma, setSigma] = useState(0.5);
  const [startIdx, setStartIdx] = useState(1);
  const [start, setStart] = useState<V2>(FIT_MODELS.exp.starts[1]);
  const [damping, setDamping] = useState<'identity' | 'diag'>('identity');
  const [logMu, setLogMu] = useState(-3);
  const [shown, setShown] = useState<'gn' | 'lm'>('lm');
  const narrow = useNarrow();
  const model = FIT_MODELS[mkey];

  const fit = useMemo(() => makeFit(mkey, sigma), [mkey, sigma]);
  const xs = useMemo(() => fitReference(fit), [fit]);
  const cStar = useMemo(() => fit.cost(xs), [fit, xs]);
  const rate = useMemo(() => gnRate(fit, xs), [fit, xs]);

  const gn = useMemo(() => runGaussNewton(fit, start, 40), [fit, start]);
  const lm = useMemo(() => runLM(fit, start, 60, { mu0Factor: 10 ** logMu, damping }), [fit, start, logMu, damping]);

  // el error se mide contra x* y se acota en 1e-12: las iteraciones posteriores son ruido de redondeo
  // y dependen del motor de JavaScript (servidor frente a navegador), así que se recortan
  const FLOOR = 1e-12;
  const err = (x: number[]) => Math.hypot(x[0] - xs[0], x[1] - xs[1]);
  const cut = <T extends { x: number[] }>(arr: T[]): T[] => {
    const i = arr.findIndex((q) => err(q.x) < FLOOR);
    return i >= 0 ? arr.slice(0, i + 1) : arr;
  };
  const gnS = useMemo(() => cut(gn.steps), [gn, xs]); // eslint-disable-line react-hooks/exhaustive-deps
  const lmS = useMemo(() => cut(lm.steps), [lm, xs]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Math.max(gnS.length, lmS.length);
  const stepper = useStepper(total, { interval: 700 });
  const { step, setStep } = stepper;
  useEffect(() => setStep(0), [mkey, sigma, start, damping, logMu, setStep]);
  const kG = Math.min(step, gnS.length - 1);
  const kL = Math.min(step, lmS.length - 1);

  // ventana del plano de parámetros: envuelve al óptimo, al valor verdadero y a los arranques
  const win = useMemo(() => {
    const pts: V2[] = [xs, model.xTrue, ...model.starts];
    const lo: V2 = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
    const hi: V2 = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const sx = Math.max(hi[0] - lo[0], 0.8);
    const sy = Math.max(hi[1] - lo[1], 0.8);
    return { x: [lo[0] - 0.35 * sx, hi[0] + 0.35 * sx] as V2, y: [lo[1] - 0.35 * sy, hi[1] + 0.35 * sy] as V2 };
  }, [xs, model]);
  const inWin = (p: Vec2): V2 => [Math.max(win.x[0], Math.min(win.x[1], p[0])), Math.max(win.y[0], Math.min(win.y[1], p[1]))];

  const levels = useMemo(() => {
    const vals: number[] = [];
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) vals.push(fit.cost([win.x[0] + ((win.x[1] - win.x[0]) * (i + 0.5)) / 12, win.y[0] + ((win.y[1] - win.y[0]) * (j + 0.5)) / 12]) - cStar);
    vals.sort((a, b) => a - b);
    const q = Math.max(vals[Math.floor(vals.length * 0.6)], 1e-3);
    return [0.003, 0.012, 0.04, 0.1, 0.22, 0.4, 0.7, 1, 1.6, 2.6].map((c) => cStar + c * q);
  }, [fit, win, cStar]);

  const pathG = gnS.slice(0, kG + 1).map((s) => s.x as Vec2);
  const pathL = lmS.slice(0, kL + 1).map((s) => s.x as Vec2);

  // curvas ajustadas
  const tMax = 4.8;
  const curveOf = (x: V2): Vec2[] =>
    Array.from({ length: 90 }, (_, i) => {
      const t = (i / 89) * tMax;
      const v = model.value(t, x);
      return (Number.isFinite(v) && v > model.win.y[0] - 1 && v < model.win.y[1] + 1 ? [t, v] : [NaN, NaN]) as Vec2;
    });
  const curveG = curveOf(gnS[kG].x as V2);
  const curveL = curveOf(lmS[kL].x as V2);
  const truth = curveOf(model.xTrue);

  // errores y tasa
  // las cifras menos significativas dependen del motor: se cuantiza a 0.02 décadas
  const quant = (e: number) => 10 ** (Math.round(Math.log10(Math.max(e, FLOOR)) * 50) / 50);
  const errMax = Math.max(1, ...gnS.map((q) => err(q.x)), ...lmS.map((q) => err(q.x)));
  const errTop = Math.min(1e8, 10 ** Math.ceil(Math.log10(errMax * 1.5)));
  const rawG = gnS.map((s) => err(s.x));
  const rawL = lmS.map((s) => err(s.x));
  const eG = rawG.map(quant);
  const eL = rawL.map(quant);
  const ptsG: [number, number][] = eG.map((e, i) => [i, e]);
  const ptsL: [number, number][] = eL.map((e, i) => [i, e]);
  const pred: [number, number][] = [];
  if (Number.isFinite(rate) && rate > 0 && rate < 1 && rawG[0] > 1e-9) {
    for (let i = 0; i < Math.min(total, 40); i++) pred.push([i, quant(eG[0] * rate ** i)]);
  }
  const reached = (e: number[], tol: number) => e.findIndex((v) => v < tol);
  const nG = reached(rawG, 1e-8);
  const nL = reached(rawL, 1e-8);
  const measured = (() => {
    const idx = rawG.map((e, i) => (e < 1e-3 && e > 1e-10 ? i : -1)).filter((i) => i >= 0);
    if (idx.length < 3) return null;
    const a = idx[0];
    const b = idx[idx.length - 1];
    return (rawG[b] / rawG[a]) ** (1 / (b - a));
  })();

  const resNorm = Math.sqrt(2 * cStar);
  const gnFinal = gnS[gnS.length - 1];
  const gnOk = nG >= 0;
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (sigma === 0) {
    tone = 'good';
    msg = en ? `Noise-free data: the residual at the optimum is zero, $\\mat{S} = \\sum r_i \\nabla^2 r_i = \\mat{0}$ and Gauss-Newton approaches Newton at the limit: quadratic convergence${gnOk ? ` (${nG} iterations)` : ''}.` : `Datos sin ruido: el residuo en el óptimo es cero, $\\mat{S} = \\sum r_i \\nabla^2 r_i = \\mat{0}$ y Gauss-Newton coincide con Newton en el límite: convergencia cuadrática${gnOk ? ` (${nG} iteraciones)` : ''}.`;
  } else if (!gnOk && (gn.status === 'diverged' || gnFinal.cost > cStar * 1.5 + 1e-6)) {
    tone = 'warn';
    msg = en ? `Pure Gauss-Newton did not reach the minimum from this start (it lacks line search or damping and the linear residual model becomes unreliable). Levenberg-Marquardt ${nL >= 0 ? `did: ${nL} iterations` : 'tries with short steps'}.` : `Gauss-Newton puro no llegó al mínimo desde esta salida (no tiene búsqueda lineal ni amortiguamiento y el modelo lineal del residuo deja de valer). Levenberg-Marquardt ${nL >= 0 ? `sí: ${nL} iteraciones` : 'lo intenta con pasos cortos'}.`;
  } else if (Number.isFinite(rate) && rate < 1) {
    tone = 'info';
    msg = en ? `Residual at the optimum $\\norm{\\vb{r}^\\star} = ${fnum(resNorm, 3)}$: the neglected term matters and convergence is linear with rate $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S}) = ${fnum(rate, 3)}$${measured ? ` (measured: ${fnum(measured, 3)})` : ''}. Increase $\\sigma$ and the slope worsens.` : `Residuo en el óptimo $\\norm{\\vb{r}^\\star} = ${fnum(resNorm, 3)}$: el término ignorado pesa y la convergencia es lineal con tasa $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S}) = ${fnum(rate, 3)}$${measured ? ` (medida: ${fnum(measured, 3)})` : ''}. Sube $\\sigma$ y la pendiente de la recta empeora.`;
  } else {
    tone = 'warn';
    msg = en ? `The rate $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S}) = ${fnum(rate, 3)} \\ge 1$: Gauss-Newton does not converge locally to this minimum; Levenberg-Marquardt does because it damps the step.` : `La tasa $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S}) = ${fnum(rate, 3)} \\ge 1$: Gauss-Newton no converge localmente a este mínimo; Levenberg-Marquardt sí, porque amortigua el paso.`;
  }

  const reset = () => {
    setMkey('exp');
    setSigma(0.5);
    setStartIdx(1);
    setStart(FIT_MODELS.exp.starts[1]);
    setDamping('identity');
    setLogMu(-3);
    setShown('lm');
    stepper.reset();
  };
  const changeModel = (k: MKey) => {
    setMkey(k);
    setStartIdx(1);
    setStart(FIT_MODELS[k].starts[1]);
  };

  const hS = narrow ? 260 : 300;
  const mu = lmS[kL];

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Increase the noise σ: the optimum residual grows and the Gauss-Newton error line changes slope. Change the start and see when Gauss-Newton fails but Levenberg-Marquardt does not." : "Sube el ruido σ: el residuo en el óptimo crece y la recta de error de Gauss-Newton se inclina. Cambia de arranque y mira cuándo Gauss-Newton se pierde y Levenberg-Marquardt no."}
      controls={
        <>
          <Segmented<MKey> label={en ? "Model" : "Modelo"} value={mkey} onChange={changeModel} options={(Object.keys(FIT_MODELS) as MKey[]).map((k) => ({ value: k, label: en && k === 'exp' ? 'Exponential' : FIT_MODELS[k].label }))} />
          <Slider label={en ? "Data noise $\\sigma$" : "Ruido $\\sigma$ de los datos"} value={sigma} min={0} max={1} step={0.05} onChange={setSigma} format={(v) => fnum(v, 2)} color="var(--viz-5)" />
          <Segmented<'1' | '2'>
            label={en ? "Start" : "Arranque"}
            value={startIdx === 0 ? '1' : '2'}
            onChange={(v) => {
              const i = v === '1' ? 0 : 1;
              setStartIdx(i);
              setStart(model.starts[i]);
            }}
            options={[
              { value: '1', label: 'A' },
              { value: '2', label: 'B' },
            ]}
          />
          <Segmented<'identity' | 'diag'>
            label={en ? "LM damping" : "Amortiguamiento de LM"}
            value={damping}
            onChange={setDamping}
            options={[
              { value: 'identity', label: 'Levenberg (I)' },
              { value: 'diag', label: 'Marquardt (diag)' },
            ]}
          />
          <Slider label={en ? "Relative $\\mu_0$ (log scale)" : "$\\mu_0$ relativo (escala log)"} value={logMu} min={-6} max={2} step={0.5} onChange={setLogMu} format={(v) => `1e${v}`} color={LM_COLOR} />
          <Segmented<'gn' | 'lm'> label={en ? "Fitted curve shown" : "Curva ajustada que se muestra"} value={shown} onChange={setShown} options={[{ value: 'gn', label: 'GN' }, { value: 'lm', label: 'LM' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Residual at optimum $\\norm{\\vb{r}^\\star}$" : "Residuo en el óptimo $\\norm{\\vb{r}^\\star}$"} value={fnum(resNorm, 3)} emphasis />
          <Readout label={en ? "Predicted GN rate $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S})$" : "Tasa de GN predicha $\\rho((\\mat{J}\\T\\mat{J})^{-1}\\mat{S})$"} value={fnum(rate, 3)} />
          <Readout label={en ? "Iterations to $10^{-8}$: GN and LM" : "Iteraciones hasta $10^{-8}$: GN y LM"} value={`${nG >= 0 ? nG : 'no'} ${en ? 'and' : 'y'} ${nL >= 0 ? nL : 'no'}`} />
          <Readout label={en ? "LM: $\\mu$ and rejections" : "LM: $\\mu$ y rechazos"} value={`${fnum(mu.mu, 2)} ${en ? 'and' : 'y'} ${mu.rejected}`} />
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.7rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
            <RichText text={en ? `Parameter plane $(${model.names[0]}, ${model.names[1]})$ and cost contours` : `Plano de parámetros $(${model.names[0]}, ${model.names[1]})$ y curvas de nivel del coste`} />
          </div>
          <Plot x={win.x} y={win.y} equal={false} height={hS} grid="major" margin={{ left: 36, bottom: 26, top: 10, right: 12 }} ariaLabel={en ? "Gauss-Newton and Levenberg-Marquardt paths in parameter space" : "Trayectorias de Gauss-Newton y Levenberg-Marquardt en el plano de parámetros"}>
            <Contours f={(a, b) => fit.cost([a, b])} levels={levels} color="var(--ink-3)" width={1.1} />
            <PointMark at={xs as Vec2} color="var(--ink-2)" r={5} hollow />
            <PointMark at={model.xTrue as Vec2} color="var(--viz-3)" r={4} hollow />
            <Curve points={pathG} color={GN_COLOR} width={2.2} />
            {pathG.map((p, i) => (
              <PointMark key={`g${i}`} at={p} color={GN_COLOR} r={i === pathG.length - 1 ? 5 : 2.6} />
            ))}
            <Curve points={pathL} color={LM_COLOR} width={2.2} />
            {pathL.map((p, i) => (
              <PointMark key={`l${i}`} at={p} color={LM_COLOR} r={i === pathL.length - 1 ? 5 : 2.6} />
            ))}
            <Draggable value={start} onChange={(p) => setStart(inWin(p))} constrain={inWin} color="var(--viz-1)" r={7} label="x_0" labelOffset={[0, -16]} name={en ? "fitting start" : "arranque del ajuste"} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink-2)', marginBottom: '0.2rem' }}>
            <RichText text={`${en ? 'Data and fitted curve' : 'Datos y curva ajustada'}, $${model.tex}$`} />
          </div>
          <Plot x={[0, tMax]} y={model.win.y} equal={false} height={hS} grid="major" xLabel="t" margin={{ left: 36, bottom: 30, top: 10, right: 12 }} ariaLabel={en ? "Data and fitted curves" : "Datos y curvas ajustadas"}>
            <Curve points={truth} color="var(--ink-2)" width={1.5} dashed />
            <Curve points={shown === 'gn' ? curveG : curveL} color={shown === 'gn' ? GN_COLOR : LM_COLOR} width={2.6} />
            {model.t.map((t, i) => (
              <PointMark key={i} at={[t, fit.y[i]]} color="var(--viz-1)" r={3.6} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Player locale={locale} stepper={stepper} label={(i) => `${en ? 'iteration' : 'iteración'} ${i}`} />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          series={[
            { name: en ? 'GN error' : 'error de GN', points: ptsG, color: GN_COLOR },
            { name: en ? 'LM error' : 'error de LM', points: ptsL, color: LM_COLOR },
            ...(pred.length ? [{ name: en ? 'line with predicted rate' : 'recta con la tasa predicha', points: pred, color: 'var(--ink-2)', dashed: true }] : []),
          ]}
          x={{ label: en ? 'iteration k' : 'iteración k', domain: [0, Math.max(total - 1, 5)] }}
          y={{ label: 'error', log: true, domain: [FLOOR, errTop] }}
          marker={step}
          height={narrow ? 190 : 210}
          endDots={false}
        />
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'Gauss-Newton', color: GN_COLOR, kind: 'dot' },
            { label: 'Levenberg-Marquardt', color: LM_COLOR, kind: 'dot' },
            { label: en ? 'local minimum $\\vb{x}^\\star$' : 'mínimo local $\\vb{x}^\\star$', color: 'var(--ink-2)', kind: 'dot' },
            { label: en ? 'true parameters' : 'parámetros verdaderos', color: 'var(--viz-3)', kind: 'dot' },
            { label: en ? 'data' : 'datos', color: 'var(--viz-1)', kind: 'dot' },
            { label: en ? 'curve using true parameters' : 'curva con los parámetros verdaderos', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
