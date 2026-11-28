import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText } from '@/widgets/kit';
import { precomputeDD, evalDD, ddSingularValues, DD_GRID, DD_N, DD_D, DD_SCEN, DD_SEEDS, sci, sciE, sciTex, type DDPre, type DDScenario } from './lib';
import { Chart, ChartTitle, Dot, Note, pathFrom, useElementWidth } from './charts';

/**
 * El pico de interpolación.
 * Pregunta: ¿por qué el error de la solución de mínima norma explota justo cuando hay tantos parámetros como datos?
 * Regresión lineal con n = 30 datos y las p primeras de D = 120 características gaussianas. Al acercarse p a n, el menor
 * valor singular de X_p tiende a 0 (borde de Marchenko-Pastur, |√n − √p|), la norma de ŵ = X_p⁺ y se dispara y el
 * error de test tiene un pico; pasado p = n, σ_min vuelve a crecer y el error baja otra vez. Un λ de ridge aplana el pico.
 */

const cache = new Map<DDScenario, DDPre>();
const LAM_ZERO = -3; // a la izquierda de este valor, λ = 0
const idxOf = (p: number) => DD_GRID.reduce((best, q, i) => (Math.abs(q - p) < Math.abs(DD_GRID[best] - p) ? i : best), 0);
const P0 = 26;

export default function InterpolationPeak({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [scenario, setScenario] = useState<DDScenario>('repartida');
  const [pi, setPi] = useState(idxOf(P0));
  const [logLam, setLogLam] = useState(-3.5);
  const [pre, setPre] = useState<DDPre | null>(null);
  const [wrapRef, w] = useElementWidth<HTMLDivElement>(700);
  const narrow = w < 600;

  useEffect(() => {
    let alive = true;
    const hit = cache.get(scenario);
    if (hit) {
      setPre(hit);
      return;
    }
    setPre(null);
    // se calcula tras pintar para no bloquear la carga de la página (unos 200 ms)
    const id = window.setTimeout(() => {
      const r = precomputeDD(scenario);
      cache.set(scenario, r);
      if (alive) setPre(r);
    }, 30);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [scenario]);

  const lam = logLam <= LAM_ZERO ? 0 : 10 ** logLam;
  const c0 = useMemo(() => (pre ? evalDD(pre, 0) : null), [pre]);
  const cL = useMemo(() => (pre && lam > 0 ? evalDD(pre, lam) : null), [pre, lam]);
  const p = DD_GRID[pi];
  const rho = p / DD_N;
  const noise = DD_SCEN[scenario].noise;
  const nullErr = noise * noise + 1; // predecir siempre 0: δ² + ‖β‖² (δ = desviación típica del ruido)

  const reset = () => {
    setScenario('repartida');
    setPi(idxOf(P0));
    setLogLam(-3.5);
  };

  const xAx = { domain: [0, (DD_D + 2) / DD_N] as [number, number], ticks: [0, 1, 2, 3, 4], label: 'p / n' };
  const onDrag = (v: number) => setPi(idxOf(Math.round(v * DD_N)));
  const pts = (ys: number[] | undefined) => (c0 && ys ? c0.p.map((pp, i) => [pp / DD_N, ys[i]] as [number, number]) : []);
  const i0 = c0 ? c0.p.indexOf(p) : -1;
  // espectro de la repetición cuyo σ_min es la mediana (la que mejor representa la curva)
  const sv = useMemo(() => {
    if (!pre) return [] as number[];
    const all = Array.from({ length: DD_SEEDS }, (_, s) => ddSingularValues(pre, p, s));
    const order = all.map((v, s) => [v[v.length - 1], s] as [number, number]).sort((a, b) => a[0] - b[0]);
    return all[order[Math.floor(order.length / 2)][1]];
  }, [pre, p]);
  const mpLo = Math.abs(Math.sqrt(DD_N) - Math.sqrt(p));
  const mpHi = Math.sqrt(DD_N) + Math.sqrt(p);

  const bestIdx = c0 ? c0.err.reduce((bi, v, i) => (v < c0.err[bi] ? i : bi), 0) : 0;
  const bestRidgeIdx = cL ? cL.err.reduce((bi, v, i) => (v < cL.err[bi] ? i : bi), 0) : 0;
  const chartH = narrow ? 165 : 175;
  const marker = (c: { sx: (v: number) => number; y0: number; y1: number }) => (
    <>
      <line x1={c.sx(1)} x2={c.sx(1)} y1={c.y0} y2={c.y1} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="2 3" />
      <line x1={c.sx(rho)} x2={c.sx(rho)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1.2} opacity={0.6} />
    </>
  );

  const theoryInv: [number, number][] = [];
  for (let q = 1; q <= DD_D; q += 0.25) {
    const d = Math.abs(Math.sqrt(DD_N) - Math.sqrt(q));
    theoryInv.push([q / DD_N, d > 1e-6 ? 1 / d : NaN]);
  }

  return (
    <Widget
      layout="bottom"
      hint={en ? "Move $p$ (or drag on any graph) and observe $p = n$. Then increase $\\lambda$ and change scenario." : "Mueve $p$ (o arrastra sobre cualquier gráfico) y fíjate en $p = n$. Después sube $\\lambda$ y cambia de escenario."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Where the signal is" : "Dónde está la señal"}
            value={scenario}
            onChange={setScenario}
            options={[
              { value: 'repartida', label: (en ? 'Spread across many features' : 'Repartida en muchas características') },
              { value: 'concentrada', label: (en ? 'Concentrated in the first features' : 'Concentrada en las primeras') },
            ]}
          />
          <Slider label={en ? "Features: $p$" : "Características: $p$"} value={pi} min={0} max={DD_GRID.length - 1} step={1} onChange={setPi} format={(v) => String(DD_GRID[v])} />
          <Slider label="Ridge: $\lambda$" value={logLam} min={-3.5} max={2.5} step={0.1} onChange={setLogLam} color="var(--viz-2)" format={(v) => (v <= LAM_ZERO ? '0' : sciE(10 ** v))} />
        </>
      }
      readouts={
        c0 && i0 >= 0 ? (
          <>
            <Readout label="$p/n$" value={rho.toFixed(2)} />
            <Readout label={en ? "Test error, minimum norm" : "Error de test, mínima norma"} value={sci(c0.err[i0])} color="var(--viz-1)" emphasis />
            {cL && <Readout label={`${en ? "Test error, ridge" : "Error de test, ridge"} $\\lambda = ${sciTex(lam)}$`} value={sci(cL.err[i0])} color="var(--viz-2)" emphasis />}
            <Readout label={en ? "$\\norm{\\hat{\\vb{w}}}$ (minimum norm)" : "$\\norm{\\hat{\\vb{w}}}$ (mínima norma)"} value={sci(c0.wnorm[i0])} />
            <Readout label={en ? "$\\sigma_{\\min}(\\mat{X}_p)$, median (theory $\\abs{\\sqrt{n} - \\sqrt{p}}$)" : "$\\sigma_{\\min}(\\mat{X}_p)$, mediana (teoría $\\abs{\\sqrt{n} - \\sqrt{p}}$)"} value={`${sci(1 / c0.invSmin[i0])} (${sci(mpLo)})`} />
            <Readout label={en ? "Always predict 0" : "Predecir siempre 0"} value={sci(nullErr)} />
          </>
        ) : (
          <Readout label={en ? "Status" : "Estado"} value={en ? "calculating…" : "calculando…"} />
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Legend
          items={[
            { label: (en ? 'minimum norm ($\\lambda = 0$)' : 'mínima norma ($\\lambda = 0$)'), color: 'var(--viz-1)', kind: 'line' },
            ...(cL ? [{ label: 'ridge', color: 'var(--viz-2)', kind: 'line' as const }] : []),
            { label: (en ? 'theory or reference' : 'teoría o referencia'), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
        {!c0 ? (
          <div style={{ height: 2 * chartH + 60, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontFamily: 'var(--font-sans)' }}>{en ? "Calculating" : "Calculando"} 5 × {DD_GRID.length} {en ? "fits…" : "ajustes…"}</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? 12 : 18, marginTop: 6 }}>
            <div style={{ minWidth: 0 }}>
              <ChartTitle>{en ? "Test error (median of 5 repetitions)" : "Error de test (mediana de 5 repeticiones)"}</ChartTitle>
              <Chart x={xAx} y={{ domain: [0.3, 300], log: true, ticks: [1, 10, 100] }} height={chartH} onDragX={onDrag} ariaLabel={en ? "Test error versus p/n" : "Error de test en función de p/n"}>
                {(c) => (
                  <>
                    {marker(c)}
                    <line x1={c.x0} x2={c.x1} y1={c.sy(nullErr)} y2={c.sy(nullErr)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="5 4" />
                    <Note x={c.x1 - 4} y={c.sy(nullErr) - 6} anchor="end" muted>
                      {en ? "predict 0" : "predecir 0"}
                    </Note>
                    <path d={pathFrom(pts(c0.err), c)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
                    {cL && <path d={pathFrom(pts(cL.err), c)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
                    <Dot cx={c.sx(c0.p[bestIdx] / DD_N)} cy={c.sy(c0.err[bestIdx])} color="var(--viz-1)" r={4} hollow />
                    {cL && <Dot cx={c.sx(cL.p[bestRidgeIdx] / DD_N)} cy={c.sy(cL.err[bestRidgeIdx])} color="var(--viz-2)" r={4} hollow />}
                    <Dot cx={c.sx(rho)} cy={c.sy(Math.min(300, c0.err[i0]))} color="var(--viz-1)" r={4.5} />
                    {cL && <Dot cx={c.sx(rho)} cy={c.sy(Math.min(300, cL.err[i0]))} color="var(--viz-2)" r={4.5} />}
                    <Note x={c.sx(1) + 5} y={c.y1 + 12} muted>
                      p = n
                    </Note>
                  </>
                )}
              </Chart>
            </div>
            <div style={{ minWidth: 0 }}>
              <ChartTitle>
                <RichText text={en ? "Solution norm $\\norm{\\hat{\\vb{w}}}$" : "Norma de la solución $\\norm{\\hat{\\vb{w}}}$"} />
              </ChartTitle>
              <Chart x={xAx} y={{ domain: [0.1, 30], log: true, ticks: [0.1, 1, 10] }} height={chartH} onDragX={onDrag} ariaLabel={en ? "Solution norm versus p/n" : "Norma de la solución en función de p/n"}>
                {(c) => (
                  <>
                    {marker(c)}
                    <line x1={c.x0} x2={c.x1} y1={c.sy(1)} y2={c.sy(1)} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="5 4" />
                    <Note x={c.x1 - 4} y={c.sy(1) - 6} anchor="end" muted>
                      ‖β‖ = 1
                    </Note>
                    <path d={pathFrom(pts(c0.wnorm), c)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
                    {cL && <path d={pathFrom(pts(cL.wnorm), c)} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
                    <Dot cx={c.sx(rho)} cy={c.sy(Math.min(30, c0.wnorm[i0]))} color="var(--viz-1)" r={4.5} />
                    {cL && <Dot cx={c.sx(rho)} cy={c.sy(Math.min(30, cL.wnorm[i0]))} color="var(--viz-2)" r={4.5} />}
                  </>
                )}
              </Chart>
            </div>
            <div style={{ minWidth: 0 }}>
              <ChartTitle>
                <RichText text={en ? "Amplification $1/\\sigma_{\\min}(\\mat{X}_p)$" : "Amplificación $1/\\sigma_{\\min}(\\mat{X}_p)$"} />
              </ChartTitle>
              <Chart x={xAx} y={{ domain: [0.05, 30], log: true, ticks: [0.1, 1, 10] }} height={chartH} onDragX={onDrag} ariaLabel={en ? "Inverse smallest singular value versus p/n" : "Inverso del menor valor singular en función de p/n"}>
                {(c) => (
                  <>
                    {marker(c)}
                    <path d={pathFrom(theoryInv, c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
                    <path d={pathFrom(pts(c0.invSmin), c)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
                    <Dot cx={c.sx(rho)} cy={c.sy(Math.min(30, c0.invSmin[i0]))} color="var(--viz-1)" r={4.5} />
                    <Note x={c.x1 - 4} y={c.y1 + 12} anchor="end" muted>
                      {en ? "theory: 1/|√n − √p|" : "teoría: 1/|√n − √p|"}
                    </Note>
                  </>
                )}
              </Chart>
            </div>
            <div style={{ minWidth: 0 }}>
              <ChartTitle>
                <RichText text={en ? (`Singular values of $\\mat{X}_p$ with $p = ${p}$`) : (`Valores singulares de $\\mat{X}_p$ con $p = ${p}$`)} />
              </ChartTitle>
              <Chart x={{ domain: [0.1, 30], log: true, ticks: [0.1, 1, 10], label: (en ? 'σᵢ (logarithmic scale)' : 'σᵢ (escala logarítmica)'), format: (v) => String(v) }} y={{ domain: [0, 1], ticks: [] }} height={narrow ? 110 : 120} ariaLabel={en ? "Feature matrix spectrum" : "Espectro de la matriz de características"}>
                {(c) => (
                  <>
                    <rect x={c.sx(Math.max(0.1, mpLo))} y={c.sy(0.85)} width={Math.max(1, c.sx(mpHi) - c.sx(Math.max(0.1, mpLo)))} height={c.sy(0.15) - c.sy(0.85)} fill="var(--ink-2)" opacity={0.1} rx={4} />
                    <Note x={c.sx(mpHi) - 4} y={c.sy(0.85) - 5} anchor="end" muted>
                      [|√n − √p|, √n + √p]
                    </Note>
                    {sv.map((s, i) => (
                      <line key={i} x1={c.sx(Math.max(0.1, s))} x2={c.sx(Math.max(0.1, s))} y1={c.sy(0.25)} y2={c.sy(0.75)} stroke={i === sv.length - 1 ? 'var(--viz-8)' : 'var(--viz-1)'} strokeWidth={i === sv.length - 1 ? 2.4 : 1.4} opacity={i === sv.length - 1 ? 1 : 0.75} />
                    ))}
                    {sv.length > 0 && (
                      <Note x={Math.max(c.x0 + 4, c.sx(Math.max(0.1, sv[sv.length - 1])) - 4)} y={c.sy(0.08)} anchor={c.sx(Math.max(0.1, sv[sv.length - 1])) - 4 < c.x0 + 40 ? 'start' : 'end'}>
                        σ_min = {sci(sv[sv.length - 1])}
                      </Note>
                    )}
                  </>
                )}
              </Chart>
            </div>
          </div>
        )}
        {c0 && i0 >= 0 && (
          <div style={{ marginTop: 10 }}>
            {Math.abs(p - DD_N) <= 3 && lam === 0 ? (
              <Callout tone="warn">
                <RichText text={en ? (`With $p \\approx n$, $\\sigma_{\\min}$ is almost zero: $\\hat{\\vb{w}} = \\mat{X}_p^+\\vb{y}$ divides the noise in $\\vb{y}$ by $\\sigma_{\\min}$ and its norm shoots up${p >= DD_N ? ', even though it interpolates the data exactly' : ''}.`) : (`Con $p \\approx n$, $\\sigma_{\\min}$ es casi cero: $\\hat{\\vb{w}} = \\mat{X}_p^+\\vb{y}$ divide el ruido de $\\vb{y}$ por $\\sigma_{\\min}$ y su norma se dispara${p >= DD_N ? ', aunque interpole los datos exactamente' : ''}.`)} />
              </Callout>
            ) : p > DD_N && lam === 0 ? (
              <Callout tone="info">
                <RichText text={en ? (`With $p > n$ there are infinitely many interpolating solutions; the minimum-norm solution is spread across the $p$ features and $\\sigma_{\\min}$ grows with $p$: the error decreases again. Curve minimum: $p = ${c0.p[bestIdx]}$.`) : (`Con $p > n$ hay infinitas soluciones que interpolan; la de mínima norma se reparte entre las $p$ características y $\\sigma_{\\min}$ crece con $p$: el error vuelve a bajar. Mínimo de la curva: $p = ${c0.p[bestIdx]}$.`)} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={en ? (lam > 0 ? `With ridge, the factor $\\sigma_i/(\\sigma_i^2 + \\lambda)$ no longer explodes when $\\sigma_i \\to 0$: the peak disappears. Best $p$ with this $\\lambda$: $${cL ? cL.p[bestRidgeIdx] : '-'}$.` : `With $p < n$, ordinary least squares: ${p < 10 ? 'few features, high bias' : 'the error already rises as $p = n$ approaches'}. Curve minimum: $p = ${c0.p[bestIdx]}$.`) : (lam > 0 ? `Con ridge, el factor $\\sigma_i/(\\sigma_i^2 + \\lambda)$ ya no explota cuando $\\sigma_i \\to 0$: el pico desaparece. Mejor $p$ con este $\\lambda$: $${cL ? cL.p[bestRidgeIdx] : '-'}$.` : `Con $p < n$, mínimos cuadrados clásico: ${p < 10 ? 'pocas características, sesgo alto' : 'el error ya sube al acercarse a $p = n$'}. Mínimo de la curva: $p = ${c0.p[bestIdx]}$.`)} />
              </Callout>
            )}
          </div>
        )}
      </div>
    </Widget>
  );
}
