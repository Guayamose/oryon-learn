import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import data from './variance-data.json';

function Digit({ pixels, label }: { pixels: number[]; label: string }) {
  return <div style={{ minWidth: 0, textAlign: 'center' }}>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', minHeight: '2.5rem' }}>{label}</div>
    <svg viewBox="0 0 8 8" role="img" aria-label={label} style={{ display: 'block', width: '100%', maxWidth: 170, margin: '0 auto', background: 'var(--viz-surface)', border: '1px solid var(--ink-3)', imageRendering: 'pixelated' }}>
      {pixels.map((v, i) => <rect key={i} x={i % 8} y={Math.floor(i / 8)} width="1" height="1" fill="var(--ink)" fillOpacity={Math.round(v * 255) / 255} />)}
    </svg>
  </div>;
}

/** Compara tres VAE gaussianos entrenados en la misma partición de dígitos. */
export default function DecoderVariance({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [index, setIndex] = useState(1);
  const model = data.models[index];
  return <Widget locale={locale}
    layout="bottom"
    hint={tr("Mueve la varianza y compara la reconstrucción, la media generada y los términos medidos en test.")}
    onReset={() => setIndex(1)}
    controls={<Slider label={tr("Varianza fija del decodificador")} value={index} min={0} max={2} step={1} onChange={setIndex} format={(i) => String(data.models[i].variance)} />}
    readouts={<>
      <Readout label={tr("MSE con z igual a μ de q")} value={num(model.test_mse_mean_z, 5)} />
      <Readout label={tr("KL media, nats por imagen")} value={num(model.test_kl, 3)} />
      <Readout label={tr("NLL de reconstrucción, nats por imagen")} value={num(model.test_reconstruction_nll, 3)} />
      <Readout label={tr("ELBO medio, nats por imagen")} value={num(model.test_elbo, 3)} emphasis />
    </>}
  >
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.7rem', alignItems: 'start', padding: '0.4rem 0' }}>
      <Digit pixels={data.reference_image} label={tr("Imagen de test")} />
      <Digit pixels={model.reconstruction} label={tr("Media reconstruida")} />
      <Digit pixels={model.prior_mean} label={tr("Media para un z del prior")} />
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {"\n      "}{tr("Tres modelos distintos, entrenados desde cero sobre")}{" "}{data.train_count} {" "}{tr("dígitos 8×8 con la misma semilla durante")}{" "}{data.epochs} {" "}{tr("épocas. Las métricas usan")}{" "}{data.test_count} {" "}{tr("imágenes reservadas; la NLL usa")}{" "}{data.test_mc_samples} {" "}{tr("muestras de q por imagen e incluye la constante gaussiana. Para comparar las imágenes se usa el mismo ejemplo y el mismo z del prior; se muestra la media del decodificador, sin añadir ruido. Una ejecución corta no garantiza una tendencia monótona ni establece una comparación de calidad general.")}{"\n    "}</p>
  </Widget>;
}
