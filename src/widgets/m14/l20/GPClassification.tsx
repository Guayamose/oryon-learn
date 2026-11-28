import type { Locale } from '@/lib/i18n';
import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Slider,Segmented,Button,Legend,Readout,num,type Vec2 } from '@/widgets/kit';
import { grid } from '../l16/lib';
import { fitClass,predictClass } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

const initial:Vec2[]=[[-2.8,0],[-1.6,0],[-.8,1],[.4,0],[1.2,1],[2.5,1]], test=grid(-4,4,101);
/** Clasificación logística con aproximaciones gaussianas Laplace y EP. */
export default function GPClassification({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [data,setData]=useState<Vec2[]>(initial),[method,setMethod]=useState<'laplace'|'ep'>('laplace'),[x,setX]=useState(0),[label,setLabel]=useState<'0'|'1'>('1');
 const result=useMemo(()=>{const xs=data.map(p=>p[0]),fit=fitClass(xs,data.map(p=>p[1]),method);return predictClass(xs,test,fit);},[data,method]);
 const add=(p:number)=>setData(prev=>prev.length<12?[...prev,[p,Number(label)]]:prev);
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Click the plane or use the slider and Add. The curve integrates the sigmoid over the approximate latent posterior.':'Pulsa el plano o usa el deslizador y Añadir. La curva integra la sigmoide sobre la posterior latente aproximada.'} onReset={()=>{setData(initial);setMethod('laplace');setX(0);setLabel('1');}}
 controls={<><Segmented label={en?'Inference':'Inferencia'} value={method} onChange={setMethod} options={[{value:'laplace',label:'Laplace'},{value:'ep',label:'EP'}]} /><Segmented label={en?'New label':'Etiqueta nueva'} value={label} onChange={setLabel} options={[{value:'0',label:'0'},{value:'1',label:'1'}]} /><Slider label={en?'Position x':'Posición x'} min={-4} max={4} step={.1} value={x} onChange={setX} /><Button onClick={()=>add(x)}>{en?'Add label':'Añadir etiqueta'}</Button><Button onClick={()=>setData(initial)}>{en?'Restore data':'Restaurar datos'}</Button></>}
 readouts={<><Readout label={en?'Data':'Datos'} value={String(data.length)} /><Readout label={en?'Probability at x = 0':'Probabilidad en x = 0'} value={num(result[50].prob,3)} /></>}>
 <Legend items={[{label:en?'Predictive probability':'Probabilidad predictiva',color:'var(--viz-1)',kind:'line'},{label:en?'Labels':'Etiquetas',color:'var(--viz-5)',kind:'dot'}]} />
 <Plot x={[-4.1,4.1]} y={[-.1,1.1]} equal={false} height={260} xLabel="x" yLabel="P(y = 1 | x)" onClick={p=>add(Math.max(-4,Math.min(4,p[0])))} ariaLabel={en?'GP classification, click to add a label':'Clasificación GP, pulsa para añadir una etiqueta'}><g style={{pointerEvents:'none'}}><Curve points={test.map((x,i)=>[x,result[i].prob])} color="var(--viz-1)" width={2.5}/>{data.map((p,i)=><PointMark key={i} at={p} color="var(--viz-5)" r={4}/>)}</g></Plot>
 <div style={{padding:'1.4rem .6rem .5rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'The latent mean uses a different scale: it is not a probability.':'La media latente cambia de escala: no es una probabilidad.'}</div>
 <Plot x={[-4,4]} y={[-3,3]} equal={false} height={180} xLabel="x" yLabel={en?'Latent mean':'Media latente'} ariaLabel={en?'Approximate latent mean':'Media latente aproximada'}><Curve points={test.map((x,i)=>[x,result[i].m])} color="var(--viz-2)" width={2}/></Plot>
 </Widget>;
}
