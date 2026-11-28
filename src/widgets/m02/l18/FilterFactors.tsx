import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText } from '@/widgets/kit';
import { getDeconv, noiseVector, noisyData, filterFactor, reconstruct, utb, spectralRelErr, residualNorm, solutionNorm, sci, sciE, sciTex, pow10Label, type FilterKind } from './lib';
import { Chart, ChartTitle, Dot, Note, pathFrom, useElementWidth, logTicks } from './charts';

/**
 * Factores de filtro y deconvolución.
 * Pregunta: ¿qué hace exactamente un regularizador espectral y cómo se elige su parámetro?
 * Cada método multiplica la componente i de la solución ingenua por un factor φᵢ ∈ [0, 1]: un escalón (SVD truncada),
 * una sigmoide en log σ centrada en √λ (Tikhonov) o 1 − (1 − ησᵢ²)^m (m pasos de descenso por gradiente desde cero).
 * Con el parámetro demasiado permisivo pasan componentes de ruido amplificadas por 1/σᵢ; demasiado estricto, se pierden
 * componentes de señal y la reconstrucción se suaviza. El error relativo dibuja una U con un mínimo intermedio.
 */

const COLORS: Record<FilterKind, string> = { tsvd: 'var(--viz-2)', tikhonov: 'var(--viz-1)', gd: 'var(--viz-3)' };
const NAMES: Record<FilterKind, string> = { tsvd: 'SVD truncada', tikhonov: 'Tikhonov', gd: 'Descenso por gradiente' };
const DEF = { k: 12, logLam: -8, logIter: 4.5, logLevel: -3 };

export default function FilterFactors({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const D = useMemo(getDeconv, []);
  const [kind, setKind] = useState<FilterKind>('tikhonov');
  const [k, setK] = useState(DEF.k);
  const [logLam, setLogLam] = useState(DEF.logLam);
  const [logIter, setLogIter] = useState(DEF.logIter);
  const [logLevel, setLogLevel] = useState(DEF.logLevel);
  const [compare, setCompare] = useState(false);
  const [wrapRef, w] = useElementWidth<HTMLDivElement>(700);
  const narrow = w < 600;

  const s1 = D.sigma[0];
  const e = useMemo(() => noiseVector(1, D.n), [D.n]);
  const { b, coef, eNorm } = useMemo(() => noisyData(D, e, 10 ** logLevel), [D, e, logLevel]);
  const xTrueCoef = useMemo(() => utb(D.U, D.xTrue, D.n), [D]);

  // parámetro de cada método y "σ de corte" equivalente
  const sigK = k < D.n ? Math.sqrt(D.sigma[k - 1] * D.sigma[k]) : D.sigma[D.n - 1] / 2;
  const lam = 10 ** logLam;
  const iters = Math.round(10 ** logIter);
  const sigC = kind === 'tsvd' ? sigK : kind === 'tikhonov' ? Math.sqrt(lam) : s1 / Math.sqrt(iters);
  const phiOf = (kd: FilterKind, sc: number) => (s: number) =>
    kd === 'tsvd' ? (s >= sc ? 1 : 0) : kd === 'tikhonov' ? filterFactor('tikhonov', s, sc * sc) : filterFactor('gd', s, (s1 * s1) / (sc * sc), 0, s1);
  const phiFn = (s: number) => (kind === 'tsvd' ? filterFactor('tsvd', s, 0, sigK) : kind === 'tikhonov' ? filterFactor('tikhonov', s, lam) : filterFactor('gd', s, iters, 0, s1));
  const phi = D.sigma.map(phiFn);
  const x = reconstruct(D, phi, coef);
  const err = spectralRelErr(D, phi, coef, xTrueCoef);
  const res = residualNorm(phi, coef);
  const xn = solutionNorm(phi, coef, D.sigma);

  // curva de error frente al parámetro del método actual
  const errCurve = useMemo(() => {
    const pts: [number, number][] = [];
    if (kind === 'tsvd') {
      for (let kk = 1; kk <= D.n; kk++) pts.push([kk, spectralRelErr(D, D.sigma.map((_, i) => (i < kk ? 1 : 0)), coef, xTrueCoef)]);
    } else if (kind === 'tikhonov') {
      for (let i = 0; i <= 140; i++) {
        const l = 10 ** (-14 + (14 * i) / 140);
        pts.push([l, spectralRelErr(D, D.sigma.map((s) => filterFactor('tikhonov', s, l)), coef, xTrueCoef)]);
      }
    } else {
      for (let i = 0; i <= 140; i++) {
        const m = 10 ** ((14 * i) / 140);
        pts.push([m, spectralRelErr(D, D.sigma.map((s) => filterFactor('gd', s, m, 0, s1)), coef, xTrueCoef)]);
      }
    }
    return pts;
  }, [kind, coef, D, xTrueCoef, s1]);
  const best = errCurve.reduce((a, p) => (p[1] < a[1] ? p : a), errCurve[0]);
  const curParam = kind === 'tsvd' ? k : kind === 'tikhonov' ? lam : iters;
  // ¿el parámetro deja pasar demasiado (ruido) o demasiado poco (suavizado)?
  const permissive = kind === 'tsvd' ? k > best[0] : kind === 'tikhonov' ? lam < best[0] : iters > best[0];
  const ratio = err / best[1];

  const reset = () => {
    setKind('tikhonov');
    setK(DEF.k);
    setLogLam(DEF.logLam);
    setLogIter(DEF.logIter);
    setLogLevel(DEF.logLevel);
    setCompare(false);
  };

  const sigDom: [number, number] = [1e-15, 3];
  const sigSamples: number[] = [];
  for (let i = 0; i <= 300; i++) sigSamples.push(10 ** (-15 + (15.4 * i) / 300));
  const others = (['tsvd', 'tikhonov', 'gd'] as FilterKind[]).filter((kd) => kd !== kind);
  const xMax = Math.max(...x.map(Math.abs));

  const paramSlider =
    kind === 'tsvd' ? (
      <Slider label={en ? "Components retained: $k$" : "Componentes conservadas: $k$"} value={k} min={1} max={D.n} step={1} onChange={setK} color={COLORS.tsvd} format={(v) => String(v)} />
    ) : kind === 'tikhonov' ? (
      <Slider label={en ? "Regularization: $\\lambda$" : "Regularización: $\\lambda$"} value={logLam} min={-14} max={0} step={0.1} onChange={setLogLam} color={COLORS.tikhonov} format={(v) => sciE(10 ** v)} />
    ) : (
      <Slider label={en ? "Iterations $m$, step $1/\\sigma_1^2$" : "Iteraciones $m$, paso $1/\\sigma_1^2$"} value={logIter} min={0} max={14} step={0.1} onChange={setLogIter} color={COLORS.gd} format={(v) => sciE(Math.round(10 ** v))} />
    );

  const errX =
    kind === 'tsvd'
      ? { domain: [0, D.n + 1] as [number, number], ticks: [1, 16, 32, 48, 64], label: (en ? 'k (components retained)' : 'k (componentes conservadas)') }
      : kind === 'tikhonov'
        ? { domain: [1e-14, 1] as [number, number], log: true, label: 'λ' }
        : { domain: [1, 1e14] as [number, number], log: true, label: (en ? 'm (iterations)' : 'm (iteraciones)') };

  return (
    <Widget
      layout="bottom"
      hint={en ? "Choose a method and adjust its parameter (or drag on the error curve). Enable “Compare” to see the other filters with the same cutoff σ." : "Elige un método y mueve su parámetro (también puedes arrastrar sobre la curva de error). Activa «Comparar» para ver los otros filtros con el mismo σ de corte."}
      onReset={reset}
      controls={
        <>
          <Segmented
            label={en ? "Filter" : "Filtro"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'tsvd', label: en ? 'Truncated SVD' : 'SVD truncada' },
              { value: 'tikhonov', label: 'Tikhonov' },
              { value: 'gd', label: en ? 'Gradient descent' : 'Descenso por gradiente' },
            ]}
          />
          {paramSlider}
          <Slider label={en ? "Relative noise" : "Ruido relativo"} value={logLevel} min={-6} max={-1} step={0.1} onChange={setLogLevel} format={(v) => sciE(10 ** v)} />
          <Toggle label={en ? "Compare with other filters" : "Comparar con los otros filtros"} checked={compare} onChange={setCompare} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Relative error $\\norm{\\vb{x}_\\varphi - \\vb{x}}/\\norm{\\vb{x}}$" : "Error relativo $\\norm{\\vb{x}_\\varphi - \\vb{x}}/\\norm{\\vb{x}}$"} value={`${sciTex(100 * err)}\\,\\%`} tex color="var(--viz-5)" emphasis />
          <Readout label={en ? "Minimum possible with this filter" : "Mínimo posible con este filtro"} value={`${sciTex(100 * best[1])}\\,\\%`} tex />
          <Readout label={en ? "$\\sigma$ cutoff" : "$\\sigma$ de corte"} value={sciTex(sigC)} tex color={COLORS[kind]} />
          <Readout label="$\norm{\vb{x}_\varphi}$" value={sciTex(xn)} tex />
          <Readout label={en ? "Residual $\\norm{\\mat{A}\\vb{x}_\\varphi - \\vb{b}}$ / noise $\\norm{\\vb{e}}$" : "Residuo $\\norm{\\mat{A}\\vb{x}_\\varphi - \\vb{b}}$ / ruido $\\norm{\\vb{e}}$"} value={`${sciTex(res)} \\;/\\; ${sciTex(eNorm)}`} tex />
        </>
      }
    >
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: narrow ? 14 : 20, minWidth: 0 }}>
        <div style={{ minWidth: 0 }}>
          <ChartTitle>
            <RichText text={en ? "Filter factors $\\varphi(\\sigma)$" : "Factores de filtro $\\varphi(\\sigma)$"} />
          </ChartTitle>
          <Legend
            items={[
              { label: (en ? (kind === 'tsvd' ? 'Truncated SVD' : kind === 'gd' ? 'Gradient descent' : 'Tikhonov') : NAMES[kind]), color: COLORS[kind], kind: 'line' },
              ...(compare ? others.map((kd) => ({ label: (en ? (kd === 'tsvd' ? 'Truncated SVD' : kd === 'gd' ? 'Gradient descent' : 'Tikhonov') : NAMES[kd]), color: COLORS[kd], kind: 'dash' as const })) : []),
              { label: (en ? '$\\sigma_i$ of the matrix' : '$\\sigma_i$ de la matriz'), color: 'var(--ink-2)', kind: 'dot' },
            ]}
          />
          <Chart x={{ domain: sigDom, log: true, label: (en ? 'singular value σ' : 'valor singular σ'), ticks: logTicks(sigDom, narrow ? 4 : 6) }} y={{ domain: [0, 1.08], ticks: [0, 0.5, 1] }} height={narrow ? 190 : 220} ariaLabel={en ? "Filter factors versus singular value" : "Factores de filtro en función del valor singular"}>
            {(c) => (
              <>
                <line x1={c.sx(sigC)} x2={c.sx(sigC)} y1={c.y0} y2={c.y1} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="3 3" />
                <Note x={c.sx(sigC) + (c.sx(sigC) < c.x0 + 90 ? 6 : -6)} y={c.sy(0.8)} anchor={c.sx(sigC) < c.x0 + 90 ? 'start' : 'end'}>
                  {en ? "cutoff σ" : "σ de corte"}
                </Note>
                {compare && others.map((kd) => <path key={kd} d={pathFrom(sigSamples.map((s) => [s, phiOf(kd, sigC)(s)]), c)} fill="none" stroke={COLORS[kd]} strokeWidth={1.6} strokeDasharray="5 4" />)}
                <path d={pathFrom(sigSamples.map((s) => [s, phiFn(s)]), c)} fill="none" stroke={COLORS[kind]} strokeWidth={2.4} />
                {D.sigma.map((s, i) => (
                  <Dot key={i} cx={c.sx(s)} cy={c.sy(phi[i])} color="var(--ink-2)" r={2.6} />
                ))}
              </>
            )}
          </Chart>
        </div>
        <div style={{ minWidth: 0 }}>
          <ChartTitle>{en ? "Signal and reconstruction" : "Señal y reconstrucción"}</ChartTitle>
          <Legend
            items={[
              { label: (en ? 'true $\\vb{x}$' : 'verdadera $\\vb{x}$'), color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? 'data $\\vb{b}$' : 'datos $\\vb{b}$'), color: 'var(--viz-1)', kind: 'dot' },
              { label: (en ? 'reconstruction $\\vb{x}_\\varphi$' : 'reconstrucción $\\vb{x}_\\varphi$'), color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
          <Chart x={{ domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1] }} y={{ domain: [-0.6, 1.6], ticks: [-0.5, 0, 0.5, 1, 1.5] }} height={narrow ? 190 : 220} ariaLabel={en ? "True signal, blurred data and reconstruction" : "Señal verdadera, datos desenfocados y reconstrucción"}>
            {(c) => (
              <>
                {D.t.map((t, i) => (
                  <circle key={i} cx={c.sx(t)} cy={c.sy(b[i])} r={1.9} fill="var(--viz-1)" opacity={0.7} />
                ))}
                <path d={pathFrom(D.t.map((t, i) => [t, D.xTrue[i]]), c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
                <path d={pathFrom(D.t.map((t, i) => [t, x[i]]), c)} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
                {xMax > 1.7 && (
                  <Note x={c.x1 - 4} y={c.y1 + 12} anchor="end">
                    {en ? "off scale: max |x| = " : "fuera de escala: máx |x| = "}{sci(xMax)}
                  </Note>
                )}
              </>
            )}
          </Chart>
        </div>
        <div style={{ minWidth: 0, gridColumn: narrow ? undefined : '1 / -1' }}>
          <ChartTitle>{en ? "Relative error versus parameter (drag to select)" : "Error relativo según el parámetro (arrastra para elegirlo)"}</ChartTitle>
          <Chart
            x={errX}
            y={{ domain: [0.05, 1e4], log: true, ticks: [0.1, 1, 100, 10000], format: (v) => (v <= 1 ? `${Math.round(100 * v)} %` : `${pow10Label(Math.round(Math.log10(100 * v)))} %`) }}
            height={narrow ? 150 : 150}
            margin={{ top: 10, right: 14, bottom: 38, left: 64 }}
            onDragX={(v) => {
              if (kind === 'tsvd') setK(Math.max(1, Math.min(D.n, Math.round(v))));
              else if (kind === 'tikhonov') setLogLam(Math.round(Math.log10(v) * 10) / 10);
              else setLogIter(Math.max(0, Math.round(Math.log10(v) * 10) / 10));
            }}
            ariaLabel={en ? "Relative error of reconstruction versus parameter" : "Error relativo de la reconstrucción en función del parámetro"}
          >
            {(c) => (
              <>
                <path d={pathFrom(errCurve, c)} fill="none" stroke={COLORS[kind]} strokeWidth={2} />
                <Dot cx={c.sx(best[0])} cy={c.sy(Math.max(0.05, best[1]))} color={COLORS[kind]} r={4.5} hollow />
                <Dot cx={c.sx(curParam)} cy={c.sy(Math.min(1e4, Math.max(0.05, err)))} color="var(--viz-5)" r={5} />
              </>
            )}
          </Chart>
          <div style={{ marginTop: 8 }}>
            {ratio < 1.15 ? (
              <Callout tone="good">
                <RichText text={en ? "Near the optimum: components where the signal dominates noise are retained and the rest are attenuated." : "Cerca del óptimo: se conservan las componentes donde la señal domina al ruido y se atenúan las demás."} />
              </Callout>
            ) : permissive ? (
              <Callout tone="warn">
                <RichText text={en ? `Too permissive: components pass with $\\sigma_i$ below the noise, amplified by $1/\\sigma_i$. The error is ${ratio < 100 ? ratio.toFixed(1) : sci(ratio)} times the minimum.` : `Demasiado permisivo: pasan componentes con $\\sigma_i$ por debajo del ruido, amplificadas por $1/\\sigma_i$. El error es ${ratio < 100 ? ratio.toFixed(1) : sci(ratio)} veces el mínimo.`} />
              </Callout>
            ) : (
              <Callout tone="info">
                <RichText text={en ? `Too strict: signal-bearing components are lost and the reconstruction is oversmoothed. The error is ${ratio.toFixed(1)} times the minimum.` : `Demasiado estricto: se pierden componentes que tenían señal y la reconstrucción sale sobresuavizada. El error es ${ratio.toFixed(1)} veces el mínimo.`} />
              </Callout>
            )}
          </div>
        </div>
      </div>
    </Widget>
  );
}
