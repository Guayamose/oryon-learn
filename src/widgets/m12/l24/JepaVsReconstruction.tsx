import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Callout, Legend, num, r2 } from '@/widgets/kit';

/** Comparación analítica de un autoencoder lineal de rango uno con un objetivo latente fijado. */
export default function JepaVsReconstruction({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [sigma, setSigma] = useState(0.6);
  const tie = Math.abs(sigma - 1) < 1e-9;
  const reconstructionR2 = sigma < 1 ? 1 : 0;
  const entropy = 0.5 * Math.log(2 * Math.PI * Math.E * sigma * sigma);
  const bar = (value: number) => r2(250 * value);
  return (
    <Widget locale={locale} onReset={() => setSigma(0.6)} hint={en ? "Raise the texture scale. When it overtakes the content scale, the one-coordinate autoencoder changes what it retains." : "Sube la escala de la textura. Cuando supera la del contenido, el autoencoder con una sola coordenada cambia qué conserva."}
      controls={<Slider label={en ? "Texture standard deviation $\\sigma$" : "Desviación típica de la textura $\\sigma$"} min={0.1} max={2} step={0.1} value={sigma} onChange={setSigma} format={v => num(v, 1)} />}
      readouts={<><Readout label={en ? "Texture differential entropy (nats)" : "Entropía diferencial de la textura (nats)"} value={num(entropy, 2)} /><Readout label={en ? "Reconstruction: content $R^2$" : "Reconstrucción: $R^2$ de contenido"} value={tie ? (en ? "non-unique" : 'no único') : num(reconstructionR2, 2)} emphasis /><Readout label={en ? "Prediction of fixed content: $R^2$" : "Predicción del contenido fijado: $R^2$"} value="1.00" emphasis /></>}>
      <svg viewBox="0 0 420 175" role="img" aria-label={en ? "R squared for content recovery in two linear models" : "R cuadrado de recuperación del contenido en dos modelos lineales"} style={{ display: 'block', width: '100%', maxWidth: 520 }}>
        <text x="12" y="42" fill="var(--ink-2)" fontSize="16">{en ? 'Reconstruction' : 'Reconstrucción'}</text>
        {!tie && <rect x="150" y="25" width={bar(reconstructionR2)} height="23" rx="4" fill="var(--viz-1)" />}
        {tie && <text x="150" y="42" fill="var(--ink-2)" fontSize="16">{en ? 'non-unique' : (en ? "non-unique" : 'no único')}</text>}
        <text x="12" y="102" fill="var(--ink-2)" fontSize="16">{en ? 'Latent target' : 'Objetivo latente'}</text>
        <rect x="150" y="85" width="250" height="23" rx="4" fill="var(--viz-2)" />
        <line x1="150" x2="400" y1="130" y2="130" stroke="var(--viz-axis)" />
        <text x="150" y="150" fill="var(--ink-2)" fontSize="14">0</text>
        <text x="392" y="150" fill="var(--ink-2)" fontSize="14">1</text>
      </svg>
      <Legend items={[{ label: (en ? "linear autoencoder" : 'autoencoder lineal'), color: 'var(--viz-1)', kind: 'area' }, { label: (en ? "fixed latent target" : 'objetivo latente fijado'), color: 'var(--viz-2)', kind: 'area' }]} />
      <Callout tone="info">{tie ? (en ? "At equal variances, every unit direction is optimal. R² depends on how the tie is resolved." : 'Con varianzas iguales cualquier dirección unitaria es óptima: el R² depende del desempate.') : (en ? "Here, the latent target is the content chosen in advance. This illustrates the trade-off. A real JEPA would require separate evidence that it discovers this content automatically." : 'El objetivo latente aquí es el contenido elegido de antemano. Esto ilustra el compromiso, pero no demuestra que una JEPA real descubra automáticamente ese contenido.')}</Callout>
    </Widget>
  );
}
