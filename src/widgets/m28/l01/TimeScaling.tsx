import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import { sumVariances } from './TimeScalingModel';

const PERIODS = 252;
const textStyle = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', lineHeight: 1.5 };

export default function TimeScaling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [rho, setRho] = useState(0.5);
  const variances = sumVariances(rho, PERIODS);
  const ratios = variances.map((v, i) => Math.sqrt(v / (i + 1)));
  const exact = Math.sqrt(variances[PERIODS - 1]);
  const naive = Math.sqrt(PERIODS);
  const relative = exact / naive - 1;
  const ymax = Math.max(1.2, Math.max(...ratios) * 1.12);
  const x = (n: number) => 44 + (n - 1) * 292 / (PERIODS - 1);
  const y = (value: number) => 174 - value * 150 / ymax;
  const points = ratios.map((v, i) => `${r2(x(i + 1))},${r2(y(v))}`).join(' ');
  const message = rho > 0
    ? (en ? "Positive persistence adds positive covariances, so the rule underestimates the standard deviation of the sum." : "La persistencia suma covarianzas positivas: la regla subestima la desviación de la suma.")
    : rho < 0
      ? (en ? "Alternation offsets some fluctuations, so the rule overestimates the standard deviation of the sum." : "La alternancia compensa parte de las fluctuaciones: la regla sobrestima la desviación de la suma.")
      : (en ? "With ρ = 0, cross-period covariances vanish and the rule gives the exact standard deviation." : "Con ρ = 0 las covarianzas entre periodos son nulas y la regla coincide con la desviación exacta.");

  return <Widget locale={locale} layout="bottom" onReset={() => setRho(0.5)}
    hint={en ? "Change the autocorrelation and compare the exact result with the square-root-of-time rule." : "Cambia la autocorrelación y compara la suma exacta con la regla de raíz del tiempo."}
    controls={<div style={{ gridColumn: '1 / -1' }}>
      <Slider label={en ? "Autocorrelation ρ" : "Autocorrelación ρ"} value={rho} min={-0.95} max={0.95} step={0.05}
        onChange={setRho} format={value => num(value, 2)} />
    </div>}
    readouts={<>
      <Readout label={en ? "Exact standard deviation, 252 periods" : "Desviación exacta, 252 periodos"} value={num(exact, 2)} />
      <Readout label={en ? "√252 rule" : "Regla √252"} value={num(naive, 2)} />
      <Readout label={en ? "Difference relative to the rule" : "Diferencia relativa a la regla"} value={pct(relative, 1)} />
    </>}>
    <p style={textStyle}>{en ? "Take increments Rₜ = ρRₜ₋₁ + √(1 − ρ²)εₜ with |ρ| < 1, independent standard-normal innovations, and an independent initial state drawn from the stationary distribution. Each increment has mean zero and standard deviation one. The sum of n increments has standard deviation √[n + 2∑ₖ₌₁ⁿ⁻¹(n − k)ρᵏ]." : "Considera incrementos Rₜ = ρRₜ₋₁ + √(1 − ρ²)εₜ, con |ρ| < 1, innovaciones normales estándar independientes entre sí y del estado inicial, que sigue la distribución estacionaria. Cada incremento tiene media cero y desviación estándar uno. La suma de n incrementos tiene desviación √[n + 2∑ₖ₌₁ⁿ⁻¹(n − k)ρᵏ]."}</p>
    <p style={textStyle}>{en ? "The square-root-of-time rule multiplies the one-period standard deviation by √n. The chart compares standard deviations in units of the one-period standard deviation." : "La regla de raíz del tiempo usa √n veces la desviación de un periodo. Aquí comparamos ambas desviaciones, medidas en unidades de la desviación de un periodo; no es una trayectoria simulada ni un precio acumulado."}</p>
    <Legend items={[
      { label: (en ? "Exact standard deviation / √n rule" : "Desviación exacta / regla √n"), color: 'var(--viz-1)', kind: 'line' },
      { label: (en ? "Agreement with the rule" : "Coincidencia con la regla"), color: 'var(--viz-text)', kind: 'dash' },
    ]} />
    <svg viewBox="0 0 365 211" width="100%" role="img"
      aria-label={(en ? `Ratio of the exact standard deviation to the square-root-of-time approximation from one to 252 periods. At 252 periods it is ${num(exact / naive, 2)}.` : `Cociente entre la desviación exacta y la regla de raíz del tiempo desde uno hasta 252 periodos. Para 252 periodos el cociente es ${num(exact / naive, 2)}.`)}>
      {[0, 0.25, 0.5, 0.75, 1].map(fraction => {
        const value = fraction * ymax;
        return <g key={fraction}>
          <line x1="44" x2="336" y1={r2(y(value))} y2={r2(y(value))} stroke="var(--viz-grid)" />
          <text x="38" y={r2(y(value) + 3)} textAnchor="end" fill="var(--viz-text)" fontSize="12">{num(value, 1)}</text>
        </g>;
      })}
      {[1, 63, 126, 189, 252].map(n => <text key={n} x={r2(x(n))} y="189" textAnchor="middle" fill="var(--viz-text)" fontSize="12">{n}</text>)}
      <line x1="44" x2="336" y1={r2(y(1))} y2={r2(y(1))} stroke="var(--viz-text)" strokeWidth="1.5" strokeDasharray="5 3" />
      <polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
      <circle cx="336" cy={r2(y(ratios[PERIODS - 1]))} r="4" fill="var(--viz-1)" />
      <text x="336" y="205" textAnchor="end" fill="var(--viz-text)" fontSize="12">{en ? "Number of periods" : "Número de periodos"}</text>
    </svg>
    <p style={textStyle}>{message} {en ? "The readout compares standard deviations. The vertical axis rescales to keep the full curve visible." : "La diferencia relativa compara la desviación exacta con la aproximación, no las varianzas. La escala vertical cambia para mantener visible toda la curva."}</p>
    <p style={textStyle}>{en ? "The comparison uses a 252-period horizon for this stationary AR(1) example. Real returns can have other forms of dependence or time-varying volatility. The √n rule is exact when aggregate covariance is zero, which can occur even with dependence." : "El factor 252 es un horizonte elegido para la comparación. Esta fórmula describe un AR(1) estacionario concreto: los retornos reales pueden presentar otras dependencias o cambios de volatilidad. La coincidencia con √n requiere covarianzas agregadas nulas; la independencia es suficiente, pero no necesaria."}</p>
  </Widget>;
}
