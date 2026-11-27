import { useState } from 'react';
import { Widget, Select, Slider, Readout, ScatterPlot, num } from '@/widgets/kit';
import data from './logistic-data.json';

type Item={pred:number[];rho:number};
const metrics=data.lds as Record<string,Item>;
/** LDS de 48 modelos de subconjuntos realmente ajustados en logística convexa. */
export default function LdsScatter(){
  const [method,setMethod]=useState<'influencia'|'tracin'|'trak'>('influencia'),[k,setK]=useState(4);
  const item=metrics[method==='trak'?`trak${k}`:method];
  const points=item.pred.map((x,i)=>({x,y:data.truth[i]}));
  return <Widget layout="bottom" hint="Cada punto es un subconjunto de tamaño fijo y un reentrenamiento real. La correlación compara el orden predicho con el logit observado."
    onReset={()=>{setMethod('influencia');setK(4)}}
    controls={<><Select label="Método" value={method} onChange={setMethod} options={[{value:'influencia',label:'Influencia'},{value:'tracin',label:'TracIn'},{value:'trak',label:'TRAK simplificado'}]}/>{method==='trak'&&<Slider label="Modelos de referencia" value={k} min={1} max={4} step={1} onChange={setK}/>}</>}
    readouts={<><Readout label="LDS (Spearman)" value={num(item.rho,3)}/><Readout label="Reentrenamientos de evaluación" value="48"/><Readout label="Modelos para atribución" value={String(method==='trak'?k:1)}/></>}>
    <ScatterPlot points={points} x={{label:'Predicción por atribuciones'}} y={{label:'Logit reentrenado'}} height={260}/>
  </Widget>;
}
