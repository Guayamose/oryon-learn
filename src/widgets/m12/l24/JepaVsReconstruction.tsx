import { useState } from 'react';
import { Widget, Slider, Readout, Callout, Legend, num, r2 } from '@/widgets/kit';

/** Comparación analítica de un autoencoder lineal de rango uno con un objetivo latente fijado. */
export default function JepaVsReconstruction() {
  const [sigma, setSigma] = useState(0.6);
  const tie = Math.abs(sigma - 1) < 1e-9;
  const reconstructionR2 = sigma < 1 ? 1 : 0;
  const entropy = 0.5 * Math.log(2 * Math.PI * Math.E * sigma * sigma);
  const bar = (value: number) => r2(250 * value);
  return (
    <Widget onReset={() => setSigma(0.6)} hint="Sube la escala de la textura. Cuando supera la del contenido, el autoencoder con una sola coordenada cambia qué conserva."
      controls={<Slider label="Desviación típica de la textura $\sigma$" min={0.1} max={2} step={0.1} value={sigma} onChange={setSigma} format={v => num(v, 1)} />}
      readouts={<><Readout label="Entropía diferencial de la textura (nats)" value={num(entropy, 2)} /><Readout label="Reconstrucción: $R^2$ de contenido" value={tie ? 'no único' : num(reconstructionR2, 2)} emphasis /><Readout label="Predicción del contenido fijado: $R^2$" value="1.00" emphasis /></>}>
      <svg viewBox="0 0 420 175" role="img" aria-label="R cuadrado de recuperación del contenido en dos modelos lineales" style={{ display: 'block', width: '100%', maxWidth: 520 }}>
        <text x="12" y="42" fill="var(--ink-2)" fontSize="16">Reconstrucción</text>
        {!tie && <rect x="150" y="25" width={bar(reconstructionR2)} height="23" rx="4" fill="var(--viz-1)" />}
        {tie && <text x="150" y="42" fill="var(--ink-2)" fontSize="16">no único</text>}
        <text x="12" y="102" fill="var(--ink-2)" fontSize="16">Objetivo latente</text>
        <rect x="150" y="85" width="250" height="23" rx="4" fill="var(--viz-2)" />
        <line x1="150" x2="400" y1="130" y2="130" stroke="var(--viz-axis)" />
        <text x="150" y="150" fill="var(--ink-2)" fontSize="14">0</text>
        <text x="392" y="150" fill="var(--ink-2)" fontSize="14">1</text>
      </svg>
      <Legend items={[{ label: 'autoencoder lineal', color: 'var(--viz-1)', kind: 'area' }, { label: 'objetivo latente fijado', color: 'var(--viz-2)', kind: 'area' }]} />
      <Callout tone="info">{tie ? 'Con varianzas iguales cualquier dirección unitaria es óptima: el R² depende del desempate.' : 'El objetivo latente aquí es el contenido elegido de antemano. Esto ilustra el compromiso, pero no demuestra que una JEPA real descubra automáticamente ese contenido.'}</Callout>
    </Widget>
  );
}
