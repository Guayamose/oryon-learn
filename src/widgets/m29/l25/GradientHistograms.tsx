import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './gradient_training.json';

/** Histogramas de gradientes guardados de dos entrenamientos reales en Poisson 1D. */
export default function GradientHistograms({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [mode, setMode] = useState<'fixed'|'adaptive'>('fixed');
  const [step, setStep] = useState(1);
  const [layer, setLayer] = useState('0');
  const run = data.runs[mode === 'fixed' ? 0 : 1];
  const snap = run.snapshots[step];
  const hist = snap.layers[Number(layer)];
  const centers = data.bins.slice(0,-1).map((x,i) => (x+data.bins[i+1])/2);
  const total = hist.residual.reduce((a,b)=>a+b,0);
  const series = [
    { name: t("Residuo", "Residual"), color: 'var(--viz-1)', points: centers.map((x,i) => [x,hist.residual[i]/total] as [number,number]) },
    { name: t("Contorno ponderado", "Weighted boundary"), color: 'var(--viz-2)', points: centers.map((x,i) => [x,hist.boundary[i]/total] as [number,number]) },
  ];
  return <Widget locale={locale} layout="bottom" hint={t("Compara capas y momentos. Las curvas agrupan magnitudes de gradiente; el peso adaptativo se limita a 1000.", "Compare layers and snapshots. Curves group gradient magnitudes; the adaptive weight is capped at 1000.")}
    onReset={() => { setMode('fixed'); setStep(1); setLayer('0'); }}
    controls={<><Segmented label={t("Ponderación", "Weighting")} value={mode} onChange={setMode} options={[{value:'fixed',label:t("Fija", "Fixed")},{value:'adaptive',label:t("Adaptativa", "Adaptive")}]} />
      <Slider label={t("Estado guardado", "Saved state")} value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${run.snapshots[v].step} ${t('pasos', 'steps')}`} />
      <Segmented label={t("Matriz de pesos", "Weight matrix")} value={layer} onChange={setLayer} options={[{value:'0',label:t("Capa 1", "Layer 1")},{value:'1',label:t("Capa 2", "Layer 2")},{value:'2',label:t("Salida", "Output")}]} /></>}
    readouts={<><Readout label={t("Peso del contorno", "Boundary weight")} value={num(snap.weight,2)} /><Readout label={t("Norma gradiente residuo", "Residual gradient norm")} value={num(snap.gradient_residual_norm,2)} />
      <Readout label={t("Norma gradiente contorno ponderado", "Weighted boundary gradient norm")} value={num(snap.gradient_boundary_norm*snap.weight,2)} />
      <Readout label={t("Pérdida de contorno", "Boundary loss")} value={num(snap.boundary_loss,6)} /><Readout label={t("Error relativo en malla", "Relative grid error")} value={num(snap.relative_l2,4)} /></>}>
    <LineChart series={series} x={{label:t("log10 de la magnitud del gradiente", "log10 gradient magnitude"),domain:[-12,8]}} y={{label:t("Fracción", "Fraction"),domain:[0,1]}} height={240} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Ejecución documentada: Poisson con solución sin(4πx), 32 puntos interiores, red tanh 32-32, Adam y semilla 25. Los ceros se muestran en 10⁻¹². La norma de lectura incluye todos los parámetros; el histograma muestra solo la matriz de la capa elegida.", "Documented run: Poisson with solution sin(4πx), 32 interior points, 32-32 tanh network, Adam and seed 25. Zeros are shown at 10⁻¹². The displayed norm includes all parameters; the histogram shows only the selected layer matrix.")}</p>
  </Widget>;
}
