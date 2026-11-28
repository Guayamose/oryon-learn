import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Segmented,Readout,Legend,num} from '@/widgets/kit';
import {branch,parameter} from './reactor';
export default function Arclength({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [mode,setMode]=useState<'natural'|'arc'>('arc'),[steps,setSteps]=useState(60),[ds,setDs]=useState(.05);
 const calc=useMemo(()=>branch(ds,steps,mode),[ds,steps,mode]),last=calc.out.at(-1)!;
 const exact=Array.from({length:401},(_,i)=>{const u=-.5+8*i/400;return [parameter(u),u] as [number,number];});
 const messages:Record<string,string>={'Completado':'Completed','Newton no convergió':'Newton did not converge','Newton saltó a otra rama; se detiene':'Newton jumped to another branch; stopped','Corrector no convergió':'Corrector did not converge'};
 return <Widget layout="bottom" hint={en?'Change method, number of steps and step length. The orange point is the latest predictor.':'Cambia el método, el número de pasos y la longitud. El punto naranja es el predictor del último paso.'} onReset={()=>{setMode('arc');setSteps(60);setDs(.05)}} controls={<><Segmented label={en?'Method':'Método'} value={mode} onChange={setMode} options={[{value:'natural',label:'Natural'},{value:'arc',label:en?'Pseudo-arclength':'Pseudolongitud'}]}/><Slider label={en?'Continuation steps':'Pasos de continuación'} value={steps} min={1} max={160} step={1} onChange={setSteps}/><Slider label={en?'Step size':'Tamaño del paso'} value={ds} min={.01} max={.15} step={.01} onChange={setDs}/></>} readouts={<><Readout label={en?'Accepted steps':'Pasos aceptados'} value={String(calc.out.length-1)}/><Readout label={en?'Status':'Estado'} value={en?(messages[calc.message]??calc.message):calc.message}/><Readout label={en?'Residual':'Residuo'} value={last.residual.toExponential(2)}/></>}>
 <Legend items={[{label:en?'Exact curve':'Curva exacta',color:'var(--ink-3)',kind:'dash'},{label:en?'Computed branch':'Rama calculada',color:'var(--viz-1)',kind:'line'},{label:'Predictor',color:'var(--viz-2)',kind:'dot'}]}/>
 <Plot x={[-3.5,-.5]} y={[-.5,7.5]} equal={false} height={330} margin={{left:35,right:16,bottom:28,top:12}} xLabel="λ" yLabel="θ" ariaLabel={en?'Reactor thermal branch and continuation steps':'Rama térmica de reactor y pasos de continuación'}><Curve points={exact} color="var(--ink-3)" dashed/><Curve points={calc.out.map(p=>[p.lambda,p.u])} color="var(--viz-1)" width={2.5}/><PointMark at={[last.lambda,last.u]} color="var(--viz-1)"/><PointMark at={last.predictor} color="var(--viz-2)"/></Plot>
 <p>{en?'Reduced reactor: F=λ−θ+10q/(1+q), q=0.1 exp(12θ/(12+θ)). Natural continuation stops if Newton fails or jumps far from the previous branch.':'Reactor reducido: F=λ−θ+10q/(1+q), q=0.1 exp(12θ/(12+θ)). La continuación natural se detiene si Newton falla o salta lejos de la rama anterior.'}</p>
 </Widget>;
}
