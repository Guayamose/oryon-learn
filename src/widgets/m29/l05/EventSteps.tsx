import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,Legend,num} from '@/widgets/kit';
import {random} from './random';
function simulate(seed:number){
 const rng=random(seed),out:{t:number,a:number,b:number,wait:number,r:number,u1:number,u2:number,rateA:number,rateB:number}[]=[];
 let a=25,b=5,t=0;
 for(let i=0;i<80;i++){
  const rateA=.2*a,rateB=.1*b,total=rateA+rateB,u1=Math.max(rng(),1e-15),u2=rng(),wait=-Math.log(u1)/total,r=u2<rateA/total?0:1;
  out.push({t,a,b,wait,r,u1,u2,rateA,rateB});t+=wait;if(r===0){a--;b++;}else{a++;b--;}
 }
 out.push({t,a,b,wait:0,r:-1,u1:0,u2:0,rateA:.2*a,rateB:.1*b});return out;
}
export default function EventSteps({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [step,setStep]=useState(12),[seed,setSeed]=useState(17),data=useMemo(()=>simulate(seed),[seed]),now=data[step];
 const lines=(key:'a'|'b')=>{const points:[number,number][]=[[0,data[0][key]]];for(let i=1;i<=step;i++){points.push([data[i].t,data[i-1][key]],[data[i].t,data[i][key]]);}return points;};
 const maxT=Math.max(1,1.08*(now.t+now.wait)),total=now.rateA+now.rateB;
 return <Widget layout="bottom" hint={en?'Each event uses two uniform draws: one for time and one for reaction. The trajectory holds state between jumps.':'Cada evento usa dos uniformes: uno para el tiempo y otro para la reacción. La trayectoria mantiene el estado entre saltos.'} onReset={()=>{setStep(12);setSeed(17)}} controls={<><Slider label={en?'Accepted events':'Eventos aceptados'} value={step} min={0} max={80} step={1} onChange={setStep}/><Slider label={en?'Seed':'Semilla'} value={seed} min={1} max={99} step={1} onChange={setSeed}/></>} readouts={<><Readout label={en?'Current time':'Tiempo actual'} value={num(now.t,3)}/><Readout label="A, B" value={`${now.a}, ${now.b}`}/><Readout label={en?'Propensities A→B, B→A':'Propensiones A→B, B→A'} value={`${num(now.rateA,2)}, ${num(now.rateB,2)}`}/><Readout label={en?'Next wait':'Próxima espera'} value={step<80?num(now.wait,4):(en?'end of sample':'fin de la muestra')}/><Readout label={en?'Next reaction':'Próxima reacción'} value={step<80?(now.r===0?'A→B':'B→A'):(en?'not computed':'no calculada')}/><Readout label={en?'Next event uniform draws':'Uniformes del próximo evento'} value={step<80?`${num(now.u1,4)}, ${num(now.u2,4)}`:(en?'unavailable':'no disponibles')}/></>}>
 <Legend items={[{label:'A',color:'var(--viz-1)',kind:'line'},{label:'B',color:'var(--viz-2)',kind:'line'}]}/>
 <Plot x={[0,maxT]} y={[0,30]} equal={false} height={250} margin={{left:35,right:16,bottom:28,top:12}} xLabel={en?'time':'tiempo'} yLabel={en?'molecules':'moléculas'} ariaLabel={en?'Stepwise trajectory of two species':'Trayectoria escalonada de dos especies'}><Curve points={lines('a')} color="var(--viz-1)" width={2}/><Curve points={lines('b')} color="var(--viz-2)" width={2}/></Plot>
 <div aria-label={en?'Propensity proportions':'Proporciones de las propensiones'} style={{display:'flex',height:18,margin:'1rem 0',borderRadius:5,overflow:'hidden'}}><span style={{width:`${100*now.rateA/total}%`,background:'var(--viz-1)'}}/><span style={{width:`${100*now.rateB/total}%`,background:'var(--viz-2)'}}/></div><p>{en?'Network A→B at rate 0.2A and B→A at rate 0.1B; total A+B=30 is conserved.':'Red A→B con tasa 0.2A y B→A con tasa 0.1B; el total A+B=30 se conserva.'}</p>
 </Widget>;
}
