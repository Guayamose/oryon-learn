import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Slider, Readout, Legend, LiveTex, Draggable, InfiniteLine, Segment, Polygon, Curve, PointMark, Label, Toggle, usePlot, rng, clamp, fmt } from '@/widgets/kit';

/*
  Condicionar una gaussiana es tomar un complemento de Schur.
  Pregunta: si observo x₁, ¿qué sé de x₂? La condicional es la rebanada de la densidad conjunta por la recta
  x₁ = a: una gaussiana con media sobre la recta de regresión y varianza Σ₂₂ − Σ₂₁Σ₁₁⁻¹Σ₁₂, que no depende de a.
  La nube de muestras hace literal la idea: las que caen en una franja estrecha alrededor de a tienen la
  dispersión del complemento de Schur, no la de la marginal.
*/

const X: [number, number] = [-4.9, 4.4];
const Y: [number, number] = [-3.6, 3.6];
const NS = 2400;
const BAND = 0.15;

const C = {
  obs: 'var(--viz-1)',
  reg: 'var(--viz-2)',
  cond: 'var(--viz-5)',
  marg: 'var(--ink-2)',
};

/** Redondeo a 10⁻⁹: Math.exp/cos/sin pueden diferir en el último bit entre servidor y navegador. */
const r9 = (v: number) => Math.round(v * 1e9) / 1e9;

const pdf = (x: number, m: number, s: number) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (Math.sqrt(2 * Math.PI) * s);

/** Nube de muestras en SVG (más barato que 1400 PointMark). */
function Cloud({ pts, a, show }: { pts: [number, number][]; a: number; show: boolean }) {
  const { sx, sy, clipId } = usePlot();
  if (!show) return null;
  return (
    <g clipPath={`url(#${clipId})`}>
      {pts.map(([x, y], i) => {
        const inBand = Math.abs(x - a) < BAND;
        return <circle key={i} cx={sx(x)} cy={sy(y)} r={inBand ? 2.6 : 1.7} fill={inBand ? C.obs : 'var(--ink-3)'} fillOpacity={inBand ? 0.9 : 0.22} />;
      })}
    </g>
  );
}

/**
 * Gaussiana bidimensional con elipses de covarianza; la condicional de x₂ dado x₁ = a se dibuja como una
 * rebanada cuya varianza es el complemento de Schur Σ/Σ₁₁ y no depende del valor observado.
 */
export default function GaussianConditioning({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [s1, setS1] = useState(1.4);
  const [s2, setS2] = useState(1.2);
  const [rho, setRho] = useState(0.8);
  const [a, setA] = useState(1.5);
  const [showCloud, setShowCloud] = useState(true);
  // la nube y su lectura se dibujan tras montar: Math.log/cos del muestreo podrían diferir en el último bit
  // entre el servidor y el navegador y desajustar la hidratación
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const S11 = s1 * s1;
  const S22 = s2 * s2;
  const S12 = rho * s1 * s2;
  const explained = (S12 * S12) / S11;
  const schur = S22 - explained;
  const sc = Math.sqrt(Math.max(schur, 0));
  const slope = S12 / S11;
  const mCond = slope * a;
  // (Σ⁻¹)₂₂ calculado de la inversa 2×2, para comparar
  const detS = S11 * S22 - S12 * S12;
  const prec22 = S11 / detS;

  // muestras fijas (z₁, z₂) transformadas por el factor de Cholesky de Σ
  const z = useMemo(() => {
    const r = rng(2);
    return Array.from({ length: NS }, () => [r.normal(), r.normal()] as [number, number]);
  }, []);
  const pts = useMemo(() => z.map(([z1, z2]) => [s1 * z1, s2 * (rho * z1 + Math.sqrt(1 - rho * rho) * z2)] as [number, number]), [z, s1, s2, rho]);
  const band = useMemo(() => {
    const ys = pts.filter(([x]) => Math.abs(x - a) < BAND).map(([x, y]) => y - slope * (x - a)); // corrige la pendiente dentro de la franja
    const n = ys.length;
    if (n < 3) return { n, sd: NaN };
    const m = ys.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(ys.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1));
    return { n, sd };
  }, [pts, a, slope]);

  // escala común de densidades (unidades del plano por unidad de densidad)
  const peak = 1 / (Math.sqrt(2 * Math.PI) * Math.max(sc, 1e-3));
  const k = Math.min(1.25, 2.3 / peak);
  const condCurve = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const y = Y[0] + ((Y[1] - Y[0]) * i) / 160;
      out.push([r9(a + k * pdf(y, mCond, Math.max(sc, 1e-3))), y]);
    }
    return out;
  }, [a, k, mCond, sc]);
  const margCurve = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const y = Y[0] + ((Y[1] - Y[0]) * i) / 160;
      out.push([r9(X[0] + k * pdf(y, 0, s2)), y]);
    }
    return out;
  }, [k, s2]);

  const ellipse = (r: number) => (t: number) => [r9(s1 * r * Math.cos(t)), r9(s2 * r * (rho * Math.cos(t) + Math.sqrt(1 - rho * rho) * Math.sin(t)))] as [number, number];

  const reset = () => {
    setS1(1.4);
    setS2(1.2);
    setRho(0.8);
    setA(1.5);
    setShowCloud(true);
  };

  const sigmaTex = `\\boldsymbol{\\Sigma} = \\begin{bmatrix} ${fmt(S11, 2)} & ${fmt(S12, 2)} \\\\ ${fmt(S12, 2)} & ${fmt(S22, 2)} \\end{bmatrix}`.replace(/−/g, '-');
  const schurTex = `\\Sigma_{22} - \\frac{\\Sigma_{21}^2}{\\Sigma_{11}} = ${fmt(S22, 2)} - \\frac{${fmt(S12, 2)}^2}{${fmt(S11, 2)}} = ${fmt(schur, 3)}`.replace(/−/g, '-');

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Drag the blue point below to set $x_1 = a$. Change $\\rho$ and the standard deviations." : "Arrastra el punto azul de abajo para fijar $x_1 = a$. Cambia $\\rho$ y las desviaciones."}
      controls={
        <>
          <Slider label={en ? "Observed value $a$" : "Valor observado $a$"} value={a} min={-3.5} max={3.5} step={0.05} onChange={setA} color={C.obs} />
          <Slider label={en ? "Correlation $\\rho$" : "Correlación $\\rho$"} value={rho} min={-0.95} max={0.95} step={0.01} onChange={setRho} />
          <Slider label={en ? "Standard deviation $\\sigma_1$" : "Desviación $\\sigma_1$"} value={s1} min={0.5} max={2} step={0.05} onChange={setS1} />
          <Slider label={en ? "Standard deviation $\\sigma_2$" : "Desviación $\\sigma_2$"} value={s2} min={0.5} max={2} step={0.05} onChange={setS2} />
          <Toggle label={en ? "Sample cloud" : "Nube de muestras"} checked={showCloud} onChange={setShowCloud} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={sigmaTex} />
          <Readout label={en ? "Marginal variance $\\Sigma_{22}$" : "Varianza marginal $\\Sigma_{22}$"} value={fmt(S22, 3)} />
          <Readout label={en ? "Explained: $\\Sigma_{21}\\Sigma_{11}^{-1}\\Sigma_{12}$" : "Explicada: $\\Sigma_{21}\\Sigma_{11}^{-1}\\Sigma_{12}$"} value={fmt(explained, 3)} />
          <Readout label={en ? "Conditional (Schur)" : "Condicional (Schur)"} value={fmt(schur, 3)} color={C.cond} emphasis />
          <Readout label="$1/(\boldsymbol{\Sigma}^{-1})_{22}$" value={fmt(1 / prec22, 3)} />
          <Readout label={en ? "Mean $\\mathbb{E}[x_2 \\mid x_1 = a]$" : "Media $\\mathbb{E}[x_2 \\mid x_1 = a]$"} value={fmt(mCond, 3)} />
          <Readout label={en ? "Conditional standard deviation" : "Desviación condicional"} value={fmt(sc, 3)} />
          <Readout label={mounted ? (en ? `Measured in the ${band.n} samples in the band` : `Medida en las ${band.n} de la franja`) : (en ? 'Measured in the band' : 'Medida en la franja')} value={!mounted ? '' : Number.isFinite(band.sd) ? fmt(band.sd, 3) : (en ? 'too few' : 'pocas')} />
        </>
      }
    >
      <Plot x={X} y={Y} xLabel="x₁" yLabel="x₂" ticks>
        <Cloud pts={pts} a={a} show={showCloud && mounted} />
        <Polygon points={Array.from({ length: 120 }, (_, i) => ellipse(2)((2 * Math.PI * i) / 120))} fill="none" fillOpacity={0} stroke="var(--ink-3)" width={1.2} />
        <Polygon points={Array.from({ length: 120 }, (_, i) => ellipse(1)((2 * Math.PI * i) / 120))} fill="var(--ink-3)" fillOpacity={0.07} stroke="var(--ink-2)" width={1.6} />
        <InfiniteLine point={[0, 0]} direction={[1, slope]} color={C.reg} width={1.8} dashed />
        <Curve points={margCurve} color={C.marg} width={1.6} dashed />
        <Polygon points={[[a, Y[0]], ...condCurve, [a, Y[1]]]} fill={C.cond} fillOpacity={0.16} stroke={C.cond} width={2} />
        <InfiniteLine point={[a, 0]} direction={[0, 1]} color={C.obs} width={1.6} />
        <Segment from={[a, mCond - sc]} to={[a, mCond + sc]} color={C.cond} width={5} />
        <PointMark at={[a, mCond]} color={C.cond} r={5} />
        <Segment from={[X[0] + 0.06, -s2]} to={[X[0] + 0.06, s2]} color={C.marg} width={4} />
        <Label at={[X[0] + 0.15, s2]} text="marginal" offset={[6, -10]} size={12} color="var(--ink-2)" />
        <Label at={[a, mCond + sc]} text={en ? "conditional" : "condicional"} offset={[8, -14]} size={12} color="var(--ink-2)" />
        <Draggable value={[a, Y[0] + 0.3]} onChange={(p) => setA(clamp(Math.round(p[0] * 20) / 20, -3.5, 3.5))} constrain={(p) => [clamp(p[0], -3.5, 3.5), Y[0] + 0.3]} color={C.obs} name={en ? "observed value of x₁" : "valor observado de x₁"} />
      </Plot>
      <div style={{ padding: '6px 4px 2px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Legend
          items={[
            { label: (en ? 'line ' : 'recta ') + '$x_1 = a$', color: C.obs, kind: 'line' },
            { label: (en ? '$p(x_2 \\mid x_1 = a)$ and $\\pm$ one standard deviation' : '$p(x_2 \\mid x_1 = a)$ y $\\pm$ una desviación'), color: C.cond, kind: 'area' },
            { label: '$p(x_2)$ marginal', color: C.marg, kind: 'dash' },
            { label: (en ? 'regression ' : 'regresión ') + '$\\mathbb{E}[x_2 \\mid x_1]$', color: C.reg, kind: 'dash' },
          ]}
        />
        <LiveTex tex={schurTex} />
      </div>
    </Widget>
  );
}
