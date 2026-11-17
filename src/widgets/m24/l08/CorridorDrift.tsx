import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
type P=[number,number];
function random(seed:number){return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}}
/** Paseo lateral con sesgo y ruido: esperanza cuadrática conocida. */
export default function CorridorDrift(){
 const [demos,setDemos]=useState(25),[noise,setNoise]=useState(.02),[time,setTime]=useState(50);
 const result=useMemo(()=>{const rng=random(412),bias=.04/Math.sqrt(demos);let e=0;const states:P[]=[],actual:P[]=[],expected:P[]=[];for(let t=0;t<=100;t++){states.push([t,e]);actual.push([t,e*e]);expected.push([t,(bias*t)**2+noise*noise*t]);const z=Math.sqrt(-2*Math.log(Math.max(rng(),1e-9)))*Math.cos(2*Math.PI*rng());e+=bias+noise*z}return {states,actual,expected,bias}},[demos,noise]);
 const center=(x:number)=>.25*Math.sin(x*Math.PI*2),trajectory=result.states.slice(0,time+1),xy=(x:number,y:number)=>`${(20+x*360).toFixed(3)},${(100-y*100).toFixed(3)}`,x=(t:number)=>t/100;
 const curve=(dy:number)=>Array.from({length:101},(_,t)=>xy(x(t),center(x(t))+dy)).join(' '),pos=trajectory[trajectory.length-1][1],out=Math.abs(pos)>.4;
 return <Widget layout="bottom" hint="Demostraciones en el centro. El clonador simplificado acumula un sesgo fijo 0.04/√N y ruido gaussiano independiente por paso; sin realimentación lateral. El dibujo llega al paso observado y la gráfica muestra los 100 pasos; la esperanza es E[e²]=(bt)²+σ²t." onReset={()=>{setDemos(25);setNoise(.02);setTime(50)}} controls={<><Slider label="Demostraciones N" value={demos} min={1} max={100} step={1} onChange={setDemos}/><Slider label="Ruido σ por paso" value={noise} min={0} max={.05} step={.01} onChange={setNoise}/><Slider label="Paso observado" value={time} min={0} max={100} step={1} onChange={setTime}/></>} readouts={<><Readout label="Error lateral" value={num(pos,3)}/><Readout label="Dentro ahora" value={out?'No':'Sí'}/></>}><svg viewBox="0 0 400 200" role="img" aria-label="Trayectoria del clonador en un pasillo curvo" style={{width:'100%',maxWidth:640,display:'block',margin:'auto',background:'var(--surface-2)'}}><polyline points={curve(.4)} fill="none" stroke="var(--ink-muted)" strokeWidth="2"/><polyline points={curve(-.4)} fill="none" stroke="var(--ink-muted)" strokeWidth="2"/><polyline points={curve(0)} fill="none" stroke="var(--viz-2)" strokeDasharray="5 4"/><polyline points={trajectory.map(([t,e])=>xy(x(t),center(x(t))+e)).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/></svg><LineChart series={[{name:'Una trayectoria: e²',points:result.actual,color:'var(--viz-1)'},{name:'Esperanza E[e²]',points:result.expected,color:'var(--viz-5)'}]} x={{label:'paso'}} y={{label:'error lateral al cuadrado'}} marker={time} height={210}/></Widget>
}



