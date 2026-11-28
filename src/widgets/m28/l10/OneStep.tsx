import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Readout, Legend, Callout, pct, num } from '@/widgets/kit';

/** Réplica de una call sin dividendos en un periodo, r continuo. */
export default function OneStep({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [s,setS]=useState(100),[u,setU]=useState(1.2),[d,setD]=useState(.9),[r,setR]=useState(.02),[k,setK]=useState(100),[physical,setPhysical]=useState(.5);
  const R=Math.exp(r),su=s*u,sd=s*d,cu=Math.max(su-k,0),cd=Math.max(sd-k,0);
  const delta=(cu-cd)/(su-sd), B=(u*cd-d*cu)/((u-d)*R), neutral=(R-d)/(u-d), price=delta*s+B;
  const valid=neutral>0&&neutral<1, ymax=Math.max(20,cu,cd)*1.2;
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the physical probability to change the expected payoff while keeping the replication price fixed. If the risk-neutral probability lies outside (0,1), the tree admits arbitrage." : "Cambia la probabilidad física: cambia su esperanza, no el precio por réplica. Si la probabilidad neutral sale de (0,1), el árbol admite arbitraje."} onReset={()=>{setS(100);setU(1.2);setD(.9);setR(.02);setK(100);setPhysical(.5);}}
    controls={<><Slider label={en ? "Initial price S" : "Precio inicial S"} value={s} min={70} max={130} step={5} onChange={setS}/><Slider label={en ? "Up factor u" : "Factor subida u"} value={u} min={1.05} max={1.4} step={.01} onChange={setU}/><Slider label={en ? "Down factor d" : "Factor bajada d"} value={d} min={.6} max={.95} step={.01} onChange={setD}/><Slider label={en ? "Continuously compounded rate per period" : "Tipo continuo por periodo"} value={r} min={-.05} max={.1} step={.01} onChange={setR} format={pct}/><Slider label="Strike K" value={k} min={70} max={130} step={5} onChange={setK}/><Slider label={en ? "Physical probability of an up move" : "Probabilidad física de subida"} value={physical} min={.05} max={.95} step={.05} onChange={setPhysical} format={pct}/></>}
    readouts={<><Readout label={en ? "Replicating delta" : "Delta de réplica"} value={num(delta,3)}/><Readout label={en ? "Initial bond position" : "Bono inicial"} value={num(B,2)}/><Readout label={en ? "Risk-neutral probability" : "Probabilidad neutral"} value={pct(neutral)}/><Readout label={en ? "Replication price" : "Precio por réplica"} value={num(price,2)}/><Readout label={en ? "Discounted physical expectation" : "Esperanza física descontada"} value={num((physical*cu+(1-physical)*cd)/R,2)}/>{!valid&&<Callout tone="warn">{en ? 'The condition d < R < u fails. There is arbitrage and no equivalent risk-neutral probability.' : 'No se cumple d < R < u; hay arbitraje y no existe probabilidad neutral equivalente.'}</Callout>}</>}>
    <Legend items={[{label:(en ? "Replicating portfolio" : "Cartera replicante"),color:'var(--viz-1)',kind:'line'},{label:(en ? "Call payoffs" : "Pagos de la call"),color:'var(--viz-5)',kind:'dot'}]}/>
    <Plot x={[-.1*su,1.1*su]} y={[-.1*ymax,ymax]} equal={false} height={260} xLabel={en ? "Terminal price" : "Precio final"} yLabel={en ? "Payoff" : "Pago"} ariaLabel={en ? "Call replication in two states" : "Réplica de una call en dos estados"}>
      <Segment from={[sd,delta*sd+B*R]} to={[su,delta*su+B*R]} color="var(--viz-1)" width={2}/><PointMark at={[sd,cd]} color="var(--viz-5)" r={5}/><PointMark at={[su,cu]} color="var(--viz-5)" r={5}/>
    </Plot>
  </Widget>;
}
