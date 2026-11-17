import {useState} from 'react';
import {Widget, Segmented, Slider, Player, useStepper, Readout, num} from '@/widgets/kit';
// Los signos y el optimizador son deterministas tanto en servidor como en cliente.
type Kind='threshold'|'interval'|'poly'|'all';
function signs(seed:number,n:number){let v=seed>>>0;return Array.from({length:n},()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return (v&0x80000000)?1:-1;});}
function fit(s:number[],kind:Kind){
  const n=s.length;let best=-Infinity, labels:number[]=[];
  if(kind==='all')return {score:1,labels:s};
  const accept=(a:number[])=>{const score=a.reduce((z,v,i)=>z+v*s[i],0)/n;if(score>best){best=score;labels=a;}};
  if(kind==='threshold') for(let t=0;t<=n;t++)accept(s.map((_,i)=>i>=t?1:-1));
  if(kind==='interval') for(let a=0;a<=n;a++)for(let b=a;b<=n;b++)accept(s.map((_,i)=>i>=a&&i<b?1:-1));
  if(kind==='poly'){
    type State={sum:number,labels:number[],last:number,changes:number};
    let states:State[]=[-1,1].map(last=>({sum:last*s[0],labels:[last],last,changes:0}));
    for(let i=1;i<n;i++){
      const next:State[]=[];
      for(let changes=0;changes<=3;changes++)for(const last of [-1,1]){
        const options=states.filter(x=>x.changes+(x.last===last?0:1)===changes);
        if(options.length){const p=options.reduce((a,b)=>a.sum>b.sum?a:b);next.push({sum:p.sum+last*s[i],labels:[...p.labels,last],last,changes});}
      }
      states=next;
    }
    for(const state of states)accept(state.labels);
  }
  return {score:best,labels};
}
export default function SignFitting(){
 const [kind,setKind]=useState<Kind>('threshold'),[n,setN]=useState(12),stepper=useStepper(60,{interval:600}),round=stepper.step;
 const samples=Array.from({length:round+1},(_,i)=>fit(signs(1307+i*911,n),kind));
 const current=samples[round], average=samples.reduce((a,b)=>a+b.score,0)/samples.length;
 return <Widget onReset={()=>{setKind('threshold');setN(12);stepper.reset();}} hint="Cada ronda usa signos seudoaleatorios reproducibles. El ajuste es exacto sobre los puntos; el promedio finito solo aproxima la esperanza."
 controls={<><Segmented label="Clase" value={kind} onChange={v=>{setKind(v);stepper.reset();}} options={[{value:'threshold',label:'Umbrales'},{value:'interval',label:'Intervalos'},{value:'poly',label:'Polinomios ≤ 3'},{value:'all',label:'Todas'}]}/><Slider label="Puntos n" value={n} min={6} max={48} step={6} onChange={v=>{setN(v);stepper.reset();}}/><Player stepper={stepper} label={v=>`${v+1} rondas`}/></>}
 readouts={<><Readout label="Correlación actual" value={num(current.score,3)}/><Readout label="Promedio" value={num(average,3)} emphasis/><Readout label="Massart para umbrales" value={num(Math.sqrt(2*Math.log(n+1)/n),3)}/></>}>
 <svg viewBox="0 0 600 170" style={{width:'100%'}} role="img" aria-label="Signos aleatorios y mejor etiquetado"><line x1="30" x2="570" y1="85" y2="85" stroke="var(--viz-axis)"/>{signs(1307+round*911,n).map((v,i)=><g key={i}><circle cx={35+i*530/(n-1)} cy={v===1?42:128} r={n>24?4:7} fill="var(--viz-1)"/><text x={35+i*530/(n-1)} y="92" textAnchor="middle" fill="var(--viz-2)" fontSize={n>24?11:20}>{current.labels[i]===1?'+':'−'}</text></g>)}</svg><p style={{color:'var(--ink-2)',fontSize:13}}>Círculos arriba: signo +; abajo: signo −. Los símbolos sobre la línea son la predicción óptima. Polinomios se representan mediante hasta tres cambios de signo.</p>
 </Widget>;
}
