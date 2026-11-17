import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
import {branch,parameter} from './reactor';
export default function Arclength(){
 const [mode,setMode]=useState<'natural'|'arc'>('arc'),[steps,setSteps]=useState(60),[ds,setDs]=useState(.05);
 const calc=useMemo(()=>branch(ds,steps,mode),[ds,steps,mode]),last=calc.out.at(-1)!;
 const exact=Array.from({length:401},(_,i)=>{const u=-.5+8*i/400;return [parameter(u),u] as [number,number];});
 return <Widget layout="bottom" hint="Cambia el método, el número de pasos y la longitud. El punto naranja es el predictor del último paso." onReset={()=>{setMode('arc');setSteps(60);setDs(.05)}} controls={<><Segmented label="Método" value={mode} onChange={setMode} options={[{value:'natural',label:'Natural'},{value:'arc',label:'Pseudolongitud'}]}/><Slider label="Pasos de continuación" value={steps} min={1} max={160} step={1} onChange={setSteps}/><Slider label="Tamaño del paso" value={ds} min={.01} max={.15} step={.01} onChange={setDs}/></>} readouts={<><Readout label="Pasos aceptados" value={String(calc.out.length-1)}/><Readout label="Estado" value={calc.message}/><Readout label="Residuo" value={last.residual.toExponential(2)}/></>}>
 <Legend items={[{label:'Curva exacta',color:'var(--ink-3)',kind:'dash'},{label:'Rama calculada',color:'var(--viz-1)',kind:'line'},{label:'Predictor',color:'var(--viz-2)',kind:'dot'}]}/>
 <Plot x={[-3.5,-.5]} y={[-.5,7.5]} equal={false} height={330} margin={{left:35,right:16,bottom:28,top:12}} xLabel="λ" yLabel="θ" ariaLabel="Rama térmica de reactor y pasos de continuación"><Curve points={exact} color="var(--ink-3)" dashed/><Curve points={calc.out.map(p=>[p.lambda,p.u])} color="var(--viz-1)" width={2.5}/><PointMark at={[last.lambda,last.u]} color="var(--viz-1)"/><PointMark at={last.predictor} color="var(--viz-2)"/></Plot>
 <p>Reactor reducido: F=λ−θ+10q/(1+q), q=0.1 exp(12θ/(12+θ)). La continuación natural se detiene si Newton falla o salta lejos de la rama anterior.</p>
 </Widget>;
}
