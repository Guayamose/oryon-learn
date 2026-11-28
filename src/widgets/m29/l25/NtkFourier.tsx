import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './ntk_training.json';

/** NTK empírica inicial y entrenamiento de regresión con Fourier fijo, medidos en PyTorch. */
export default function NtkFourier({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [sigma, setSigma] = useState('0');
  const [view, setView] = useState<'spectrum'|'vector'|'fit'>('spectrum');
  const [step, setStep] = useState(1);
  const [vector, setVector] = useState(0);
  const selected = data.runs.find(r => r.sigma === Number(sigma))!;
  const raw = data.runs[0];
  const snap = selected.snapshots[step];
  const spectrum = (run: typeof selected, name: string, color: string) => ({
    name, color, points: run.eigenvalues.map((y,i) => [i+1,Math.max(1e-12,y)] as [number,number]),
  });
  const series = view === 'spectrum'
    ? [spectrum(raw, t("Sin Fourier", "No Fourier"), 'var(--ink-2)'), ...(sigma === '0' ? [] : [spectrum(selected, 'Fourier', 'var(--viz-1)')])]
    : view === 'vector'
      ? [{name:t("Autovector", "Eigenvector"),color:'var(--viz-1)',points:data.x_train.map((x,i) => [x,selected.eigenvectors[vector][i]] as [number,number])}]
      : [{name:t("Referencia", "Reference"),color:'var(--ink-2)',dashed:true,points:data.x_test.map((x,i) => [x,data.truth[i]] as [number,number])},
         {name:t("Red", "Network"),color:'var(--viz-1)',points:data.x_test.map((x,i) => [x,snap.prediction[i]] as [number,number])}];
  return <Widget locale={locale} layout="bottom" hint={t("Compara la NTK inicial, sus autovectores y el ajuste guardado. La frecuencia de la característica es fija en cada ejecución.", "Compare the initial NTK, its eigenvectors and saved fit. Feature frequency is fixed in each run.")}
    onReset={() => { setSigma('0'); setView('spectrum'); setStep(1); setVector(0); }}
    controls={<><Segmented label={t("Escala Fourier σ", "Fourier scale σ")} value={sigma} onChange={setSigma} options={[{value:'0',label:t("Sin Fourier", "No Fourier")},{value:'1',label:'1'},{value:'2',label:'2'},{value:'4',label:'4'}]} />
      <Segmented label={t("Vista", "View")} value={view} onChange={setView} options={[{value:'spectrum',label:t("Espectro", "Spectrum")},{value:'vector',label:t("Autovector", "Eigenvector")},{value:'fit',label:t("Ajuste", "Fit")}]} />
      {view === 'vector' && <Slider label={t("Autovector ordenado", "Ordered eigenvector")} value={vector} min={0} max={2} step={1} onChange={setVector} format={v => `${v+1}`} />}
      {view === 'fit' && <Slider label={t("Estado guardado", "Saved state")} value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${selected.snapshots[v].step} ${t('pasos', 'steps')}`} />}</>}
    readouts={<><Readout label={t("Paso del ajuste", "Fit step")} value={`${snap.step}`} /><Readout label={t("Error relativo de la red", "Network relative error")} value={num(snap.relative_l2,4)} />
      <Readout label={t("Autovalor mayor inicial", "Initial largest eigenvalue")} value={num(selected.eigenvalues[0],4)} /></>}>
    <LineChart series={series} x={{label:view === 'spectrum' ? t("Índice ordenado", "Sorted index") : 'x'}}
      y={view === 'spectrum' ? {label:t('Autovalor', 'Eigenvalue'),log:true} : {label:view === 'vector' ? t('Componente', 'Component') : t('Valor', 'Value')}} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Modelo medido: regresión de sin(8πx), no una PINN; 32 puntos, red tanh de 64 unidades, Adam y semilla 25. NTK inicial JJᵀ/32; autovalores menores de 10⁻¹² se representan en ese suelo. Los autovectores tienen signo arbitrario.", "Measured model: regression of sin(8πx), not a PINN; 32 points, a 64-unit tanh network, Adam and seed 25. Initial NTK JJᵀ/32; eigenvalues below 10⁻¹² are plotted at that floor. Eigenvector signs are arbitrary.")}</p>
  </Widget>;
}
