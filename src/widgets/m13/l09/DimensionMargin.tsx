import {useState} from 'react';
import {Widget, Slider, Readout, LineChart, num} from '@/widgets/kit';
export default function DimensionMargin(){const [p,setP]=useState(100),n=1000,rho=.2, margin=2/(rho*Math.sqrt(n)),vc=2*Math.sqrt(2*Math.min((p+1)*Math.log(Math.E*n/(p+1)),n*Math.log(2))/n);return <Widget onReset={()=>setP(100)} hint="Se fijan R=B=1 y ρ=.2; solo se comparan términos de complejidad. Si las normas crecen con la dimensión, la curva de margen deja de ser constante."
 controls={<Slider label="Dimensión ambiente p" min={1} max={999} step={1} value={p} onChange={setP}/>}
 readouts={<><Readout label="Término de margen" value={num(margin,3)} emphasis/><Readout label="Término VC" value={num(vc,3)}/></>}>
 <LineChart height={250} series={[{name:'margen',color:'var(--viz-1)',points:[[1,margin],[999,margin]]},{name:'VC',color:'var(--viz-2)',points:Array.from({length:100},(_,i)=>{const d=1+10*i+1;return [d-1,2*Math.sqrt(2*Math.min(d*Math.log(Math.E*n/d),n*Math.log(2))/n)] as [number,number];})}]} x={{label:'dimensión p',domain:[1,999]}} y={{label:'término de complejidad',domain:[0,2.5]}}/>
 </Widget>;
}
