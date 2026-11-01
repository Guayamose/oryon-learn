import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, fmtCount, num, r2, useWidth } from '@/widgets/kit';

type Policy = 'fixed' | 'preserve';
const BATCH = 128;

/** Conserva el factor de decaimiento en una época con η constante y pasos enteros. */
function preserveLambda(eta: number, lambda: number, originalSteps: number, newSteps: number): number {
  return -Math.expm1(Math.log1p(-eta * lambda) * originalSteps / newSteps) / eta;
}
function timescale(eta: number, lambda: number): number {
  return -1 / Math.log1p(-eta * lambda);
}
function remaining(eta: number, lambda: number, steps: number): number {
  return Math.exp(steps * Math.log1p(-eta * lambda));
}
function formatWeight(value: number): string {
  return value > 0 && value < 0.0001 ? value.toExponential(2) : num(value, 4);
}

/** Identidad algebraica de AdamW con η y λ constantes, sin simular gradientes. */
export default function AdamWTimescale() {
  const [eta, setEta] = useState(0.1);
  const [lambda, setLambda] = useState(0.1);
  const [size, setSize] = useState(8192);
  const [epochs, setEpochs] = useState(4);
  const [factor, setFactor] = useState(4);
  const [policy, setPolicy] = useState<Policy>('preserve');
  const baseSteps = Math.ceil(size / BATCH);
  const newSize = size * factor;
  const newSteps = Math.ceil(newSize / BATCH);
  const adjustedLambda = policy === 'fixed' ? lambda : preserveLambda(eta, lambda, baseSteps, newSteps);
  const exact = timescale(eta, lambda);
  const approximate = 1 / (eta * lambda);
  const newExact = timescale(eta, adjustedLambda);
  const oldRetention = remaining(eta, lambda, epochs * baseSteps);
  const newRetention = remaining(eta, adjustedLambda, epochs * newSteps);
  const lags = Array.from({ length: 101 }, (_, i) => epochs * i / 100);
  // 320 px de ancho inicial mantienen legible el SVG SSR en móvil antes de la hidratación.
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>(320);
  const chartHeight = 260, left = 44, right = 12, top = 12, bottom = 38;
  const sx = (x: number) => left + x / epochs * (chartWidth - left - right);
  const sy = (y: number) => top + (1 - y) * (chartHeight - top - bottom);
  const curve = (decay: number, stepsPerEpoch: number) => lags.map((x, i) =>
    (i === 0 ? 'M' : 'L') + r2(sx(x)) + ',' + r2(sy(remaining(eta, decay, Math.round(x * stepsPerEpoch))))).join(' ');

  return <Widget layout="bottom"
    hint="Amplía el conjunto y compara mantener λ con preservar el decaimiento por época."
    onReset={() => { setEta(0.1); setLambda(0.1); setSize(8192); setEpochs(4); setFactor(4); setPolicy('preserve'); }}
    controls={<>
      <Slider label="Tasa de aprendizaje η" min={0.01} max={0.5} step={0.01} value={eta} onChange={setEta} format={v => num(v, 2)} />
      <Slider label="Weight decay λ" min={0.01} max={1} step={0.01} value={lambda} onChange={setLambda} format={v => num(v, 2)} />
      <Slider label="Ejemplos originales" min={4096} max={32768} step={4096} value={size} onChange={setSize} format={fmtCount} />
      <Slider label="Épocas" min={1} max={16} step={1} value={epochs} onChange={setEpochs} />
      <Slider label="Multiplicador del conjunto" min={1} max={8} step={1} value={factor} onChange={setFactor} format={v => v + ' ×'} />
      <Segmented<Policy> label="Al ampliar el conjunto" value={policy} onChange={setPolicy} options={[
        { value: 'preserve', label: 'Conservar escala' }, { value: 'fixed', label: 'Mantener λ' },
      ]} />
    </>}
    readouts={<>
      <Readout label="η · λ original" value={num(eta * lambda, 4)} />
      <Readout label="τ exacta, pasos" value={num(exact, 2)} />
      <Readout label="1 / (η · λ), pasos" value={num(approximate, 2)} />
      <Readout label="λ del conjunto ampliado" value={num(adjustedLambda, 5)} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.55rem' }}>Con η y λ constantes, escribe la actualización AdamW como θₜ₊₁ = aθₜ − ηuₜ, con a = 1 − ηλ. Aquí uₜ es la actualización adaptativa ya calculada; no se simulan gradientes ni una red.</p>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)' }}>El gráfico muestra aᵏ, el peso de una actualización de hace k pasos relativo a la más reciente. El eje horizontal expresa ese retraso en épocas y lo redondea al paso entero más cercano; el lote es {BATCH} y se conserva el último lote incompleto.</p>
      <div ref={chartRef} style={{ width: '100%', minWidth: 0 }}>
        <Legend items={[{ label: 'Conjunto original', color: 'var(--viz-1)', kind: 'line' }, { label: 'Conjunto ampliado', color: 'var(--viz-2)', kind: 'dash' }]} />
        <svg viewBox={'0 0 ' + chartWidth + ' ' + chartHeight} width={chartWidth} height={chartHeight} role="img" aria-label="Peso relativo de actualizaciones anteriores según su retraso en épocas" style={{ display: 'block', width: '100%', height: 'auto' }}>
          {[0, 0.25, 0.5, 0.75, 1].map(y => <g key={y}>
            <line x1={left} x2={chartWidth-right} y1={r2(sy(y))} y2={r2(sy(y))} stroke="var(--line)" />
            <text x={left-7} y={r2(sy(y)+4)} textAnchor="end" fill="var(--ink-2)" fontSize={11}>{num(y, 2)}</text>
          </g>)}
          {[0, epochs/2, epochs].map(x => <text key={x} x={r2(sx(x))} y={chartHeight-bottom+16} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>{num(x, 1)}</text>)}
          <line x1={left} x2={chartWidth-right} y1={chartHeight-bottom} y2={chartHeight-bottom} stroke="var(--ink-3)" />
          <path d={curve(lambda, baseSteps)} fill="none" stroke="var(--viz-1)" strokeWidth={2} />
          <path d={curve(adjustedLambda, newSteps)} fill="none" stroke="var(--viz-2)" strokeWidth={2} strokeDasharray="5 4" />
          <text x={r2((left + chartWidth-right)/2)} y={chartHeight-3} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>Retraso en épocas</text>
        </svg>
      </div>
      <p style={{ margin: '0.55rem 0', fontSize: 'var(--text-sm)' }}>Original: {fmtCount(baseSteps)} pasos por época y τ = {num(exact / baseSteps, 3)} épocas. Ampliado: {fmtCount(newSteps)} pasos por época y τ = {num(newExact / newSteps, 3)} épocas.</p>
      <p style={{ margin: '0.55rem 0', fontSize: 'var(--text-sm)' }}>Tras {epochs} épocas, el factor que multiplica el parámetro inicial es {formatWeight(oldRetention)} en el original y {formatWeight(newRetention)} en el ampliado. No es el parámetro final: también contribuyen todas las actualizaciones u.</p>
      <p style={{ margin: '0.55rem 0', fontSize: 'var(--text-sm)' }}>Al expandir T pasos, θ_T = aᵀθ₀ − η Σₖ₌₀ᵀ⁻¹ aᵏuₜ₋₁₋ₖ. Si λ &gt; 0, también es un promedio exponencial de los valores −u/λ y θ₀, con pesos que suman uno. Esa identidad no implica que −u/λ sea un óptimo ni que las actualizaciones sean constantes.</p>
      <p style={{ margin: '0.55rem 0 0', fontSize: 'var(--text-sm)' }}>La escala exacta satisface aᵏ = exp(−k/τ): τ = −1/log(1 − ηλ). La aproximación 1/(ηλ) mejora cuando ηλ es pequeño. Para preservar τ en épocas al cambiar los pasos por época, usamos λ′ = [1 − (1 − ηλ)^(pasos originales / pasos nuevos)]/η; dividir λ por el multiplicador es solo una aproximación. Los controles garantizan 0 &lt; ηλ &lt; 1. Calendarios de η o λ, parámetros excluidos del decay y cambios de optimizador requieren otra cuenta.</p>
    </div>
  </Widget>;
}
