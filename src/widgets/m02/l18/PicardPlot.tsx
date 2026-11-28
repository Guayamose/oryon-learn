import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, Callout, RichText } from '@/widgets/kit';
import { getDeconv, noiseVector, noisyData, picardCut, reconstruct, utb, spectralRelErr, sciE, sciTex } from './lib';
import { Chart, ChartTitle, Dot, Note, pathFrom, useElementWidth } from './charts';

/**
 * Gráfico de Picard.
 * Pregunta: ¿qué componentes de b se pueden invertir y cuáles solo traen ruido?
 * σᵢ (gris) cae hasta 10⁻¹⁴. Los coeficientes |uᵢᵀb| (azul) caen a la par mientras domina la señal y se estancan en el
 * {en ? "noise level" : "nivel del ruido"}; a partir de ahí, |uᵢᵀb|/σᵢ (rojo) crece sin control: esas son las componentes que la inversa ingenua
 * multiplica por 1/σᵢ. El índice donde los azules tocan el suelo de ruido es un corte natural k para la SVD truncada.
 */

const LEVEL0 = -3;

export default function PicardPlot({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const D = useMemo(getDeconv, []);
  const [logLevel, setLogLevel] = useState(LEVEL0);
  const [seed, setSeed] = useState(1);
  const [showExact, setShowExact] = useState(false);
  const [wrapRef, w] = useElementWidth<HTMLDivElement>(700);
  const narrow = w < 560;

  const e = useMemo(() => noiseVector(seed, D.n), [seed, D.n]);
  const level = 10 ** logLevel;
  const { coef, sd } = useMemo(() => noisyData(D, e, level), [D, e, level]);
  const xTrueCoef = useMemo(() => utb(D.U, D.xTrue, D.n), [D]);

  const kP = picardCut(coef, sd);
  const errAt = (k: number) => spectralRelErr(D, D.sigma.map((_, i) => (i < k ? 1 : 0)), coef, xTrueCoef);
  let kBest = 1;
  let eBest = Infinity;
  for (let k = 1; k <= D.n; k++) {
    const er = errAt(k);
    if (er < eBest) {
      eBest = er;
      kBest = k;
    }
  }
  const eP = errAt(kP);
  const eNaive = errAt(D.n);
  const xP = reconstruct(D, D.sigma.map((_, i) => (i < kP ? 1 : 0)), coef);

  const idx = D.sigma.map((_, i) => i + 1);
  const yDom: [number, number] = [1e-16, 1e14];
  const yTicks = narrow ? [1e-16, 1e-8, 1, 1e8] : [1e-16, 1e-12, 1e-8, 1e-4, 1, 1e4, 1e8, 1e12];

  const reset = () => {
    setLogLevel(LEVEL0);
    setSeed(1);
    setShowExact(false);
  };

  return (
    <Widget
      layout="bottom"
      hint={en ? "Adjust noise with the slider: the blue-point floor rises and the Picard cutoff moves left." : "Sube y baja el ruido con el deslizador: el suelo de los puntos azules sube con él y el corte de Picard se desplaza a la izquierda."}
      onReset={reset}
      controls={
        <>
          <Slider label={en ? "Relative noise: $\\norm{\\vb{e}}/\\norm{\\vb{b}}$" : "Ruido relativo: $\\norm{\\vb{e}}/\\norm{\\vb{b}}$"} value={logLevel} min={-7} max={-1} step={0.1} onChange={setLogLevel} format={(v) => sciE(10 ** v)} />
          <Toggle label={en ? "Show noiseless coefficients" : "Mostrar coeficientes sin ruido"} checked={showExact} onChange={setShowExact} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Another noise realization" : "Otra realización del ruido"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Picard cutoff $k_P$" : "Corte de Picard $k_P$"} value={String(kP)} emphasis />
          <Readout label={en ? "Relative error at $k_P$" : "Error relativo con $k_P$"} value={`${(100 * eP).toFixed(1)} %`} color="var(--viz-5)" />
          <Readout label={en ? "Best $k$ (knowing $\\vb{x}$)" : "Mejor $k$ (conociendo $\\vb{x}$)"} value={`${kBest} (${(100 * eBest).toFixed(1)} %)`} />
          <Readout label={en ? "Naive inverse error ($k = 64$)" : "Error de la inversa ingenua ($k = 64$)"} value={sciTex(eNaive)} tex color="var(--viz-8)" />
          <Readout label={en ? "Noise level $\\delta$ per component" : "Nivel del ruido $\\delta$ por componente"} value={sciTex(sd)} tex color="var(--viz-1)" />
        </>
      }
    >
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.7fr) minmax(0, 1fr)', gap: narrow ? 14 : 18, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <ChartTitle>{en ? "Spectral coefficients (logarithmic scale)" : "Coeficientes espectrales (escala logarítmica)"}</ChartTitle>
          <Legend
            items={[
              { label: '$\\sigma_i$', color: 'var(--ink-2)', kind: 'line' },
              { label: '$\\abs{\\vb{u}_i\\T\\vb{b}}$', color: 'var(--viz-1)', kind: 'dot' },
              { label: '$\\abs{\\vb{u}_i\\T\\vb{b}}/\\sigma_i$', color: 'var(--viz-8)', kind: 'dot' },
              ...(showExact ? [{ label: en ? 'noiseless' : 'sin ruido', color: 'var(--viz-1)', kind: 'dash' as const }] : []),
            ]}
          />
          <Chart x={{ domain: [0, D.n + 1], ticks: [1, 16, 32, 48, 64], label: (en ? "index i" : 'índice i') }} y={{ domain: yDom, log: true, ticks: yTicks }} height={narrow ? 280 : 330} ariaLabel={en ? "Picard plot" : "Gráfico de Picard"}>
            {(c) => (
              <>
                <rect x={c.sx(kP + 0.5)} y={c.y1} width={Math.max(0, c.x1 - c.sx(kP + 0.5))} height={c.y0 - c.y1} fill="var(--viz-8)" opacity={0.06} />
                <line x1={c.x0} x2={c.x1} y1={c.sy(sd)} y2={c.sy(sd)} stroke="var(--viz-1)" strokeWidth={1.2} strokeDasharray="5 4" opacity={0.8} />
                <Note x={c.x0 + 6} y={c.sy(sd) + 15}>
                  nivel del ruido
                </Note>
                <line x1={c.sx(kP + 0.5)} x2={c.sx(kP + 0.5)} y1={c.y0} y2={c.y1} stroke="var(--ink-2)" strokeWidth={1.2} strokeDasharray="3 3" />
                <Note x={c.sx(kP + 0.5) + 6} y={c.y1 + 14}>
                  {en ? "cutoff k = " : "corte k = "}{kP}
                </Note>
                <path d={pathFrom(idx.map((i) => [i, D.sigma[i - 1]]), c)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
                {showExact && <path d={pathFrom(idx.map((i) => [i, Math.max(1e-17, Math.abs(D.coefExact[i - 1]))]), c)} fill="none" stroke="var(--viz-1)" strokeWidth={1.4} strokeDasharray="4 3" opacity={0.85} />}
                {idx.map((i) => {
                  const r = Math.abs(coef[i - 1]) / D.sigma[i - 1];
                  return r < yDom[1] ? <Dot key={`r${i}`} cx={c.sx(i)} cy={c.sy(Math.max(yDom[0], r))} color="var(--viz-8)" r={narrow ? 2.6 : 3} /> : null;
                })}
                {idx.map((i) => (
                  <Dot key={`b${i}`} cx={c.sx(i)} cy={c.sy(Math.max(yDom[0], Math.abs(coef[i - 1])))} color="var(--viz-1)" r={narrow ? 2.6 : 3} />
                ))}
              </>
            )}
          </Chart>
        </div>
        <div style={{ minWidth: 0 }}>
          <ChartTitle>
            <RichText text={en ? `Truncated SVD reconstruction, $k = k_P = ${kP}$` : `Reconstrucción con SVD truncada, $k = k_P = ${kP}$`} />
          </ChartTitle>
          <Legend
            items={[
              { label: (en ? "true signal" : 'señal verdadera'), color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? "reconstruction" : 'reconstrucción'), color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
          <Chart x={{ domain: [0, 1], ticks: [0, 0.5, 1] }} y={{ domain: [-0.4, 1.4], ticks: [0, 0.5, 1] }} height={narrow ? 170 : 200} ariaLabel={en ? "True signal and reconstruction with Picard cutoff" : "Señal verdadera y reconstrucción con el corte de Picard"}>
            {(c) => (
              <>
                <path d={pathFrom(D.t.map((t, i) => [t, D.xTrue[i]]), c)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
                <path d={pathFrom(D.t.map((t, i) => [t, xP[i]]), c)} fill="none" stroke="var(--viz-5)" strokeWidth={2} />
              </>
            )}
          </Chart>
          <div style={{ marginTop: 10 }}>
            <Callout tone={eP < 1.35 * eBest ? 'good' : 'info'}>
              <RichText
                text={en ? `Without knowing $\\vb{x}$, the plot suggests $k_P = ${kP}$ with an error of ${(100 * eP).toFixed(1)} %; the best cutoff gives ${(100 * eBest).toFixed(1)} %. Inverting all ${D.n} components gives a relative error of $${sciTex(eNaive)}$.` : `Sin conocer $\\vb{x}$, el gráfico propone $k_P = ${kP}$ con un error del ${(100 * eP).toFixed(1)} %; el mejor corte posible da un ${(100 * eBest).toFixed(1)} %. Invertir las ${D.n} componentes da un error relativo de $${sciTex(eNaive)}$.`}
              />
            </Callout>
          </div>
        </div>
      </div>
    </Widget>
  );
}

