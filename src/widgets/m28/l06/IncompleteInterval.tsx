import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Readout, Legend, num } from '@/widgets/kit';

/** q=(t,0.95-2t,t); t está estrictamente entre 0 y 0.475. */
export default function IncompleteInterval({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [a,setA]=useState(0),[b,setB]=useState(0),[c,setC]=useState(20);
  const first=.95*b, last=.475*(a+c), lo=Math.min(first,last), hi=Math.max(first,last);
  const same=Math.abs(hi-lo)<1e-9;
  return <Widget locale={locale} hint={en ? "Change the derivative payoffs. When the endpoints coincide, the payoff is replicable and has a unique price." : "Modifica los pagos del derivado. Si sus extremos coinciden, el pago es replicable y tiene precio único."} onReset={()=>{setA(0);setB(0);setC(20);}}
    controls={<><Slider label={en ? "Low-state payoff" : "Pago estado bajo"} value={a} min={0} max={30} step={1} onChange={setA}/><Slider label={en ? "Middle-state payoff" : "Pago estado medio"} value={b} min={0} max={30} step={1} onChange={setB}/><Slider label={en ? "High-state payoff" : "Pago estado alto"} value={c} min={0} max={30} step={1} onChange={setC}/></>}
    readouts={<><Readout label={en ? "Price infimum" : "Ínfimo del precio"} value={num(lo,2)}/><Readout label={en ? "Price supremum" : "Supremo del precio"} value={num(hi,2)}/><Readout label={en ? "Price set" : "Conjunto de precios"} value={same?(en ? "Single price" : "Único"):(en ? "Open interval" : "Abierto")}/></>}>
    <Legend items={[{label:(en ? "Price versus t" : "Precio frente a t"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Excluded endpoints of t" : "Extremos de t excluidos"),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-.02,.5]} y={[-1,30]} equal={false} height={290} xLabel={en ? "State price t" : "Precio de estado t"} yLabel={en ? "Derivative price" : "Precio del derivado"} ariaLabel={en ? "Prices consistent with risk-neutral measures" : "Precios compatibles con medidas neutrales al riesgo"}>
      <Segment from={[0,first]} to={[.475,last]} color="var(--viz-1)" width={2}/><PointMark at={[0,first]} color="var(--viz-5)" r={4} hollow/><PointMark at={[.475,last]} color="var(--viz-5)" r={4} hollow/>
    </Plot>
  </Widget>;
}
