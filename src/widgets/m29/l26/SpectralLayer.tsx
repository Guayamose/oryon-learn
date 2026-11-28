import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './widget_data.json';

/** Contribución real de un canal de la primera capa FNO entrenada. */
export default function SpectralLayer({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [k,setK]=useState(3);
  const selected=data.spectral.outputs[k-1];
  const points=(a:number[])=>a.map((y,i)=>[i/16,y] as [number,number]);
  return <Widget locale={locale} layout="bottom" hint={t("Retén de uno a seis modos por lado en esta contribución del canal 0. La suma incluye también el término local y su sesgo.", "Retain one to six modes per side in this channel 0 contribution. The sum also includes the local term and its bias.")}
    onReset={()=>setK(3)} controls={<Slider label={t("Modos retenidos", "Retained modes")} value={k} min={1} max={6} step={1} onChange={setK} />}
    readouts={<Readout label={t("Modos por bloque", "Modes per block")} value={num(k,0)} />}>
    <LineChart series={[
      {name:t("Entrada latente", "Latent input"),color:'var(--viz-1)',points:points(data.spectral.input)},
      {name:t("Contribución espectral", "Spectral contribution"),color:'var(--viz-2)',points:points(selected.spectral)},
      {name:t("Espectral + local parcial", "Spectral + partial local"),color:'var(--viz-3)',points:points(selected.partial_sum)},
    ]} x={{label:t('x, con y = 0.5', 'x, with y = 0.5'),domain:[0,1]}} y={{label:t('Valor latente', 'Latent value')}} height={240} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Pesos aprendidos en la primera capa, entrada y salida latentes 0; se omiten los demás canales y la activación no lineal. Variar el truncamiento aquí es una intervención posterior al entrenamiento.", "Weights learned in the first layer, latent input and output 0; other channels and the nonlinear activation are omitted. Changing truncation here is a post-training intervention.")}</p>
  </Widget>;
}
