import {useState} from 'react';
import {Widget,BarChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './ranks.json';
type N='9'|'19'|'49'|'99';type Alpha='0.05'|'0.1'|'0.2';
export default function RankUniform({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [n,setN]=useState<N>('49'),[alpha,setAlpha]=useState<Alpha>('0.1'),N=Number(n),k=Math.ceil((N+1)*(1-Number(alpha))),hist=data[n];
 return <Widget locale={locale} layout="bottom" hint={en ? "5,000 trials with continuous uniform scores. Ranks 1 through n+1 are grouped into ten equal intervals; index k uses the additional test point." : "5000 ensayos con puntuaciones uniformes continuas. Los rangos 1 a n+1 se agrupan en diez intervalos iguales; el índice k usa el punto de test adicional."} onReset={()=>{setN('49');setAlpha('0.1')}} controls={<><Segmented label={en ? "Calibration n" : "Calibración n"} value={n} onChange={setN} options={['9','19','49','99'].map(v=>({value:v as N,label:v}))}/><Segmented label="α" value={alpha} onChange={setAlpha} options={['0.05','0.1','0.2'].map(v=>({value:v as Alpha,label:v}))}/></>} readouts={<><Readout label={en ? "Index k" : "Índice k"} value={k>N?`${k}: ${en ? "infinite threshold" : "umbral infinito"}`:String(k)}/><Readout label={en ? "Theoretical coverage without ties" : "Cobertura teórica sin empates"} value={num(Math.min(k,N+1)/(N+1),3)}/></>}><BarChart data={hist.map((value,i)=>({label:String(i+1),value}))} height={250} y={{label:(en ? 'Frequency' : 'Frecuencia')}}/></Widget>
}
