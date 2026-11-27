import { useState } from 'react';
import { Widget, Plot, Curve, Draggable, Segment, Readout, Legend, num, type Vec2 } from '@/widgets/kit';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const f=(p:Vec2)=>Math.min(1,p[0]+p[1]);
/** IG exacta de min(1,x1+x2), calculada por la fracción no saturada del camino. */
export default function SaturationPath(){
  const [x,setX]=useState<Vec2>([1.2,.8]),[base,setBase]=useState<Vec2>([0,0]);
  const delta:Vec2=[x[0]-base[0],x[1]-base[1]],s0=base[0]+base[1],ds=delta[0]+delta[1];
  const fraction=Math.abs(ds)<1e-12?(s0<1?1:0):ds>0?clamp((1-s0)/ds):1-clamp((1-s0)/ds);
  const ig:Vec2=[delta[0]*fraction,delta[1]*fraction];
  const grad=x[0]+x[1]<1?1:0;
  const kink=Math.abs(x[0]+x[1]-1)<1e-9;
  const alongKink=Math.abs(ds)<1e-9&&Math.abs(s0-1)<1e-9;
  return <Widget layout="bottom" hint="Arrastra entrada y base. La línea inclinada separa las regiones activa y saturada; la atribución integra el gradiente por el camino."
    onReset={()=>{setX([1.2,.8]);setBase([0,0])}}
    readouts={<><Readout label="Gradiente en la entrada" value={kink?'No existe':`(${grad}, ${grad})`}/><Readout label="IG" value={alongKink?'No única en la arista':`(${num(ig[0],3)}, ${num(ig[1],3)})`}/><Readout label="Suma de IG" value={num(ig[0]+ig[1],3)}/><Readout label="Diferencia f(x)−f(base)" value={num(f(x)-f(base),3)}/></>}>
    <Legend items={[{label:'Entrada',color:'var(--viz-1)',kind:'dot'},{label:'Base',color:'var(--viz-2)',kind:'dot'},{label:'Umbral',color:'var(--ink-2)',kind:'line'}]}/>
    <Plot x={[-1,2]} y={[-1,2]} height={280} equal={false} xLabel="x1" yLabel="x2" ariaLabel="Camino de integración y frontera de saturación">
      <Curve points={[[-1,2],[2,-1]]} color="var(--ink-2)" width={2}/>
      <Segment from={base} to={x} color="var(--viz-5)" width={2} dashed/>
      <Draggable value={base} onChange={setBase} color="var(--viz-2)" name="línea base"/>
      <Draggable value={x} onChange={setX} color="var(--viz-1)" name="entrada"/>
    </Plot>
  </Widget>;
}
