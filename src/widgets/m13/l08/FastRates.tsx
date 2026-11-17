import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
export default function FastRates(){const [alpha,setAlpha]=useState(0),a=(alpha+1)/(alpha+2);const ns=[10,30,100,300,1000,3000,10000],series=[{name:'referencia α elegida',color:'var(--viz-1)',points:ns.map(n=>[Math.log10(n),-a*Math.log10(n)] as [number,number])},{name:'n⁻¹ᐟ²',color:'var(--viz-2)',dashed:true,points:ns.map(n=>[Math.log10(n),-.5*Math.log10(n)] as [number,number])},{name:'n⁻¹',color:'var(--viz-3)',dashed:true,points:ns.map(n=>[Math.log10(n),-Math.log10(n)] as [number,number])}];
 return <Widget onReset={()=>setAlpha(0)} hint="Curvas de referencia normalizadas, no resultados simulados. La tasa requiere hipótesis de margen, complejidad y aprendizaje; se omiten constantes y logaritmos."
 controls={<Slider label="Exponente de ruido α" value={alpha} min={0} max={10} step={1} onChange={setAlpha}/>}
 readouts={<><Readout label="Exponente (α+1)/(α+2)" value={num(a,3)} emphasis/><Readout label="Pendiente en log-log" value={`−${num(a,3)}`}/></>}>
 <LineChart height={260} series={series} x={{label:'log₁₀ n',domain:[1,4]}} y={{label:'log₁₀ referencia normalizada',domain:[-4,0]}}/>
 </Widget>;
}
