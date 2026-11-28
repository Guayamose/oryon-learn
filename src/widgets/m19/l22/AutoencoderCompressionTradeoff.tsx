import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Segmented, Widget, num, fmtBytes } from '@/widgets/kit';
import data from './compression-data.json';
import sdvae from './sdvae-compression.json';

type Size = '4' | '8' | '16';
type Sample = '0' | '1' | '2';
const assets = import.meta.glob(['./compression-images/*.png', '!./compression-images/*-z*.png'], { eager: true, query: '?url', import: 'default' });
function url(name: string) {
  const value = assets[`./compression-images/${name}`];
  if (typeof value === 'string') return value;
  return '';
}
const choices = (values: Size[]) => values.map(value => ({ value, label: value }));
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export default function AutoencoderCompressionTradeoff({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [f, setF] = useState<Size>('8');
  const [channels, setChannels] = useState<Size>('4');
  const [sample, setSample] = useState<Sample>('0');
  const [model, setModel] = useState<'cnn' | 'sd'>('cnn');
  const factor = model === 'sd' ? 8 : Number(f), c = model === 'sd' ? 4 : Number(channels), i = Number(sample), side = 32 / factor;
  const result = data.results.find(item => item.f === factor && item.channels === c)!;
  const prefix = model === 'sd' ? `sdvae-s${sample}` : `f${f}-c${channels}-s${sample}`;
  const psnr = model === 'sd' ? sdvae.psnr : result.psnr;
  const lpips = model === 'sd' ? sdvae.lpips : result.lpips;
  const tokens = side * side;
  const panels = [
    { title: 'Original', file: `original-s${sample}.png`, alt: (en ? "Original CIFAR-10 test image" : 'Imagen de test original de CIFAR-10') },
    { title: (en ? "Reconstruction" : 'Reconstrucción'), file: `${prefix}.png`, alt: (en ? `Reconstruction with factor ${factor} and ${c} channels` : `Reconstrucción para factor ${factor} y ${c} canales`) },
    { title: (en ? `Latent: ${c} channels` : `Latente: ${c} canales`), file: `${prefix}-atlas.png`, alt: (en ? `Maps of ${c} latent channels in row order` : `Mapas de los ${c} canales latentes, en orden por filas`) },
  ];
  return <Widget locale={locale} layout="bottom" hint={en ? "Change spatial reduction and channel count to compare reconstructions and latent size." : "Cambia la reducción espacial y los canales; examina las reconstrucciones y el coste espacial."} onReset={() => { setF('8'); setChannels('4'); setSample('0'); setModel('cnn'); }} controls={<>
    <Segmented label={en ? "Model" : "Modelo"} value={model} onChange={setModel} options={[{ value: 'cnn', label: (en ? "Short-run CNN" : 'CNN breve') }, { value: 'sd', label: 'SD-VAE' }]} />
    {model === 'cnn' && <>
    <Segmented label={en ? "Spatial factor f" : "Factor espacial f"} value={f} onChange={setF} options={choices(['4', '8', '16'])} />
    <Segmented label={en ? "Latent channels" : "Canales latentes"} value={channels} onChange={setChannels} options={choices(['4', '8', '16'])} />
    </>}
    <Segmented label={en ? "Test image" : "Imagen de test"} value={sample} onChange={setSample} options={[{ value: '0', label: '1' }, { value: '1', label: '2' }, { value: '2', label: '3' }]} />
  </>} readouts={<>
    <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Latent" : "Latente"}</span><br /><strong>{side} × {side} × {c}</strong></div>
    <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Image PSNR" : "PSNR, imagen"}</span><br /><strong>{num(psnr[i], 2)} dB</strong></div>
    <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Image LPIPS" : "LPIPS, imagen"}</span><br /><strong>{num(lpips[i], 3)}</strong></div>
    <div><span style={{ color: 'var(--ink-2)' }}>{model === 'sd' ? (en ? "Architecture" : 'Arquitectura') : (en ? "CNN parameters" : 'Parámetros CNN')}</span><br /><strong>{model === 'sd' ? 'SD-VAE' : result.parameters.toLocaleString(en ? 'en-US' : 'es-ES')}</strong></div>
  </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: '.75rem', alignItems: 'start' }}>
      {panels.map(panel => <div key={panel.title} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '.5rem', padding: '.6rem' }}>
        <strong style={{ display: 'block', marginBottom: '.5rem' }}>{panel.title}</strong>
        <img src={url(panel.file)} alt={panel.alt} style={{ display: 'block', width: '100%', maxWidth: 192, height: 'auto', imageRendering: 'pixelated', border: '1px solid var(--line)' }} />
      </div>)}
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.8rem 0 0' }}>{en ? <>Mean over eight test images: PSNR {num(average(psnr), 2)} dB and LPIPS {num(average(lpips), 3)}. PSNR uses 10 log₁₀(4/MSE) for values in [−1, 1]. LPIPS uses AlexNet and v0.1 calibration. Higher PSNR and lower LPIPS favor different properties of image quality.</> : <>Promedio en ocho imágenes de test: PSNR {num(average(psnr), 2)} dB y LPIPS {num(average(lpips), 3)}. PSNR usa 10 log₁₀(4/MSE) para valores en [−1, 1]; LPIPS usa AlexNet y calibración v0.1. Más PSNR o menos LPIPS son mejores según cada métrica, pero no equivalen a una medida completa de calidad.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '.6rem 0 0' }}>{en ? <>The latent has {tokens * c} values ({fmtBytes(tokens * c * 2)} in float16). Treating each spatial position as a token gives {tokens} tokens and {tokens * tokens} attention pairs per head. This is a theoretical count. Each channel map is rescaled separately for display, so intensities cannot be compared across channels.</> : <>El latente contiene {tokens * c} valores ({fmtBytes(tokens * c * 2)} en float16). Si cada posición espacial fuera un token, habría {tokens} tokens y {tokens * tokens} pares de atención por cabeza: es un recuento teórico, no un coste medido de un denoiser. Cada mapa se reescala por separado para verlo; sus intensidades no comparan magnitudes entre canales.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.6rem 0 0' }}>{en ? <>Nine CNNs were trained from scratch on the first 512 CIFAR-10 training images at 32 × 32, with 180 updates, batch size 32 and Adam at learning rate 0.001. The first eight independent test images were scored, and three are shown. These small models have not converged. The budget and seeds do not support a general ranking of fully trained models. Scores use the unquantized tensors. The PNGs are visual representations. See <code>measure_autoencoders.py</code> and <code>compression-data.json</code>.</> : <>Nueve CNN entrenadas desde cero en las primeras 512 imágenes de train de CIFAR-10 a 32 × 32, 180 actualizaciones, lote 32 y Adam con tasa 0,001. Las ocho primeras imágenes de test son independientes; aquí se muestran tres. Los modelos son pequeños y no han convergido: este presupuesto y estas semillas no aíslan la capacidad de modelos plenamente entrenados ni permiten inferir una clasificación general. Las métricas proceden de los tensores sin cuantizar; los PNG son su representación visual. Código y procedencia: <code>measure_autoencoders.py</code> y <code>compression-data.json</code>.</>}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '.6rem 0 0' }}>{en ? <>The <a href={sdvae.source}>pretrained SD-VAE</a> reference uses f = 8 and four channels, taking the posterior mean and decoding directly. Outputs are clipped to [−1, 1] before measurement. Its architecture, training and data differ from the short-run CNNs. See <code>sdvae-compression.json</code> and <code>measure_sdvae.py</code> for its eight results, weights and protocol.</> : <>La referencia <a href={sdvae.source}>SD-VAE preentrenada</a> usa f = 8 y cuatro canales, con la media posterior y decodificación directa; se recorta la salida a [−1, 1] antes de medir. Su arquitectura, entrenamiento y datos son distintos de los de las CNN breves. Sus ocho resultados, pesos y protocolo están en <code>sdvae-compression.json</code> y <code>measure_sdvae.py</code>.</>}</p>
  </Widget>;
}
