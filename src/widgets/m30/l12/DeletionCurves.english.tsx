import { useState } from 'react';
import { Widget, Segmented, Select, Readout, LineChart, num } from '@/widgets/kit';

type Base='cero'|'media'|'difuminada';
const x=[.4,1.2], baseline:Record<Base,number[]>={cero:[0,0],media:[0,1.2],difuminada:[.8,.8]};
const f=(z:number[])=>2*z[0]+z[1];
function curve(b:number[],order:number[],insert:boolean):[number,number][] {
  const state=(insert?b:x).slice(), destination=insert?x:b;
  const out:[number,number][]=[[0,f(state)]];
  order.forEach((j,i)=>{state[j]=destination[j];out.push([(i+1)/2,f(state)])});return out;
}
const area=(v:[number,number][])=>.25*(v[0][1]+2*v[1][1]+v[2][1]);
/** Curvas exactas para dos píxeles y una función explícita: el reemplazo altera la comparación. */
export default function DeletionCurves(){
  const [base,setBase]=useState<Base>('cero'),[mode,setMode]=useState<'borrar'|'insertar'>('borrar');
  const a=curve(baseline[base],[0,1],mode==='insertar'),b=curve(baseline[base],[1,0],mode==='insertar');
  return <Widget locale="en" layout="bottom" hint="Compare gradient and gradient-times-input rankings. Changing the baseline can reverse their AUC ranking for the same function and image."
    onReset={()=>{setBase('cero');setMode('borrar')}} controls={<><Select label="Replacement" value={base} onChange={setBase} options={[{value:'cero',label:"Zero"},{value:'media',label:"Mean baseline"},{value:'difuminada',label:"Blurred"}]}/><Segmented label="Operation" value={mode} onChange={setMode} options={[{value:'borrar',label:"Deletion"},{value:'insertar',label:"Insertion"}]}/></>}
    readouts={<><Readout label="Gradient AUC" value={num(area(a),3)}/><Readout label="Gradient × input AUC" value={num(area(b),3)}/></>}>
    <LineChart series={[{name:"Gradient",points:a,color:'var(--viz-1)'},{name:"Gradient × input",points:b,color:'var(--viz-2)'}]} x={{label:"Replaced fraction",domain:[0,1]}} y={{label:"Score",domain:[0,3]}} height={270}/>
  </Widget>;
}
