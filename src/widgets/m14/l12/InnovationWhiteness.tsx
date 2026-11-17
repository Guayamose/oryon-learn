import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {innovations} from './lib';
export default function InnovationWhiteness(){
 const [logQ,setLogQ]=useState(-2),q=10**logQ,v=useMemo(()=>innovations(q),[q]),n=v.v.length,limit=1.96/Math.sqrt(n),sum=v.nis.reduce((a,b)=>a+b,0),outside=v.nis.filter(x=>x<.0009820691171752583||x>5.023886187314888).length;
 return <Widget layout="bottom" hint="El proceso verdadero tiene Q=0.1 y R=1. Cambia Q supuesto y examina residuos y correlaciones." onReset={()=>setLogQ(-2)} controls={<Slider label="log₁₀ Q supuesto" min={-3} max={.3} step={.1} value={logQ} onChange={setLogQ}/>} readouts={<><Readout label="Q supuesto" value={q.toFixed(4)}/><Readout label="Suma NIS" value={sum.toFixed(2)}/><Readout label="Intervalo χ² 95 % con 200 grados" value="162.73 a 241.06"/><Readout label="NIS individuales fuera del 95 %" value={String(outside)}/></>}>
 <LineChart height={180} x={{label:'tiempo'}} y={{label:'innovación normalizada'}} series={[{name:'Innovación',points:v.v.map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-1)'}]}/>
 <LineChart height={180} x={{label:'retardo'}} y={{label:'autocorrelación',domain:[-1,1]}} series={[{name:'ACF',points:v.acf.map((x,i)=>[i+1,x] as [number,number]),color:'var(--viz-5)'},{name:'±1.96/√200, guía aproximada',points:[[1,limit],[10,limit]],color:'var(--ink-2)',dashed:true},{name:'límite inferior',points:[[1,-limit],[10,-limit]],color:'var(--ink-2)',dashed:true}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Una realización sintética de 200 pasos, semilla 53. Los límites χ² corresponden a NIS, no a la autocorrelación. Las bandas de ACF son una guía aproximada; varias comprobaciones simultáneas pueden producir alguna salida por azar.</p>
 </Widget>;
}
