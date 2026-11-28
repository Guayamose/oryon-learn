import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, PointMark, Draggable, Select, Segmented, Readout, Legend, num, r2, type Vec2 } from '@/widgets/kit';
import data from './logistic-data.json';

type Variant={theta:number[];Hinv:number[][];grads:number[][];loo:number[][]};
const variants=data.variants as Record<string,Variant>;
const sigmoid=(x:number)=>1/(1+Math.exp(-x));
const dot=(a:number[],b:number[])=>a.reduce((s,x,i)=>s+x*b[i],0);
const loss=(t:number[],v:number[],y:number)=>{const z=dot(t,v);return Math.max(z,0)-y*z+Math.log1p(Math.exp(-Math.abs(z)))};
function ranks(a:number[]){const idx=a.map((_,i)=>i).sort((i,j)=>a[i]-a[j]),r=Array(a.length);for(let k=0;k<idx.length;){let e=k+1;while(e<idx.length&&a[idx[e]]===a[idx[k]])e++;for(let i=k;i<e;i++)r[idx[i]]=(k+e-1)/2;k=e}return r}
function rho(a:number[],b:number[]){const x=ranks(a),y=ranks(b),mx=(a.length-1)/2;let c=0,v=0,w=0;for(let i=0;i<a.length;i++){c+=(x[i]-mx)*(y[i]-mx);v+=(x[i]-mx)**2;w+=(y[i]-mx)**2}return v*w?c/Math.sqrt(v*w):NaN}
/** Compara la influencia con ochenta reentrenamientos LOO precalculados. */
export default function LooInfluence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [test,setTest]=useState<Vec2>([1.2,.4]),[reg,setReg]=useState('0.15'),[label,setLabel]=useState<'0'|'1'>('1'),[mode,setMode]=useState<'aprox'|'loo'>('aprox');
  const v=variants[reg],xt=[...test,1],target=Number(label),gt=xt.map(z=>z*(sigmoid(dot(v.theta,xt))-target));
  const inverse=v.Hinv.map(row=>dot(row,gt));
  const approx=v.grads.map(g=>dot(g.map((u,i)=>u+Number(reg)*v.theta[i]),inverse)/(data.X.length-1));
  const exact=v.loo.map(t=>loss(t,xt,target)-loss(v.theta,xt,target));
  const values=mode==='aprox'?approx:exact,scale=Math.max(1e-12,...values.map(Math.abs));
  const correlation=rho(approx,exact),error=Math.max(...approx.map((a,i)=>Math.abs(a-exact[i])));
  return <Widget locale={locale} layout="bottom" hint={en ? "Drag the test point and change its label or the regularization. LOO uses saved retrained models. Color and size show the loss change when each point is removed." : "Arrastra el punto de prueba y cambia la etiqueta o regularización. LOO usa modelos reentrenados guardados; el color y tamaño muestran el cambio de pérdida al eliminar cada punto."}
    onReset={()=>{setTest([1.2,.4]);setReg('0.15');setLabel('1');setMode('aprox')}}
    controls={<><Select label={en ? "Regularization" : "Regularización"} value={reg} onChange={setReg} options={[{value:'0.02',label:'0.02'},{value:'0.15',label:'0.15'},{value:'1.0',label:'1.0'}]}/><Segmented label={en ? "Test label" : "Etiqueta de prueba"} value={label} onChange={setLabel} options={[{value:'0',label:'0'},{value:'1',label:'1'}]}/><Segmented label={en ? "Calculation" : "Cálculo"} value={mode} onChange={setMode} options={[{value:'aprox',label:(en ? "Influence" : 'Influencia')},{value:'loo',label:(en ? "Actual LOO" : 'LOO real')}]}/></>}
    readouts={<><Readout label={en ? "Spearman correlation of approximation and LOO" : "Spearman aproximación y LOO"} value={Number.isFinite(correlation)?num(correlation,3):(en ? "Undefined" : 'No definida')}/><Readout label={en ? "Maximum absolute error" : "Error máximo absoluto"} value={num(error,4)}/></>}>
    <Legend items={[{label:(en ? "Removal increases loss" : 'Eliminación sube pérdida'),color:'var(--div-pos)',kind:'dot'},{label:(en ? "Removal reduces loss" : 'Eliminación baja pérdida'),color:'var(--div-neg)',kind:'dot'},{label:(en ? "Test point" : 'Prueba'),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-3,3]} y={[-3,3]} height={280} equal={false} xLabel="x1" yLabel="x2" ariaLabel={en ? "Influence of each training example" : "Influencia de cada dato de entrenamiento"}>
      {data.X.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} color={values[i]>=0?'var(--div-pos)':'var(--div-neg)'} r={r2(2+7*Math.abs(values[i])/scale)}/>)}
      <Draggable value={test} onChange={setTest} color="var(--viz-5)" name={en ? "test point" : "punto de prueba"}/>
    </Plot>
  </Widget>;
}
