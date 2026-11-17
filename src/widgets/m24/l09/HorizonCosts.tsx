import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';

/** Esperanza exacta de dos cadenas finitas; no datos experimentales. */
export default function HorizonCosts(){
 const [horizon,setHorizon]=useState(100),[eps,setEps]=useState(.02),[u,setU]=useState(5);
 const result=useMemo(()=>{let bad=0,costBC=0,costRecover=0;let p=Array(u).fill(0);p[0]=1;const bc:[number,number][]=[],recover:[number,number][]=[],boundBC:[number,number][]=[],boundRecover:[number,number][]=[];
  for(let t=1;t<=horizon;t++){bad=bad+(1-bad)*eps;costBC+=bad;const good=p[0];costRecover+=1-good+good*eps;const next=Array(u).fill(0);next[0]+=good*(1-eps);for(let k=1;k<u;k++)next[k-1]+=p[k];next[Math.max(0,u-1)]+=good*eps;p=next;bc.push([t,costBC]);recover.push([t,costRecover]);boundBC.push([t,Math.min(t,t*t*eps)]);boundRecover.push([t,Math.min(t,u*t*eps)])}return {bc,recover,boundBC,boundRecover,costBC,costRecover};
 },[horizon,eps,u]);
 return <Widget layout="bottom" hint="Dos cadenas sintéticas con error ε por paso bueno. En BC un error lleva a un estado malo absorbente; en la otra cadena cada error causa u pasos malos y luego recupera. Las curvas son esperanzas exactas por recursión, no resultados de DAgger entrenado." onReset={()=>{setHorizon(100);setEps(.02);setU(5)}} controls={<><Slider label="Horizonte T" value={horizon} min={10} max={200} step={10} onChange={setHorizon}/><Slider label="Error ε" value={eps} min={0} max={.1} step={.01} onChange={setEps}/><Slider label="Duración de recuperación u" value={u} min={1} max={20} step={1} onChange={setU}/></>} readouts={<><Readout label="Coste absorbente esperado" value={num(result.costBC,2)}/><Readout label="Coste recuperable esperado" value={num(result.costRecover,2)}/></>}><LineChart series={[{name:'Absorbente: esperanza',points:result.bc,color:'var(--viz-1)'},{name:'Recuperable: esperanza',points:result.recover,color:'var(--viz-2)'},{name:'Cota min(T,T²ε)',points:result.boundBC,color:'var(--viz-5)',dashed:true},{name:'Cota min(T,uTε)',points:result.boundRecover,color:'var(--viz-3)',dashed:true}]} x={{label:'horizonte'}} y={{label:'coste acumulado'}} height={280}/></Widget>
}
