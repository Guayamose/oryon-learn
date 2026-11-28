import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Polygon, Segment, Draggable, Slider, Readout, Legend, Callout, num, type Vec2 } from '@/widgets/kit';

/** Dos activos: pagos (1,1) y (0.8,1.2); sus precios de estado son explícitos. */
export default function ArbitrageCone({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [price,setPrice]=useState<Vec2>([1,1]);
  const constrain=(v:Vec2):Vec2=>[Math.max(.4,Math.min(1.4,v[0])),Math.max(.25,Math.min(1.65,v[1]))];
  const q1=(1.2*price[0]-price[1])/.4, q2=(price[1]-.8*price[0])/.4;
  const valid=q1>0 && q2>0;
  const state=q1<=0?1:2, cost=state===1?q1:q2;
  return <Widget locale={locale} hint={en ? "Drag the point or use the sliders. On the boundary, a positive payoff can have a zero price." : "Arrastra el punto o usa los controles. En la frontera aparece un pago positivo de precio cero."} onReset={()=>setPrice([1,1])}
    controls={<><Slider label={en ? "Bond price" : "Precio del bono"} value={price[0]} min={.4} max={1.4} step={.01} onChange={v=>setPrice([v,price[1]])}/><Slider label={en ? "Stock price" : "Precio de la acción"} value={price[1]} min={.25} max={1.65} step={.01} onChange={v=>setPrice([price[0],v])}/></>}
    readouts={<><Readout label={en ? "State 1 price" : "Precio del estado 1"} value={num(q1,3)}/><Readout label={en ? "State 2 price" : "Precio del estado 2"} value={num(q2,3)}/><Callout tone={valid?'info':'warn'}>{valid?(en ? "Both state prices are strictly positive, which rules out arbitrage." : "Ambos precios de estado son positivos: no hay arbitraje."):(en ? `Arbitrage: the unit payoff in state ${state} costs ${num(cost,3)} and is nonnegative in every state.` : `Arbitraje: compra el pago unitario del estado ${state}; cuesta ${num(cost,3)} y nunca paga negativo.`)}</Callout>{!valid && <Readout label={en ? "Portfolio (bond, stock)" : "Cartera (bono, acción)"} value={state===1?'(3, −2.5)':'(−2, 2.5)'}/>}</>}>
    <Legend items={[{label:(en ? "No-arbitrage cone (interior)" : "Cono sin arbitraje (interior)"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Chosen prices" : "Precios elegidos"),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-.1,1.5]} y={[-.08,1.8]} equal={false} height={290} xLabel={en ? "Bond price" : "Precio del bono"} yLabel={en ? "Stock price" : "Precio de la acción"} ariaLabel={en ? "Two-asset price cone" : "Cono de precios de dos activos"}>
      <Polygon points={[[0,0],[1.5,1.2],[1.5,1.8]]} fill="var(--viz-1)" fillOpacity={.12}/>
      <Segment from={[0,0]} to={[1.5,1.2]} color="var(--viz-1)" dashed/><Segment from={[0,0]} to={[1.5,1.8]} color="var(--viz-1)" dashed/>
      <Draggable value={price} onChange={v=>setPrice(constrain(v))} constrain={constrain} color="var(--viz-5)" name={en ? "Asset prices" : "Precios de los activos"}/>
    </Plot>
  </Widget>;
}
