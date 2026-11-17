import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';

/** q=(t,0.95-2t,t); t está estrictamente entre 0 y 0.475. */
export default function IncompleteInterval() {
  const [a,setA]=useState(0),[b,setB]=useState(0),[c,setC]=useState(20);
  const first=.95*b, last=.475*(a+c), lo=Math.min(first,last), hi=Math.max(first,last);
  const same=Math.abs(hi-lo)<1e-9;
  return <Widget hint="Modifica los pagos del derivado. Si sus extremos coinciden, el pago es replicable y tiene precio único." onReset={()=>{setA(0);setB(0);setC(20);}}
    controls={<><Slider label="Pago estado bajo" value={a} min={0} max={30} step={1} onChange={setA}/><Slider label="Pago estado medio" value={b} min={0} max={30} step={1} onChange={setB}/><Slider label="Pago estado alto" value={c} min={0} max={30} step={1} onChange={setC}/></>}
    readouts={<><Readout label="Ínfimo del precio" value={num(lo,2)}/><Readout label="Supremo del precio" value={num(hi,2)}/><Readout label="Conjunto de precios" value={same?'Único':'Abierto'}/></>}>
    <Legend items={[{label:'Precio frente a t',color:'var(--viz-1)',kind:'line'},{label:'Extremos de t excluidos',color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-.02,.5]} y={[-1,30]} equal={false} height={290} xLabel="Precio de estado t" yLabel="Precio del derivado" ariaLabel="Precios compatibles con medidas neutrales al riesgo">
      <Segment from={[0,first]} to={[.475,last]} color="var(--viz-1)" width={2}/><PointMark at={[0,first]} color="var(--viz-5)" r={4} hollow/><PointMark at={[.475,last]} color="var(--viz-5)" r={4} hollow/>
    </Plot>
  </Widget>;
}
