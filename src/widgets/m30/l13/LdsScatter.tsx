import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Select, Slider, Readout, ScatterPlot, num } from '@/widgets/kit';
import data from './logistic-data.json';

type Item={pred:number[];rho:number};
const metrics=data.lds as Record<string,Item>;
/** LDS de 48 modelos de subconjuntos realmente ajustados en logística convexa. */
export default function LdsScatter({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [method,setMethod]=useState<'influencia'|'tracin'|'trak'>('influencia'),[k,setK]=useState(4);
  const item=metrics[method==='trak'?`trak${k}`:method];
  const points=item.pred.map((x,i)=>({x,y:data.truth[i]}));
  return <Widget locale={locale} layout="bottom" hint={en ? "Each point represents a fixed-size subset and a real retraining run. The correlation compares the predicted order with the observed logits." : "Cada punto es un subconjunto de tamaño fijo y un reentrenamiento real. La correlación compara el orden predicho con el logit observado."}
    onReset={()=>{setMethod('influencia');setK(4)}}
    controls={<><Select label={en ? "Method" : "Método"} value={method} onChange={setMethod} options={[{value:'influencia',label:(en ? "Influence" : 'Influencia')},{value:'tracin',label:'TracIn'},{value:'trak',label:(en ? "Simplified TRAK" : 'TRAK simplificado')}]}/>{method==='trak'&&<Slider label={en ? "Reference models" : "Modelos de referencia"} value={k} min={1} max={4} step={1} onChange={setK}/>}</>}
    readouts={<><Readout label="LDS (Spearman)" value={num(item.rho,3)}/><Readout label={en ? "Evaluation retraining runs" : "Reentrenamientos de evaluación"} value="48"/><Readout label={en ? "Attribution models" : "Modelos para atribución"} value={String(method==='trak'?k:1)}/></>}>
    <ScatterPlot points={points} x={{label:(en ? "Attribution prediction" : 'Predicción por atribuciones')}} y={{label:(en ? "Retrained logit" : 'Logit reentrenado')}} height={260}/>
  </Widget>;
}
