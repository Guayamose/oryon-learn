import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Segmented, Select, Widget, num, type Series } from '@/widgets/kit';

type Bias='on'|'off';
type View='restart'|'all';
type Point={step:number;loss:number;v:number;update:number;gradient:number;preLoss:number};
const count=1024, active=30, pause=600, resumed=40, restart=active+pause;

/** Adam ejecutado sobre una pérdida cuadrática con pausa artificial de gradiente. */
function simulate(beta1:number,beta2:number,epsilon:number,correct:boolean) {
  const target=Array.from({length:count},(_,i)=>0.5+i/(count-1));
  const theta=target.map(()=>0), m=target.map(()=>0), v=target.map(()=>0);
  const history:Point[]=[];
  const sample=Math.floor(count/2), eta=.05;
  for(let step=0;step<active+pause+resumed;step++){
    const preLoss=theta.reduce((s,x,i)=>s+.5*(x-target[i])**2,0);
    const gated=step>=active&&step<restart;
    let sampleG=0,sampleUpdate=0;
    for(let i=0;i<count;i++){
      const g=gated?0:theta[i]-target[i];
      m[i]=beta1*m[i]+(1-beta1)*g;
      v[i]=beta2*v[i]+(1-beta2)*g*g;
      const t=step+1, mh=correct?m[i]/(1-beta1**t):m[i], vh=correct?v[i]/(1-beta2**t):v[i];
      const update=-eta*mh/(Math.sqrt(vh)+epsilon);
      theta[i]+=update;
      if(i===sample){sampleG=g;sampleUpdate=update;}
    }
    const loss=theta.reduce((s,x,i)=>s+.5*(x-target[i])**2,0);
    history.push({step,loss,preLoss,v:v[sample],gradient:sampleG,update:sampleUpdate});
  }
  return history;
}
function readable(v:number){return v!==0&&Math.abs(v)<1e-4?v.toExponential(2):num(v,5);}

/** La pérdida es real para el sistema explícito y no un pico escogido. */
export default function AdamEpsilonInstability(){
  const [beta1,setBeta1]=useState('0');
  const [beta2,setBeta2]=useState('0.95');
  const [epsilon,setEpsilon]=useState('1e-8');
  const [bias,setBias]=useState<Bias>('off');
  const [view,setView]=useState<View>('restart');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const history=useMemo(()=>simulate(Number(beta1),Number(beta2),Number(epsilon),bias==='on'),[beta1,beta2,epsilon,bias]);
  const first=history[restart], prior=history[restart-1];
  const start=view==='restart'?restart-10:0;
  const visible=history.filter(row=>row.step>=start);
  const loss:Series[]=[{name:'Pérdida cuadrática',color:'var(--viz-1)',points:visible.map(r=>[r.step,r.loss])}];
  const moment:Series[]=[{name:'v de una coordenada',color:'var(--viz-2)',points:visible.map(r=>[r.step,r.v])}];
  return <Widget layout="bottom" hint="Cambia β₁, β₂, ε y la corrección de sesgo; compara el cambio y la pérdida justo al reanudar." onReset={()=>{setBeta1('0');setBeta2('0.95');setEpsilon('1e-8');setBias('off');setView('restart');}}
    controls={<><Select label="β₁" value={beta1} onChange={setBeta1} options={['0','0.9','0.99'].map(v=>({value:v,label:v}))}/><Select label="β₂" value={beta2} onChange={setBeta2} options={['0.9','0.95','0.99','0.999'].map(v=>({value:v,label:v}))}/><Select label="ε" value={epsilon} onChange={setEpsilon} options={['1e-8','0.001','0.1'].map(v=>({value:v,label:v}))}/><Segmented<Bias> label="Corrección de sesgo" value={bias} onChange={setBias} options={[{value:'on',label:'Sí'},{value:'off',label:'No'}]}/><Segmented<View> label="Ventana temporal" value={view} onChange={setView} options={[{value:'restart',label:'Al reanudar'},{value:'all',label:'Todos los pasos'}]}/></>}
    readouts={<><Readout label="v antes de volver" value={readable(prior.v)}/><Readout label="Gradiente al volver" value={readable(first.gradient)}/><Readout label="Primer cambio de coordenada" value={readable(first.update)} emphasis/><Readout label="Pérdida antes → después" value={`${readable(first.preLoss)} → ${readable(first.loss)}`}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Simulación calculada en el navegador con 1024 coordenadas y pérdida L=½∑(θᵢ−aᵢ)². El objetivo aᵢ va de 0,5 a 1,5, θ empieza en cero y Adam usa η=0,05. El gradiente coincide con θᵢ−aᵢ salvo durante una pausa artificial: se entrega cero durante 600 pasos y después vuelve.</p>
    {ready?<><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Pérdida cuadrática</p><LineChart series={loss} x={{label:'Paso',domain:[start,active+pause+resumed-1]}} marker={restart} endDots={false} height={230}/><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Segundo momento v de la coordenada central</p><LineChart series={moment} x={{label:'Paso',domain:[start,active+pause+resumed-1]}} marker={restart} endDots={false} height={210}/></>:<div role="status" style={{height:440}}>Preparando las gráficas…</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Las líneas verticales indican el primer paso tras la pausa. La vista inicial amplía desde el paso 620; puedes mostrar toda la trayectoria. Adam sigue actualizando su estado y θ durante la pausa; la pérdida mostrada se calcula de verdad tras cada paso. La muestra de v, gradiente y cambio corresponde a la coordenada central. El estado inicial usa β₁=0 y desactiva la corrección para enseñar un caso de salto; Adam habitual suele corregir el sesgo. Esa corrección usa el contador global de pasos. Modificar β₂ también cambia el decaimiento durante la pausa, así que su efecto no es universal.</p>
  </Widget>;
}
