import {useState} from 'react';
import {Widget, Segmented, Readout, Legend} from '@/widgets/kit';

type Point={x:number;y:number};
type Candidate={actions:Point[];path:Point[];cost:number};
const goal={x:.32,y:.27}, horizon=4, count=45, elites=6;
const clip=(v:number)=>Math.max(-.25,Math.min(.25,v));
const score=(p:Point)=>(p.x-goal.x)**2+(p.y-goal.y)**2;
const pathFor=(actions:Point[])=>actions.reduce<Point[]>((path,a)=>{
 const p=path[path.length-1];return [...path,{x:p.x+a.x,y:p.y+a.y}];
},[{x:0,y:0}]);
// Generador fijado: los números son simulados, no una ejecución del robot.
let seed=3101;
function uniform(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;}
function normal(){return Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());}
function iterations(){
 let mean=Array.from({length:horizon},()=>({x:0,y:0}));
 let sd=Array.from({length:horizon},()=>({x:.20,y:.20}));
 return Array.from({length:3},()=>{
  const candidates:Candidate[]=Array.from({length:count},()=>{
   const actions=mean.map((m,t)=>({x:clip(m.x+sd[t].x*normal()),y:clip(m.y+sd[t].y*normal())}));
   const path=pathFor(actions);return {actions,path,cost:score(path[path.length-1])};
  });
  const best=[...candidates].sort((a,b)=>a.cost-b.cost).slice(0,elites);
  const updated=mean.map((_,t)=>({x:best.reduce((s,c)=>s+c.actions[t].x,0)/elites,y:best.reduce((s,c)=>s+c.actions[t].y,0)/elites}));
  const nextSd=updated.map((m,t)=>({
   x:Math.max(.025,Math.sqrt(best.reduce((s,c)=>s+(c.actions[t].x-m.x)**2,0)/elites)),
   y:Math.max(.025,Math.sqrt(best.reduce((s,c)=>s+(c.actions[t].y-m.y)**2,0)/elites))
  }));
  const iteration={candidates,best,updated,nextSd};mean=updated;sd=nextSd;return iteration;
 });
}
const rounds=iterations();
const pos=(p:Point)=>[210+p.x*205,140-p.y*175];
const line=(path:Point[])=>path.map(p=>pos(p).join(',')).join(' ');
export default function CemIllustration({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [phase,setPhase]=useState<'samples'|'elite'|'update'>('samples');
 const [round,setRound]=useState<'0'|'1'|'2'>('0');
 const current=rounds[Number(round)];const [gx,gy]=pos(goal);const updatedPath=pathFor(current.updated);
 const spread=current.nextSd.reduce((s,p)=>s+p.x+p.y,0)/(2*horizon);
 return <Widget hint={english ? "Synthetic example: state moves with each action. CEM fits elite-action mean and spread and simulates again." : "Ejemplo sintético: el estado se desplaza con cada acción. CEM ajusta la media y dispersión de las acciones de las élites, y vuelve a simular."}
 onReset={()=>{setPhase('samples');setRound('0');}} controls={<>
 <Segmented label={english ? "Iteration" : "Iteración"} value={round} onChange={setRound} options={[{value:'0',label:'1'},{value:'1',label:'2'},{value:'2',label:'3'}]}/>
 <Segmented label={english ? "Stage" : "Etapa"} value={phase} onChange={setPhase} options={[{value:'samples',label:(english ? 'Samples' : 'Muestras')},{value:'elite',label:(english ? 'Elites' : 'Élites')},{value:'update',label:(english ? 'Update' : 'Actualización')}]}/>
 </>} readouts={<><Readout label={english ? "Sequences" : "Secuencias"} value="45"/><Readout label={english ? "Elites" : "Élites"} value="6"/><Readout label={english ? "Mean elite distance" : "Distancia media élite"} value={(current.best.reduce((s,c)=>s+Math.sqrt(c.cost),0)/elites).toFixed(3)}/><Readout label={english ? "New mean spread" : "Dispersión media nueva"} value={spread.toFixed(3)}/></>}>
 <Legend items={[{label:(english ? 'candidate trajectories' : 'trayectorias candidatas'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'elites' : 'élites'),color:'var(--viz-2)',kind:'line'},{label:(english ? 'goal' : 'objetivo'),color:'var(--viz-5)',kind:'dot'}]}/>
 <svg viewBox="0 0 420 280" role="img" aria-label={english ? "Imagined trajectories, elite selection and updated mean" : "Trayectorias imaginadas, selección de élites y media actualizada"} style={{display:'block',width:'100%',height:'auto'}}>
 <rect x="35" y="20" width="350" height="240" fill="var(--viz-surface)" stroke="var(--viz-grid)"/>
 <defs><clipPath id="cem-plot-area"><rect x="35" y="20" width="350" height="240"/></clipPath></defs>
 <g clipPath="url(#cem-plot-area)">{current.candidates.map((c,i)=>{const selected=current.best.includes(c);return <polyline key={i} points={line(c.path)} fill="none" stroke={selected&&phase!=='samples'?'var(--viz-2)':'var(--viz-1)'} strokeWidth={selected&&phase!=='samples'?2:1} opacity={phase!=='samples'&&!selected?.18:selected&&phase!=='samples'?.95:.65}/>})}
 {phase==='update'&&<polyline points={line(updatedPath)} fill="none" stroke="var(--ink)" strokeWidth="3" strokeDasharray="6 4"/>}</g>
 <path d={`M ${gx-8} ${gy-8} L ${gx+8} ${gy+8} M ${gx+8} ${gy-8} L ${gx-8} ${gy+8}`} stroke="var(--viz-5)" strokeWidth="3"/>
 <circle cx="210" cy="140" r="4" fill="var(--ink)"/>
 </svg><p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{english ? "The dashed line shows the trajectory produced by updated mean actions. The next iteration resamples with that mean and new spread. Actions are bounded to ±0.25; minimum deviation 0.025." : "La línea discontinua muestra la trayectoria producida por la media actualizada de las acciones. La siguiente iteración vuelve a muestrear con esa media y la nueva dispersión. Acciones limitadas a ±0.25; desviación mínima 0.025."}</p>
 </Widget>;
}
