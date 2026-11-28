import { useEffect, useState } from 'react';
import { LineChart, Readout, Select, Widget, pct, type Series } from '@/widgets/kit';
import experiment from './label_noise_lab.json';

type Point = {step:number; clean_accuracy:number|null; corrupt_observed_accuracy:number|null; corrupt_true_accuracy:number|null; validation_accuracy:number};
type Run = {fraction:number; history:Point[]; best_validation_step:number; best_validation_accuracy:number};
const runs=experiment.records as Run[];

/** Curvas reales del laboratorio load_digits, una ejecución por fracción. */
export default function LabelNoiseMemorization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fraction,setFraction]=useState('0.4');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const run=runs.find(r=>r.fraction===Number(fraction))!;
  const definitions: {key:keyof Point; label:string; color:string}[]=[
    {key:'clean_accuracy',label:en ? 'Clean train: original label' : 'Train limpio: etiqueta original',color:'var(--viz-1)'},
    {key:'corrupt_observed_accuracy',label:en ? 'Corrupted train: observed label' : 'Train corrupto: etiqueta observada',color:'var(--viz-2)'},
    {key:'corrupt_true_accuracy',label:en ? 'Corrupted train: original label' : 'Train corrupto: etiqueta original',color:'var(--viz-3)'},
    {key:'validation_accuracy',label:en ? 'Clean validation' : 'Validación limpia',color:'var(--viz-4)'},
  ];
  const active=definitions.filter(d=>run.history.some(row=>row[d.key]!==null));
  const series:Series[]=active.map(d=>({name:d.label,color:d.color,points:run.history.map(row=>[row.step,Number(row[d.key])])}));
  const last=run.history[run.history.length-1];
  return <Widget layout="bottom" hint={en ? 'Compare curves for each corruption fraction and locate the best validation point.' : 'Compara las curvas con cada fracción de corrupción y localiza el mejor punto de validación.'} onReset={()=>setFraction('0.4')}
    controls={<Select label={en ? 'Fraction of corrupted labels' : 'Fracción de etiquetas corruptas'} value={fraction} onChange={setFraction} options={[0,0.2,0.4,0.6].map(p=>({value:String(p),label:pct(p,0)}))} />}
    readouts={<><Readout label={en ? 'Best validation step' : 'Mejor paso de validación'} value={String(run.best_validation_step)} emphasis /><Readout label={en ? 'Best validation accuracy' : 'Mejor precisión de validación'} value={pct(run.best_validation_accuracy,1)} /><Readout label={en ? 'Final validation accuracy' : 'Precisión final de validación'} value={pct(last.validation_accuracy,1)} /><Readout label={en ? 'Final accuracy on observed corrupted labels' : 'Precisión final sobre etiquetas corruptas observadas'} value={last.corrupt_observed_accuracy===null?(en ? 'No corrupted examples' : 'Sin ejemplos corruptos'):pct(last.corrupt_observed_accuracy,1)} /></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'These curves come from real lab runs with load_digits. The vertical line marks the first step attaining the best validation accuracy among measured points.' : 'Estas curvas proceden de ejecuciones reales del laboratorio con load_digits. La línea vertical marca el primer paso que alcanza la mejor precisión de validación entre los puntos medidos.'}</p>
    {ready?<LineChart series={series} x={{label:en ? 'Updates' : 'Actualizaciones',domain:[0,600]}} y={{label:en ? 'Accuracy' : 'Precisión',domain:[0,1],format:v=>pct(v,0)}} marker={run.best_validation_step} endDots={false} height={280}/>:<div role="status" style={{height:280}}>{en ? 'Preparing chart…' : 'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'A 64→48→48→10 MLP, 240 training and 360 disjoint validation examples, 600 updates, and one initialization seed. Each selected label is replaced by another class; fractions share selection order, initialization, and batch sequence. Evaluation is every 25 steps. At 0% there is no corrupted subset and those curves are omitted.' : 'Un MLP 64→48→48→10, 240 ejemplos de entrenamiento y 360 de validación disjuntos, 600 actualizaciones y una semilla de inicialización. Cada etiqueta seleccionada se sustituye por otra clase; las fracciones usan el mismo orden de selección, inicialización y secuencia de lotes. Se evalúa cada 25 pasos. Con 0 % no existe subconjunto corrupto y esas curvas se omiten.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Original labels of the corrupted subset are retained for diagnosis. The best step is chosen retrospectively on validation; it is not an independent test result and does not guarantee every run follows this shape.' : 'Las etiquetas originales del subconjunto corrupto se conservan para el diagnóstico. El mejor paso se elige retrospectivamente sobre validación y no es un resultado de test independiente ni garantiza que todas las ejecuciones sigan esta forma.'}</p>
  </Widget>;
}
