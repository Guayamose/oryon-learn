import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './zoo.json';
export default function Zoo(){
 const [dim,setDim]=useState('2'),[noise,setNoise]=useState('0.1'); const rows=data.filter(r=>r.p===Number(dim)&&r.noise===Number(noise));
 const series=[{name:'exceso test positivo',color:'var(--viz-1)',points:rows.filter(r=>r.excess>0).map(r=>[Math.log10(r.n),Math.log10(r.excess)] as [number,number])},{name:'cota VC sobre error',color:'var(--viz-2)',points:rows.map(r=>[Math.log10(r.n),Math.log10(r.vcbound)] as [number,number])},{name:'cota Rademacher sobre error',color:'var(--viz-3)',points:rows.map(r=>[Math.log10(r.n),Math.log10(r.rbound)] as [number,number])},{name:'inferior minimax realizable',color:'var(--viz-4)',dashed:true,points:rows.map(r=>[Math.log10(r.n),Math.log10(r.lower)] as [number,number])}];
 return <Widget onReset={()=>{setDim('2');setNoise('0.1');}} hint="El error de test es medido en una distribución sintética; la cota inferior es de riesgo esperado para otra distribución adversaria realizable, no una predicción del experimento."
 controls={<><Segmented label="Dimensión p" value={dim} onChange={setDim} options={['2','5','10'].map(value=>({value,label:value}))}/><Segmented label="Ruido" value={noise} onChange={setNoise} options={['0','0.1','0.3'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label="Test con n=1000" value={num(rows[4].test,3)}/><Readout label="Cota Rademacher n=1000" value={num(rows[4].rbound,3)}/><Readout label="Cota VC n=1000" value={num(rows[4].vcbound,3)} emphasis/></>}>
 <LineChart height={260} series={series} x={{label:'log₁₀ n',domain:[Math.log10(50),3]}} y={{label:'log₁₀ riesgo o cota',domain:[-4,Math.log10(Math.max(1,...rows.map(r=>r.vcbound)))+.1]}}/><p style={{fontSize:13,color:'var(--ink-2)'}}>Las cotas superiores son para error total; el exceso de test resta el ruido conocido y se omite si es ≤ 0. La inferior corresponde a otro problema.</p>
 </Widget>;
}
