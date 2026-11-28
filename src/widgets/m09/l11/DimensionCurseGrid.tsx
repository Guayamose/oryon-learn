import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, PointMark, Segment, Label, Slider, Segmented, Readout, Callout, RichText, LineChart, useNarrow, fmtCount } from '@/widgets/kit';
import { DIM_G, oneDimValues, productError, productNeeded, mcSigma, type DimKey } from './lib';

/*
  Interactivo 4 de m09-l11: la rejilla que explota.
  Pregunta: ¿cuántas evaluaciones necesita una regla producto en dimensión d y cuándo gana Monte Carlo?
  Modelo exacto y comprobable: el integrando es separable, f(x) = g(x₁)…g(x_d) en [0, 1]^d con ∫g = 1, así que
  la regla producto con n puntos por eje da exactamente Q_n^d (Q_n, la regla 1D) y su error relativo es
  |Q_n^d − 1|. Monte Carlo con N muestras tiene error cuadrático medio σ_d/√N con σ_d² = E[g²]^d − 1, exacto.
  Q_n se calcula aquí con las reglas de lib.ts; nada está ajustado a mano.
*/

const EPS = ['1e-2', '1e-3', '1e-4', '1e-6'] as const;
type Eps = (typeof EPS)[number];
const EPS_LABEL: Record<Eps, string> = { '1e-2': '10⁻²', '1e-3': '10⁻³', '1e-4': '10⁻⁴', '1e-6': '10⁻⁶' };
const DMAX = 20;
// la gráfica se limita a d ≤ 12 y a 10²² evaluaciones para que se lea la zona del cruce; las lecturas llegan a d = 20
const DCHART = 12;
const YMAX = 1e22;

const fmtBig = (N: number | null) => {
  if (N === null || !Number.isFinite(N)) return '·';
  if (N < 1e7) return fmtCount(Math.round(N));
  const e = Math.floor(Math.log10(N));
  return `${(N / 10 ** e).toFixed(1)}·10${String(e).replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c])}`;
};
const fmtErr = (e: number) => (e < 1e-16 ? '< 1e−16' : e.toExponential(1).replace('-', '−'));

export default function DimensionCurseGrid({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [key, setKey] = useState<DimKey>('kink');
  const [d, setD] = useState(5);
  const [n, setN] = useState(10);
  const [eps, setEps] = useState<Eps>('1e-3');
  const epsV = Number(eps);

  const vals = useMemo(() => oneDimValues(key, 3000, 300), [key]);

  const need = useMemo(() => {
    const trap: [number, number][] = [];
    const gauss: [number, number][] = [];
    const mc: [number, number][] = [];
    for (let k = 1; k <= DMAX; k++) {
      const t = productNeeded(vals.trap, k, epsV, 2);
      const g = productNeeded(vals.gauss, k, epsV, 1);
      if (t !== null) trap.push([k, Math.max(1, t)]);
      if (g !== null) gauss.push([k, Math.max(1, g)]);
      const s = mcSigma(key, k);
      mc.push([k, Math.max(1, (s * s) / (epsV * epsV))]);
    }
    return { trap, gauss, mc };
  }, [vals, epsV, key]);

  const N = n ** d;
  const eTrap = productError(vals.trap[n], d);
  const eGauss = productError(vals.gauss[n], d);
  const sMC = mcSigma(key, d);
  const eMC = sMC / Math.sqrt(N);
  const atD = (s: [number, number][]) => s.find(([k]) => k === d)?.[1] ?? null;
  const nT = atD(need.trap);
  const nG = atD(need.gauss);
  const nM = atD(need.mc);
  const best = [
    { name: tr("trapecio producto", "product trapezoid"), v: nT },
    { name: tr("Gauss producto", "product Gauss"), v: nG },
    { name: 'Monte Carlo', v: nM },
  ]
    .filter((q) => q.v !== null)
    .sort((a, b) => a.v! - b.v!)[0];

  // rejilla de las dos primeras coordenadas (o la recta si d = 1)
  const pts = Array.from({ length: n }, (_, i) => (n === 1 ? 0.5 : i / (n - 1)));
  const r = n > 20 ? 1.6 : n > 12 ? 2.4 : 3.4;

  return (
    <Widget locale={locale}
      onReset={() => {
        setKey('kink');
        setD(5);
        setN(10);
        setEps('1e-3');
      }}
      hint={tr("Sube la dimensión d: la regla producto multiplica sus puntos por n en cada eje, Monte Carlo no. Cambia al integrando analítico y mira cuánto se retrasa el cruce.", "Increase dimension d: the product rule multiplies its points by n on each axis; Monte Carlo does not. Switch to the analytic integrand and see how much later the crossover occurs.")}
      controls={
        <>
          <Segmented label={tr("Integrando $g$ por eje", "Integrand $g$ per axis")} value={key} options={[{ value: 'exp', label: tr("Analítico", "Analytic") }, { value: 'kink', label: tr("Con esquina", "With a kink") }]} onChange={setKey} />
          <Slider label={tr("Dimensión $d$", "Dimension $d$")} value={d} min={1} max={DMAX} step={1} onChange={(v) => setD(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={tr("Puntos por eje $n$", "Points per axis $n$")} value={n} min={2} max={30} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Segmented label={tr("Error objetivo ε (gráfica)", "Target error ε (chart)")} value={eps} options={EPS.map((e) => ({ value: e, label: EPS_LABEL[e] }))} onChange={setEps} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Evaluaciones de la rejilla $N = n^d$", "Grid evaluations $N = n^d$")} value={fmtBig(N)} emphasis />
          <Readout label={tr("Error, trapecio producto", "Error, product trapezoid")} value={fmtErr(eTrap)} color="var(--viz-2)" />
          <Readout label={tr("Error, Gauss producto", "Error, product Gauss")} value={fmtErr(eGauss)} color="var(--viz-1)" />
          <Readout label={tr("Error típico de Monte Carlo con esas $N$", "Typical Monte Carlo error with those $N$")} value={fmtErr(eMC)} color="var(--viz-5)" />
          {best && (
            <Callout tone="info">
              <RichText text={locale === 'en' ? `For $\\varepsilon = 10^{${Math.log10(epsV)}}$ in $d = ${d}$: trapezoid ${fmtBig(nT)}, Gauss ${fmtBig(nG)}, Monte Carlo ${fmtBig(nM)} evaluations. ${best.name} wins.` : `Para $\\varepsilon = 10^{${Math.log10(epsV)}}$ en $d = ${d}$: trapecio ${fmtBig(nT)}, Gauss ${fmtBig(nG)}, Monte Carlo ${fmtBig(nM)} evaluaciones. Gana ${best.name}.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.8fr) minmax(0, 1.6fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-0.08, 1.08]} y={[-0.16, 1.08]} height={narrow ? 190 : 210} grid={false} ticks={false} ariaLabel={tr("Rejilla de las dos primeras coordenadas", "Grid of the first two coordinates")}>
            <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
            {d >= 2 && <Segment from={[0, 0]} to={[0, 1]} color="var(--viz-axis)" width={1} />}
            {d === 1
              ? pts.map((x, i) => <PointMark key={i} at={[x, 0.5]} color="var(--viz-2)" r={r} />)
              : pts.flatMap((x, i) => pts.map((y, j) => <PointMark key={`${i}-${j}`} at={[x, y]} color="var(--viz-2)" r={r} />))}
            <Label at={[0.5, -0.1]} text={d <= 2 ? `${n}${d === 2 ? ` × ${n}` : ''} ${tr('puntos', 'points')}` : `${n} × ${n} ${tr('puntos', 'points')}, × ${fmtBig(n ** (d - 2))} ${tr('copias', 'copies')}`} size={12} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 240 : 270}
            marker={d <= DCHART ? d : undefined}
            series={[
              { name: tr("Trapecio producto", "Product trapezoid"), points: need.trap.filter(([k, v]) => k <= DCHART && v <= YMAX), color: 'var(--viz-2)' },
              { name: tr("Gauss producto", "product Gauss"), points: need.gauss.filter(([k, v]) => k <= DCHART && v <= YMAX), color: 'var(--viz-1)' },
              { name: 'Monte Carlo (σ²/ε²)', points: need.mc.filter(([k, v]) => k <= DCHART && v <= YMAX), color: 'var(--viz-5)' },
            ]}
            x={{ label: tr("dimensión d", "dimension d"), domain: [1, DCHART] }}
            y={{ label: `${tr('evaluaciones para error', 'evaluations for error')} ${EPS_LABEL[eps]}`, log: true, domain: [1, YMAX] }}
          />
        </div>
      </div>
    </Widget>
  );
}
