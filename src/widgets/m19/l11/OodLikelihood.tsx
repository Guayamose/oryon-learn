import type { Locale } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { Legend, Segmented, Slider, Widget, num, pct, r2, useNarrow } from '@/widgets/kit';
import data from './ood-data.json';

type Direction = 'alta' | 'baja';
const BINS = 32;
const all = [...data.fashion, ...data.mnist];
const min = Math.floor(Math.min(...all) * 10) / 10;
const max = Math.ceil(Math.max(...all) * 10) / 10;
const histogram = (values: number[]) => {
  const bins = Array<number>(BINS).fill(0);
  values.forEach(value => { bins[Math.min(BINS - 1, Math.floor((value - min) / (max - min) * BINS))]++; });
  return bins;
};
const fashionBins = histogram(data.fashion);
const mnistBins = histogram(data.mnist);
const maxCount = Math.max(...fashionBins, ...mnistBins);
const X0 = 46, X1 = 475, Y0 = 16, Y1 = 200;
const xCoord = (value: number) => X0 + (value - min) / (max - min) * (X1 - X0);

/** Compara bpd medidos en Fashion-MNIST y MNIST con un detector por umbral. */
export default function OodLikelihood({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [threshold, setThreshold] = useState(2.7);
  const [direction, setDirection] = useState<Direction>('alta');
  const [mounted, setMounted] = useState(false);
  const narrow = useNarrow();
  const tickSize = narrow ? 16 : 11;
  useEffect(() => setMounted(true), []);
  const flagged = (v: number) => direction === 'alta' ? v > threshold : v <= threshold;
  const tpr = data.mnist.filter(flagged).length / data.mnist.length;
  const fpr = data.fashion.filter(flagged).length / data.fashion.length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Move the threshold to compare detected MNIST images with false alarms on Fashion-MNIST. Then reverse the rule." : "Mueve el umbral y compara los aciertos en MNIST con las falsas alarmas en Fashion. Invierte después la regla."} onReset={() => { setThreshold(2.7); setDirection('alta'); }}
    controls={<>
      <Slider label={en ? "Threshold in bits per dimension" : "Umbral en bits por dimensión"} value={threshold} min={min} max={max} step={0.05} onChange={setThreshold} />
      <Segmented label={en ? "Flag as out of distribution" : "Marcar como OOD"} value={direction} onChange={setDirection} options={[{ value: 'alta', label: (en ? "Higher bpd" : 'bpd mayor') }, { value: 'baja', label: (en ? "Lower or equal bpd" : 'bpd menor o igual') }]} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "MNIST flagged as out of distribution" : "MNIST detectadas como OOD"}</span><br /><strong>{pct(tpr, 1)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Fashion-MNIST false alarms" : "Fashion marcadas por error"}</span><br /><strong>{pct(fpr, 1)}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Fashion-MNIST mean" : "Media Fashion"}</span><br /><strong>{num(data.fashion.reduce((a, b) => a + b, 0) / data.fashion.length, 3)} bpd</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "MNIST mean" : "Media MNIST"}</span><br /><strong>{num(data.mnist.reduce((a, b) => a + b, 0) / data.mnist.length, 3)} bpd</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ margin: '0 0 0.5rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "The bars count test images. Fewer bits per dimension means the model assigns higher per-pixel probability." : "Las barras cuentan imágenes de test. Una bpd menor significa mayor probabilidad asignada por píxel."}</p>
      <Legend items={[{ label: (en ? "Fashion-MNIST, in distribution" : 'Fashion-MNIST, conocida'), color: 'var(--viz-1)', kind: 'area' }, { label: (en ? "MNIST, out of distribution" : 'MNIST, fuera de distribución'), color: 'var(--viz-2)', kind: 'area' }, { label: (en ? "Threshold" : 'Umbral'), color: 'var(--ink-2)', kind: 'line' }]} />
      {mounted ? <svg viewBox="0 0 500 245" role="img" aria-label={en ? "Bits-per-dimension histograms for Fashion-MNIST and MNIST with a threshold" : "Histogramas de bits por dimensión de Fashion-MNIST y MNIST con umbral"} style={{ width: '100%', display: 'block', maxHeight: 310 }}>
        <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke="var(--viz-axis)" />
        <line x1={X0} x2={X0} y1={Y0} y2={Y1} stroke="var(--viz-axis)" />
        <text x={X0 - 5} y={Y0 + 4} textAnchor="end" fill="var(--ink-2)" fontSize={tickSize}>{maxCount}</text>
        <text x={X0 - 5} y={Y1 + 3} textAnchor="end" fill="var(--ink-2)" fontSize={tickSize}>0</text>
        {fashionBins.map((n, i) => {
          const w = (X1 - X0) / BINS;
          const h = n / maxCount * (Y1 - Y0);
          return <rect key={`f${i}`} x={r2(X0 + i * w)} y={r2(Y1 - h)} width={r2(w * 0.48)} height={r2(h)} fill="var(--viz-1)" fillOpacity="0.8" />;
        })}
        {mnistBins.map((n, i) => {
          const w = (X1 - X0) / BINS;
          const h = n / maxCount * (Y1 - Y0);
          return <rect key={`m${i}`} x={r2(X0 + (i + 0.5) * w)} y={r2(Y1 - h)} width={r2(w * 0.48)} height={r2(h)} fill="var(--viz-2)" fillOpacity="0.85" />;
        })}
        <line x1={r2(xCoord(threshold))} x2={r2(xCoord(threshold))} y1={Y0} y2={Y1} stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="4 3" />
        {[min, 2, 4, 6, max].filter((v, i, a) => v >= min && v <= max && a.indexOf(v) === i).map(v => <text key={v} x={r2(xCoord(v))} y="217" textAnchor="middle" fill="var(--ink-2)" fontSize={tickSize}>{num(v, 1)}</text>)}
        <text x={(X0 + X1) / 2} y="238" textAnchor="middle" fill="var(--ink-2)" fontSize={narrow ? 16 : 12}>{en ? "Bits per dimension" : "Bits por dimensión"}</text>
        <text x="12" y="110" textAnchor="middle" fill="var(--ink-2)" fontSize={tickSize} transform="rotate(-90 12 110)">{en ? "Images" : "Imágenes"}</text>
      </svg> : <div style={{ height: 245 }} />}
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {en ? "Short run: the logistic-mixture PixelCNN from lesson 3, with width 16, three blocks, five mixture components, and three epochs on 4,096 Fashion-MNIST training images. Each histogram uses the first 1,024 images in its official test split, at 28 × 28 pixels and with a fixed conditioning label of 0, ignoring clothing and digit classes. Means and rates use individual measurements from this run. The standard rule flags high bpd as out of distribution. Reversing the rule illustrates this particular result. The histograms alone cannot establish that typicality explains the reversal." : "Ejecución corta: PixelCNN de la lección 3 con mezcla logística, ancho 16, tres bloques y cinco componentes; tres épocas sobre 4096 imágenes de entrenamiento Fashion-MNIST. Cada histograma usa las primeras 1024 imágenes de la partición oficial de test respectiva, 28×28 píxeles y la misma etiqueta condicional fija 0: no se utilizan las clases de ropa ni de dígitos. Las medias y las tasas se calculan a partir de los valores individuales de esta ejecución. La regla habitual señala bpd alta como OOD; invertirla sirve para explorar este resultado, no constituye un detector universal. Estos histogramas no demuestran que la tipicidad explique por sí sola la inversión."}
      </p>
    </div>
  </Widget>;
}
