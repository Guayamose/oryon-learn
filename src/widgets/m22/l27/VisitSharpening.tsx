import {useMemo,useState} from 'react';
import {Widget,Select,Slider,Readout,LineChart,num} from '@/widgets/kit';
const prior=[.05,.1,.5,.2,.15],value=[1,0,-1,-1,-1],actions=['3','6','7','8','9'];
function visit(n:number){const counts=Array(5).fill(0),sum=Array(5).fill(0);
 for(let i=0;i<n;i++){let best=0,score=-Infinity;for(let a=0;a<5;a++){const q=counts[a]?sum[a]/counts[a]:0;const u=1.5*prior[a]*Math.sqrt(1+i)/(1+counts[a]);if(q+u>score){score=q+u;best=a}}counts[best]++;sum[best]+=value[best]}
 return counts;
}
export default function VisitSharpening({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [budget,setBudget]=useState('100'),[tau,setTau]=useState(1);
 const counts=useMemo(()=>visit(Number(budget)),[budget]);const pow=counts.map(x=>x**(1/tau));const total=pow.reduce((a,b)=>a+b,0);const policy=pow.map(x=>x/total);
 const series=[{name:'Prior',points:prior.map((x,i)=>[i+1,x] as [number,number]),color:'var(--ink-2)'},{name:en?"Temperature-scaled visits":"Visitas con temperatura",points:policy.map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-1)'},{name:en?"Optimal minimax":"Minimax óptimo",points:[1,0,0,0,0].map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-2)'}];
 return <Widget locale={locale} hint={en?"Position X X · / O O · / · · ·: X to play. Legal actions use board-square numbers 1 to 9.":"Posición X X · / O O · / · · ·: juega X. Acciones legales numeradas por casilla del 1 al 9."}
 onReset={()=>{setBudget('100');setTau(1)}} controls={<><Select label={en?"Simulations":"Simulaciones"} value={budget} onChange={setBudget} options={['10','100','1000'].map(x=>({value:x,label:x}))}/><Slider label={en?"Temperature":"Temperatura"} value={tau} min={.25} max={2} step={.05} onChange={setTau}/></>}
 readouts={<><Readout label={en?"Legal squares":"Casillas legales"} value={actions.join(', ')} /><Readout label={en?"Visits":"Visitas"} value={counts.join(' / ')} /><Readout label={en?"Probability of winning now":"Probabilidad de ganar ya"} value={num(policy[0],3)} /></>}>
 <LineChart series={series} x={{label:en?"legal action: index 1 to 5 (squares 3, 6, 7, 8, 9)":"acción legal: índice 1 a 5 (casillas 3, 6, 7, 8, 9)",domain:[1,5]}} y={{label:en?"probability":"probabilidad",domain:[0,1]}} height={290}/></Widget>;
}
