import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Callout, Legend, Player, Plot, Readout, Segment, Segmented, Widget, num, pct, r2, useNarrow, usePlot, useStepper } from '@/widgets/kit';

type Model = 'ar2' | 'arma';
type Row = { k: number; phi: number[]; reflection: number; previousError: number; error: number; numerator: number };
const MAX_ORDER = 6;

/** Autocovarianzas exactas con varianza de las innovaciones igual a uno. */
function covariances(model: Model): number[] {
  if (model === 'ar2') {
    const a = 0.8; const b = -0.35;
    const g0 = 1 / (1 - b * b - a * a * (1 + b) / (1 - b));
    const g = [g0, a * g0 / (1 - b)];
    for (let k = 2; k <= MAX_ORDER; k++) g.push(a * g[k - 1] + b * g[k - 2]);
    return g;
  }
  const a = 0.65; const theta = 0.55;
  const g0 = (1 + theta * theta + 2 * a * theta) / (1 - a * a);
  const g = [g0, a * g0 + theta];
  for (let k = 2; k <= MAX_ORDER; k++) g.push(a * g[k - 1]);
  return g;
}

/** Coeficientes del predictor lineal y varianzas del error por orden. */
function durbinLevinson(gamma: number[]): { rows: Row[]; failure: string | null } {
  if (!Number.isFinite(gamma[0]) || gamma[0] <= 0) return { rows: [], failure: 'La varianza inicial debe ser positiva y finita.' };
  let error = gamma[0];
  let phi: number[] = [];
  const rows: Row[] = [];
  const threshold = gamma[0] * 1e-12;
  for (let k = 1; k < gamma.length; k++) {
    if (error <= threshold) return { rows, failure: `El error en el orden ${k - 1} es nulo o numéricamente degenerado.` };
    const numerator = gamma[k] - phi.reduce((sum, coefficient, j) => sum + coefficient * gamma[k - j - 1], 0);
    const reflection = numerator / error;
    const next = phi.map((coefficient, j) => coefficient - reflection * phi[k - j - 2]);
    next.push(reflection);
    const nextError = error * (1 - reflection * reflection);
    if (!Number.isFinite(nextError) || nextError < -threshold) return { rows, failure: `Las autocovarianzas no dan una varianza válida en el orden ${k}.` };
    rows.push({ k, phi: next, reflection, previousError: error, error: Math.max(0, nextError), numerator });
    phi = next;
    error = Math.max(0, nextError);
  }
  return { rows, failure: null };
}

/** Resuelve Γₖφ = γ por eliminación con pivote parcial, independientemente de la recursión. */
function solveToeplitz(gamma: number[], k: number): number[] | null {
  const matrix = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => gamma[Math.abs(i - j)]), gamma[i + 1]]);
  for (let col = 0; col < k; col++) {
    let pivot = col;
    for (let i = col + 1; i < k; i++) if (Math.abs(matrix[i][col]) > Math.abs(matrix[pivot][col])) pivot = i;
    if (Math.abs(matrix[pivot][col]) <= gamma[0] * 1e-12) return null;
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    for (let i = col + 1; i < k; i++) {
      const factor = matrix[i][col] / matrix[col][col];
      for (let j = col; j <= k; j++) matrix[i][j] -= factor * matrix[col][j];
    }
  }
  const answer = Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let value = matrix[i][k];
    for (let j = i + 1; j < k; j++) value -= matrix[i][j] * answer[j];
    answer[i] = value / matrix[i][i];
  }
  return answer;
}

function AxisLabels() {
  const { sx, sy } = usePlot();
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="10">
    {Array.from({ length: MAX_ORDER }, (_, i) => <text key={i} x={r2(sx(i + 1))} y={r2(sy(-1.18))} textAnchor="middle">{i + 1}</text>)}
    {[-1, 0, 1].map((y) => <text key={y} x={r2(sx(0.45))} y={r2(sy(y) + 3)} textAnchor="end">{y}</text>)}
  </g>;
}

/** Despliega la actualización de Durbin-Levinson y la compara con Toeplitz. */
export default function DurbinLevinsonSteps({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [model, setModel] = useState<Model>('ar2');
  const narrow = useNarrow();
  const stepper = useStepper(MAX_ORDER, { interval: 1000 });
  const gamma = useMemo(() => covariances(model), [model]);
  const result = useMemo(() => durbinLevinson(gamma), [gamma]);
  const row = result.rows[stepper.step];
  const direct = row ? solveToeplitz(gamma, row.k) : null;
  const difference = row && direct ? Math.max(...row.phi.map((value, i) => Math.abs(value - direct[i]))) : null;
  const cell = { textAlign: 'right' as const, padding: narrow ? '0.2rem 0.1rem' : '0.24rem 0.28rem', whiteSpace: 'nowrap' as const, fontVariantNumeric: 'tabular-nums' };
  return <Widget locale={locale} layout="bottom" hint={tr("Avanza de orden en orden y compara el nuevo coeficiente con la PACF y la reducción del error.")} onReset={() => { setModel('ar2'); stepper.reset(); }} controls={<>
    <Segmented label={tr("Proceso estacionario")} value={model} onChange={(next) => { setModel(next); stepper.reset(); }} options={[{ value: 'ar2', label: 'AR(2)' }, { value: 'arma', label: 'ARMA(1,1)' }]} />
  </>} readouts={row ? <>
    <Readout label={tr("Orden k")} value={String(row.k)} />
    <Readout label={tr("Reflexión κₖ = PACF(k)")} value={num(row.reflection, 4)} />
    <Readout label={tr("Error anterior vₖ₋₁")} value={num(row.previousError, 4)} />
    <Readout label={tr("Error nuevo vₖ")} value={num(row.error, 4)} />
    <Readout label={tr("Reducción frente a v₀")} value={pct(1 - row.error / gamma[0], 1)} />
    <Readout label={tr("Diferencia máxima con Toeplitz")} value={difference === null ? tr("no disponible") : difference.toExponential(2)} />
  </> : undefined}>
    <Player locale={locale} stepper={stepper} label={(step) => `${en ? "order " : "orden "}${step + 1} / ${MAX_ORDER}`} />
    {row ? <>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.8rem 0.4rem' }}>
        {model === 'ar2'
          ? tr("AR(2): Xₜ = 0.8Xₜ₋₁ − 0.35Xₜ₋₂ + εₜ. Las raíces autorregresivas están fuera del círculo unidad; existe una solución causal estacionaria.")
          : tr("ARMA(1,1): Xₜ = 0.65Xₜ₋₁ + εₜ + 0.55εₜ₋₁. Es causal y estacionario porque |0.65| < 1; con esta convención también es invertible.")} {" "}{tr("En ambos casos εₜ es ruido blanco de media cero y varianza 1.")}{"\n      "}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '0.8rem' }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.3rem 0' }}>{""}{tr("Sistema Γₖ φₖ = (γ₁, …, γₖ)ᵀ: nueva fila y columna resaltadas; valores redondeados")}{""}</p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'separate', borderSpacing: narrow ? '1px' : '2px', fontSize: narrow ? '11px' : 'var(--text-sm)' }} aria-label={`${en ? "Toeplitz matrix and right-hand side for order " : "Matriz Toeplitz y lado derecho para el orden "}${row.k}`}>
              <tbody>{Array.from({ length: row.k }, (_, i) => <tr key={i}>
                {Array.from({ length: row.k }, (_, j) => <td key={j} style={{ ...cell, border: `1px solid ${i === row.k - 1 || j === row.k - 1 ? 'var(--viz-1)' : 'transparent'}` }}>{num(gamma[Math.abs(i - j)], narrow ? 2 : 3)}</td>)}
                <td style={{ ...cell, color: 'var(--ink-2)' }}>|</td><td style={cell}>{num(gamma[i + 1], narrow ? 2 : 3)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0' }}>{""}{tr("Coeficientes del predictor, en orden de retardo:")}{""}</p>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>{row.phi.map((value, j) => <span key={j} style={{ padding: '0.22rem 0.4rem', border: `1px solid ${j === row.k - 1 ? 'var(--viz-3)' : 'var(--line)'}`, borderRadius: '0.3rem', color: 'var(--ink)', fontSize: 'var(--text-sm)' }}>φ{row.k},{j + 1} = {num(value, 4)}</span>)}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.3rem 0' }}>{""}{tr("Coeficientes de reflexión obtenidos hasta el orden actual")}{""}</p>
          <Plot x={[0, MAX_ORDER + 0.5]} y={[-1.3, 1.15]} height={190} equal={false} grid="major" axes={false} margin={{ left: 12, right: 12, top: 8, bottom: 8 }} ariaLabel={tr("PACF teórica calculada por Durbin-Levinson")}>
            <AxisLabels />
            <Segment from={[0.6, 0]} to={[MAX_ORDER + 0.3, 0]} color="var(--ink-2)" width={1} />
            {result.rows.slice(0, row.k).map((item) => <Segment key={item.k} from={[item.k, 0]} to={[item.k, item.reflection]} color={item.k === row.k ? 'var(--viz-3)' : 'var(--viz-1)'} width={4} />)}
          </Plot>
          <div style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Retardo k")}{""}</div>
          <Legend items={[{ label: tr("Órdenes anteriores"), color: 'var(--viz-1)' }, { label: tr("Orden actual"), color: 'var(--viz-3)' }]} />
        </div>
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.7rem 0.4rem 0' }}>
        {"\n        "}{tr("κₖ = (γₖ − Σⱼ φₖ₋₁,ⱼ γₖ₋ⱼ) / vₖ₋₁; el numerador en este paso vale")}{" "}{num(row.numerator, 4)}{""}{tr(". Para j < k, φₖ,ⱼ = φₖ₋₁,ⱼ − κₖφₖ₋₁,ₖ₋ⱼ, y φₖ,ₖ = κₖ. La varianza se actualiza como vₖ = vₖ₋₁(1 − κₖ²), con v₀ = γ₀. El sistema se resuelve además por eliminación con pivote parcial; la diferencia compara ambos vectores antes de redondear.")}{"\n      "}</p>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
        {"\n        "}{tr("La PACF de este AR(2) se anula después del segundo retardo; la del ARMA elegido no tiene ese corte. Las barras son valores poblacionales, no estimaciones de una muestra. La recursión requiere varianzas de error positivas: si una matriz de covarianza fuera singular o casi singular, se detendría en lugar de dividir por cero.")}{"\n      "}</p>
    </> : <Callout tone="warn">{result.failure ? (en ? result.failure.replace('La varianza inicial debe ser positiva y finita.', 'Initial variance must be positive and finite.').replace(/^El error en el orden (\d+) es nulo o numéricamente degenerado\.$/, 'Error at order $1 is zero or numerically degenerate.').replace(/^Las autocovarianzas no dan una varianza válida en el orden (\d+)\.$/, 'Autocovariances do not yield a valid variance at order $1.') : result.failure) : tr("No hay solución para este orden.")}</Callout>}
  </Widget>;
}
