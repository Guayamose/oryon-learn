import { useEffect, useMemo, useState } from 'react';
import { FunctionGraph, Legend, Plot, PointMark, Polygon, Segmented, Slider, Widget, num } from '@/widgets/kit';

type Mode = 'discreto' | 'uniforme';
const CENTERS = [0, 1, 2];
const QUAD = 2048;

// log de una mezcla equiprobable de tres gaussianas, estable para colas pequeñas.
function logDensity(x: number, sigma: number) {
  const exponents = CENTERS.map(k => -0.5 * ((x - k) / sigma) ** 2);
  const largest = Math.max(...exponents);
  return largest + Math.log(exponents.reduce((a, b) => a + Math.exp(b - largest), 0)) - Math.log(3 * sigma * Math.sqrt(2 * Math.PI));
}

function objectives(sigma: number) {
  let discrete = 0, noisy = 0, logMass = 0;
  for (const center of CENTERS) {
    discrete += logDensity(center, sigma) / CENTERS.length;
    let sumLog = 0, mass = 0;
    for (let i = 0; i < QUAD; i++) {
      const logp = logDensity(center - 0.5 + (i + 0.5) / QUAD, sigma);
      sumLog += logp / QUAD;
      mass += Math.exp(logp) / QUAD;
    }
    noisy += sumLog / CENTERS.length;
    logMass += Math.log(mass) / CENTERS.length;
  }
  return { discrete, noisy, logMass };
}

/** Contrasta evaluar una densidad en puntos con la cota de dequantización uniforme. */
export default function DequantizationStaircase() {
  const [sigma, setSigma] = useState(0.25);
  const [mode, setMode] = useState<Mode>('discreto');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const result = useMemo(() => objectives(sigma), [sigma]);
  const pdf = (x: number) => Math.exp(logDensity(x, sigma));
  const ymax = 1.12 * Math.max(...CENTERS.map(pdf));
  return <Widget layout="bottom" hint="Reduce la anchura y compara evaluar solo los enteros con promediar dentro de sus celdas." onReset={() => { setSigma(0.25); setMode('discreto'); }}
    controls={<><Slider label="Anchura σ" value={sigma} min={0.05} max={0.8} step={0.01} onChange={setSigma} /><Segmented label="Observaciones" value={mode} onChange={setMode} options={[{ value: 'discreto', label: 'Sin ruido' }, { value: 'uniforme', label: 'Ruido uniforme' }]} /></>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>Media log p en enteros</span><br /><strong>{num(result.discrete, 3)} nats</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Media con ruido uniforme</span><br /><strong>{num(result.noisy, 3)} nats</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>Media log de masa discreta</span><br /><strong>{num(result.logMass, 3)} nats</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>Tres datos enteros: 0, 1 y 2. La curva es una mezcla de tres gaussianas con pesos iguales y desviación común σ.</p>
      {mounted ? <Plot x={[-1, 3]} y={[0, ymax]} xStep={1} equal={false} height={270} xLabel="valor continuo" yLabel="densidad" ariaLabel="Densidad continua y observaciones discretas o dequantizadas">
        {mode === 'uniforme' && CENTERS.map(k => <Polygon key={k} points={[[k - 0.5, 0], [k + 0.5, 0], [k + 0.5, ymax], [k - 0.5, ymax]]} fill="var(--viz-2)" fillOpacity={0.08} stroke="var(--line)" />)}
        <FunctionGraph f={pdf} domain={[-1, 3]} color="var(--viz-1)" width={2.5} />
        {mode === 'discreto' ? CENTERS.map(k => <PointMark key={k} at={[k, pdf(k)]} color="var(--viz-2)" r={5} />) : CENTERS.flatMap(k => Array.from({ length: 7 }, (_, i) => { const x = k - 0.5 + (i + 0.5) / 7; return <PointMark key={`${k}-${i}`} at={[x, pdf(x)]} color="var(--viz-2)" r={2.5} />; }))}
      </Plot> : <div style={{ height: 270 }} />}
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: 'Densidad continua', color: 'var(--viz-1)', kind: 'line' }, { label: mode === 'discreto' ? 'Enteros observados' : 'Puntos de ejemplo dentro de cada celda', color: 'var(--viz-2)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        La mezcla tiene densidad positiva en toda la recta y admite una representación como flujo monótono mediante su CDF inversa; aquí se especifica directamente, sin simular entrenamiento. La media de log p(k) crece sin cota al llevar σ a cero, aunque una densidad puntual no es una probabilidad. Para u uniforme en [−½, ½), Jensen da Eᵤ log p(k + u) ≤ log P(k), con P(k) la integral de la densidad en la celda; ambas cantidades se promedian sobre los tres enteros. Las integrales se aproximan con {QUAD} puntos medios por celda. La cota es para la esperanza, no necesariamente para una sola muestra de ruido. El control solo recorre σ entre 0,05 y 0,8.
      </p>
    </div>
  </Widget>;
}
