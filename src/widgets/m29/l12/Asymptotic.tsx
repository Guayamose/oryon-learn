import {useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,num} from '@/widgets/kit';
import data from './data.json';
export default function Asymptotic(){
 const [start,setStart]=useState(0),rows=data.layer,selected=rows.slice(start,start+3),[a,b,c]=selected.map(v=>v.q),da=a-b,db=b-c;
 const valid=da*db>0&&Math.abs(da)>Math.abs(db)&&Math.abs(c)>1e-15,p=valid?Math.log2(Math.abs(da/db)):null,gci=p===null?null:1.25*Math.abs((c-b)/c)/(2**p-1);
 const points=rows.map(v=>[Math.log2(v.n),Math.log10(Math.max(1e-15,Math.abs(v.q-v.exact)))] as [number,number]);
 return <Widget layout="bottom" hint="Selecciona tres mallas consecutivas; el resultado es u(0,8) para una capa límite con ε=0,02." onReset={()=>setStart(0)} controls={<Slider label="Primera de tres mallas" value={start} min={0} max={4} step={1} onChange={setStart}/>} readouts={<><Readout label="Intervalos gruesa, media, fina" value={selected.map(v=>v.n).join(', ')}/><Readout label="Orden observado" value={p===null?'no fiable':num(p,3)}/><Readout label="GCI relativo fino" value={gci===null?'no fiable':num(100*gci,5)+' %'}/><Readout label="Interpretación" value={p===null?'diferencias incompatibles':p>4?'orden anómalo: revisa régimen':'comprueba régimen asintótico'}/></>}>
 <Plot x={[3,10]} y={[-7,0]} height={260} equal={false} margin={{left:42,right:12,top:12,bottom:20}} xStep={1} yStep={1} ariaLabel="Error de la cantidad de interés al refinar"><Curve points={points} color="var(--viz-1)"/>{points.slice(start,start+3).map((p,i)=><PointMark key={i} at={p} r={4} color="var(--viz-2)"/>)}</Plot>
 <p>La curva muestra log₁₀ del error real frente a log₂ del número de intervalos; solo en este ejemplo conocemos la solución exacta. El GCI supone orden positivo, diferencias monótonas y régimen asintótico; esas comprobaciones no demuestran por sí solas esta última hipótesis.</p>
 </Widget>;
}
