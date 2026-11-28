import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Draggable, Slider, Readout, Legend, Callout, num, type Vec2 } from '@/widgets/kit';

/** 0.5 C80 - C100 + 0.5 C120 tiene pago no negativo. */
export default function Butterfly({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mid,setMid]=useState(12); const cost=.5*24-mid+.5*5, maxPay=10;
  const constrain=(v:Vec2):Vec2=>[100,Math.max(3,Math.min(25,v[1]))];
  return <Widget locale={locale} hint={en ? "Drag the middle call or use the slider. A butterfly with a negative cost has a nonnegative payoff." : "Arrastra la call central o usa el control. Una mariposa de coste negativo entrega un pago nunca negativo."} onReset={()=>setMid(12)}
    controls={<Slider label={en ? "Call price at K = 100" : "Precio call K 100"} value={mid} min={3} max={25} step={.1} onChange={setMid}/>}
    readouts={<><Readout label={en ? "Butterfly cost" : "Coste mariposa"} value={num(cost,2)}/><Readout label={en ? "Maximum payoff" : "Pago máximo"} value={num(maxPay,2)}/><Callout tone={cost<0?'warn':'info'}>{cost<0?(en ? "Arbitrage: buy 0.5 calls at K = 80, sell 1 call at K = 100, and buy 0.5 calls at K = 120." : "Arbitraje: compra 0.5 call 80, vende 1 call 100 y compra 0.5 call 120."):(en ? "These three call prices satisfy convexity." : "La convexidad de esta terna no está violada.")}</Callout></>}>
    <Legend items={[{label:(en ? "Call chain" : "Cadena de calls"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Chord between endpoints" : "Cuerda entre extremos"),color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[60,130]} y={[-2,30]} equal={false} height={270} margin={{left:40}} xLabel="Strike K" yLabel={en ? "Call price" : "Precio call"} ariaLabel={en ? "Convexity of call prices across strikes" : "Convexidad de precios de calls por strike"}>
      <Segment from={[80,24]} to={[120,5]} color="var(--viz-2)" dashed/><Curve points={[[80,24],[100,mid],[120,5]]} color="var(--viz-1)" width={2}/><PointMark at={[80,24]} color="var(--viz-1)"/><PointMark at={[120,5]} color="var(--viz-1)"/><Draggable value={[100,mid]} onChange={v=>setMid(constrain(v)[1])} constrain={constrain} color="var(--viz-5)" name={en ? "Middle call" : "Call central"}/>
    </Plot>
  </Widget>;
}
