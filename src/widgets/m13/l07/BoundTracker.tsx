import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './tracker.json';
export default function BoundTracker(){
 const [d,setD]=useState('2'),[B,setB]=useState('1');const rows=data.filter(r=>r.d===Number(d)&&r.B===Number(B));
 const series=[{name:'cota rampa',points:rows.map(r=>[r.n,r.bound] as [number,number]),color:'var(--viz-1)'},{name:'error de test',points:rows.map(r=>[r.n,r.test] as [number,number]),color:'var(--viz-2)'},{name:'cota trivial',points:rows.map(r=>[r.n,1] as [number,number]),color:'var(--viz-3)',dashed:true}];
 const first=rows.find(r=>r.bound<1);
 return <Widget onReset={()=>{setD('2');setB('1');}} hint="Datos sintéticos de generate_tracker.py: una muestra fija, clasificador de dirección media, test independiente de 2000 puntos. La cota usa una cota empírica de la complejidad lineal y pérdida rampa."
 controls={<><Segmented label="Dimensión" value={d} onChange={setD} options={['2','10','50'].map(value=>({value,label:value}))}/><Segmented label="Norma máxima B" value={B} onChange={setB} options={['0.25','1','4'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label="Primer n con cota < 1" value={first?String(first.n):'ninguno en la rejilla'} emphasis/><Readout label="Error de test en n=3000" value={num(rows.at(-1)!.test,3)}/><Readout label="Cota en n=3000" value={num(rows.at(-1)!.bound,3)}/></>}>
 <LineChart height={260} series={series} x={{label:'n de entrenamiento',domain:[50,3000]}} y={{label:'cota y error',domain:[0,Math.max(1.1,...rows.map(r=>r.bound))*1.05]}}/>
 </Widget>;
}
