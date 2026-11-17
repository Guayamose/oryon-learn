import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
type Mode='explicit'|'implicit'|'cn';
function factor(r:number,xi:number,mode:Mode){const q=4*r*Math.sin(xi/2)**2;return mode==='explicit'?1-q:mode==='implicit'?1/(1+q):(1-q/2)/(1+q/2);}
export default function Amplification(){
 const [r,setR]=useState(.4),[steps,setSteps]=useState(10),[mode,setMode]=useState<Mode>('explicit');
 const curves=useMemo(()=>Array.from({length:201},(_,i)=>{const xi=Math.PI*i/200,q=4*r*Math.sin(xi/2)**2;return {xi,explicit:1-q,implicit:1/(1+q),cn:(1-q/2)/(1+q/2),exact:Math.exp(-q)};}),[r]);
 const n=40,xi=Math.PI*n/(n+1),g=factor(r,xi,mode),amp=g**steps;
 const shape=Array.from({length:n+2},(_,i)=>[i/(n+1),amp*Math.sin(n*Math.PI*i/(n+1))] as [number,number]);
 return <Widget layout="bottom" hint="Compara factores con la evolución exacta del sistema semidiscreto; el panel inferior usa el modo más alto de 40 nodos interiores." onReset={()=>{setR(.4);setSteps(10);setMode('explicit')}} controls={<><Slider label="Razón r" value={r} min={0} max={1.2} step={.05} onChange={setR}/><Slider label="Pasos" value={steps} min={0} max={25} step={1} onChange={setSteps}/><Segmented label="Esquema del modo" value={mode} onChange={setMode} options={[{value:'explicit',label:'Explícito'},{value:'implicit',label:'Implícito'},{value:'cn',label:'Crank-Nicolson'}]}/></>} readouts={<><Readout label="Factor del modo finito" value={num(g,4)}/><Readout label="Amplitud tras pasos" value={Number.isFinite(amp)?amp.toExponential(3):'fuera de escala'}/></>}>
 <Legend items={[{label:'Explícito',color:'var(--viz-1)',kind:'line'},{label:'Implícito',color:'var(--viz-2)',kind:'line'},{label:'Crank-Nicolson',color:'var(--viz-3)',kind:'line'},{label:'Exacto semidiscreto',color:'var(--ink-2)',kind:'dash'}]}/>
 <Plot x={[0,Math.PI]} y={[-4,1.2]} equal={false} height={240} margin={{left:35,right:16,bottom:28,top:12}} xLabel="ξ" yLabel="g" ariaLabel="Factores de amplificación por número de onda"><Curve points={curves.map(p=>[p.xi,p.explicit])} color="var(--viz-1)"/><Curve points={curves.map(p=>[p.xi,p.implicit])} color="var(--viz-2)"/><Curve points={curves.map(p=>[p.xi,p.cn])} color="var(--viz-3)"/><Curve points={curves.map(p=>[p.xi,p.exact])} color="var(--ink-2)" dashed/><Curve points={[[0,-1],[Math.PI,-1]]} color="var(--ink-3)" dashed/></Plot>
 <Plot x={[0,1]} y={[-4,4]} equal={false} height={180} margin={{left:35,right:16,bottom:28,top:12}} xLabel="x" yLabel="u" ariaLabel="Evolución del modo espacial más alto"><Curve points={shape} color="var(--viz-1)"/></Plot>
 <p>El gráfico inferior recorta visualmente valores fuera de [−4,4]; la lectura conserva la amplitud calculada. Para una malla finita Dirichlet, el modo máximo tiene ξ algo menor que π y el umbral exacto es ligeramente mayor que 1/2.</p>
 </Widget>;
}
