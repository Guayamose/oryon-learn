import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Segment, Slider, Readout, Legend, Callout, RichText, useNarrow, num, ROLE, type Vec2 } from '@/widgets/kit';
import { POLY, polyData, svdJacobi, projections, ridgeFit, isNonzero, monoRow, fmtLam } from './lib';
import { PlotText, PlotRect, PanelTitle } from './ui';

/*
  Interactivo 4 de m11-l04: el atajo de la validación dejando uno fuera.
  Pregunta: ¿por qué basta un ajuste para conocer los n residuos dejando uno fuera, y qué puntos pesan más?
  Datos: los 15 puntos del polinomio de la lección (x equiespaciado en [0, 1], y = sin(2πx) + 0.3 ε con la semilla 0 de
  NumPy, los mismos de la celda). Modelo: ridge sobre x, ..., x¹⁵ estandarizadas con la media y la desviación típica de
  los 15 puntos, con término independiente sin penalizar. Para el punto elegido se reentrena de verdad sin él (con el
  mismo escalado, recentrando) y se compara su residuo con la fórmula e_i / (1 − h_ii) del ajuste completo.
*/

const DEG = POLY.degree;
const INIT_LOG = -3;
const INIT_I = 14;

export default function LooLeverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logLam, setLogLam] = useState(INIT_LOG);
  const [sel, setSel] = useState(INIT_I);
  const narrow = useNarrow();

  const base = useMemo(() => {
    const D = polyData();
    const svd = svdJacobi(D.Z);
    return { D, svd, uy: projections(svd, D.yc) };
  }, []);
  const { D, svd, uy } = base;
  const n = D.yc.length;
  const lam = 10 ** logLam;
  const fit = ridgeFit(svd, D.yc, uy, lam);

  const zRow = (x: number) => monoRow(x, DEG).map((v, k) => (v - D.mu[k]) / D.s[k]);
  const fFull = (x: number) => D.ybar + zRow(x).reduce((a, z, k) => a + z * fit.coef[k], 0);

  // reajuste real sin el punto sel: mismo escalado, recentrado, SVD de la traspuesta (14 × 15 tiene más columnas que filas)
  const loo = useMemo(() => {
    const idx = Array.from({ length: n }, (_, i) => i).filter((i) => i !== sel);
    const Zr = idx.map((i) => D.Z[i]);
    const yr = idx.map((i) => D.yc[i]);
    const m = idx.length;
    const zbar = Zr[0].map((_, k) => Zr.reduce((a, r) => a + r[k], 0) / m);
    const ybar = yr.reduce((a, b) => a + b, 0) / m;
    const A = Zr.map((r) => r.map((v, k) => v - zbar[k]));
    const AT = A[0].map((_, k) => A.map((r) => r[k]));
    const s = svdJacobi(AT); // AT = U' D V'ᵀ  ⇒  A = V' D U'ᵀ
    const d1 = s.d[0];
    const coef = new Array(DEG).fill(0);
    s.d.forEach((d, j) => {
      if (!isNonzero(d, d1)) return;
      const uyj = s.V[j].reduce((a, v, i) => a + v * (yr[i] - ybar), 0);
      const c = (d / (d * d + lam)) * uyj;
      for (let k = 0; k < DEG; k++) coef[k] += c * s.U[j][k];
    });
    const pred = (x: number) => D.ybar + ybar + zRow(x).reduce((a, z, k) => a + (z - zbar[k]) * coef[k], 0);
    return { pred };
  }, [sel, lam]); // eslint-disable-line react-hooks/exhaustive-deps

  const xs = POLY.x;
  const ys = POLY.y;
  const xi = xs[sel];
  const yi = ys[sel];
  const yhat = D.ybar + fit.fitted[sel];
  const e = yi - yhat;
  const h = fit.h[sel];
  const eFormula = e / (1 - h);
  const eRefit = yi - loo.pred(xi);
  const meanH = (1 + fit.df) / n;

  const reset = () => {
    setLogLam(INIT_LOG);
    setSel(INIT_I);
  };
  const pick = (p: Vec2) => {
    let best = 0;
    xs.forEach((x, i) => {
      if (Math.abs(x - p[0]) < Math.abs(xs[best] - p[0])) best = i;
    });
    setSel(best);
  };

  const msg = (() => {
    if (h > 0.9) return { tone: 'warn' as const, text: en ? `$h_{ii} = ${num(h, 3)}$: the fit nearly passes through the point (small $e_i$), but without it the curve moves far away. Dividing by $1 - h_{ii} = ${num(1 - h, 3)}$ recovers that error.` : `$h_{ii} = ${num(h, 3)}$: el ajuste casi pasa por el punto ($e_i$ pequeño), pero sin él la curva se va lejos. Dividir por $1 - h_{ii} = ${num(1 - h, 3)}$ recupera ese error.` };
    if (Math.abs(eFormula) > 2 * Math.abs(e) + 1e-9) return { tone: 'info' as const, text: en ? `The leave-one-out residual is ${num(Math.abs(eFormula / e), 1)} times the full-fit residual: the point pulls the curve toward itself.` : `El residuo dejando fuera el punto es ${num(Math.abs(eFormula / e), 1)} veces el del ajuste completo: el punto tira de la curva hacia sí.` };
    return null;
  })();

  const yDom: [number, number] = [-2.3, 2.3];
  return (
    <Widget
      onReset={reset}
      hint={en ? "Click near a point to leave it out and move $\\lambda$. Compare the last two readings: the formula and refit agree." : "Pulsa cerca de un punto para dejarlo fuera y mueve $\\lambda$. Compara las dos últimas lecturas: la fórmula y el reajuste coinciden."}
      controls={
        <>
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-10} max={1} step={0.05} onChange={setLogLam} format={(v) => `${num(v, 2)} (λ = ${fmtLam(10 ** v)})`} />
          <Slider label={en ? "Point left out, $i$" : "Punto que se deja fuera, $i$"} value={sel + 1} min={1} max={n} step={1} onChange={(v) => setSel(Math.round(v) - 1)} format={(v) => `${Math.round(v)} (x = ${num(xs[Math.round(v) - 1], 3)})`} />
        </>
      }
      readouts={
        <>
          <Readout label="$\mathrm{df}(\lambda)$" value={num(fit.df, 2)} />
          <Readout label={en ? "Leverage $h_{ii}$" : "Influencia $h_{ii}$"} value={num(h, 3)} emphasis />
          <Readout label={en ? "Full-fit residual $e_i$" : "Residuo del ajuste completo $e_i$"} value={num(e, 3)} color={ROLE.model} />
          <Readout label={en ? "Formula $e_i / (1 - h_{ii})$" : "Fórmula $e_i / (1 - h_{ii})$"} value={num(eFormula, 4)} color="var(--viz-5)" />
          <Readout label={en ? "Refitting without the point" : "Reentrenando sin el punto"} value={num(eRefit, 4)} color="var(--viz-5)" />
          <Readout label={en ? "LOOCV (mean of all 15)" : "LOOCV (media de los 15)"} value={num(fit.cv, 3)} />
          <Readout label="GCV" value={num(fit.gcv, 3)} />
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <PanelTitle text={`${en ? 'Degree-15 ridge with' : 'Ridge de grado 15 con'} $\\lambda = 10^{${num(logLam, 2).replace('−', '-')}}$: ${en ? 'full fit and without point' : 'ajuste completo y sin el punto'} ${sel + 1}`}  />
      <Plot x={[-0.04, 1.04]} y={yDom} equal={false} height={narrow ? 240 : 290} grid="major" xStep={0.25} yStep={1} ticks={!narrow} onClick={pick} ariaLabel={en ? "Ridge fit with and without the selected point" : "Ajuste de ridge con y sin el punto elegido"}>
        <FunctionGraph f={(x) => Math.sin(2 * Math.PI * x)} color="var(--ink-2)" width={1.25} dashed opacity={0.7} />
        <FunctionGraph f={fFull} color={ROLE.model} width={2.25} domain={[0, 1]} />
        <FunctionGraph f={loo.pred} color="var(--viz-5)" width={2} dashed domain={[0, 1]} />
        <Segment from={[xi - 0.008, yi]} to={[xi - 0.008, Math.max(yDom[0], Math.min(yDom[1], yhat))]} color={ROLE.model} width={3} />
        <Segment from={[xi + 0.008, yi]} to={[xi + 0.008, Math.max(yDom[0], Math.min(yDom[1], loo.pred(xi)))]} color="var(--viz-5)" width={3} />
        {xs.map((x, i) => (
          <PointMark key={i} at={[x, ys[i]]} color={ROLE.data} r={i === sel ? 7 : 4.5} hollow={i === sel} />
        ))}
      </Plot>
      <PanelTitle text={en ? "Leverages $h_{ii}$ (hat-matrix diagonal) and their mean $(1 + \\mathrm{df})/n$" : "Influencias $h_{ii}$ (diagonal de la matriz sombrero) y su media $(1 + \\mathrm{df})/n$"} />
      <Plot x={[narrow ? -0.15 : -0.1, 1.04]} y={[-0.06, 1.08]} equal={false} height={narrow ? 120 : 140} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 8, top: 6, bottom: 8 }} onClick={pick} ariaLabel={en ? "Hat-matrix diagonal at each point" : "Diagonal de la matriz sombrero en cada punto"}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <Segment from={[-0.04, t]} to={[1.04, t]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-0.04, t]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
              {String(t)}
            </PlotText>
          </g>
        ))}
        {fit.h.map((hv, i) => (
          <PlotRect key={i} x0={xs[i] - 0.022} x1={xs[i] + 0.022} y0={0} y1={hv} fill={i === sel ? 'var(--viz-5)' : 'var(--viz-1)'} opacity={i === sel ? 0.85 : 0.55} />
        ))}
        <Segment from={[-0.04, meanH]} to={[1.04, meanH]} color="var(--ink-2)" width={1.5} dashed />
        <PlotText at={[0.5, meanH]} offset={[0, -9]}>
          {`${en ? 'mean' : 'media'} ${num(meanH, 3)}`}
        </PlotText>
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'fit with all 15 points and residual $e_i$' : 'ajuste con los 15 puntos y su residuo $e_i$', color: ROLE.model, kind: 'line' },
            { label: en ? 'fit without point $i$ and its residual' : 'ajuste sin el punto $i$ y su residuo', color: 'var(--viz-5)', kind: 'dash' },
            { label: '$\\sin(2\\pi x)$', color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
