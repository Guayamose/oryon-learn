import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, r2 } from '@/widgets/kit';
type Mode='vdn'|'qmix'|'no';
const f=(x:number,y:number,m:Mode,w:number)=>m==='vdn'?x+y:m==='qmix'?Math.log1p(Math.exp(w*x+y))+.3*x:-x+y;
export default function MonotonicMixer(){
 const [mode,setMode]=useState<Mode>('qmix'),[weight,setWeight]=useState(1),[x,setX]=useState(.3),[y,setY]=useState(.5);const cells=[];
 for(let j=0;j<21;j++)for(let i=0;i<21;i++){const a=-1+i/10,b=-1+j/10,z=f(a,b,mode,weight),t=Math.max(0,Math.min(1,(z+2)/5));cells.push(<rect key={`${i}-${j}`} x={40+i*10} y={230-j*10} width="10" height="10" fill={`rgba(35,120,210,${Number((.08+.82*t).toFixed(3))})`} />)}
 return <Widget hint="La intensidad es la mezcla en cada punto; el modo no monótono invierte la contribución del primer agente." onReset={()=>{setMode('qmix');setWeight(1);setX(.3);setY(.5)}} controls={<><Segmented label="Mezcla" value={mode} onChange={setMode} options={[{value:'vdn',label:'VDN'},{value:'qmix',label:'Monótona'},{value:'no',label:'No monótona'}]} /><Slider label="Peso no negativo" value={weight} min={0} max={3} step={.1} onChange={setWeight} /><Slider label="Utilidad agente 1" value={x} min={-1} max={1} step={.1} onChange={setX} /><Slider label="Utilidad agente 2" value={y} min={-1} max={1} step={.1} onChange={setY} /></>} readouts={<><Readout label="Valor conjunto" value={num(f(x,y,mode,weight),3)} /><Readout label="Máximo de cada utilidad" value="(1, 1)" /><Readout label="Máximo conjunto en el cuadrado" value={mode==='no'?'(−1, 1)':'(1, 1)'} /></>}>
 <svg viewBox="0 0 300 280" role="img" aria-label="Mapa de valores conjuntos frente a utilidades individuales" style={{width:'100%',maxHeight:300}}>{cells}<circle cx={r2(45+(x+1)*100)} cy={r2(235-(y+1)*100)} r="5" fill="var(--viz-8)" stroke="var(--surface)" strokeWidth="2"/><text x="100" y="265" fill="var(--ink)" fontSize="13">utilidad agente 1 →</text><text x="40" y="20" fill="var(--ink)" fontSize="13">↑ utilidad agente 2</text></svg>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>VDN suma utilidades; la función monótona usa softplus y pesos no negativos. Son ejemplos, no un ajuste aprendido de la hiperred.</p>
 </Widget>;
}
