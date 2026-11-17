import {useState} from 'react';
import {Widget, Slider, LineChart, Readout, num, rng} from '@/widgets/kit';

function exact(n:number,p:number,t:number,f:number){
  const q=p*t+(1-p)*f;
  if(q<=0||q>=1)return p;
  const none=(1-q)**n;
  return p*t/q*(1-none)+p*(1-t)/(1-q)*none;
}
function simulate(n:number,p:number,t:number,f:number){
  let success=0;const random=rng(104729).uniform;
  for(let trial=0;trial<4000;trial++){
    const accepted:boolean[]=[],rejected:boolean[]=[];
    for(let i=0;i<n;i++){const good=random()<p;const yes=random()<(good?t:f);(yes?accepted:rejected).push(good);}
    const pool=accepted.length?accepted:rejected;
    success+=pool[Math.floor(random()*pool.length)]?1:0;
  }
  return success/4000;
}
export default function NoisyVerifier(){
  const [p,setP]=useState(.2),[t,setT]=useState(.9),[f,setF]=useState(.1),[n,setN]=useState(16);
  const q=p*t+(1-p)*f;
  const vals=Array.from({length:64},(_,i)=>i+1);
  const selected=vals.map(i=>[i,exact(i,p,t,f)] as [number,number]);
  const coverage=vals.map(i=>[i,1-(1-p)**i] as [number,number]);
  const limit=q>0?p*t/q:p;
  return <Widget layout="bottom" hint="Muestras y veredictos independientes. Si nadie pasa, se elige al azar entre rechazadas; la simulación usa 4000 repeticiones." onReset={()=>{setP(.2);setT(.9);setF(.1);setN(16);}}
    controls={<><Slider label="Probabilidad de correcta" min={0} max={1} step={.05} value={p} onChange={setP}/><Slider label="TPR" min={0} max={1} step={.05} value={t} onChange={setT}/><Slider label="FPR" min={0} max={1} step={.05} value={f} onChange={setF}/><Slider label="Candidatas N" min={1} max={64} step={1} value={n} onChange={setN}/></>}
    readouts={<><Readout label="Precisión exacta" value={num(selected[n-1][1],3)}/><Readout label="Simulación" value={num(simulate(n,p,t,f),3)}/><Readout label="Límite" value={num(limit,3)}/><Readout label="Cobertura" value={num(coverage[n-1][1],3)}/></>}>
    <LineChart series={[{name:'Selección',points:selected,color:'var(--viz-1)'},{name:'Cobertura',points:coverage,color:'var(--viz-2)'}]} x={{label:'N',domain:[1,64]}} y={{label:'Probabilidad',domain:[0,1]}} marker={n}/>
  </Widget>;
}
