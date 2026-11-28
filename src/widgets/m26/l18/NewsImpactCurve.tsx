import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, Segment, Slider, Widget, num, r2, usePlot, type Vec2 } from '@/widgets/kit';

// Ajustes gaussianos con media constante sobre los 502 rendimientos de m26-l09,
// expresados en puntos porcentuales. La celda local de esta lección reproduce el ajuste.
const GARCH = { mu: 0.11896667094004182, omega: 0.04348794037412708, alpha: 0.2449051100503764, beta: 0.7302330113792455 };
const GJR = { mu: 0.05030493377547286, omega: 0.036748477638341076, alpha: 0, gamma: 0.334916411919767, beta: 0.7897104663292661 };
const EGARCH = { mu: 0.03349812884834702, omega: -0.027568027727822096, alpha: 0.11235252599709697, gamma: -0.2589420027684713, beta: 0.9466612981554648 };
const PREVIOUS_VARIANCE = 0.8900376092411286;
const COLORS = ['var(--viz-1)', 'var(--viz-3)', 'var(--viz-8)'];
const NAMES = ['GARCH', 'GJR', 'EGARCH'];

/** Las tres curvas reciben el mismo residuo y la misma varianza anterior. */
export function newsImpact(epsilon: number, h = PREVIOUS_VARIANCE): number[] {
  const z = epsilon / Math.sqrt(h);
  return [
    GARCH.omega + GARCH.alpha * epsilon ** 2 + GARCH.beta * h,
    GJR.omega + (GJR.alpha + (epsilon < 0 ? GJR.gamma : 0)) * epsilon ** 2 + GJR.beta * h,
    Math.exp(EGARCH.omega + EGARCH.beta * Math.log(h) + EGARCH.alpha * (Math.abs(z) - Math.sqrt(2 / Math.PI)) + EGARCH.gamma * z),
  ];
}

function ChartLabels({ high }: { high: number }) {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {[-4, -2, 0, 2, 4].map((x) => <text key={x} x={r2(sx(x))} y={r2(sy(-0.09 * high))} textAnchor="middle">{x}</text>)}
    {[0, high / 2, high].map((y) => <text key={y} x={r2(sx(-4) - 6)} y={r2(sy(y) + 3)} textAnchor="end">{num(y, 1)}</text>)}
  </g>;
}

export default function NewsImpactCurve({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [shockTenths, setShockTenths] = useState(-15);
  const shock = shockTenths / 10;
  const curves: Vec2[][] = [[], [], []];
  for (let i = 0; i <= 160; i++) {
    const x = -4 + i / 20;
    newsImpact(x).forEach((y, j) => curves[j].push([x, y]));
  }
  const values = newsImpact(shock);
  const high = Math.ceil(Math.max(...curves.flat().map((point) => point[1])) * 1.1);
  const positive = newsImpact(Math.abs(shock));
  const negative = newsImpact(-Math.abs(shock));
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem' };
  return <Widget locale={locale} layout="bottom" hint={tr("Compara un choque negativo con otro de igual magnitud y signo positivo.")} onReset={() => setShockTenths(-15)} controls={<>
    <Slider label={tr("Choque residual εₜ₋₁, puntos porcentuales")} value={shockTenths} min={-40} max={40} step={1} onChange={setShockTenths} format={(value) => num(value / 10, 1)} />
  </>} readouts={<>
    {values.map((value, i) => <Readout key={NAMES[i]} label={`${NAMES[i]}: ${en ? "next variance" : "varianza siguiente"}`} value={`${num(value, 3)} pp²`} />)}
    <Readout label={tr("Varianza anterior común")} value={`${num(PREVIOUS_VARIANCE, 3)} pp²`} />
  </>}>
    <p style={paragraph}>{""}{tr("Varianza condicional siguiente σ²ₜ en puntos porcentuales al cuadrado. La marca vertical muestra el choque seleccionado.")}{""}</p>
    <Plot x={[-4.65, 4.25]} y={[-0.16 * high, 1.04 * high]} equal={false} height={250} grid="major" axes={false} margin={{ left: 8, right: 8, top: 8, bottom: 8 }} ariaLabel={tr("Varianza siguiente según el choque residual, para GARCH, GJR y EGARCH")}>
      <ChartLabels high={high} />
      <Segment from={[-4, 0]} to={[4, 0]} color="var(--ink-2)" width={1} />
      <Segment from={[shock, 0]} to={[shock, high]} color="var(--ink-2)" width={1} dashed />
      {curves.map((points, i) => <Curve key={NAMES[i]} points={points} color={COLORS[i]} width={2.4} />)}
      {values.map((value, i) => <PointMark key={NAMES[i]} at={[shock, value]} color={COLORS[i]} r={4} />)}
    </Plot>
    <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Choque residual εₜ₋₁, puntos porcentuales")}{""}</div>
    <Legend items={NAMES.map((name, i) => ({ label: name, color: COLORS[i] }))} />
    <p style={paragraph}>{""}{tr("Para choques de magnitud")}{" "}{num(Math.abs(shock), 1)}{""}{tr(", la diferencia entre varianzas con signo negativo y positivo es")}{" "}{NAMES.map((name, i) => `${name}: ${num(negative[i] - positive[i], 3)}`).join(' · ')} {""}{tr("pp². GARCH es simétrico; en estos ajustes GJR y EGARCH responden más a la caída.")}{""}</p>
    <p style={paragraph}>{""}{tr("Las curvas mantienen fija la misma varianza previa:")}{" "}{num(PREVIOUS_VARIANCE, 4)} {""}{tr("pp², la varianza muestral de los 502 rendimientos diarios usados en el ajuste. Son respuestas a un choque hipotético común, no previsiones de una fecha histórica ni bandas de incertidumbre.")}{""}</p>
    <p style={paragraph}>{""}{tr("En los tres modelos rₜ = μ + εₜ. GARCH usa σ²ₜ = ω + αε²ₜ₋₁ + βσ²ₜ₋₁; GJR añade γε²ₜ₋₁ cuando εₜ₋₁ es negativo. EGARCH aplica log σ²ₜ = ω + β log σ²ₜ₋₁ + α(|zₜ₋₁| − √(2/π)) + γzₜ₋₁, con zₜ₋₁ = εₜ₋₁/σₜ₋₁. El término √(2/π) corresponde a innovaciones normales.")}{""}</p>
    <p style={paragraph}>{""}{tr("Ajustes gaussianos con media constante: GARCH (μ, ω, α, β) = (")}{""}{num(GARCH.mu, 5)}, {num(GARCH.omega, 5)}, {num(GARCH.alpha, 5)}, {num(GARCH.beta, 5)}); GJR (μ, ω, α, γ, β) = ({num(GJR.mu, 5)}, {num(GJR.omega, 5)}, {num(GJR.alpha, 5)}, {num(GJR.gamma, 5)}, {num(GJR.beta, 5)}); EGARCH (μ, ω, α, γ, β) = ({num(EGARCH.mu, 5)}, {num(EGARCH.omega, 5)}, {num(EGARCH.alpha, 5)}, {num(EGARCH.gamma, 5)}, {num(EGARCH.beta, 5)}{""}{tr("). Valores redondeados en este texto; las curvas usan más precisión.")}{""}</p>
    <p style={paragraph}>{""}{tr("Datos: 503 cierres del S&P 500 entre 2018 y 2019 de")}{" "}<a href="https://github.com/vega/vega-datasets/blob/main/data/sp500-2000.csv" target="_blank" rel="noreferrer">Vega Datasets</a>{""}{tr(", también utilizados en la lección 26.09. El ajuste usa 100 veces la diferencia de logaritmos y la biblioteca")}{" "}<a href="https://arch.readthedocs.io/en/latest/univariate/univariate_volatility_modeling.html" target="_blank" rel="noreferrer">arch</a>{""}{tr("; la celda local de esta lección permite reproducirlo. Los cierres no incluyen dividendos y son una muestra histórica limitada.")}{""}</p>
  </Widget>;
}
