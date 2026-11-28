import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, useNarrow, num, ROLE } from '@/widgets/kit';
import { diabetes, polyData, svdJacobi, isNonzero, fmtLam, pow10 } from './lib';
import { PlotText, PlotRect, PanelTitle } from './ui';

/*
  Interactivo 2 de m11-l04: encogimiento por valores singulares.
  Pregunta: ¿qué componentes apaga ridge, y en qué orden, al subir λ?
  Datos: las dos matrices de diseño de la lección, estandarizadas y centradas (las mismas de las celdas): el polinomio
  de grado 15 sobre 15 puntos equiespaciados de [0, 1] y los 442 pacientes de diabetes (10 variables). Los valores
  singulares se calculan aquí con una SVD de Jacobi. Arriba, d_j en escala logarítmica con la recta d = √λ, donde el
  factor vale exactamente 1/2; abajo, los factores f_j = d_j²/(d_j² + λ) y, para comparar, el corte duro de la regresión
  sobre componentes principales con k = round(df(λ)) componentes.
*/

type Key = 'poly' | 'diab';
const CFG: Record<Key, { label: string; range: [number, number]; init: number }> = {
  poly: { label: 'Polinomio de grado 15', range: [-12, 2], init: -3 },
  diab: { label: 'Diabetes', range: [-1, 5], init: 2 },
};

export default function SvdShrinkage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('poly');
  const [logLam, setLogLam] = useState(CFG.poly.init);
  const [pcr, setPcr] = useState(true);
  const narrow = useNarrow();

  const d = useMemo(() => svdJacobi((key === 'poly' ? polyData() : diabetes()).Z).d, [key]);
  const d1 = d[0];
  const nz = d.map((v) => isNonzero(v, d1));
  const r = nz.filter(Boolean).length;
  const lam = 10 ** logLam;
  const f = d.map((v, j) => (nz[j] ? (v * v) / (v * v + lam) : 0));
  const df = f.reduce((a, b) => a + b, 0);
  const k = Math.round(df);
  const half = f.filter((v) => v >= 0.5).length;
  const p = d.length;

  const logs = d.map((v, j) => (nz[j] ? Math.log10(v) : NaN));
  const finite = logs.filter((v) => Number.isFinite(v));
  const yLo = Math.floor(Math.min(...finite)) - 1;
  const yHi = Math.ceil(Math.max(...finite)) + 0.7;
  const sq = Math.log10(Math.sqrt(lam));
  const step = yHi - yLo > 8 ? 2 : 1;
  const ticks: number[] = [];
  for (let t = Math.ceil(yLo + 0.5); t <= yHi; t += 1) if (t % step === 0) ticks.push(t);

  const reset = () => {
    setKey('poly');
    setLogLam(CFG.poly.init);
    setPcr(true);
  };

  const msg = (() => {
    const off = f.filter((v, j) => nz[j] && v < 0.05).length;
    if (df > r - 0.5) return { tone: 'info' as const, text: en ? `With $\\lambda$ this small all factors are near 1: this is almost least squares, with $\\mathrm{df} \\approx ${r}$.` : `Con $\\lambda$ tan pequeño todos los factores están cerca de 1: es casi mínimos cuadrados, con $\\mathrm{df} \\approx ${r}$.` };
    if (off > 0)
      return {
        tone: 'good' as const,
        text: en ? `The ${off} lowest-variance directions are nearly switched off ($f_j < 0.05$), while high-variance directions are nearly intact: the cutoff is at $d_j \\approx \\sqrt{\\lambda} = ${num(Math.sqrt(lam), 3)}$.` : `Las ${off} direcciones de menor varianza están prácticamente apagadas ($f_j < 0.05$) y las de mayor varianza, casi intactas: el corte está en $d_j \\approx \\sqrt{\\lambda} = ${num(Math.sqrt(lam), 3)}$.`,
      };
    return null;
  })();

  const barW = 0.36;
  const xL = narrow ? -1.7 : -0.7;
  const h1 = narrow ? 190 : 220;
  const h2 = narrow ? 150 : 170;
  const pad1 = ((yHi - yLo) * 20) / h1;
  const pad2 = (1.2 * 20) / h2;
  const mg = { left: 4, right: 8, top: 6, bottom: 4 };
  return (
    <Widget
      onReset={reset}
      hint={en ? "Move $\\log_{10}\\lambda$: the $\\sqrt{\\lambda}$ line moves through the bars and factors turn off from right to left." : "Mueve $\\log_{10}\\lambda$: la recta $\\sqrt{\\lambda}$ baja o sube por las barras y los factores se apagan de derecha a izquierda."}
      controls={
        <>
          <Segmented
            value={key}
            options={(Object.keys(CFG) as Key[]).map((kk) => ({ value: kk, label: en && kk === 'poly' ? 'Degree-15 polynomial' : CFG[kk].label }))}
            onChange={(kk) => {
              setKey(kk);
              setLogLam(CFG[kk].init);
            }}
          />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={CFG[key].range[0]} max={CFG[key].range[1]} step={0.05} onChange={setLogLam} format={(v) => `${num(v, 2)} (λ = ${fmtLam(10 ** v)})`} />
          <Toggle label={en ? "Compare with principal components" : "Comparar con componentes principales"} checked={pcr} onChange={setPcr} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Effective degrees of freedom $\\mathrm{df}(\\lambda)$" : "Grados de libertad efectivos $\\mathrm{df}(\\lambda)$"} value={`${num(df, 2)} ${en ? 'of' : 'de'} ${r}`} emphasis />
          <Readout label={en ? "Components with $f_j \\ge 1/2$" : "Componentes con $f_j \\ge 1/2$"} value={String(half)} />
          {pcr && <Readout label={en ? "Principal components with the same df" : "Componentes principales con el mismo df"} value={`k = ${k}`} color={ROLE.e1} />}
          <Readout label={en ? "$f_1$ (highest variance)" : "$f_1$ (mayor varianza)"} value={num(f[0], 4)} />
          <Readout label={`$f_{${r}}$ (${en ? 'smallest nonzero variance' : 'menor varianza no nula'})`} value={f[r - 1] < 1e-3 ? f[r - 1].toExponential(1).replace('-', '−') : num(f[r - 1], 3)} />
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
        </>
      }
    >
      <PanelTitle text={en ? "Design-matrix singular values $d_j$ (log scale)" : "Valores singulares $d_j$ de la matriz de diseño (escala logarítmica)"} />
      <Plot x={[xL, p + 0.6]} y={[yLo - pad1, yHi]} equal={false} height={h1} grid={false} axes={false} ticks={false} margin={mg} ariaLabel={en ? "Singular values on a logarithmic scale and square root of lambda line" : "Valores singulares en escala logarítmica y recta raíz de lambda"}>
        {ticks.map((t) => (
          <g key={t}>
            <Segment from={[0.4, t]} to={[p + 0.6, t]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0.4, t]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
              {pow10(t)}
            </PlotText>
          </g>
        ))}
        {d.map((_, j) =>
          nz[j] ? (
            <PlotRect key={j} x0={j + 1 - barW} x1={j + 1 + barW} y0={yLo} y1={logs[j]} fill="var(--viz-1)" opacity={0.15 + 0.75 * f[j]} stroke="var(--viz-1)" strokeWidth={1} />
          ) : (
            <PlotText key={j} at={[j + 1, yLo]} offset={[0, -8]} style={{ fontSize: 10 }}>
              0
            </PlotText>
          ),
        )}
        {sq > yLo && sq < yHi && (
          <>
            <Segment from={[0.4, sq]} to={[p + 0.6, sq]} color={ROLE.w} width={2} dashed />
            <PlotText at={[p + 0.6, sq]} anchor="end" offset={[-2, -9]} style={{ fill: ROLE.w }}>
              √λ
            </PlotText>
          </>
        )}
        {d.map((_, j) => (
          <PlotText key={`x${j}`} at={[j + 1, yLo]} offset={[0, 10]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
            {String(j + 1)}
          </PlotText>
        ))}
      </Plot>
      <PanelTitle text={en ? "Shrinkage factors $f_j = d_j^2/(d_j^2 + \\lambda)$" : "Factores de encogimiento $f_j = d_j^2/(d_j^2 + \\lambda)$"} />
      <Plot x={[xL, p + 0.6]} y={[-0.08 - pad2, 1.12]} equal={false} height={h2} grid={false} axes={false} ticks={false} margin={mg} ariaLabel={en ? "Ridge and principal-component shrinkage factors" : "Factores de encogimiento de ridge y de componentes principales"}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <Segment from={[0.4, t]} to={[p + 0.6, t]} color="var(--viz-grid)" width={1} />
            <PlotText at={[0.4, t]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
              {String(t)}
            </PlotText>
          </g>
        ))}
        {f.map((v, j) => (
          <PlotRect key={j} x0={j + 1 - barW} x1={j + 1 + barW} y0={0} y1={Math.max(v, 0.004)} fill="var(--viz-1)" opacity={0.75} />
        ))}
        {pcr &&
          d.map((_, j) => (
            <PlotRect key={`p${j}`} x0={j + 1 - barW - 0.06} x1={j + 1 + barW + 0.06} y0={0} y1={j < k ? 1 : 0.004} fill="none" stroke={ROLE.e1} strokeWidth={1.75} dashed />
          ))}
        {d.map((_, j) => (
          <PlotText key={`x${j}`} at={[j + 1, -0.08]} offset={[0, 10]} style={{ fontWeight: 400, fontSize: 10, fill: 'var(--viz-text)' }}>
            {String(j + 1)}
          </PlotText>
        ))}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'ridge: continuous factor $f_j$' : 'ridge: factor continuo $f_j$', color: 'var(--viz-1)', kind: 'area' },
            ...(pcr ? [{ label: en ? 'principal components: keep the first $k$' : 'componentes principales: se queda las $k$ primeras', color: ROLE.e1, kind: 'dash' as const }] : []),
            { label: en ? 'line $d = \\sqrt{\\lambda}$, where $f_j = 1/2$' : 'recta $d = \\sqrt{\\lambda}$, donde $f_j = 1/2$', color: ROLE.w, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
