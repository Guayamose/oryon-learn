import { useMemo,useState } from 'react';
import { Widget,Plot,Curve,PointMark,Slider,Segmented,Button,Legend,Readout,num,type Vec2 } from '@/widgets/kit';
import { grid } from '../l16/lib';
import { fitClass,predictClass } from './lib';

const initial:Vec2[]=[[-2.8,0],[-1.6,0],[-.8,1],[.4,0],[1.2,1],[2.5,1]], test=grid(-4,4,101);
/** Clasificación logística con aproximaciones gaussianas Laplace y EP. */
export default function GPClassification(){
 const [data,setData]=useState<Vec2[]>(initial),[method,setMethod]=useState<'laplace'|'ep'>('laplace'),[x,setX]=useState(0),[label,setLabel]=useState<'0'|'1'>('1');
 const result=useMemo(()=>{const xs=data.map(p=>p[0]),fit=fitClass(xs,data.map(p=>p[1]),method);return predictClass(xs,test,fit);},[data,method]);
 const add=(p:number)=>setData(prev=>prev.length<12?[...prev,[p,Number(label)]]:prev);
 return <Widget layout="bottom" hint="Pulsa el plano o usa el deslizador y Añadir. La curva integra la sigmoide sobre la posterior latente aproximada." onReset={()=>{setData(initial);setMethod('laplace');setX(0);setLabel('1');}}
 controls={<><Segmented label="Inferencia" value={method} onChange={setMethod} options={[{value:'laplace',label:'Laplace'},{value:'ep',label:'EP'}]} /><Segmented label="Etiqueta nueva" value={label} onChange={setLabel} options={[{value:'0',label:'0'},{value:'1',label:'1'}]} /><Slider label="Posición x" min={-4} max={4} step={.1} value={x} onChange={setX} /><Button onClick={()=>add(x)}>Añadir etiqueta</Button><Button onClick={()=>setData(initial)}>Restaurar datos</Button></>}
 readouts={<><Readout label="Datos" value={String(data.length)} /><Readout label="Probabilidad en x = 0" value={num(result[50].prob,3)} /></>}>
 <Legend items={[{label:'Probabilidad predictiva',color:'var(--viz-1)',kind:'line'},{label:'Etiquetas',color:'var(--viz-5)',kind:'dot'}]} />
 <Plot x={[-4.1,4.1]} y={[-.1,1.1]} equal={false} height={260} xLabel="x" yLabel="P(y = 1 | x)" onClick={p=>add(Math.max(-4,Math.min(4,p[0])))} ariaLabel="Clasificación GP, pulsa para añadir una etiqueta"><g style={{pointerEvents:'none'}}><Curve points={test.map((x,i)=>[x,result[i].prob])} color="var(--viz-1)" width={2.5}/>{data.map((p,i)=><PointMark key={i} at={p} color="var(--viz-5)" r={4}/>)}</g></Plot>
 <div style={{padding:'1.4rem .6rem .5rem',color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>La media latente cambia de escala: no es una probabilidad.</div>
 <Plot x={[-4,4]} y={[-3,3]} equal={false} height={180} xLabel="x" yLabel="Media latente" ariaLabel="Media latente aproximada"><Curve points={test.map((x,i)=>[x,result[i].m])} color="var(--viz-2)" width={2}/></Plot>
 </Widget>;
}
