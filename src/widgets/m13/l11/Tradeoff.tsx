import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './trade.json';
export default function Tradeoff(){const [n,setN]=useState('100'),rows=data.filter(r=>r.n===Number(n)),sum=rows.map(r=>r.train+r.beta),idx=sum.indexOf(Math.min(...sum));
 const series=[{name:'entrenamiento logístico',color:'var(--viz-1)',points:rows.map(r=>[Math.log10(r.lambda),Math.min(4,r.train)] as [number,number])},{name:'estabilidad 2/(λn)',color:'var(--viz-2)',points:rows.map(r=>[Math.log10(r.lambda),Math.min(4,r.beta)] as [number,number])},{name:'suma',color:'var(--viz-3)',points:rows.map((r,i)=>[Math.log10(r.lambda),Math.min(4,sum[i])] as [number,number])},{name:'test logístico',color:'var(--viz-4)',dashed:true,points:rows.map(r=>[Math.log10(r.lambda),Math.min(4,r.test)] as [number,number])}];
 return <Widget onReset={()=>setN('100')} hint="Datos sintéticos generados por generate.py: una muestra por n y test independiente. Las curvas se recortan visualmente en 4; la suma empírica no es la desigualdad oráculo."
 controls={<Segmented label="Tamaño n" value={n} onChange={setN} options={['30','100','300','1000'].map(value=>({value,label:value}))}/>}
 readouts={<><Readout label="Mínimo en la rejilla" value={num(rows[idx].lambda,3)} emphasis/><Readout label="Escala oráculo B=1" value={num(Math.sqrt(2/Number(n)),3)}/><Readout label="Test en el mínimo" value={num(rows[idx].test,3)}/></>}>
 <LineChart height={260} series={series} x={{label:'log₁₀ λ',domain:[-3,0]}} y={{label:'pérdida y penalización',domain:[0,4]}}/>
 </Widget>;
}
