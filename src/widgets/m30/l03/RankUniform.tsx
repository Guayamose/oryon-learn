import {useState} from 'react';
import {Widget,BarChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './ranks.json';
type N='9'|'19'|'49'|'99';type Alpha='0.05'|'0.1'|'0.2';
export default function RankUniform(){
 const [n,setN]=useState<N>('49'),[alpha,setAlpha]=useState<Alpha>('0.1'),N=Number(n),k=Math.ceil((N+1)*(1-Number(alpha))),hist=data[n];
 return <Widget layout="bottom" hint="5000 ensayos con puntuaciones uniformes continuas. Los rangos 1 a n+1 se agrupan en diez intervalos iguales; el índice k usa el punto de test adicional." onReset={()=>{setN('49');setAlpha('0.1')}} controls={<><Segmented label="Calibración n" value={n} onChange={setN} options={['9','19','49','99'].map(v=>({value:v as N,label:v}))}/><Segmented label="α" value={alpha} onChange={setAlpha} options={['0.05','0.1','0.2'].map(v=>({value:v as Alpha,label:v}))}/></>} readouts={<><Readout label="Índice k" value={k>N?`${k}: umbral infinito`:String(k)}/><Readout label="Cobertura teórica sin empates" value={num(Math.min(k,N+1)/(N+1),3)}/></>}><BarChart data={hist.map((value,i)=>({label:String(i+1),value}))} height={250} y={{label:'Frecuencia'}}/></Widget>
}
