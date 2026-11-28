import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, num } from '@/widgets/kit';
import data from './sindy_data.json';

/** Coeficientes reales de STLSQ sobre la trayectoria Lorenz generada. */
export default function SindyPruning({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [noise,setNoise]=useState('0.01');
  const [threshold,setThreshold]=useState('0.5');
  const [iteration,setIteration]=useState(0);
  const run=data.experiments.find(r=>r.noise===Number(noise)&&r.threshold===Number(threshold))!;
  const coeff=run.history[Math.min(iteration,run.history.length-1)];
  const count=coeff.flat().filter(x=>x!==0).length;
  const format=(v:number)=>v===0?'0':Math.abs(v)<.005?v.toExponential(1).replace('-', '−'):num(v,2);
  return <Widget locale={locale} layout="bottom" hint={t("Cambia el ruido y el umbral, luego recorre las iteraciones guardadas. El umbral actúa sobre coeficientes en las unidades de esta biblioteca.", "Change noise and threshold, then browse saved iterations. The threshold applies to coefficients in this library’s units.")}
    onReset={()=>{setNoise('0.01');setThreshold('0.5');setIteration(0);}}
    controls={<><Segmented label={t("Ruido relativo a la desviación típica", "Noise relative to standard deviation")} value={noise} onChange={v=>{setNoise(v);setIteration(0);}} options={[{value:'0',label:'0 %'},{value:'0.01',label:'1 %'},{value:'0.03',label:'3 %'}]} />
      <Segmented label={t("Umbral", "Threshold")} value={threshold} onChange={v=>{setThreshold(v);setIteration(0);}} options={[{value:'0.05',label:'0.05'},{value:'0.2',label:'0.2'},{value:'0.5',label:'0.5'},{value:'1',label:'1'}]} />
      <Slider label={t("Iteración guardada", "Saved iteration")} value={iteration} min={0} max={run.history.length-1} step={1} onChange={setIteration} /></>}
    readouts={<><Readout label={t("Coeficientes no nulos", "Nonzero coefficients")} value={`${count}`} /><Readout label={t("Error del campo final, validación", "Final field error, validation")} value={num(run.validation_relative,4)} /></>}>
    <div role="table" aria-label={t("Coeficientes por término y ecuación", "Coefficients by term and equation")} style={{display:'grid',gridTemplateColumns:'1fr repeat(3,1fr)',gap:'0.2rem',fontSize:'0.85rem',fontVariantNumeric:'tabular-nums'}}>
      <strong>{t("Término", "Term")}</strong><strong>dx/dt</strong><strong>dy/dt</strong><strong>dz/dt</strong>
      {data.names.map((name,i)=><div role="row" key={name} style={{display:'contents'}}><strong role="rowheader">{name}</strong>
        {coeff[i].map((v,j)=><span role="cell" key={j} style={{color:v===0?'var(--ink-3)':v>0?'var(--viz-1)':'var(--viz-2)',padding:'0.14rem'}}>{format(v)}</span>)}</div>)}
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Lorenz sintético, semilla 27; ventana Savitzky-Golay de 11 puntos y entrenamiento hasta t = 20. El error mostrado corresponde al modelo final en tiempos posteriores; no valida automáticamente trayectorias caóticas largas.", "Synthetic Lorenz, seed 27; 11-point Savitzky–Golay window and training through t = 20. Displayed error is for the final model at later times; it does not automatically validate long chaotic trajectories.")}</p>
  </Widget>;
}
